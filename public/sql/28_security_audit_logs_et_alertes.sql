-- ============================================================================
-- 28. SAH SECURITY CENTER — JOURNALISATION IMMUABLE EN TEMPS RÉEL,
--     ANTI-FORCE BRUTE, ALERTES AUTOMATIQUES & SAUVEGARDES
-- Fichier : sql/28_security_audit_logs_et_alertes.sql
-- À exécuter dans Supabase SQL Editor APRÈS sql/27_securisation_complete_rls.sql
-- 100 % ADDITIF — Aucune donnée existante supprimée
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─── 1. NETTOYAGE AUTOMATIQUE DES CHAMPS SENSIBLES (JAMAIS DE MOT DE PASSE) ─
CREATE OR REPLACE FUNCTION public.sah_nettoyer_json_sensible(p_data jsonb)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_res jsonb;
  v_cles_interdites text[] := ARRAY[
    'mot_de_passe', 'password', 'password_hash', 'cle', 'cle_hash',
    'cle_recuperation', 'code_temporaire', 'code_temporaire_hash',
    'token', 'access_token', 'refresh_token', 'secret', 'api_key',
    'service_role', 'authorization', 'logo_url'
  ];
  v_k text;
BEGIN
  IF p_data IS NULL THEN
    RETURN NULL;
  END IF;
  v_res := p_data;
  FOREACH v_k IN ARRAY v_cles_interdites LOOP
    IF v_res ? v_k THEN
      v_res := jsonb_set(v_res, ARRAY[v_k], '"[MASQUÉ]"'::jsonb, false);
    END IF;
  END LOOP;
  RETURN v_res;
END;
$$;

-- ─── 2. TABLE DES JOURNAUX D'AUDIT IMMUABLES (APPEND-ONLY) ──────────────────
CREATE TABLE IF NOT EXISTS public.security_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid,
  user_email text DEFAULT '',
  user_role text DEFAULT '',
  ecole_id uuid,
  table_name text NOT NULL,
  record_id text DEFAULT '',
  operation text NOT NULL, -- 'INSERT' | 'UPDATE' | 'DELETE' | 'LOGIN_OK' | 'LOGIN_FAIL' | 'LOGOUT' | 'ALERT' | 'BACKUP' | 'RESTORE' | 'ACCESS_DENIED' | 'CUSTOM'
  severity text NOT NULL DEFAULT 'info', -- 'info' | 'warning' | 'critical'
  old_value jsonb,
  new_value jsonb,
  details text DEFAULT '',
  ip_address text DEFAULT '',
  device_info text DEFAULT '',
  status text NOT NULL DEFAULT 'success' -- 'success' | 'blocked' | 'failed'
);

CREATE INDEX IF NOT EXISTS idx_sec_audit_created_at ON public.security_audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sec_audit_ecole_date ON public.security_audit_logs (ecole_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sec_audit_user_date ON public.security_audit_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sec_audit_op_sev ON public.security_audit_logs (operation, severity, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sec_audit_table ON public.security_audit_logs (table_name, created_at DESC);

ALTER TABLE public.security_audit_logs ENABLE ROW LEVEL SECURITY;

-- Lecture STRICTEMENT réservée au compte créateur (super_admin)
DROP POLICY IF EXISTS "sec_audit_select_super_admin" ON public.security_audit_logs;
CREATE POLICY "sec_audit_select_super_admin"
  ON public.security_audit_logs
  FOR SELECT
  TO authenticated
  USING (
    public.mon_role() = 'super_admin'
    OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'honoreagbodo@gmail.com'
  );

-- Personne ne peut modifier ni supprimer une ligne du journal d'audit (pas même via API)
DROP POLICY IF EXISTS "sec_audit_no_update" ON public.security_audit_logs;
CREATE POLICY "sec_audit_no_update" ON public.security_audit_logs FOR UPDATE USING (false);

DROP POLICY IF EXISTS "sec_audit_no_delete" ON public.security_audit_logs;
CREATE POLICY "sec_audit_no_delete" ON public.security_audit_logs FOR DELETE USING (false);

-- Trigger d'immuabilité stricte au niveau PostgreSQL (bloque UPDATE / DELETE même en SQL direct)
CREATE OR REPLACE FUNCTION public.sah_bloquer_mutation_audit()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Les journaux de sécurité SAH Security Center sont strictement immuables (aucune modification ni suppression autorisée).';
END;
$$;

DROP TRIGGER IF EXISTS trg_sec_audit_immutable ON public.security_audit_logs;
CREATE TRIGGER trg_sec_audit_immutable
  BEFORE UPDATE OR DELETE ON public.security_audit_logs
  FOR EACH ROW EXECUTE PROCEDURE public.sah_bloquer_mutation_audit();

-- ─── 3. TABLE DES ALERTES DE SÉCURITÉ ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.security_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  alert_type text NOT NULL, -- 'brute_force' | 'creator_login' | 'mass_delete' | 'role_change' | 'subscription_change' | 'grade_tamper' | 'unauthorized_access' | 'school_burst' | 'backup_status'
  severity text NOT NULL DEFAULT 'warning', -- 'info' | 'warning' | 'critical'
  title text NOT NULL,
  description text DEFAULT '',
  user_id uuid,
  user_email text DEFAULT '',
  ecole_id uuid,
  ip_address text DEFAULT '',
  metadata jsonb DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'open', -- 'open' | 'acknowledged' | 'resolved'
  resolved_at timestamptz,
  resolved_by uuid,
  resolution_note text DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_sec_alerts_status_date ON public.security_alerts (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sec_alerts_sev_date ON public.security_alerts (severity, created_at DESC);

ALTER TABLE public.security_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sec_alerts_select_super_admin" ON public.security_alerts;
CREATE POLICY "sec_alerts_select_super_admin" ON public.security_alerts
  FOR SELECT TO authenticated
  USING (
    public.mon_role() = 'super_admin'
    OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'honoreagbodo@gmail.com'
  );

DROP POLICY IF EXISTS "sec_alerts_update_super_admin" ON public.security_alerts;
CREATE POLICY "sec_alerts_update_super_admin" ON public.security_alerts
  FOR UPDATE TO authenticated
  USING (public.mon_role() = 'super_admin')
  WITH CHECK (public.mon_role() = 'super_admin');

DROP POLICY IF EXISTS "sec_alerts_no_delete" ON public.security_alerts;
CREATE POLICY "sec_alerts_no_delete" ON public.security_alerts FOR DELETE USING (false);

-- ─── 4. TABLE DES TENTATIVES DE CONNEXION (SUCCÈS & ÉCHECS) ──────────────────
CREATE TABLE IF NOT EXISTS public.security_login_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  identifier_masked text NOT NULL DEFAULT '',
  ecole_id uuid,
  user_id uuid,
  success boolean NOT NULL DEFAULT false,
  reason text DEFAULT '',
  ip_address text DEFAULT '',
  device_info text DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_sec_login_attempts_date ON public.security_login_attempts (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sec_login_attempts_ident ON public.security_login_attempts (identifier_masked, created_at DESC);

ALTER TABLE public.security_login_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sec_login_select_super_admin" ON public.security_login_attempts;
CREATE POLICY "sec_login_select_super_admin" ON public.security_login_attempts
  FOR SELECT TO authenticated
  USING (
    public.mon_role() = 'super_admin'
    OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'honoreagbodo@gmail.com'
  );

DROP POLICY IF EXISTS "sec_login_no_update" ON public.security_login_attempts;
CREATE POLICY "sec_login_no_update" ON public.security_login_attempts FOR UPDATE USING (false);

DROP POLICY IF EXISTS "sec_login_no_delete" ON public.security_login_attempts;
CREATE POLICY "sec_login_no_delete" ON public.security_login_attempts FOR DELETE USING (false);

-- ─── 5. MÉTADONNÉES DES SAUVEGARDES ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.security_backups_meta (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  backup_type text NOT NULL DEFAULT 'manual_json', -- 'manual_json' | 'scheduled_github' | 'supabase_pitr'
  storage_target text DEFAULT 'Telechargement local',
  size_bytes bigint DEFAULT 0,
  row_counts jsonb DEFAULT '{}'::jsonb,
  checksum_sha256 text DEFAULT '',
  status text NOT NULL DEFAULT 'completed', -- 'completed' | 'failed' | 'verified'
  created_by uuid,
  notes text DEFAULT ''
);

ALTER TABLE public.security_backups_meta ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sec_backups_super_admin_all" ON public.security_backups_meta;
CREATE POLICY "sec_backups_super_admin_all" ON public.security_backups_meta
  FOR ALL TO authenticated
  USING (public.mon_role() = 'super_admin')
  WITH CHECK (public.mon_role() = 'super_admin');

-- ─── 6. FONCTION TRIGGER AUTOMATIQUE DE JOURNALISATION + ALERTES ────────────
CREATE OR REPLACE FUNCTION public.sah_trigger_audit_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid;
  v_user_email text := '';
  v_user_role text := '';
  v_ecole_id uuid;
  v_record_id text := '';
  v_old_j jsonb := NULL;
  v_new_j jsonb := NULL;
  v_sev text := 'info';
  v_details text := '';
  v_nb_deletes integer := 0;
  v_nb_notes_upd integer := 0;
  v_headers jsonb;
  v_ip text := '';
BEGIN
  v_user_id := auth.uid();
  v_user_email := lower(coalesce(auth.jwt() ->> 'email', ''));
  BEGIN
    v_user_role := CASE WHEN v_user_id IS NOT NULL THEN public.mon_role() ELSE 'system_or_anon' END;
  EXCEPTION WHEN OTHERS THEN
    v_user_role := 'system';
  END;

  BEGIN
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
    v_ip := coalesce(v_headers ->> 'x-forwarded-for', v_headers ->> 'x-real-ip', '');
  EXCEPTION WHEN OTHERS THEN
    v_ip := '';
  END;

  IF TG_OP = 'DELETE' THEN
    v_old_j := public.sah_nettoyer_json_sensible(to_jsonb(OLD));
    v_record_id := coalesce(v_old_j ->> 'id', '');
    BEGIN
      v_ecole_id := CASE WHEN TG_TABLE_NAME = 'ecoles' THEN (v_old_j ->> 'id')::uuid ELSE nullif(v_old_j ->> 'ecole_id', '')::uuid END;
    EXCEPTION WHEN OTHERS THEN v_ecole_id := NULL; END;
    v_sev := 'warning';
    v_details := 'Suppression sur ' || TG_TABLE_NAME;
  ELSIF TG_OP = 'UPDATE' THEN
    v_old_j := public.sah_nettoyer_json_sensible(to_jsonb(OLD));
    v_new_j := public.sah_nettoyer_json_sensible(to_jsonb(NEW));
    v_record_id := coalesce(v_new_j ->> 'id', '');
    BEGIN
      v_ecole_id := CASE WHEN TG_TABLE_NAME = 'ecoles' THEN (v_new_j ->> 'id')::uuid ELSE nullif(v_new_j ->> 'ecole_id', '')::uuid END;
    EXCEPTION WHEN OTHERS THEN v_ecole_id := NULL; END;
    v_details := 'Modification sur ' || TG_TABLE_NAME;
  ELSE
    v_new_j := public.sah_nettoyer_json_sensible(to_jsonb(NEW));
    v_record_id := coalesce(v_new_j ->> 'id', '');
    BEGIN
      v_ecole_id := CASE WHEN TG_TABLE_NAME = 'ecoles' THEN (v_new_j ->> 'id')::uuid ELSE nullif(v_new_j ->> 'ecole_id', '')::uuid END;
    EXCEPTION WHEN OTHERS THEN v_ecole_id := NULL; END;
    v_details := 'Création sur ' || TG_TABLE_NAME;
  END IF;

  -- Escalade de gravité sur événements critiques
  IF TG_TABLE_NAME = 'profiles' AND TG_OP = 'UPDATE' THEN
    IF (v_old_j ->> 'role') IS DISTINCT FROM (v_new_j ->> 'role') THEN
      v_sev := 'critical';
      v_details := format('Changement de rôle : %s → %s', coalesce(v_old_j ->> 'role', '?'), coalesce(v_new_j ->> 'role', '?'));
      INSERT INTO public.security_alerts (alert_type, severity, title, description, user_id, user_email, ecole_id, ip_address, metadata)
      VALUES (
        'role_change', 'critical',
        'Changement de rôle détecté',
        v_details || ' pour ' || coalesce(v_new_j ->> 'nom_complet', v_new_j ->> 'email', v_record_id),
        v_user_id, v_user_email, v_ecole_id, v_ip,
        jsonb_build_object('target_user_id', v_record_id, 'old_role', v_old_j ->> 'role', 'new_role', v_new_j ->> 'role')
      );
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'ecoles' AND TG_OP = 'UPDATE' THEN
    IF (v_old_j ->> 'plan_actuel') IS DISTINCT FROM (v_new_j ->> 'plan_actuel')
       OR (v_old_j ->> 'statut_abonnement') IS DISTINCT FROM (v_new_j ->> 'statut_abonnement') THEN
      v_sev := 'critical';
      v_details := format('Abonnement modifié : %s/%s → %s/%s',
        coalesce(v_old_j ->> 'plan_actuel', '?'), coalesce(v_old_j ->> 'statut_abonnement', '?'),
        coalesce(v_new_j ->> 'plan_actuel', '?'), coalesce(v_new_j ->> 'statut_abonnement', '?'));
      INSERT INTO public.security_alerts (alert_type, severity, title, description, user_id, user_email, ecole_id, ip_address, metadata)
      VALUES ('subscription_change', 'critical', 'Modification d''abonnement', v_details, v_user_id, v_user_email, v_ecole_id, v_ip,
        jsonb_build_object('old_plan', v_old_j ->> 'plan_actuel', 'new_plan', v_new_j ->> 'plan_actuel'));
    END IF;
  END IF;

  INSERT INTO public.security_audit_logs (
    user_id, user_email, user_role, ecole_id, table_name, record_id,
    operation, severity, old_value, new_value, details, ip_address, status
  ) VALUES (
    v_user_id, v_user_email, v_user_role, v_ecole_id, TG_TABLE_NAME, v_record_id,
    TG_OP, v_sev, v_old_j, v_new_j, v_details, left(v_ip, 80), 'success'
  );

  -- Détection automatique de suppression massive (>= 5 suppressions en 60s)
  IF TG_OP = 'DELETE' AND TG_TABLE_NAME IN ('eleves', 'notes', 'classes', 'profiles', 'paiements_abonnements') THEN
    SELECT count(*) INTO v_nb_deletes
    FROM public.security_audit_logs
    WHERE operation = 'DELETE'
      AND table_name = TG_TABLE_NAME
      AND created_at >= now() - interval '60 seconds'
      AND (user_id IS NOT DISTINCT FROM v_user_id);

    IF v_nb_deletes = 5 THEN
      INSERT INTO public.security_alerts (alert_type, severity, title, description, user_id, user_email, ecole_id, ip_address, metadata)
      VALUES (
        'mass_delete', 'critical',
        'Suppression massive détectée',
        format('%s suppressions en moins de 60s sur la table %s.', v_nb_deletes, TG_TABLE_NAME),
        v_user_id, v_user_email, v_ecole_id, v_ip,
        jsonb_build_object('table', TG_TABLE_NAME, 'count_60s', v_nb_deletes)
      );
    END IF;
  END IF;

  -- Détection de rafale de modifications de notes (> 80 mises à jour en 60s)
  IF TG_OP = 'UPDATE' AND TG_TABLE_NAME = 'notes' THEN
    SELECT count(*) INTO v_nb_notes_upd
    FROM public.security_audit_logs
    WHERE operation = 'UPDATE'
      AND table_name = 'notes'
      AND created_at >= now() - interval '60 seconds'
      AND (user_id IS NOT DISTINCT FROM v_user_id);

    IF v_nb_notes_upd = 80 THEN
      INSERT INTO public.security_alerts (alert_type, severity, title, description, user_id, user_email, ecole_id, ip_address, metadata)
      VALUES (
        'grade_tamper', 'warning',
        'Rafale inhabituelle de modifications de notes',
        format('%s notes modifiées en moins de 60s.', v_nb_notes_upd),
        v_user_id, v_user_email, v_ecole_id, v_ip,
        jsonb_build_object('count_60s', v_nb_notes_upd)
      );
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

-- Attacher les triggers sur toutes les tables sensibles existantes
DO $$
DECLARE
  t text;
  tables_auditees text[] := ARRAY[
    'ecoles', 'profiles', 'classes', 'eleves', 'notes',
    'paiements_abonnements', 'pedagogie_snapshots',
    'evaluations_config', 'historique_saisies'
  ];
BEGIN
  FOREACH t IN ARRAY tables_auditees LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('DROP TRIGGER IF EXISTS trg_sah_audit_%s ON public.%I', t, t);
      EXECUTE format(
        'CREATE TRIGGER trg_sah_audit_%s AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE PROCEDURE public.sah_trigger_audit_log()',
        t, t
      );
    END IF;
  END LOOP;
END $$;

-- ─── 7. RPC ANTI-FORCE BRUTE & CONNEXIONS (SUCCÈS / ÉCHECS) ─────────────────
CREATE OR REPLACE FUNCTION public.verifier_blocage_connexion(p_identifiant text)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_ident text := left(lower(trim(coalesce(p_identifiant, ''))), 120);
  v_echec integer := 0;
  v_dernier timestamptz;
  v_bloque_jusqua timestamptz;
BEGIN
  IF v_ident = '' THEN
    RETURN json_build_object('bloque', false, 'echecs', 0);
  END IF;

  SELECT count(*), max(created_at)
  INTO v_echec, v_dernier
  FROM public.security_login_attempts
  WHERE identifier_masked = v_ident
    AND success = false
    AND created_at >= now() - interval '15 minutes';

  IF v_echec >= 5 AND v_dernier IS NOT NULL THEN
    v_bloque_jusqua := v_dernier + interval '15 minutes';
    IF v_bloque_jusqua > now() THEN
      RETURN json_build_object(
        'bloque', true,
        'echecs', v_echec,
        'bloque_jusqua', v_bloque_jusqua,
        'secondes_restantes', GREATEST(1, floor(extract(epoch from (v_bloque_jusqua - now())))::integer)
      );
    END IF;
  END IF;

  RETURN json_build_object('bloque', false, 'echecs', v_echec);
END;
$$;

REVOKE ALL ON FUNCTION public.verifier_blocage_connexion(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verifier_blocage_connexion(text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.enregistrer_tentative_connexion(
  p_identifiant text,
  p_ecole_id uuid DEFAULT NULL,
  p_success boolean DEFAULT false,
  p_reason text DEFAULT '',
  p_device_info text DEFAULT ''
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ident text := left(lower(trim(coalesce(p_identifiant, ''))), 120);
  v_user_id uuid := auth.uid();
  v_headers jsonb;
  v_ip text := '';
  v_echecs integer := 0;
  v_est_createur boolean := false;
BEGIN
  BEGIN
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
    v_ip := left(coalesce(v_headers ->> 'x-forwarded-for', v_headers ->> 'x-real-ip', ''), 80);
  EXCEPTION WHEN OTHERS THEN v_ip := ''; END;

  v_est_createur := (v_ident = 'honoreagbodo@gmail.com' OR v_ident = 'honore');

  INSERT INTO public.security_login_attempts (
    identifier_masked, ecole_id, user_id, success, reason, ip_address, device_info
  ) VALUES (
    v_ident, p_ecole_id, v_user_id, coalesce(p_success, false), left(coalesce(p_reason, ''), 160), v_ip, left(coalesce(p_device_info, ''), 160)
  );

  INSERT INTO public.security_audit_logs (
    user_id, user_email, user_role, ecole_id, table_name, record_id,
    operation, severity, details, ip_address, device_info, status
  ) VALUES (
    v_user_id,
    v_ident,
    CASE WHEN v_est_createur THEN 'super_admin' ELSE '' END,
    p_ecole_id,
    'auth',
    coalesce(v_user_id::text, ''),
    CASE WHEN p_success THEN 'LOGIN_OK' ELSE 'LOGIN_FAIL' END,
    CASE WHEN p_success AND v_est_createur THEN 'warning' WHEN NOT p_success THEN 'warning' ELSE 'info' END,
    CASE WHEN p_success THEN 'Connexion réussie' ELSE coalesce(nullif(p_reason, ''), 'Tentative refusée') END,
    v_ip,
    left(coalesce(p_device_info, ''), 160),
    CASE WHEN p_success THEN 'success' ELSE 'failed' END
  );

  -- Alerte automatique sur connexion du compte créateur
  IF p_success AND v_est_createur THEN
    INSERT INTO public.security_alerts (alert_type, severity, title, description, user_id, user_email, ecole_id, ip_address, metadata)
    VALUES (
      'creator_login', 'warning',
      'Connexion au compte créateur',
      'Accès détecté sur le compte Super Admin depuis : ' || coalesce(nullif(p_device_info, ''), 'Appareil inconnu'),
      v_user_id, v_ident, p_ecole_id, v_ip,
      jsonb_build_object('device', p_device_info)
    );
  END IF;

  -- Alerte automatique sur force brute (>= 5 échecs en 15 min)
  IF NOT p_success AND v_ident <> '' THEN
    SELECT count(*) INTO v_echecs
    FROM public.security_login_attempts
    WHERE identifier_masked = v_ident
      AND success = false
      AND created_at >= now() - interval '15 minutes';

    IF v_echecs IN (5, 10, 20) THEN
      INSERT INTO public.security_alerts (alert_type, severity, title, description, user_id, user_email, ecole_id, ip_address, metadata)
      VALUES (
        'brute_force', 'critical',
        'Tentatives répétées de connexion détectées',
        format('%s échecs de connexion en 15 min sur l''identifiant "%s". Compte temporairement verrouillé.', v_echecs, v_ident),
        NULL, v_ident, p_ecole_id, v_ip,
        jsonb_build_object('attempts_15m', v_echecs, 'device', p_device_info)
      );
    END IF;
  END IF;

  RETURN json_build_object('ok', true, 'echecs_15m', v_echecs);
END;
$$;

REVOKE ALL ON FUNCTION public.enregistrer_tentative_connexion(text, uuid, boolean, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enregistrer_tentative_connexion(text, uuid, boolean, text, text) TO anon, authenticated, service_role;

-- Journaliser un événement applicatif (déconnexion, accès refusé, sauvegarde, etc.)
CREATE OR REPLACE FUNCTION public.journaliser_evenement_securite_client(
  p_operation text,
  p_severity text DEFAULT 'info',
  p_table_name text DEFAULT 'app',
  p_ecole_id uuid DEFAULT NULL,
  p_details text DEFAULT '',
  p_device_info text DEFAULT '',
  p_status text DEFAULT 'success'
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_role text := '';
  v_headers jsonb;
  v_ip text := '';
  v_op text := upper(left(coalesce(p_operation, 'CUSTOM'), 30));
  v_sev text := CASE WHEN lower(coalesce(p_severity, 'info')) IN ('info', 'warning', 'critical') THEN lower(p_severity) ELSE 'info' END;
BEGIN
  IF v_uid IS NULL THEN
    RETURN json_build_object('ok', false);
  END IF;
  v_role := public.mon_role();
  BEGIN
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
    v_ip := left(coalesce(v_headers ->> 'x-forwarded-for', v_headers ->> 'x-real-ip', ''), 80);
  EXCEPTION WHEN OTHERS THEN v_ip := ''; END;

  INSERT INTO public.security_audit_logs (
    user_id, user_email, user_role, ecole_id, table_name, operation,
    severity, details, ip_address, device_info, status
  ) VALUES (
    v_uid, v_email, v_role, coalesce(p_ecole_id, public.mon_ecole()),
    left(coalesce(p_table_name, 'app'), 60), v_op, v_sev,
    left(coalesce(p_details, ''), 400), v_ip,
    left(coalesce(p_device_info, ''), 160),
    CASE WHEN p_status IN ('success', 'blocked', 'failed') THEN p_status ELSE 'success' END
  );

  IF v_op = 'ACCESS_DENIED' THEN
    INSERT INTO public.security_alerts (alert_type, severity, title, description, user_id, user_email, ecole_id, ip_address)
    VALUES ('unauthorized_access', 'warning', 'Tentative d''accès non autorisé', left(coalesce(p_details, ''), 300), v_uid, v_email, coalesce(p_ecole_id, public.mon_ecole()), v_ip);
  END IF;

  RETURN json_build_object('ok', true);
END;
$$;

REVOKE ALL ON FUNCTION public.journaliser_evenement_securite_client(text, text, text, uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.journaliser_evenement_securite_client(text, text, text, uuid, text, text, text) TO authenticated, service_role;

-- ─── 8. RPC SAH SECURITY CENTER (RÉSERVÉES STRICTEMENT AU CRÉATEUR) ──────────
CREATE OR REPLACE FUNCTION public.sah_security_resumer_etat()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_alertes_ouvertes integer := 0;
  v_alertes_critiques integer := 0;
  v_connexions_ok_24h integer := 0;
  v_connexions_ko_24h integer := 0;
  v_modifs_24h integer := 0;
  v_suppressions_24h integer := 0;
  v_total_logs integer := 0;
  v_derniere_sauvegarde timestamptz;
BEGIN
  IF public.mon_role() <> 'super_admin' THEN
    RAISE EXCEPTION 'Accès strictement réservé au créateur (Super Admin).';
  END IF;

  SELECT count(*) INTO v_alertes_ouvertes FROM public.security_alerts WHERE status = 'open';
  SELECT count(*) INTO v_alertes_critiques FROM public.security_alerts WHERE status = 'open' AND severity = 'critical';
  SELECT count(*) INTO v_connexions_ok_24h FROM public.security_login_attempts WHERE success = true AND created_at >= now() - interval '24 hours';
  SELECT count(*) INTO v_connexions_ko_24h FROM public.security_login_attempts WHERE success = false AND created_at >= now() - interval '24 hours';
  SELECT count(*) INTO v_modifs_24h FROM public.security_audit_logs WHERE operation IN ('INSERT', 'UPDATE') AND created_at >= now() - interval '24 hours';
  SELECT count(*) INTO v_suppressions_24h FROM public.security_audit_logs WHERE operation = 'DELETE' AND created_at >= now() - interval '24 hours';
  SELECT count(*) INTO v_total_logs FROM public.security_audit_logs;
  SELECT max(created_at) INTO v_derniere_sauvegarde FROM public.security_backups_meta WHERE status IN ('completed', 'verified');

  RETURN json_build_object(
    'statut', CASE
      WHEN v_alertes_critiques > 0 THEN 'critique'
      WHEN v_alertes_ouvertes > 0 OR v_connexions_ko_24h >= 10 THEN 'attention'
      ELSE 'sain'
    END,
    'alertes_ouvertes', v_alertes_ouvertes,
    'alertes_critiques', v_alertes_critiques,
    'connexions_ok_24h', v_connexions_ok_24h,
    'connexions_ko_24h', v_connexions_ko_24h,
    'modifications_24h', v_modifs_24h,
    'suppressions_24h', v_suppressions_24h,
    'total_logs', v_total_logs,
    'derniere_sauvegarde', v_derniere_sauvegarde
  );
END;
$$;

REVOKE ALL ON FUNCTION public.sah_security_resumer_etat() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sah_security_resumer_etat() TO authenticated, service_role;

-- Retour dans le temps : recherche par date, heure, intervalle, utilisateur, école, opération
CREATE OR REPLACE FUNCTION public.sah_security_consulter_logs(
  p_date_debut timestamptz DEFAULT NULL,
  p_date_fin timestamptz DEFAULT NULL,
  p_ecole_id uuid DEFAULT NULL,
  p_operation text DEFAULT NULL,
  p_severity text DEFAULT NULL,
  p_recherche text DEFAULT NULL,
  p_limite integer DEFAULT 200
)
RETURNS SETOF public.security_audit_logs
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_q text := lower(trim(coalesce(p_recherche, '')));
  v_lim integer := LEAST(500, GREATEST(10, coalesce(p_limite, 200)));
BEGIN
  IF public.mon_role() <> 'super_admin' THEN
    RAISE EXCEPTION 'Accès strictement réservé au créateur (Super Admin).';
  END IF;

  RETURN QUERY
  SELECT *
  FROM public.security_audit_logs l
  WHERE (p_date_debut IS NULL OR l.created_at >= p_date_debut)
    AND (p_date_fin IS NULL OR l.created_at <= p_date_fin)
    AND (p_ecole_id IS NULL OR l.ecole_id = p_ecole_id)
    AND (coalesce(p_operation, '') = '' OR l.operation = upper(p_operation))
    AND (coalesce(p_severity, '') = '' OR l.severity = lower(p_severity))
    AND (
      v_q = ''
      OR lower(coalesce(l.user_email, '') || ' ' || coalesce(l.table_name, '') || ' ' || coalesce(l.details, '') || ' ' || coalesce(l.ip_address, '') || ' ' || coalesce(l.record_id, '')) LIKE '%' || v_q || '%'
    )
  ORDER BY l.created_at DESC
  LIMIT v_lim;
END;
$$;

REVOKE ALL ON FUNCTION public.sah_security_consulter_logs(timestamptz, timestamptz, uuid, text, text, text, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sah_security_consulter_logs(timestamptz, timestamptz, uuid, text, text, text, integer) TO authenticated, service_role;

-- Export JSON complet des données scolaires (sans AUCUN mot de passe ni jeton)
CREATE OR REPLACE FUNCTION public.sah_security_exporter_snapshot()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_snap jsonb;
  v_counts jsonb;
  v_is_service boolean := coalesce(auth.role(), '') = 'service_role';
  v_ecoles jsonb := '[]'::jsonb;
  v_classes jsonb := '[]'::jsonb;
  v_eleves jsonb := '[]'::jsonb;
  v_notes jsonb := '[]'::jsonb;
  v_profiles jsonb := '[]'::jsonb;
  v_paiements jsonb := '[]'::jsonb;
BEGIN
  IF NOT v_is_service AND public.mon_role() <> 'super_admin' THEN
    RAISE EXCEPTION 'Export réservé au créateur (Super Admin).';
  END IF;

  SELECT coalesce(jsonb_agg(public.sah_nettoyer_json_sensible(to_jsonb(t))), '[]'::jsonb) INTO v_ecoles FROM public.ecoles t;
  SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) INTO v_classes FROM public.classes t;
  SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) INTO v_eleves FROM public.eleves t;
  SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) INTO v_notes FROM public.notes t;
  SELECT coalesce(jsonb_agg(public.sah_nettoyer_json_sensible(to_jsonb(t))), '[]'::jsonb) INTO v_profiles FROM public.profiles t;
  IF to_regclass('public.paiements_abonnements') IS NOT NULL THEN
    SELECT coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) INTO v_paiements FROM public.paiements_abonnements t;
  END IF;

  v_counts := jsonb_build_object(
    'ecoles', jsonb_array_length(v_ecoles),
    'classes', jsonb_array_length(v_classes),
    'eleves', jsonb_array_length(v_eleves),
    'notes', jsonb_array_length(v_notes),
    'profiles', jsonb_array_length(v_profiles),
    'paiements_abonnements', jsonb_array_length(v_paiements)
  );

  v_snap := jsonb_build_object(
    'format', 'SAH_BACKUP_V1',
    'created_at', now(),
    'created_by', CASE WHEN v_is_service THEN NULL ELSE auth.uid() END,
    'row_counts', v_counts,
    'tables', jsonb_build_object(
      'ecoles', v_ecoles,
      'classes', v_classes,
      'eleves', v_eleves,
      'notes', v_notes,
      'profiles', v_profiles,
      'paiements_abonnements', v_paiements
    )
  );

  INSERT INTO public.security_backups_meta (backup_type, storage_target, size_bytes, row_counts, status, created_by, notes)
  VALUES (
    CASE WHEN v_is_service THEN 'scheduled_github' ELSE 'manual_json' END,
    CASE WHEN v_is_service THEN 'GitHub Actions (chiffré AES-256)' ELSE 'Telechargement local (SAH Security Center)' END,
    octet_length(v_snap::text),
    v_counts,
    'completed',
    CASE WHEN v_is_service THEN NULL ELSE auth.uid() END,
    CASE WHEN v_is_service THEN 'Sauvegarde automatique planifiée' ELSE 'Export manuel sécurisé' END
  );

  INSERT INTO public.security_audit_logs (user_id, user_email, user_role, table_name, operation, severity, details, status)
  VALUES (
    CASE WHEN v_is_service THEN NULL ELSE auth.uid() END,
    CASE WHEN v_is_service THEN 'system-backup' ELSE lower(coalesce(auth.jwt() ->> 'email', '')) END,
    CASE WHEN v_is_service THEN 'service_role' ELSE 'super_admin' END,
    'backup',
    'BACKUP',
    'info',
    CASE WHEN v_is_service THEN 'Sauvegarde automatique chiffrée (' ELSE 'Export snapshot JSON sécurisé (' END || (v_counts::text) || ')',
    'success'
  );

  RETURN v_snap;
END;
$$;

REVOKE ALL ON FUNCTION public.sah_security_exporter_snapshot() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sah_security_exporter_snapshot() TO authenticated, service_role;

-- Restauration assistée (SANS JAMAIS supprimer ou écraser les données existantes par défaut)
CREATE OR REPLACE FUNCTION public.sah_security_restaurer_manquants(
  p_table text,
  p_rows jsonb,
  p_dry_run boolean DEFAULT true
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total integer := 0;
  v_inserts integer := 0;
  v_existants integer := 0;
  v_item jsonb;
  v_id uuid;
BEGIN
  IF public.mon_role() <> 'super_admin' THEN
    RAISE EXCEPTION 'Restauration strictement réservée au créateur (Super Admin).';
  END IF;

  IF p_table NOT IN ('classes', 'eleves', 'notes') THEN
    RAISE EXCEPTION 'Table non autorisée pour la restauration directe : %', p_table;
  END IF;

  IF jsonb_typeof(p_rows) <> 'array' THEN
    RAISE EXCEPTION 'Format de sauvegarde invalide.';
  END IF;

  v_total := jsonb_array_length(p_rows);

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_rows) LOOP
    BEGIN
      v_id := (v_item ->> 'id')::uuid;
    EXCEPTION WHEN OTHERS THEN
      CONTINUE;
    END;

    IF p_table = 'classes' THEN
      IF EXISTS (SELECT 1 FROM public.classes WHERE id = v_id) THEN
        v_existants := v_existants + 1;
      ELSE
        v_inserts := v_inserts + 1;
        IF NOT p_dry_run THEN
          INSERT INTO public.classes SELECT * FROM jsonb_populate_record(NULL::public.classes, v_item) ON CONFLICT (id) DO NOTHING;
        END IF;
      END IF;
    ELSIF p_table = 'eleves' THEN
      IF EXISTS (SELECT 1 FROM public.eleves WHERE id = v_id) THEN
        v_existants := v_existants + 1;
      ELSE
        v_inserts := v_inserts + 1;
        IF NOT p_dry_run THEN
          INSERT INTO public.eleves SELECT * FROM jsonb_populate_record(NULL::public.eleves, v_item) ON CONFLICT (id) DO NOTHING;
        END IF;
      END IF;
    ELSIF p_table = 'notes' THEN
      IF EXISTS (SELECT 1 FROM public.notes WHERE id = v_id) THEN
        v_existants := v_existants + 1;
      ELSE
        v_inserts := v_inserts + 1;
        IF NOT p_dry_run THEN
          INSERT INTO public.notes SELECT * FROM jsonb_populate_record(NULL::public.notes, v_item) ON CONFLICT (id) DO NOTHING;
        END IF;
      END IF;
    END IF;
  END LOOP;

  IF NOT p_dry_run THEN
    INSERT INTO public.security_audit_logs (user_id, user_email, user_role, table_name, operation, severity, details, status)
    VALUES (auth.uid(), lower(coalesce(auth.jwt() ->> 'email', '')), 'super_admin', p_table, 'RESTORE', 'critical',
      format('Restauration confirmée sur %s : %s ligne(s) restaurée(s), %s déjà présente(s).', p_table, v_inserts, v_existants), 'success');
  END IF;

  RETURN json_build_object(
    'ok', true,
    'dry_run', p_dry_run,
    'table', p_table,
    'total_analyse', v_total,
    'deja_presents', v_existants,
    'a_restaurer', v_inserts
  );
END;
$$;

REVOKE ALL ON FUNCTION public.sah_security_restaurer_manquants(text, jsonb, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.sah_security_restaurer_manquants(text, jsonb, boolean) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
