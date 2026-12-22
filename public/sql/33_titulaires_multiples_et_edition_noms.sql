-- ============================================================================
--  SAH GESTION SCOLAIRE — MIGRATION 33
--  JUSQU'À 2 TITULAIRES PAR CLASSE (COLLÈGE & SUPÉRIEUR) +
--  MODIFICATION SÉCURISÉE DES NOMS (DIRECTEUR & SECRÉTAIRE)
-- ============================================================================
--  À exécuter dans Supabase SQL Editor (100 % ADDITIF, ZÉRO PERTE DE DONNÉES).
--  Ce script :
--   1. Ajoute les colonnes optionnelles du 2e titulaire sur public.classes
--      (enseignant_2_id, enseignant_2_nom, enseignant_2_titre).
--   2. Ajoute la fonction sécurisée public.modifier_nom_profil_ecole(...) :
--      - Super Admin : peut modifier tout nom/titre.
--      - Directeur   : peut modifier son propre nom/titre et celui du personnel
--                      de son établissement (hors super_admin).
--      - Secrétaire  : peut modifier son propre nom/titre et celui des
--                      enseignants de son établissement uniquement.
--      Met aussi à jour automatiquement classes (titulaire 1 & 2) et
--      affectations_enseignants.
--   3. Met à jour supprimer_compte_personnel_ecole pour libérer aussi le
--      poste de 2e titulaire si l'enseignant supprimé l'occupait.
-- ============================================================================

-- 1. Colonnes du 2e titulaire sur public.classes
ALTER TABLE public.classes
  ADD COLUMN IF NOT EXISTS enseignant_2_id uuid,
  ADD COLUMN IF NOT EXISTS enseignant_2_nom text DEFAULT '',
  ADD COLUMN IF NOT EXISTS enseignant_2_titre text DEFAULT 'M.';

-- 2. RPC sécurisée : modifier le nom complet et le titre d'un profil autorisé
CREATE OR REPLACE FUNCTION public.modifier_nom_profil_ecole(
  p_profil_id uuid,
  p_nouveau_nom text,
  p_nouveau_titre text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
  v_caller_role text := public.mon_role();
  v_caller_ecole uuid := public.mon_ecole();
  v_cible public.profiles%ROWTYPE;
  v_nom_propre text;
  v_titre_propre text;
  v_nom_aff text;
BEGIN
  IF v_caller_id IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  IF p_profil_id IS NULL THEN
    RAISE EXCEPTION 'Identifiant de compte manquant.';
  END IF;

  v_nom_propre := left(trim(regexp_replace(coalesce(p_nouveau_nom, ''), '\s+', ' ', 'g')), 120);
  IF length(v_nom_propre) < 2 THEN
    RAISE EXCEPTION 'Le nom complet doit contenir au moins 2 caractères.';
  END IF;

  SELECT * INTO v_cible
  FROM public.profiles
  WHERE id = p_profil_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Compte introuvable.';
  END IF;

  -- Contrôle strict d'autorisation (zéro élévation de privilège)
  IF v_caller_role = 'super_admin' THEN
    NULL;
  ELSIF p_profil_id = v_caller_id THEN
    IF v_caller_role NOT IN ('directeur', 'secretaire') THEN
      RAISE EXCEPTION 'Seuls le directeur, la secrétaire ou le Super Admin peuvent modifier ce nom.';
    END IF;
  ELSIF v_caller_role = 'directeur' THEN
    IF v_cible.ecole_id IS DISTINCT FROM v_caller_ecole THEN
      RAISE EXCEPTION 'Accès refusé : ce compte appartient à un autre établissement.';
    END IF;
    IF coalesce(v_cible.role, '') = 'super_admin'
       OR lower(coalesce(v_cible.email, '')) = 'honoreagbodo@gmail.com' THEN
      RAISE EXCEPTION 'Action refusée sur un compte Super Administrateur.';
    END IF;
  ELSIF v_caller_role = 'secretaire' THEN
    IF v_cible.ecole_id IS DISTINCT FROM v_caller_ecole THEN
      RAISE EXCEPTION 'Accès refusé : ce compte appartient à un autre établissement.';
    END IF;
    IF coalesce(v_cible.role, '') <> 'enseignant' THEN
      RAISE EXCEPTION 'La secrétaire ne peut modifier que son propre nom ou celui des enseignants de son établissement.';
    END IF;
  ELSE
    RAISE EXCEPTION 'Action réservée au directeur, à la secrétaire ou au Super Admin.';
  END IF;

  v_titre_propre := CASE
    WHEN p_nouveau_titre IS NOT NULL AND trim(p_nouveau_titre) <> '' THEN left(trim(p_nouveau_titre), 20)
    ELSE coalesce(nullif(trim(v_cible.titre), ''), 'M.')
  END;

  UPDATE public.profiles
  SET nom_complet = v_nom_propre,
      titre = v_titre_propre
  WHERE id = p_profil_id;

  -- Propager immédiatement le nouveau nom/titre dans les classes (titulaire 1 & 2)
  UPDATE public.classes
  SET enseignant_nom = v_nom_propre,
      enseignant_titre = v_titre_propre
  WHERE enseignant_id = p_profil_id
    AND (v_cible.ecole_id IS NULL OR ecole_id = v_cible.ecole_id);

  UPDATE public.classes
  SET enseignant_2_nom = v_nom_propre,
      enseignant_2_titre = v_titre_propre
  WHERE enseignant_2_id = p_profil_id
    AND (v_cible.ecole_id IS NULL OR ecole_id = v_cible.ecole_id);

  -- Propager immédiatement dans les affectations flexibles
  IF to_regclass('public.affectations_enseignants') IS NOT NULL THEN
    v_nom_aff := trim(v_titre_propre || ' ' || v_nom_propre);
    UPDATE public.affectations_enseignants
    SET enseignant_nom = v_nom_aff,
        updated_at = now()
    WHERE enseignant_id = p_profil_id
      AND (v_cible.ecole_id IS NULL OR ecole_id = v_cible.ecole_id);
  END IF;

  RETURN json_build_object(
    'ok', true,
    'id', p_profil_id,
    'nom_complet', v_nom_propre,
    'titre', v_titre_propre,
    'role', coalesce(v_cible.role, ''),
    'ecole_id', v_cible.ecole_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.modifier_nom_profil_ecole(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.modifier_nom_profil_ecole(uuid, text, text) TO authenticated, service_role;

-- 3. Mettre à jour supprimer_compte_personnel_ecole pour libérer aussi le 2e titulaire
CREATE OR REPLACE FUNCTION public.supprimer_compte_personnel_ecole(
  p_profil_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role text := public.mon_role();
  v_caller_ecole uuid := public.mon_ecole();
  v_cible public.profiles%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  IF p_profil_id IS NULL THEN
    RAISE EXCEPTION 'Identifiant de compte manquant.';
  END IF;

  IF p_profil_id = auth.uid() THEN
    RAISE EXCEPTION 'Vous ne pouvez pas supprimer votre propre compte.';
  END IF;

  SELECT * INTO v_cible
  FROM public.profiles
  WHERE id = p_profil_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Compte introuvable ou déjà supprimé.';
  END IF;

  IF lower(coalesce(v_cible.email, '')) = 'honoreagbodo@gmail.com'
     OR coalesce(v_cible.role, '') = 'super_admin' THEN
    RAISE EXCEPTION 'Ce compte protégé ne peut pas être supprimé.';
  END IF;

  IF v_caller_role <> 'super_admin' THEN
    IF v_caller_role <> 'directeur' THEN
      RAISE EXCEPTION 'Action réservée au directeur ou au Super Admin.';
    END IF;
    IF v_cible.ecole_id IS DISTINCT FROM v_caller_ecole THEN
      RAISE EXCEPTION 'Accès refusé : ce compte n''appartient pas à votre établissement.';
    END IF;
    IF coalesce(v_cible.role, '') = 'directeur' THEN
      RAISE EXCEPTION 'Un directeur ne peut pas supprimer un compte directeur.';
    END IF;
  END IF;

  UPDATE public.classes
  SET enseignant_id = NULL,
      enseignant_nom = NULL,
      enseignant_titre = NULL
  WHERE enseignant_id = p_profil_id
    AND (v_cible.ecole_id IS NULL OR ecole_id = v_cible.ecole_id);

  UPDATE public.classes
  SET enseignant_2_id = NULL,
      enseignant_2_nom = '',
      enseignant_2_titre = 'M.'
  WHERE enseignant_2_id = p_profil_id
    AND (v_cible.ecole_id IS NULL OR ecole_id = v_cible.ecole_id);

  IF to_regclass('public.affectations_enseignants') IS NOT NULL THEN
    DELETE FROM public.affectations_enseignants
    WHERE enseignant_id = p_profil_id
      AND (v_cible.ecole_id IS NULL OR ecole_id = v_cible.ecole_id);
  END IF;

  DELETE FROM public.profiles WHERE id = p_profil_id;

  BEGIN
    DELETE FROM auth.users WHERE id = p_profil_id;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RETURN json_build_object(
    'ok', true,
    'id', p_profil_id,
    'nom_complet', coalesce(v_cible.nom_complet, ''),
    'role', coalesce(v_cible.role, ''),
    'ecole_id', v_cible.ecole_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.supprimer_compte_personnel_ecole(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.supprimer_compte_personnel_ecole(uuid) TO authenticated, service_role;
