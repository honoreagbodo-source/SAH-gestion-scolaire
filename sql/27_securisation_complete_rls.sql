-- ============================================================================
-- 27. SÉCURISATION COMPLÈTE RLS, ANTI-FRAUDE ABONNEMENTS & ISOLATION STRICTE
--     SAH GESTION SCOLAIRE (SUPABASE / POSTGRESQL)
-- Fichier : sql/27_securisation_complete_rls.sql
-- À exécuter dans Supabase SQL Editor (100 % ADDITIF, aucune perte de données)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─── 0. TABLE LÉGÈRE DE LIMITATION DE DÉBIT SERVEUR ─────────────────────────
CREATE TABLE IF NOT EXISTS public.security_rate_limits (
  bucket_key text PRIMARY KEY,
  attempts integer NOT NULL DEFAULT 0,
  window_started_at timestamptz NOT NULL DEFAULT now(),
  blocked_until timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.security_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.security_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.security_rate_limits TO service_role;

CREATE OR REPLACE FUNCTION public.sah_check_rate_limit(
  p_bucket text,
  p_max_attempts integer,
  p_window_seconds integer,
  p_block_seconds integer DEFAULT 900
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.security_rate_limits;
  v_now timestamptz := now();
BEGIN
  IF coalesce(trim(p_bucket), '') = '' THEN
    RETURN true;
  END IF;

  INSERT INTO public.security_rate_limits (bucket_key, attempts, window_started_at, updated_at)
  VALUES (p_bucket, 1, v_now, v_now)
  ON CONFLICT (bucket_key) DO NOTHING;

  SELECT * INTO v_row
  FROM public.security_rate_limits
  WHERE bucket_key = p_bucket
  FOR UPDATE;

  IF v_row.blocked_until IS NOT NULL AND v_row.blocked_until > v_now THEN
    RETURN false;
  END IF;

  IF v_row.window_started_at + make_interval(secs => GREATEST(10, p_window_seconds)) < v_now THEN
    UPDATE public.security_rate_limits
    SET attempts = 1,
        window_started_at = v_now,
        blocked_until = NULL,
        updated_at = v_now
    WHERE bucket_key = p_bucket;
    RETURN true;
  END IF;

  IF v_row.attempts >= p_max_attempts THEN
    UPDATE public.security_rate_limits
    SET attempts = attempts + 1,
        blocked_until = v_now + make_interval(secs => GREATEST(60, p_block_seconds)),
        updated_at = v_now
    WHERE bucket_key = p_bucket;
    RETURN false;
  END IF;

  UPDATE public.security_rate_limits
  SET attempts = attempts + 1,
      updated_at = v_now
  WHERE bucket_key = p_bucket;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.sah_check_rate_limit(text, integer, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sah_check_rate_limit(text, integer, integer, integer) TO service_role;

-- ─── 1. ANNUAIRE PUBLIC MINIMAL DES ÉCOLES (ZÉRO DONNÉE SENSIBLE) ───────────
-- Permet l'écran de connexion et d'inscription sans exposer téléphones, abonnements ni barèmes.
CREATE OR REPLACE FUNCTION public.lister_ecoles_annuaire_public()
RETURNS TABLE (
  id uuid,
  nom text,
  lieu text,
  type_etablissement text
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT
    e.id,
    e.nom,
    coalesce(e.lieu, '') AS lieu,
    coalesce(e.type_etablissement, 'auto') AS type_etablissement
  FROM public.ecoles e
  WHERE coalesce(e.archived_at, NULL) IS NULL
  ORDER BY e.nom ASC
  LIMIT 1000;
$$;

REVOKE ALL ON FUNCTION public.lister_ecoles_annuaire_public() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lister_ecoles_annuaire_public() TO anon, authenticated, service_role;

-- ─── 2. DURCIR LA LECTURE DE public.ecoles (PLUS DE USING (true) PUBLIC) ───
DO $$
BEGIN
  IF to_regclass('public.ecoles') IS NOT NULL THEN
    ALTER TABLE public.ecoles ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "ecoles_select_public" ON public.ecoles;
    DROP POLICY IF EXISTS "ecoles_select_strict" ON public.ecoles;
    DROP POLICY IF EXISTS "ecoles_insert_auth" ON public.ecoles;
    DROP POLICY IF EXISTS "ecoles_insert_strict" ON public.ecoles;

    -- Lecture complète uniquement pour le Super Admin ou l'établissement authentifié
    EXECUTE $p$
      CREATE POLICY "ecoles_select_strict" ON public.ecoles
        FOR SELECT
        TO authenticated
        USING (
          public.mon_role() = 'super_admin'
          OR id = public.mon_ecole()
        )
    $p$;

    -- Seul le Super Admin peut insérer directement dans ecoles (l'inscription passe par la RPC contrôlée)
    EXECUTE $p$
      CREATE POLICY "ecoles_insert_strict" ON public.ecoles
        FOR INSERT
        TO authenticated
        WITH CHECK (public.mon_role() = 'super_admin')
    $p$;
  END IF;
END $$;

-- ─── 3. VERROU ANTI-FRAUDE SUR LES COLONNES SENSIBLES DE public.ecoles ──────
-- Empêche tout directeur ou enseignant solo de modifier son abonnement, son quota
-- ou le type d'établissement depuis le navigateur ou l'API REST.
CREATE OR REPLACE FUNCTION public.proteger_champs_sensibles_ecole()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_jwt_role text;
  v_old_j jsonb;
  v_new_j jsonb;
  v_cle text;
  v_champs_verrouilles text[] := ARRAY[
    'plan_actuel',
    'statut_abonnement',
    'date_debut_abonnement',
    'date_fin_abonnement',
    'abonnement_actif',
    'quota_classes',
    'quota_eleves',
    'bulletins_inclus',
    'type_etablissement',
    'archived_at',
    'config_abonnement'
  ];
BEGIN
  v_jwt_role := coalesce(current_setting('request.jwt.claim.role', true), '');
  IF v_jwt_role = 'service_role' OR current_user IN ('postgres', 'supabase_admin') THEN
    RETURN NEW;
  END IF;

  v_role := public.mon_role();
  IF v_role = 'super_admin' THEN
    RETURN NEW;
  END IF;

  v_old_j := to_jsonb(OLD);
  v_new_j := to_jsonb(NEW);

  FOREACH v_cle IN ARRAY v_champs_verrouilles LOOP
    IF (v_old_j ? v_cle) AND (v_old_j -> v_cle) IS DISTINCT FROM (v_new_j -> v_cle) THEN
      RAISE EXCEPTION 'Modification interdite : seul le créateur (Super Admin) peut modifier "%".', v_cle;
    END IF;
  END LOOP;

  -- Protection contre le gonflement abusif des logos base64 / JSON (coûts & surcharge)
  IF (v_new_j ? 'logo_url') AND length(coalesce(v_new_j ->> 'logo_url', '')) > 1500000 THEN
    RAISE EXCEPTION 'Logo trop volumineux (limite maximale : 1 Mo).';
  END IF;
  IF (v_new_j ? 'bareme_config') AND length(coalesce(v_new_j ->> 'bareme_config', '')) > 500000 THEN
    RAISE EXCEPTION 'Configuration de barème trop volumineuse.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_champs_sensibles_ecole ON public.ecoles;
CREATE TRIGGER trg_proteger_champs_sensibles_ecole
  BEFORE UPDATE ON public.ecoles
  FOR EACH ROW EXECUTE PROCEDURE public.proteger_champs_sensibles_ecole();

-- ─── 4. PROTECTION RENFORCÉE SUR public.profiles & VUE SANS mot_de_passe ────
CREATE OR REPLACE VIEW public.profiles_public AS
SELECT
  id,
  email,
  identifiant,
  nom_complet,
  role,
  demande_role,
  titre,
  telephone,
  ecole_id,
  classe_id,
  matiere,
  created_at
FROM public.profiles;

REVOKE ALL ON public.profiles_public FROM PUBLIC, anon;
GRANT SELECT ON public.profiles_public TO authenticated, service_role;

-- Empêcher l'auto-élévation de rôle et protéger définitivement le compte créateur
CREATE OR REPLACE FUNCTION public.proteger_escalation_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
  v_old_email text;
  v_jwt_role text;
  v_caller_role text;
BEGIN
  v_email := lower(coalesce(NEW.email, ''));
  v_jwt_role := coalesce(current_setting('request.jwt.claim.role', true), '');
  v_caller_role := CASE WHEN auth.uid() IS NOT NULL THEN public.mon_role() ELSE 'anon' END;

  -- Seul honoreagbodo@gmail.com peut détenir super_admin
  IF NEW.role = 'super_admin' AND v_email <> 'honoreagbodo@gmail.com' THEN
    RAISE EXCEPTION 'Attribution non autorisée du rôle super_admin.';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    v_old_email := lower(coalesce(OLD.email, ''));
    -- Protection absolue du compte créateur contre modification par tout autre compte
    IF v_old_email = 'honoreagbodo@gmail.com'
       AND v_jwt_role <> 'service_role'
       AND current_user NOT IN ('postgres', 'supabase_admin')
       AND v_caller_role <> 'super_admin' THEN
      RAISE EXCEPTION 'Compte créateur protégé : modification refusée.';
    END IF;

    -- Interdire tout changement de rôle / ecole_id par soi-même (hors super_admin / service_role)
    IF v_jwt_role <> 'service_role'
       AND current_user NOT IN ('postgres', 'supabase_admin')
       AND v_caller_role NOT IN ('super_admin', 'directeur') THEN
      IF NEW.role IS DISTINCT FROM OLD.role OR NEW.ecole_id IS DISTINCT FROM OLD.ecole_id THEN
        RAISE EXCEPTION 'Changement de rôle ou d''établissement non autorisé.';
      END IF;
    END IF;

    -- Un directeur ne peut jamais toucher un autre établissement ni créer un super_admin
    IF v_caller_role = 'directeur' THEN
      IF NEW.ecole_id IS DISTINCT FROM OLD.ecole_id THEN
        RAISE EXCEPTION 'Un directeur ne peut pas déplacer un compte vers un autre établissement.';
      END IF;
      IF NEW.role = 'super_admin' THEN
        RAISE EXCEPTION 'Attribution non autorisée du rôle super_admin.';
      END IF;
    END IF;
  END IF;

  -- Interdire les directeurs multiples concurrents sur une même école
  IF NEW.role = 'directeur' AND NEW.ecole_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.ecole_id = NEW.ecole_id
        AND p.role = 'directeur'
        AND p.id <> NEW.id
    ) THEN
      RAISE EXCEPTION 'Cet établissement possède déjà un directeur enregistré.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Bloquer l'auto-inscription directe dans un rôle opérationnel d'un établissement existant
DO $$
BEGIN
  IF to_regclass('public.profiles') IS NOT NULL THEN
    DROP POLICY IF EXISTS "profiles_insert_strict" ON public.profiles;
    EXECUTE $p$
      CREATE POLICY "profiles_insert_strict" ON public.profiles
        FOR INSERT
        TO authenticated
        WITH CHECK (
          public.mon_role() = 'super_admin'
          OR (
            public.mon_role() = 'directeur'
            AND ecole_id = public.mon_ecole()
            AND COALESCE(role, 'en_attente') IN ('enseignant', 'secretaire', 'comptable', 'parent', 'en_attente')
          )
          OR (
            auth.uid() = id
            AND COALESCE(role, 'en_attente') = 'en_attente'
          )
        )
    $p$;
  END IF;
END $$;

-- ─── 5. CORRIGER RLS DE public.pedagogie_snapshots (profils -> profiles) ────
DO $$
BEGIN
  IF to_regclass('public.pedagogie_snapshots') IS NOT NULL THEN
    ALTER TABLE public.pedagogie_snapshots ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "pedagogie_snapshots_select_same_school" ON public.pedagogie_snapshots;
    DROP POLICY IF EXISTS "pedagogie_snapshots_write_direction" ON public.pedagogie_snapshots;

    EXECUTE $p$
      CREATE POLICY "pedagogie_snapshots_select_same_school"
        ON public.pedagogie_snapshots
        FOR SELECT
        TO authenticated
        USING (
          public.mon_role() = 'super_admin'
          OR ecole_id = public.mon_ecole()
        )
    $p$;

    EXECUTE $p$
      CREATE POLICY "pedagogie_snapshots_write_direction"
        ON public.pedagogie_snapshots
        FOR INSERT
        TO authenticated
        WITH CHECK (
          public.mon_role() = 'super_admin'
          OR (public.mon_role() IN ('directeur', 'secretaire') AND ecole_id = public.mon_ecole())
        )
    $p$;

    EXECUTE $p$
      CREATE POLICY "pedagogie_snapshots_update_direction"
        ON public.pedagogie_snapshots
        FOR UPDATE
        TO authenticated
        USING (
          public.mon_role() = 'super_admin'
          OR (public.mon_role() IN ('directeur', 'secretaire') AND ecole_id = public.mon_ecole())
        )
        WITH CHECK (
          public.mon_role() = 'super_admin'
          OR (public.mon_role() IN ('directeur', 'secretaire') AND ecole_id = public.mon_ecole())
        )
    $p$;
  END IF;
END $$;

-- ─── 6. HISTORIQUE DE SAISIE STRICTEMENT EN AJOUT SEUL (INSERT ONLY) ───────
DO $$
BEGIN
  IF to_regclass('public.historique_saisies') IS NOT NULL THEN
    ALTER TABLE public.historique_saisies ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "historique_saisies_write_ecole" ON public.historique_saisies;
    DROP POLICY IF EXISTS "historique_saisies_insert_ecole" ON public.historique_saisies;
    DROP POLICY IF EXISTS "historique_saisies_no_update" ON public.historique_saisies;
    DROP POLICY IF EXISTS "historique_saisies_no_delete" ON public.historique_saisies;

    EXECUTE $p$
      CREATE POLICY "historique_saisies_insert_ecole"
        ON public.historique_saisies
        FOR INSERT
        TO authenticated
        WITH CHECK (
          public.mon_role() = 'super_admin'
          OR (ecole_id = public.mon_ecole() AND public.mon_role() IN ('directeur', 'secretaire', 'enseignant'))
        )
    $p$;

    EXECUTE $p$
      CREATE POLICY "historique_saisies_no_update"
        ON public.historique_saisies
        FOR UPDATE
        USING (false)
    $p$;

    EXECUTE $p$
      CREATE POLICY "historique_saisies_no_delete"
        ON public.historique_saisies
        FOR DELETE
        USING (false)
    $p$;
  END IF;
END $$;

-- ─── 7. DURCIR LES RPC creer_nouvelle_ecole & creer_nouvelle_classe ──────────
CREATE OR REPLACE FUNCTION public.creer_nouvelle_ecole(
  p_nom text,
  p_lieu text DEFAULT '',
  p_telephone text DEFAULT '',
  p_iepp text DEFAULT '',
  p_devise text DEFAULT 'F CFA',
  p_dre text DEFAULT ''
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ecole public.ecoles;
  v_nom_norm text;
  v_lieu_norm text;
  v_bucket text;
BEGIN
  v_nom_norm := left(trim(regexp_replace(upper(coalesce(p_nom, '')), '\s+', ' ', 'g')), 140);
  v_lieu_norm := left(trim(coalesce(p_lieu, '')), 140);

  IF length(v_nom_norm) < 3 THEN
    RAISE EXCEPTION 'Le nom de l''établissement doit contenir au moins 3 caractères.';
  END IF;

  -- Limitation de débit pour éviter le spam / création massive par des bots
  IF auth.uid() IS NULL THEN
    v_bucket := 'anon_create_school';
    IF NOT public.sah_check_rate_limit(v_bucket, 8, 900, 1800) THEN
      RAISE EXCEPTION 'Trop de créations d''établissements en peu de temps. Réessayez plus tard.';
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.ecoles
    WHERE archived_at IS NULL
      AND lower(trim(regexp_replace(nom, '\s+', ' ', 'g'))) = lower(v_nom_norm)
      AND lower(trim(coalesce(lieu, ''))) = lower(v_lieu_norm)
  ) THEN
    RAISE EXCEPTION 'Un établissement nommé "%" (%) existe déjà.', v_nom_norm, coalesce(nullif(v_lieu_norm, ''), 'même localité');
  END IF;

  INSERT INTO public.ecoles (nom, lieu, telephone, iepp, devise, dre)
  VALUES (
    v_nom_norm,
    v_lieu_norm,
    left(coalesce(p_telephone, ''), 60),
    left(coalesce(p_iepp, ''), 120),
    left(coalesce(nullif(trim(p_devise), ''), 'F CFA'), 20),
    left(coalesce(p_dre, ''), 120)
  )
  RETURNING * INTO v_ecole;

  RETURN row_to_json(v_ecole);
END;
$$;

REVOKE ALL ON FUNCTION public.creer_nouvelle_ecole(text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.creer_nouvelle_ecole(text, text, text, text, text, text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.creer_nouvelle_classe(
  p_ecole_id uuid,
  p_niveau_base text,
  p_suffixe text DEFAULT '',
  p_annee_scolaire text DEFAULT '2026-2027'
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nom text;
  v_annee text;
  v_classe public.classes;
  v_ecole public.ecoles;
  v_mon_role text;
  v_mon_ecole uuid;
BEGIN
  IF p_ecole_id IS NULL THEN
    RAISE EXCEPTION 'Établissement requis.';
  END IF;

  SELECT * INTO v_ecole FROM public.ecoles WHERE id = p_ecole_id;
  IF v_ecole.id IS NULL THEN
    RAISE EXCEPTION 'Établissement introuvable.';
  END IF;

  IF auth.uid() IS NOT NULL THEN
    v_mon_role := public.mon_role();
    v_mon_ecole := public.mon_ecole();
    IF v_mon_role <> 'super_admin' THEN
      IF v_mon_ecole IS DISTINCT FROM p_ecole_id THEN
        RAISE EXCEPTION 'Accès refusé : vous ne pouvez créer des classes que dans votre établissement.';
      END IF;
      IF v_mon_role NOT IN ('directeur', 'secretaire') THEN
        IF NOT (
          v_mon_role = 'enseignant'
          AND NOT EXISTS (
            SELECT 1 FROM public.profiles d
            WHERE d.ecole_id = p_ecole_id AND d.role = 'directeur'
          )
        ) THEN
          RAISE EXCEPTION 'Seule la direction peut créer de nouvelles classes.';
        END IF;
      END IF;
    END IF;
  ELSE
    -- Exception strictement limitée à l'inscription solo initiale (< 5 min, 0 classe, 0 compte)
    IF v_ecole.created_at < now() - interval '5 minutes'
       OR EXISTS (SELECT 1 FROM public.classes c WHERE c.ecole_id = p_ecole_id)
       OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.ecole_id = p_ecole_id) THEN
      RAISE EXCEPTION 'Authentification requise pour créer une classe dans cet établissement.';
    END IF;
    IF NOT public.sah_check_rate_limit('anon_create_class:' || p_ecole_id::text, 2, 600, 1800) THEN
      RAISE EXCEPTION 'Limite atteinte pour la création initiale de classe.';
    END IF;
  END IF;

  IF p_suffixe IS NOT NULL AND trim(p_suffixe) <> '' THEN
    v_nom := left(trim(p_niveau_base) || ' ' || trim(p_suffixe), 120);
  ELSE
    v_nom := left(trim(p_niveau_base), 120);
  END IF;
  IF coalesce(v_nom, '') = '' THEN
    RAISE EXCEPTION 'Le nom de la classe est requis.';
  END IF;
  v_annee := left(coalesce(nullif(trim(p_annee_scolaire), ''), '2026-2027'), 20);

  IF EXISTS (
    SELECT 1 FROM public.classes
    WHERE ecole_id = p_ecole_id
      AND lower(trim(regexp_replace(nom, '\s+', ' ', 'g'))) = lower(trim(regexp_replace(v_nom, '\s+', ' ', 'g')))
      AND lower(trim(coalesce(annee_scolaire, '2026-2027'))) = lower(v_annee)
  ) THEN
    RAISE EXCEPTION 'La classe "%" existe déjà dans cet établissement pour l''année %.', v_nom, v_annee;
  END IF;

  INSERT INTO public.classes (ecole_id, nom, niveau_base, annee_scolaire)
  VALUES (p_ecole_id, v_nom, left(trim(p_niveau_base), 80), v_annee)
  RETURNING * INTO v_classe;

  RETURN row_to_json(v_classe);
END;
$$;

REVOKE ALL ON FUNCTION public.creer_nouvelle_classe(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.creer_nouvelle_classe(uuid, text, text, text) TO anon, authenticated, service_role;

-- ─── 8. MINIMISER ET LIMITER rechercher_profil_connexion (ANTI-ÉNUMÉRATION) ──
CREATE OR REPLACE FUNCTION public.rechercher_profil_connexion(p_email text)
RETURNS TABLE (
  id uuid,
  identifiant text,
  email text,
  ecole_id uuid,
  role text,
  nom_complet text,
  a_mot_de_passe boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_key text := lower(trim(coalesce(p_email, '')));
BEGIN
  IF v_key = '' OR v_key ~ '\s' OR length(v_key) > 160 THEN
    RETURN;
  END IF;

  -- Limitation douce contre le balayage massif d'identifiants
  IF NOT public.sah_check_rate_limit('lookup_login:' || left(v_key, 40), 25, 300, 600) THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.identifiant,
    p.email,
    CASE
      WHEN lower(coalesce(p.email, '')) = 'honoreagbodo@gmail.com' THEN NULL::uuid
      ELSE p.ecole_id
    END AS ecole_id,
    p.role,
    left(coalesce(p.nom_complet, ''), 80) AS nom_complet,
    CASE
      WHEN lower(coalesce(p.email, '')) = 'honoreagbodo@gmail.com'
        THEN (COALESCE(p.mot_de_passe, '') LIKE 'pbkdf2_sha256$%' OR COALESCE(p.mot_de_passe, '') LIKE 'sha256_v1$%')
      ELSE (COALESCE(trim(p.mot_de_passe), '') <> '')
    END AS a_mot_de_passe
  FROM public.profiles p
  WHERE (
    (v_key LIKE '%@%' AND lower(coalesce(p.email, '')) = v_key)
    OR (v_key NOT LIKE '%@%' AND lower(coalesce(p.identifiant, '')) = v_key)
  )
  LIMIT 1;
END;
$$;

REVOKE ALL ON FUNCTION public.rechercher_profil_connexion(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rechercher_profil_connexion(text) TO anon, authenticated, service_role;

-- ─── 9. PROTÉGER LES NOTES LORSQU'UNE COMPOSITION EST BOUCLÉE ───────────────
CREATE OR REPLACE FUNCTION public.proteger_notes_bouclees()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_ecole_id uuid;
  v_classe_id uuid;
  v_periode text;
  v_jwt_role text;
  v_est_bouclee boolean := false;
BEGIN
  v_jwt_role := coalesce(current_setting('request.jwt.claim.role', true), '');
  IF v_jwt_role = 'service_role' OR current_user IN ('postgres', 'supabase_admin') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  v_role := public.mon_role();
  IF v_role IN ('super_admin', 'directeur') THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'DELETE' THEN
    v_ecole_id := OLD.ecole_id;
    v_classe_id := OLD.classe_id;
    v_periode := OLD.periode;
  ELSE
    v_ecole_id := NEW.ecole_id;
    v_classe_id := NEW.classe_id;
    v_periode := NEW.periode;
  END IF;

  -- Vérifier l'état de bouclage le plus récent dans public.notifications (source multi-appareils)
  IF to_regclass('public.notifications') IS NOT NULL THEN
    SELECT coalesce((n.message::jsonb ->> 'verrouille')::boolean, false)
    INTO v_est_bouclee
    FROM public.notifications n
    WHERE n.ecole_id = v_ecole_id
      AND n.type = 'bouclage_composition'
      AND (
        (n.message::jsonb ->> 'classe_id' = v_classe_id::text OR coalesce(n.message::jsonb ->> 'classe_id', '') = '')
        AND lower(trim(coalesce(n.message::jsonb ->> 'periode', ''))) = lower(trim(coalesce(v_periode, '')))
      )
    ORDER BY n.created_at DESC
    LIMIT 1;
  END IF;

  IF coalesce(v_est_bouclee, false) THEN
    RAISE EXCEPTION 'Modification refusée : cette composition (%) est bouclée par la direction.', v_periode;
  END IF;

  RETURN COALESCE(NEW, OLD);
EXCEPTION
  WHEN invalid_text_representation THEN
    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_notes_bouclees ON public.notes;
CREATE TRIGGER trg_proteger_notes_bouclees
  BEFORE INSERT OR UPDATE OR DELETE ON public.notes
  FOR EACH ROW EXECUTE PROCEDURE public.proteger_notes_bouclees();

-- ─── 10. INTERDIRE LA SUPPRESSION DES JOURNAUX D'AUDIT DANS notifications ───
DROP POLICY IF EXISTS "notifs_delete_ecole" ON public.notifications;
CREATE POLICY "notifs_delete_ecole" ON public.notifications
  FOR DELETE
  TO authenticated
  USING (
    public.mon_role() = 'super_admin'
    OR (
      ecole_id = public.mon_ecole()
      AND public.mon_role() = 'directeur'
      AND coalesce(type, '') NOT IN ('audit_activite', 'bouclage_composition', 'alerte_securite')
    )
  );

DROP POLICY IF EXISTS "notifs_update_ecole" ON public.notifications;
CREATE POLICY "notifs_update_ecole" ON public.notifications
  FOR UPDATE
  TO authenticated
  USING (
    public.mon_role() = 'super_admin'
    OR (
      ecole_id = public.mon_ecole()
      AND public.mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent')
      AND coalesce(type, '') NOT IN ('audit_activite', 'alerte_securite')
    )
  )
  WITH CHECK (
    public.mon_role() = 'super_admin'
    OR (
      ecole_id = public.mon_ecole()
      AND public.mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent')
      AND coalesce(type, '') NOT IN ('audit_activite', 'alerte_securite')
    )
  );

NOTIFY pgrst, 'reload schema';
