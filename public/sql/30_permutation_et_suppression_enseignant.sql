-- ============================================================
--  SAH GESTION SCOLAIRE — MIGRATION 30
--  PERMUTATION / CHANGEMENT DE CLASSE EN COURS D'ANNÉE (TOUS CYCLES)
--  & SUPPRESSION COMPLÈTE D'UN COMPTE ENSEIGNANT PAR LE DIRECTEUR
--  (100 % additif, préserve intégralement élèves, notes & bulletins)
-- ============================================================

-- 1. Garantir que le directeur peut supprimer un enseignant/secrétaire de SON établissement
DO $$
BEGIN
  IF to_regclass('public.profiles') IS NOT NULL THEN
    DROP POLICY IF EXISTS "profiles_delete_strict" ON public.profiles;
    EXECUTE $p$
      CREATE POLICY "profiles_delete_strict" ON public.profiles
        FOR DELETE
        TO authenticated
        USING (
          public.mon_role() = 'super_admin'
          OR (
            public.mon_role() = 'directeur'
            AND ecole_id = public.mon_ecole()
            AND COALESCE(role, 'en_attente') NOT IN ('super_admin', 'directeur')
            AND lower(coalesce(email, '')) <> 'honoreagbodo@gmail.com'
            AND id <> auth.uid()
          )
        )
    $p$;
  END IF;
END $$;

-- 2. RPC sécurisée : Suppression propre d'un compte enseignant/secrétaire
--    - Libère immédiatement ses classes et supprime ses affectations
--    - Conserve INTÉGRALEMENT élèves, notes, moyennes et bulletins existants
--    - Autorisée uniquement au Super Admin ou au Directeur du même établissement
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

  -- Libérer toutes les classes où cet enseignant était référencé comme titulaire
  UPDATE public.classes
  SET enseignant_id = NULL,
      enseignant_nom = NULL,
      enseignant_titre = NULL
  WHERE enseignant_id = p_profil_id
    AND (v_cible.ecole_id IS NULL OR ecole_id = v_cible.ecole_id);

  -- Retirer uniquement ses affectations (les notes, élèves et bulletins restent intacts)
  IF to_regclass('public.affectations_enseignants') IS NOT NULL THEN
    DELETE FROM public.affectations_enseignants
    WHERE enseignant_id = p_profil_id
      AND (v_cible.ecole_id IS NULL OR ecole_id = v_cible.ecole_id);
  END IF;

  -- Supprimer le profil
  DELETE FROM public.profiles WHERE id = p_profil_id;

  -- Nettoyer le compte auth.users pour libérer l'identifiant/e-mail si possible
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

-- 3. RPC sécurisée : Permutation atomique de deux enseignants entre deux classes (tous cycles)
CREATE OR REPLACE FUNCTION public.permuter_classes_enseignants(
  p_ecole_id uuid,
  p_prof_a_id uuid,
  p_prof_b_id uuid,
  p_classe_a_id uuid,
  p_classe_b_id uuid,
  p_est_primaire boolean DEFAULT false
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role text := public.mon_role();
  v_caller_ecole uuid := public.mon_ecole();
  v_prof_a public.profiles%ROWTYPE;
  v_prof_b public.profiles%ROWTYPE;
  v_cl_a public.classes%ROWTYPE;
  v_cl_b public.classes%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  IF v_caller_role <> 'super_admin' THEN
    IF v_caller_role NOT IN ('directeur', 'secretaire') OR p_ecole_id IS DISTINCT FROM v_caller_ecole THEN
      RAISE EXCEPTION 'Action non autorisée pour cet établissement.';
    END IF;
  END IF;

  IF p_prof_a_id IS NULL OR p_prof_b_id IS NULL OR p_prof_a_id = p_prof_b_id THEN
    RAISE EXCEPTION 'Veuillez sélectionner deux enseignants distincts.';
  END IF;
  IF p_classe_a_id IS NULL OR p_classe_b_id IS NULL OR p_classe_a_id = p_classe_b_id THEN
    RAISE EXCEPTION 'Veuillez sélectionner deux classes distinctes à permuter.';
  END IF;

  SELECT * INTO v_prof_a FROM public.profiles WHERE id = p_prof_a_id AND ecole_id = p_ecole_id FOR UPDATE;
  SELECT * INTO v_prof_b FROM public.profiles WHERE id = p_prof_b_id AND ecole_id = p_ecole_id FOR UPDATE;
  IF v_prof_a.id IS NULL OR v_prof_b.id IS NULL THEN
    RAISE EXCEPTION 'L''un des deux enseignants est introuvable dans cet établissement.';
  END IF;

  SELECT * INTO v_cl_a FROM public.classes WHERE id = p_classe_a_id AND ecole_id = p_ecole_id FOR UPDATE;
  SELECT * INTO v_cl_b FROM public.classes WHERE id = p_classe_b_id AND ecole_id = p_ecole_id FOR UPDATE;
  IF v_cl_a.id IS NULL OR v_cl_b.id IS NULL THEN
    RAISE EXCEPTION 'L''une des deux classes est introuvable dans cet établissement.';
  END IF;

  -- Mettre à jour le profil principal si la classe permutée correspond à la classe principale (ou au Primaire)
  IF p_est_primaire OR v_prof_a.classe_id = p_classe_a_id OR v_prof_a.classe_id IS NULL THEN
    UPDATE public.profiles SET classe_id = p_classe_b_id WHERE id = p_prof_a_id;
  END IF;
  IF p_est_primaire OR v_prof_b.classe_id = p_classe_b_id OR v_prof_b.classe_id IS NULL THEN
    UPDATE public.profiles SET classe_id = p_classe_a_id WHERE id = p_prof_b_id;
  END IF;

  -- Mettre à jour le titulaire affiché sur les classes concernées
  IF p_est_primaire OR v_cl_a.enseignant_id = p_prof_a_id OR v_cl_a.enseignant_id IS NULL THEN
    UPDATE public.classes
    SET enseignant_id = p_prof_b_id,
        enseignant_nom = coalesce(v_prof_b.nom_complet, ''),
        enseignant_titre = coalesce(nullif(trim(v_prof_b.titre), ''), 'M.')
    WHERE id = p_classe_a_id;
  END IF;
  IF p_est_primaire OR v_cl_b.enseignant_id = p_prof_b_id OR v_cl_b.enseignant_id IS NULL THEN
    UPDATE public.classes
    SET enseignant_id = p_prof_a_id,
        enseignant_nom = coalesce(v_prof_a.nom_complet, ''),
        enseignant_titre = coalesce(nullif(trim(v_prof_a.titre), ''), 'M.')
    WHERE id = p_classe_b_id;
  END IF;

  -- Synchroniser les affectations flexibles sans écraser les doublons éventuels
  IF to_regclass('public.affectations_enseignants') IS NOT NULL THEN
    -- Supprimer temporairement d'éventuelles collisions d'index unique puis basculer proprement
    DELETE FROM public.affectations_enseignants a
    WHERE a.ecole_id = p_ecole_id
      AND (
        (a.enseignant_id = p_prof_a_id AND a.classe_id = p_classe_b_id)
        OR (a.enseignant_id = p_prof_b_id AND a.classe_id = p_classe_a_id)
      )
      AND (
        (p_est_primaire AND COALESCE(TRIM(a.matiere_nom), '') = '')
        OR NOT p_est_primaire
      );

    UPDATE public.affectations_enseignants
    SET classe_id = p_classe_b_id,
        classe_nom = coalesce(v_cl_b.nom, ''),
        updated_at = now()
    WHERE ecole_id = p_ecole_id
      AND enseignant_id = p_prof_a_id
      AND classe_id = p_classe_a_id;

    UPDATE public.affectations_enseignants
    SET classe_id = p_classe_a_id,
        classe_nom = coalesce(v_cl_a.nom, ''),
        updated_at = now()
    WHERE ecole_id = p_ecole_id
      AND enseignant_id = p_prof_b_id
      AND classe_id = p_classe_b_id;
  END IF;

  RETURN json_build_object(
    'ok', true,
    'prof_a_id', p_prof_a_id,
    'prof_a_nouvelle_classe', v_cl_b.nom,
    'prof_b_id', p_prof_b_id,
    'prof_b_nouvelle_classe', v_cl_a.nom
  );
END;
$$;

REVOKE ALL ON FUNCTION public.permuter_classes_enseignants(uuid, uuid, uuid, uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.permuter_classes_enseignants(uuid, uuid, uuid, uuid, uuid, boolean) TO authenticated, service_role;
