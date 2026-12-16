-- ============================================================
-- 22. SYSTÈME DE RÉCUPÉRATION SÉCURISÉ PAR CLÉ PERSONNELLE & ASSISTANCE SAH
-- (Sans Gmail ni numéro de téléphone)
-- Fichier : sql/22_recuperation_cle_et_assistance.sql
-- À exécuter dans votre console Supabase : SQL Editor
-- ============================================================

-- 0. Suppression de l'ancien système de récupération par Gmail / contact
DROP FUNCTION IF EXISTS public.verifier_compte_pour_recuperation(uuid, text, text);
DROP FUNCTION IF EXISTS public.verifier_contact_recuperation(uuid, text, text, text, text);

-- 1. Extension pgcrypto (compatible qu'elle soit installée dans public ou extensions) & schéma privé
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE SCHEMA IF NOT EXISTS private_sah;
REVOKE ALL ON SCHEMA private_sah FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS private_sah.secrets (
  name text PRIMARY KEY,
  secret_value text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON ALL TABLES IN SCHEMA private_sah FROM PUBLIC, anon, authenticated;

DO $$
BEGIN
  PERFORM set_config('search_path', 'private_sah, public, extensions', true);
  INSERT INTO private_sah.secrets (name, secret_value)
  VALUES ('recovery_key_sym', encode(gen_random_bytes(32), 'hex'))
  ON CONFLICT (name) DO NOTHING;
END $$;

-- 2. Fonctions cryptographiques internes (jamais exposées en RPC)
CREATE OR REPLACE FUNCTION private_sah.get_sym_secret()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = private_sah, public, extensions
AS $$
  SELECT secret_value
  FROM private_sah.secrets
  WHERE name = 'recovery_key_sym'
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION private_sah.get_sym_secret() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private_sah.est_super_admin_cible(
  p_role text,
  p_email text,
  p_identifiant text
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT lower(coalesce(p_role, '')) = 'super_admin'
      OR lower(trim(coalesce(p_email, ''))) = 'honoreagbodo@gmail.com'
      OR lower(trim(coalesce(p_identifiant, ''))) = 'honore';
$$;
REVOKE ALL ON FUNCTION private_sah.est_super_admin_cible(text, text, text) FROM PUBLIC, anon, authenticated;

-- Alphabet de 32 caractères sans ambiguïté (0/O, 1/I/L exclus) : 256 % 32 = 0 (aucun biais modulo)
CREATE OR REPLACE FUNCTION private_sah.generer_code_aleatoire(
  p_groupes int,
  p_taille_groupe int,
  p_prefixe text DEFAULT 'SAH'
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private_sah, public, extensions
AS $$
DECLARE
  v_alphabet constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  v_total int := greatest(1, p_groupes) * greatest(1, p_taille_groupe);
  v_bytes bytea;
  v_res text := '';
  v_pos int := 0;
  g int;
  k int;
  v_idx int;
BEGIN
  v_bytes := gen_random_bytes(v_total);
  FOR g IN 1..p_groupes LOOP
    IF g > 1 THEN
      v_res := v_res || '-';
    END IF;
    FOR k IN 1..p_taille_groupe LOOP
      v_idx := (get_byte(v_bytes, v_pos) % 32) + 1;
      v_res := v_res || substr(v_alphabet, v_idx, 1);
      v_pos := v_pos + 1;
    END LOOP;
  END LOOP;
  IF coalesce(p_prefixe, '') <> '' THEN
    RETURN p_prefixe || '-' || v_res;
  END IF;
  RETURN v_res;
END;
$$;
REVOKE ALL ON FUNCTION private_sah.generer_code_aleatoire(int, int, text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private_sah.normaliser_secret_saisi(p_val text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT upper(regexp_replace(trim(coalesce(p_val, '')), '[^A-Za-z0-9]', '', 'g'));
$$;
REVOKE ALL ON FUNCTION private_sah.normaliser_secret_saisi(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private_sah.hacher_secret(p_valeur text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private_sah, public, extensions
AS $$
DECLARE
  v_norm text;
  v_salt text;
  v_hash text;
BEGIN
  v_norm := private_sah.normaliser_secret_saisi(p_valeur);
  v_salt := encode(gen_random_bytes(16), 'hex');
  v_hash := encode(digest(v_salt || ':' || v_norm, 'sha256'), 'hex');
  RETURN v_salt || '$' || v_hash;
END;
$$;
REVOKE ALL ON FUNCTION private_sah.hacher_secret(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private_sah.verifier_secret(p_valeur text, p_hash_stocke text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = private_sah, public, extensions
AS $$
DECLARE
  v_norm text;
  v_salt text;
  v_expected text;
  v_actual text;
BEGIN
  v_norm := private_sah.normaliser_secret_saisi(p_valeur);
  IF v_norm = '' OR coalesce(p_hash_stocke, '') = '' OR position('$' IN p_hash_stocke) = 0 THEN
    RETURN false;
  END IF;
  v_salt := split_part(p_hash_stocke, '$', 1);
  v_expected := split_part(p_hash_stocke, '$', 2);
  IF v_salt = '' OR v_expected = '' THEN
    RETURN false;
  END IF;
  v_actual := encode(digest(v_salt || ':' || v_norm, 'sha256'), 'hex');
  RETURN v_actual = v_expected;
END;
$$;
REVOKE ALL ON FUNCTION private_sah.verifier_secret(text, text) FROM PUBLIC, anon, authenticated;

-- 3. Tables dédiées et verrouillées par RLS (aucun accès direct SELECT/UPDATE client)
CREATE TABLE IF NOT EXISTS public.recuperation_cles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  ecole_id uuid REFERENCES public.ecoles(id) ON DELETE SET NULL,
  cle_hash text NOT NULL,
  cle_apercu text NOT NULL DEFAULT '',
  cle_chiffree text,
  rotations_count integer NOT NULL DEFAULT 0,
  tentatives_echec integer NOT NULL DEFAULT 0,
  bloque_jusqu_a timestamptz,
  derniere_utilisation_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.recuperation_cles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.recuperation_cles FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.recuperation_cles TO service_role;

CREATE INDEX IF NOT EXISTS idx_recuperation_cles_ecole ON public.recuperation_cles (ecole_id);

CREATE TABLE IF NOT EXISTS public.demandes_recuperation_assistance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ecole_id uuid REFERENCES public.ecoles(id) ON DELETE SET NULL,
  ecole_nom text NOT NULL DEFAULT '',
  identifiant text NOT NULL DEFAULT '',
  nom_complet text NOT NULL DEFAULT '',
  nom_declare text NOT NULL DEFAULT '',
  role text NOT NULL DEFAULT '',
  telephone text NOT NULL DEFAULT '',
  motif text NOT NULL DEFAULT '',
  statut text NOT NULL DEFAULT 'en_attente'
    CHECK (statut IN ('en_attente', 'autorisee', 'utilisee', 'refusee', 'expiree')),
  code_temporaire_hash text,
  code_apercu text NOT NULL DEFAULT '',
  code_expires_at timestamptz,
  tentatives_code integer NOT NULL DEFAULT 0,
  autorise_par uuid,
  autorise_at timestamptz,
  utilisee_at timestamptz,
  raison_refus text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.demandes_recuperation_assistance ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.demandes_recuperation_assistance FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.demandes_recuperation_assistance TO service_role;

CREATE INDEX IF NOT EXISTS idx_demandes_assist_statut_date
  ON public.demandes_recuperation_assistance (statut, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_demandes_assist_user_statut
  ON public.demandes_recuperation_assistance (user_id, statut);

-- 4. Génération interne d'une clé personnelle (création / rotation)
CREATE OR REPLACE FUNCTION private_sah.upsert_nouvelle_cle_utilisateur(
  p_user_id uuid,
  p_ecole_id uuid DEFAULT NULL,
  p_incrementer_rotation boolean DEFAULT false
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private_sah, public, extensions
AS $$
DECLARE
  v_cle text;
  v_norm text;
  v_apercu text;
  v_sym text;
  v_hash text;
  v_enc text;
BEGIN
  v_cle := private_sah.generer_code_aleatoire(4, 4, 'SAH');
  v_norm := replace(v_cle, '-', '');
  v_apercu := 'SAH-••••-••••-••••-' || right(v_norm, 4);
  v_sym := private_sah.get_sym_secret();
  v_hash := private_sah.hacher_secret(v_cle);
  v_enc := pgp_sym_encrypt(v_cle, v_sym);

  INSERT INTO public.recuperation_cles (
    user_id, ecole_id, cle_hash, cle_apercu, cle_chiffree,
    rotations_count, tentatives_echec, bloque_jusqu_a,
    derniere_utilisation_at, created_at, updated_at
  )
  VALUES (
    p_user_id,
    p_ecole_id,
    v_hash,
    v_apercu,
    v_enc,
    CASE WHEN p_incrementer_rotation THEN 1 ELSE 0 END,
    0,
    NULL,
    CASE WHEN p_incrementer_rotation THEN now() ELSE NULL END,
    now(),
    now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    ecole_id = COALESCE(EXCLUDED.ecole_id, public.recuperation_cles.ecole_id),
    cle_hash = EXCLUDED.cle_hash,
    cle_apercu = EXCLUDED.cle_apercu,
    cle_chiffree = EXCLUDED.cle_chiffree,
    rotations_count = CASE
      WHEN p_incrementer_rotation THEN public.recuperation_cles.rotations_count + 1
      ELSE public.recuperation_cles.rotations_count
    END,
    tentatives_echec = 0,
    bloque_jusqu_a = NULL,
    derniere_utilisation_at = CASE
      WHEN p_incrementer_rotation THEN now()
      ELSE public.recuperation_cles.derniere_utilisation_at
    END,
    updated_at = now();

  RETURN v_cle;
END;
$$;
REVOKE ALL ON FUNCTION private_sah.upsert_nouvelle_cle_utilisateur(uuid, uuid, boolean) FROM PUBLIC, anon, authenticated;

-- 5. Trigger automatique à l'ajout d'un nouveau profil + rétro-génération pour tous les comptes existants
CREATE OR REPLACE FUNCTION private_sah.on_profile_insert_init_cle()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private_sah, public, extensions
AS $$
BEGIN
  IF private_sah.est_super_admin_cible(NEW.role, NEW.email, NEW.identifiant) THEN
    RETURN NEW;
  END IF;
  IF EXISTS (SELECT 1 FROM auth.users u WHERE u.id = NEW.id)
     AND NOT EXISTS (SELECT 1 FROM public.recuperation_cles r WHERE r.user_id = NEW.id) THEN
    PERFORM private_sah.upsert_nouvelle_cle_utilisateur(NEW.id, NEW.ecole_id, false);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private_sah.on_profile_insert_init_cle() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_profiles_auto_cle_recuperation ON public.profiles;
CREATE TRIGGER trg_profiles_auto_cle_recuperation
  AFTER INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION private_sah.on_profile_insert_init_cle();

-- Génération automatique pour tous les comptes existants (sans modifier ni supprimer aucun compte)
DO $$
DECLARE
  rec record;
BEGIN
  IF to_regclass('public.profiles') IS NOT NULL THEN
    FOR rec IN
      SELECT p.id, p.ecole_id
      FROM public.profiles p
      INNER JOIN auth.users u ON u.id = p.id
      LEFT JOIN public.recuperation_cles r ON r.user_id = p.id
      WHERE r.user_id IS NULL
        AND NOT private_sah.est_super_admin_cible(p.role, p.email, p.identifiant)
    LOOP
      PERFORM private_sah.upsert_nouvelle_cle_utilisateur(rec.id, rec.ecole_id, false);
    END LOOP;
  END IF;
END $$;

-- 6. Résolution stricte d'un compte non super_admin pour récupération
CREATE OR REPLACE FUNCTION private_sah.trouver_compte_cible(
  p_ecole_id uuid,
  p_identifiant text
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = private_sah, public
AS $$
DECLARE
  v_ident text;
  v_prof public.profiles;
  v_count int;
BEGIN
  v_ident := lower(coalesce(p_identifiant, ''));
  IF v_ident = '' OR v_ident ~ '\s' THEN
    RETURN NULL;
  END IF;
  IF v_ident IN ('honore', 'honoreagbodo@gmail.com') THEN
    RETURN NULL;
  END IF;

  IF p_ecole_id IS NOT NULL THEN
    SELECT p.* INTO v_prof
    FROM public.profiles p
    WHERE p.ecole_id = p_ecole_id
      AND NOT private_sah.est_super_admin_cible(p.role, p.email, p.identifiant)
      AND (
        lower(trim(coalesce(p.identifiant, ''))) = v_ident
        OR lower(trim(coalesce(p.email, ''))) = v_ident
        OR (
          coalesce(trim(p.identifiant), '') = ''
          AND lower(trim(coalesce(p.email, ''))) = v_ident || '@sah-ecole.local'
        )
      )
    LIMIT 1;
    RETURN v_prof;
  END IF;

  -- Sans école sélectionnée, autoriser uniquement une recherche par e-mail complet unique
  IF position('@' IN v_ident) > 1 THEN
    SELECT COUNT(*) INTO v_count
    FROM public.profiles p
    WHERE NOT private_sah.est_super_admin_cible(p.role, p.email, p.identifiant)
      AND lower(trim(coalesce(p.email, ''))) = v_ident;
    IF v_count = 1 THEN
      SELECT p.* INTO v_prof
      FROM public.profiles p
      WHERE NOT private_sah.est_super_admin_cible(p.role, p.email, p.identifiant)
        AND lower(trim(coalesce(p.email, ''))) = v_ident
      LIMIT 1;
      RETURN v_prof;
    END IF;
  END IF;

  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private_sah.trouver_compte_cible(uuid, text) FROM PUBLIC, anon, authenticated;

-- 7. RPC UTILISATEUR CONNECTÉ : Voir, copier, télécharger ou régénérer SA propre clé
CREATE OR REPLACE FUNCTION public.obtenir_ou_initialiser_ma_cle_recuperation(
  p_generer_nouvelle boolean DEFAULT false
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private_sah, public, extensions
AS $$
DECLARE
  v_uid uuid;
  v_prof public.profiles;
  v_rec public.recuperation_cles;
  v_cle text;
  v_sym text;
  v_nouv boolean := false;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RETURN json_build_object('ok', false, 'message', 'Connexion requise pour accéder à votre clé de récupération.');
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RETURN json_build_object('ok', false, 'message', 'Profil utilisateur introuvable.');
  END IF;

  IF private_sah.est_super_admin_cible(v_prof.role, v_prof.email, v_prof.identifiant) THEN
    RETURN json_build_object('ok', false, 'message', 'Ce compte fondateur ne dépend pas de la réinitialisation en ligne.');
  END IF;

  SELECT * INTO v_rec FROM public.recuperation_cles WHERE user_id = v_uid FOR UPDATE;

  IF NOT FOUND OR p_generer_nouvelle OR coalesce(v_rec.cle_chiffree, '') = '' THEN
    v_cle := private_sah.upsert_nouvelle_cle_utilisateur(v_uid, v_prof.ecole_id, FOUND AND p_generer_nouvelle);
    v_nouv := true;
    SELECT * INTO v_rec FROM public.recuperation_cles WHERE user_id = v_uid;
  ELSE
    v_sym := private_sah.get_sym_secret();
    v_cle := pgp_sym_decrypt(v_rec.cle_chiffree::bytea, v_sym);
  END IF;

  RETURN json_build_object(
    'ok', true,
    'cle', v_cle,
    'cle_apercu', v_rec.cle_apercu,
    'rotations_count', v_rec.rotations_count,
    'updated_at', v_rec.updated_at,
    'nouvellement_generee', v_nouv,
    'identifiant', coalesce(v_prof.identifiant, v_prof.email),
    'nom_complet', coalesce(v_prof.nom_complet, '')
  );
EXCEPTION WHEN OTHERS THEN
  -- Si jamais l'ancien chiffrement ne peut être déchiffré, régénérer proprement
  v_cle := private_sah.upsert_nouvelle_cle_utilisateur(v_uid, v_prof.ecole_id, false);
  SELECT * INTO v_rec FROM public.recuperation_cles WHERE user_id = v_uid;
  RETURN json_build_object(
    'ok', true,
    'cle', v_cle,
    'cle_apercu', v_rec.cle_apercu,
    'rotations_count', v_rec.rotations_count,
    'updated_at', v_rec.updated_at,
    'nouvellement_generee', true,
    'identifiant', coalesce(v_prof.identifiant, v_prof.email),
    'nom_complet', coalesce(v_prof.nom_complet, '')
  );
END;
$$;
REVOKE ALL ON FUNCTION public.obtenir_ou_initialiser_ma_cle_recuperation(boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.obtenir_ou_initialiser_ma_cle_recuperation(boolean) TO authenticated, service_role;

-- 8. RPC ADMIN / DIRECTEUR : Récupérer la clé initiale d'un compte qu'il vient de créer (avant toute utilisation/rotation)
CREATE OR REPLACE FUNCTION public.generer_cle_recuperation_compte_cree(
  p_user_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private_sah, public, extensions
AS $$
DECLARE
  v_mon_role text;
  v_mon_ecole uuid;
  v_cible public.profiles;
  v_rec public.recuperation_cles;
  v_cle text;
  v_sym text;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN json_build_object('ok', false, 'message', 'Authentification requise.');
  END IF;

  v_mon_role := lower(coalesce(public.mon_role(), ''));
  v_mon_ecole := public.mon_ecole();
  IF v_mon_role NOT IN ('super_admin', 'directeur') THEN
    RETURN json_build_object('ok', false, 'message', 'Action réservée au directeur ou à l''administrateur.');
  END IF;

  SELECT * INTO v_cible FROM public.profiles WHERE id = p_user_id;
  IF NOT FOUND THEN
    RETURN json_build_object('ok', false, 'message', 'Compte cible introuvable.');
  END IF;
  IF private_sah.est_super_admin_cible(v_cible.role, v_cible.email, v_cible.identifiant) THEN
    RETURN json_build_object('ok', false, 'message', 'Opération refusée pour ce compte.');
  END IF;
  IF v_mon_role <> 'super_admin' AND v_cible.ecole_id IS DISTINCT FROM v_mon_ecole THEN
    RETURN json_build_object('ok', false, 'message', 'Accès refusé hors de votre établissement.');
  END IF;

  SELECT * INTO v_rec FROM public.recuperation_cles WHERE user_id = p_user_id FOR UPDATE;
  IF FOUND AND (v_rec.rotations_count > 0 OR v_rec.derniere_utilisation_at IS NOT NULL) THEN
    RETURN json_build_object('ok', false, 'message', 'Cet utilisateur gère désormais sa propre clé personnelle.');
  END IF;

  IF NOT FOUND OR coalesce(v_rec.cle_chiffree, '') = '' THEN
    v_cle := private_sah.upsert_nouvelle_cle_utilisateur(p_user_id, v_cible.ecole_id, false);
  ELSE
    v_sym := private_sah.get_sym_secret();
    v_cle := pgp_sym_decrypt(v_rec.cle_chiffree::bytea, v_sym);
  END IF;

  RETURN json_build_object('ok', true, 'cle', v_cle);
END;
$$;
REVOKE ALL ON FUNCTION public.generer_cle_recuperation_compte_cree(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.generer_cle_recuperation_compte_cree(uuid) TO authenticated, service_role;

-- 9. RPC PUBLIQUE (MODE 1 - ÉTAPE 1) : Vérifier identifiant + clé personnelle
CREATE OR REPLACE FUNCTION public.verifier_cle_recuperation_utilisateur(
  p_ecole_id uuid,
  p_identifiant text,
  p_cle text
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private_sah, public, extensions
AS $$
DECLARE
  v_prof public.profiles;
  v_rec public.recuperation_cles;
  v_ecole_nom text;
  v_cle_norm text;
BEGIN
  v_cle_norm := private_sah.normaliser_secret_saisi(p_cle);
  IF v_cle_norm = '' OR length(v_cle_norm) < 12 THEN
    RETURN json_build_object('ok', false, 'message', 'Identifiant ou clé de récupération invalide.');
  END IF;

  IF lower(trim(coalesce(p_identifiant, ''))) IN ('honore', 'honoreagbodo@gmail.com') THEN
    RETURN json_build_object('ok', false, 'message', 'La réinitialisation en ligne n''est pas disponible pour ce compte.');
  END IF;

  v_prof := private_sah.trouver_compte_cible(p_ecole_id, p_identifiant);
  IF v_prof.id IS NULL THEN
    RETURN json_build_object('ok', false, 'message', 'Identifiant, établissement ou clé de récupération invalide.');
  END IF;

  SELECT * INTO v_rec FROM public.recuperation_cles WHERE user_id = v_prof.id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN json_build_object('ok', false, 'message', 'Aucune clé personnelle configurée pour ce compte. Effectuez une demande d''assistance SAH.');
  END IF;

  IF v_rec.bloque_jusqu_a IS NOT NULL AND v_rec.bloque_jusqu_a > now() THEN
    RETURN json_build_object(
      'ok', false,
      'message', 'Trop de tentatives incorrectes. Réessayez dans quelques minutes ou demandez l''assistance SAH.'
    );
  END IF;

  IF NOT private_sah.verifier_secret(p_cle, v_rec.cle_hash) THEN
    UPDATE public.recuperation_cles
    SET
      tentatives_echec = tentatives_echec + 1,
      bloque_jusqu_a = CASE WHEN tentatives_echec + 1 >= 5 THEN now() + interval '15 minutes' ELSE NULL END,
      updated_at = now()
    WHERE user_id = v_prof.id;

    RETURN json_build_object('ok', false, 'message', 'Identifiant, établissement ou clé de récupération invalide.');
  END IF;

  UPDATE public.recuperation_cles
  SET tentatives_echec = 0, bloque_jusqu_a = NULL, updated_at = now()
  WHERE user_id = v_prof.id;

  SELECT e.nom INTO v_ecole_nom FROM public.ecoles e WHERE e.id = v_prof.ecole_id;

  RETURN json_build_object(
    'ok', true,
    'nom_complet', coalesce(v_prof.nom_complet, v_prof.identifiant, ''),
    'identifiant', coalesce(v_prof.identifiant, v_prof.email, ''),
    'role', coalesce(v_prof.role, ''),
    'nom_ecole', coalesce(v_ecole_nom, 'Établissement scolaire')
  );
END;
$$;
REVOKE ALL ON FUNCTION public.verifier_cle_recuperation_utilisateur(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verifier_cle_recuperation_utilisateur(uuid, text, text) TO anon, authenticated, service_role;

-- 10. RPC PUBLIQUE (MODE 1 - ÉTAPE 2) : Définir nouveau mot de passe + invalider l'ancienne clé + générer une nouvelle clé
CREATE OR REPLACE FUNCTION public.reinitialiser_mdp_avec_cle_recuperation(
  p_ecole_id uuid,
  p_identifiant text,
  p_cle text,
  p_nouveau_mdp text,
  p_hash_mdp text
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private_sah, public, extensions
AS $$
DECLARE
  v_prof public.profiles;
  v_rec public.recuperation_cles;
  v_nouv_cle text;
BEGIN
  IF length(coalesce(p_nouveau_mdp, '')) < 6 THEN
    RETURN json_build_object('ok', false, 'message', 'Le nouveau mot de passe doit contenir au moins 6 caractères.');
  END IF;
  IF coalesce(p_hash_mdp, '') !~ '^(pbkdf2_sha256|sha256_v1)\$' THEN
    RETURN json_build_object('ok', false, 'message', 'Empreinte de mot de passe invalide.');
  END IF;
  IF lower(trim(coalesce(p_identifiant, ''))) IN ('honore', 'honoreagbodo@gmail.com') THEN
    RETURN json_build_object('ok', false, 'message', 'La réinitialisation en ligne n''est pas disponible pour ce compte.');
  END IF;

  v_prof := private_sah.trouver_compte_cible(p_ecole_id, p_identifiant);
  IF v_prof.id IS NULL THEN
    RETURN json_build_object('ok', false, 'message', 'Identifiant, établissement ou clé de récupération invalide.');
  END IF;

  SELECT * INTO v_rec FROM public.recuperation_cles WHERE user_id = v_prof.id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN json_build_object('ok', false, 'message', 'Aucune clé personnelle trouvée pour ce compte.');
  END IF;

  IF v_rec.bloque_jusqu_a IS NOT NULL AND v_rec.bloque_jusqu_a > now() THEN
    RETURN json_build_object('ok', false, 'message', 'Trop de tentatives incorrectes. Réessayez plus tard ou utilisez l''assistance SAH.');
  END IF;

  IF NOT private_sah.verifier_secret(p_cle, v_rec.cle_hash) THEN
    UPDATE public.recuperation_cles
    SET
      tentatives_echec = tentatives_echec + 1,
      bloque_jusqu_a = CASE WHEN tentatives_echec + 1 >= 5 THEN now() + interval '15 minutes' ELSE NULL END,
      updated_at = now()
    WHERE user_id = v_prof.id;

    RETURN json_build_object('ok', false, 'message', 'Clé de récupération invalide ou déjà utilisée.');
  END IF;

  -- Mise à jour atomique du mot de passe Supabase Auth + profil applicatif
  UPDATE auth.users
  SET
    encrypted_password = crypt(p_nouveau_mdp, gen_salt('bf')),
    email_confirmed_at = COALESCE(email_confirmed_at, now()),
    updated_at = now()
  WHERE id = v_prof.id;

  IF NOT FOUND THEN
    RETURN json_build_object('ok', false, 'message', 'Compte d''authentification introuvable.');
  END IF;

  UPDATE public.profiles
  SET mot_de_passe = p_hash_mdp
  WHERE id = v_prof.id;

  -- Invalidation immédiate de la clé utilisée et remplacement par une nouvelle clé unique
  v_nouv_cle := private_sah.upsert_nouvelle_cle_utilisateur(v_prof.id, v_prof.ecole_id, true);

  RETURN json_build_object(
    'ok', true,
    'nouvelle_cle', v_nouv_cle,
    'identifiant', coalesce(v_prof.identifiant, v_prof.email, ''),
    'nom_complet', coalesce(v_prof.nom_complet, '')
  );
END;
$$;
REVOKE ALL ON FUNCTION public.reinitialiser_mdp_avec_cle_recuperation(uuid, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reinitialiser_mdp_avec_cle_recuperation(uuid, text, text, text, text) TO anon, authenticated, service_role;

-- 11. RPC PUBLIQUE (MODE 2 - DEMANDE D'ASSISTANCE SAH)
CREATE OR REPLACE FUNCTION public.creer_demande_assistance_recuperation(
  p_ecole_id uuid,
  p_identifiant text,
  p_nom_declare text DEFAULT '',
  p_motif text DEFAULT ''
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private_sah, public
AS $$
DECLARE
  v_prof public.profiles;
  v_ecole_nom text := '';
  v_dem_existante public.demandes_recuperation_assistance;
  v_dem_id uuid;
BEGIN
  IF lower(trim(coalesce(p_identifiant, ''))) IN ('honore', 'honoreagbodo@gmail.com') THEN
    RETURN json_build_object('ok', false, 'message', 'La réinitialisation en ligne n''est pas disponible pour ce compte.');
  END IF;

  v_prof := private_sah.trouver_compte_cible(p_ecole_id, p_identifiant);
  IF v_prof.id IS NULL THEN
    RETURN json_build_object('ok', false, 'message', 'Aucun compte trouvé avec cet établissement et cet identifiant.');
  END IF;

  SELECT e.nom INTO v_ecole_nom FROM public.ecoles e WHERE e.id = v_prof.ecole_id;

  -- Clôturer d'éventuelles demandes autorisées expirées
  UPDATE public.demandes_recuperation_assistance
  SET statut = 'expiree', code_temporaire_hash = NULL, updated_at = now()
  WHERE user_id = v_prof.id
    AND statut = 'autorisee'
    AND code_expires_at IS NOT NULL
    AND code_expires_at < now();

  -- Si une demande en attente récente (< 10 min) existe déjà, la mettre à jour sans dupliquer
  SELECT * INTO v_dem_existante
  FROM public.demandes_recuperation_assistance
  WHERE user_id = v_prof.id
    AND statut = 'en_attente'
  ORDER BY created_at DESC
  LIMIT 1;

  IF FOUND THEN
    UPDATE public.demandes_recuperation_assistance
    SET
      nom_declare = left(trim(coalesce(NULLIF(p_nom_declare, ''), nom_declare)), 140),
      motif = left(trim(coalesce(NULLIF(p_motif, ''), motif)), 400),
      updated_at = now()
    WHERE id = v_dem_existante.id;

    RETURN json_build_object(
      'ok', true,
      'demande_id', v_dem_existante.id,
      'message', 'Votre demande d''assistance est déjà enregistrée et en attente de vérification par l''administrateur SAH.'
    );
  END IF;

  INSERT INTO public.demandes_recuperation_assistance (
    user_id, ecole_id, ecole_nom, identifiant, nom_complet, nom_declare,
    role, telephone, motif, statut
  )
  VALUES (
    v_prof.id,
    v_prof.ecole_id,
    coalesce(v_ecole_nom, ''),
    coalesce(v_prof.identifiant, v_prof.email, ''),
    coalesce(v_prof.nom_complet, ''),
    left(trim(coalesce(p_nom_declare, '')), 140),
    coalesce(v_prof.role, ''),
    coalesce(v_prof.telephone, ''),
    left(trim(coalesce(p_motif, '')), 400),
    'en_attente'
  )
  RETURNING id INTO v_dem_id;

  RETURN json_build_object(
    'ok', true,
    'demande_id', v_dem_id,
    'message', 'Demande d''assistance envoyée à l''administrateur SAH. Après vérification de votre identité, vous recevrez un code temporaire à usage unique.'
  );
END;
$$;
REVOKE ALL ON FUNCTION public.creer_demande_assistance_recuperation(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.creer_demande_assistance_recuperation(uuid, text, text, text) TO anon, authenticated, service_role;

-- 12. RPC ADMIN SAH (SUPER_ADMIN) : Lister les demandes d'assistance
CREATE OR REPLACE FUNCTION public.lister_demandes_assistance_recuperation()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private_sah, public
AS $$
DECLARE
  v_res json;
BEGIN
  IF lower(coalesce(public.mon_role(), '')) <> 'super_admin' THEN
    RAISE EXCEPTION 'Accès refusé : réservé à l''administrateur SAH.';
  END IF;

  UPDATE public.demandes_recuperation_assistance
  SET statut = 'expiree', code_temporaire_hash = NULL, updated_at = now()
  WHERE statut = 'autorisee'
    AND code_expires_at IS NOT NULL
    AND code_expires_at < now();

  SELECT COALESCE(
    json_agg(
      json_build_object(
        'id', d.id,
        'user_id', d.user_id,
        'ecole_id', d.ecole_id,
        'ecole_nom', d.ecole_nom,
        'identifiant', d.identifiant,
        'nom_complet', d.nom_complet,
        'nom_declare', d.nom_declare,
        'role', d.role,
        'telephone', d.telephone,
        'motif', d.motif,
        'statut', d.statut,
        'code_apercu', d.code_apercu,
        'code_expires_at', d.code_expires_at,
        'tentatives_code', d.tentatives_code,
        'autorise_at', d.autorise_at,
        'utilisee_at', d.utilisee_at,
        'raison_refus', d.raison_refus,
        'created_at', d.created_at
      )
      ORDER BY
        CASE d.statut
          WHEN 'en_attente' THEN 0
          WHEN 'autorisee' THEN 1
          ELSE 2
        END,
        d.created_at DESC
    ),
    '[]'::json
  ) INTO v_res
  FROM public.demandes_recuperation_assistance d;

  RETURN v_res;
END;
$$;
REVOKE ALL ON FUNCTION public.lister_demandes_assistance_recuperation() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lister_demandes_assistance_recuperation() TO authenticated, service_role;

-- 13. RPC ADMIN SAH (SUPER_ADMIN) : Autoriser une réinitialisation & générer un code temporaire à usage unique
CREATE OR REPLACE FUNCTION public.autoriser_demande_assistance_recuperation(
  p_demande_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private_sah, public, extensions
AS $$
DECLARE
  v_dem public.demandes_recuperation_assistance;
  v_code text;
  v_hash text;
  v_apercu text;
  v_exp timestamptz;
BEGIN
  IF lower(coalesce(public.mon_role(), '')) <> 'super_admin' THEN
    RAISE EXCEPTION 'Accès refusé : réservé à l''administrateur SAH.';
  END IF;

  SELECT * INTO v_dem
  FROM public.demandes_recuperation_assistance
  WHERE id = p_demande_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('ok', false, 'message', 'Demande d''assistance introuvable.');
  END IF;

  IF v_dem.statut IN ('utilisee', 'refusee') THEN
    RETURN json_build_object('ok', false, 'message', 'Cette demande a déjà été clôturée.');
  END IF;

  IF private_sah.est_super_admin_cible(v_dem.role, v_dem.identifiant, v_dem.identifiant) THEN
    RETURN json_build_object('ok', false, 'message', 'Opération refusée pour ce compte.');
  END IF;

  -- Code temporaire à usage unique (valable 24 heures, 8 caractères CSPRNG sans ambiguïté)
  v_code := private_sah.generer_code_aleatoire(2, 4, 'TMP');
  v_hash := private_sah.hacher_secret(v_code);
  v_apercu := 'TMP-••••-' || right(replace(v_code, '-', ''), 4);
  v_exp := now() + interval '24 hours';

  UPDATE public.demandes_recuperation_assistance
  SET
    statut = 'autorisee',
    code_temporaire_hash = v_hash,
    code_apercu = v_apercu,
    code_expires_at = v_exp,
    tentatives_code = 0,
    autorise_par = auth.uid(),
    autorise_at = now(),
    updated_at = now()
  WHERE id = p_demande_id;

  -- Invalider les éventuelles autres demandes autorisées encore ouvertes pour le même utilisateur
  UPDATE public.demandes_recuperation_assistance
  SET statut = 'expiree', code_temporaire_hash = NULL, updated_at = now()
  WHERE user_id = v_dem.user_id
    AND id <> p_demande_id
    AND statut IN ('en_attente', 'autorisee');

  RETURN json_build_object(
    'ok', true,
    'demande_id', p_demande_id,
    'code_temporaire', v_code,
    'code_apercu', v_apercu,
    'expires_at', v_exp,
    'identifiant', v_dem.identifiant,
    'nom_complet', v_dem.nom_complet,
    'ecole_nom', v_dem.ecole_nom
  );
END;
$$;
REVOKE ALL ON FUNCTION public.autoriser_demande_assistance_recuperation(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.autoriser_demande_assistance_recuperation(uuid) TO authenticated, service_role;

-- 14. RPC ADMIN SAH (SUPER_ADMIN) : Refuser une demande d'assistance
CREATE OR REPLACE FUNCTION public.refuser_demande_assistance_recuperation(
  p_demande_id uuid,
  p_raison text DEFAULT ''
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private_sah, public
AS $$
BEGIN
  IF lower(coalesce(public.mon_role(), '')) <> 'super_admin' THEN
    RAISE EXCEPTION 'Accès refusé : réservé à l''administrateur SAH.';
  END IF;

  UPDATE public.demandes_recuperation_assistance
  SET
    statut = 'refusee',
    code_temporaire_hash = NULL,
    raison_refus = left(trim(coalesce(p_raison, '')), 300),
    autorise_par = auth.uid(),
    updated_at = now()
  WHERE id = p_demande_id
    AND statut IN ('en_attente', 'autorisee');

  IF NOT FOUND THEN
    RETURN json_build_object('ok', false, 'message', 'Demande introuvable ou déjà clôturée.');
  END IF;

  RETURN json_build_object('ok', true);
END;
$$;
REVOKE ALL ON FUNCTION public.refuser_demande_assistance_recuperation(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.refuser_demande_assistance_recuperation(uuid, text) TO authenticated, service_role;

-- 15. RPC PUBLIQUE (MODE 2 - UTILISATION DU CODE TEMPORAIRE) : Nouveau mot de passe + invalidation du code + nouvelle clé personnelle
CREATE OR REPLACE FUNCTION public.reinitialiser_mdp_avec_code_assistance(
  p_ecole_id uuid,
  p_identifiant text,
  p_code_temporaire text,
  p_nouveau_mdp text,
  p_hash_mdp text
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = private_sah, public, extensions
AS $$
DECLARE
  v_prof public.profiles;
  v_dem public.demandes_recuperation_assistance;
  v_code_norm text;
  v_nouv_cle text;
BEGIN
  v_code_norm := private_sah.normaliser_secret_saisi(p_code_temporaire);
  IF v_code_norm = '' OR length(v_code_norm) < 6 THEN
    RETURN json_build_object('ok', false, 'message', 'Code temporaire invalide.');
  END IF;
  IF length(coalesce(p_nouveau_mdp, '')) < 6 THEN
    RETURN json_build_object('ok', false, 'message', 'Le nouveau mot de passe doit contenir au moins 6 caractères.');
  END IF;
  IF coalesce(p_hash_mdp, '') !~ '^(pbkdf2_sha256|sha256_v1)\$' THEN
    RETURN json_build_object('ok', false, 'message', 'Empreinte de mot de passe invalide.');
  END IF;
  IF lower(trim(coalesce(p_identifiant, ''))) IN ('honore', 'honoreagbodo@gmail.com') THEN
    RETURN json_build_object('ok', false, 'message', 'La réinitialisation en ligne n''est pas disponible pour ce compte.');
  END IF;

  v_prof := private_sah.trouver_compte_cible(p_ecole_id, p_identifiant);
  IF v_prof.id IS NULL THEN
    RETURN json_build_object('ok', false, 'message', 'Identifiant, établissement ou code temporaire invalide.');
  END IF;

  SELECT * INTO v_dem
  FROM public.demandes_recuperation_assistance
  WHERE user_id = v_prof.id
    AND statut = 'autorisee'
  ORDER BY autorise_at DESC NULLS LAST, created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('ok', false, 'message', 'Aucune autorisation active trouvée. Demandez à l''administrateur SAH d''autoriser votre demande.');
  END IF;

  IF v_dem.code_expires_at IS NOT NULL AND v_dem.code_expires_at < now() THEN
    UPDATE public.demandes_recuperation_assistance
    SET statut = 'expiree', code_temporaire_hash = NULL, updated_at = now()
    WHERE id = v_dem.id;
    RETURN json_build_object('ok', false, 'message', 'Ce code temporaire a expiré. Effectuez une nouvelle demande d''assistance.');
  END IF;

  IF v_dem.tentatives_code >= 5 THEN
    UPDATE public.demandes_recuperation_assistance
    SET statut = 'expiree', code_temporaire_hash = NULL, updated_at = now()
    WHERE id = v_dem.id;
    RETURN json_build_object('ok', false, 'message', 'Code bloqué après trop de tentatives erronées. Demandez un nouveau code.');
  END IF;

  IF NOT private_sah.verifier_secret(p_code_temporaire, v_dem.code_temporaire_hash) THEN
    UPDATE public.demandes_recuperation_assistance
    SET
      tentatives_code = tentatives_code + 1,
      statut = CASE WHEN tentatives_code + 1 >= 5 THEN 'expiree' ELSE statut END,
      code_temporaire_hash = CASE WHEN tentatives_code + 1 >= 5 THEN NULL ELSE code_temporaire_hash END,
      updated_at = now()
    WHERE id = v_dem.id;
    RETURN json_build_object('ok', false, 'message', 'Code temporaire incorrect ou expiré.');
  END IF;

  -- Mise à jour du mot de passe Auth + Profil
  UPDATE auth.users
  SET
    encrypted_password = crypt(p_nouveau_mdp, gen_salt('bf')),
    email_confirmed_at = COALESCE(email_confirmed_at, now()),
    updated_at = now()
  WHERE id = v_prof.id;

  IF NOT FOUND THEN
    RETURN json_build_object('ok', false, 'message', 'Compte d''authentification introuvable.');
  END IF;

  UPDATE public.profiles
  SET mot_de_passe = p_hash_mdp
  WHERE id = v_prof.id;

  -- Invalider immédiatement le code temporaire (usage unique strict)
  UPDATE public.demandes_recuperation_assistance
  SET
    statut = 'utilisee',
    code_temporaire_hash = NULL,
    utilisee_at = now(),
    updated_at = now()
  WHERE id = v_dem.id;

  -- Générer automatiquement une nouvelle clé personnelle pour l'utilisateur
  v_nouv_cle := private_sah.upsert_nouvelle_cle_utilisateur(v_prof.id, v_prof.ecole_id, true);

  RETURN json_build_object(
    'ok', true,
    'nouvelle_cle', v_nouv_cle,
    'identifiant', coalesce(v_prof.identifiant, v_prof.email, ''),
    'nom_complet', coalesce(v_prof.nom_complet, '')
  );
END;
$$;
REVOKE ALL ON FUNCTION public.reinitialiser_mdp_avec_code_assistance(uuid, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reinitialiser_mdp_avec_code_assistance(uuid, text, text, text, text) TO anon, authenticated, service_role;

-- 16. Rafraîchir immédiatement le cache de schéma PostgREST / Supabase API
NOTIFY pgrst, 'reload schema';
