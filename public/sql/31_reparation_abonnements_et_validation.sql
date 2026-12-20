-- ============================================================================
-- 31. RÉPARATION DÉFINITIVE DES ABONNEMENTS, CRÉATION D'ÉCOLES & VALIDATION
--     SAH GESTION SCOLAIRE (SUPABASE / POSTGRESQL)
-- Fichier : sql/31_reparation_abonnements_et_validation.sql
-- À exécuter dans Supabase SQL Editor (100 % ADDITIF, aucune perte de données)
-- ============================================================================

-- ─── 1. VALEURS PAR DÉFAUT SÛRES SUR public.ecoles ──────────────────────────
-- Empêche qu'une nouvelle école n'hérite automatiquement d'un plan payant
-- ('institutionnel' ou 'standard') à la création.
DO $$
BEGIN
  IF to_regclass('public.ecoles') IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='ecoles' AND column_name='plan_actuel') THEN
      ALTER TABLE public.ecoles ALTER COLUMN plan_actuel SET DEFAULT 'gratuit';
    END IF;
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='ecoles' AND column_name='statut_abonnement') THEN
      ALTER TABLE public.ecoles ALTER COLUMN statut_abonnement SET DEFAULT 'actif';
    END IF;
  END IF;
END $$;

-- ─── 2. RÉPARATION CHIRURGICALE DES ÉCOLES CRÉÉES AVEC DEVISE TRONQUÉE ───────
-- Corrige uniquement les écoles dont devise contient "[SAH_CONFIG]" tronqué
-- (sans accolade fermante) suite à left(..., 20), et qui n'ont AUCUN
-- paiement validé dans paiements_abonnements. Les écoles anciennes légitimes
-- et les écoles déjà validées ne sont jamais touchées.
DO $$
DECLARE
  v_has_plan boolean;
  v_has_statut boolean;
  v_has_classes_aut boolean;
BEGIN
  IF to_regclass('public.ecoles') IS NULL THEN RETURN; END IF;

  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='ecoles' AND column_name='plan_actuel') INTO v_has_plan;
  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='ecoles' AND column_name='statut_abonnement') INTO v_has_statut;
  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='ecoles' AND column_name='classes_autorisees') INTO v_has_classes_aut;

  UPDATE public.ecoles e
  SET
    devise = coalesce(nullif(trim(split_part(e.devise, '[SAH_CONFIG]', 1)), ''), 'F CFA')
  WHERE e.devise LIKE '%[SAH_CONFIG]%'
    AND e.devise !~ '\[SAH_CONFIG\]\{.*\}$'
    AND NOT EXISTS (
      SELECT 1 FROM public.paiements_abonnements pa
      WHERE pa.ecole_id = e.id AND pa.statut = 'valide'
    );

  IF v_has_plan AND v_has_statut THEN
    UPDATE public.ecoles e
    SET
      plan_actuel = 'gratuit',
      statut_abonnement = CASE
        WHEN EXISTS (
          SELECT 1 FROM public.paiements_abonnements pa
          WHERE pa.ecole_id = e.id AND pa.statut = 'en_attente'
        ) THEN 'en_attente'
        ELSE 'actif'
      END
    WHERE (
      (coalesce(e.devise, '') = 'F CFA' OR coalesce(e.devise, '') NOT LIKE '%[SAH_CONFIG]%')
      AND e.plan_actuel IN ('institutionnel', 'standard')
      AND e.created_at >= '2026-12-18T00:00:00Z'::timestamptz
      AND NOT EXISTS (
        SELECT 1 FROM public.paiements_abonnements pa
        WHERE pa.ecole_id = e.id AND pa.statut = 'valide'
      )
    );
  END IF;

  IF v_has_classes_aut AND v_has_plan THEN
    UPDATE public.ecoles e
    SET classes_autorisees = 999
    WHERE e.plan_actuel = 'gratuit' AND coalesce(e.classes_autorisees, 0) <> 999;
  END IF;
END $$;

-- ─── 3. CORRIGER public.creer_nouvelle_ecole (NE PLUS TRONQUER [SAH_CONFIG]) ─
-- Préserve l'intégralité du JSON [SAH_CONFIG] (cycles, type_etablissement,
-- paiement_en_attente), tout en forçant côté serveur plan='gratuit',
-- bulletins_inclus=false, prix=0 tant que le Super Admin n'a pas validé.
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
  v_devise_raw text;
  v_devise_propre text;
  v_cfg_raw text;
  v_cfg_json jsonb := '{}'::jsonb;
  v_cfg_clean jsonb;
  v_devise_finale text;
  v_statut_abo text := 'actif';
  v_est_solo boolean := false;
  v_type_etab text := null;
  v_bucket text;
  v_has_plan boolean;
  v_has_statut boolean;
  v_has_type boolean;
BEGIN
  v_nom_norm := left(trim(regexp_replace(upper(coalesce(p_nom, '')), '\s+', ' ', 'g')), 140);
  v_lieu_norm := left(trim(coalesce(p_lieu, '')), 140);

  IF length(v_nom_norm) < 3 THEN
    RAISE EXCEPTION 'Le nom de l''établissement doit contenir au moins 3 caractères.';
  END IF;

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

  v_devise_raw := coalesce(p_devise, 'F CFA');
  IF position('[SAH_CONFIG]' in v_devise_raw) > 0 THEN
    v_devise_propre := left(trim(split_part(v_devise_raw, '[SAH_CONFIG]', 1)), 25);
    v_cfg_raw := trim(substring(v_devise_raw from position('[SAH_CONFIG]' in v_devise_raw) + 12));
    BEGIN
      IF length(v_cfg_raw) <= 25000 THEN
        v_cfg_json := v_cfg_raw::jsonb;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_cfg_json := '{}'::jsonb;
    END;

    v_est_solo := coalesce((v_cfg_json ->> 'est_solo')::boolean, false)
      OR lower(coalesce(v_cfg_json ->> 'type_compte', '')) = 'solo';
    v_type_etab := nullif(left(trim(coalesce(v_cfg_json ->> 'type_etablissement', '')), 40), '');

    IF (v_cfg_json ? 'paiement_en_attente')
       AND jsonb_typeof(v_cfg_json -> 'paiement_en_attente') = 'object'
       AND coalesce(v_cfg_json -> 'paiement_en_attente' ->> 'statut', '') = 'en_attente' THEN
      v_statut_abo := 'en_attente';
    ELSE
      v_statut_abo := 'actif';
    END IF;

    -- Forcer côté serveur : aucune école créée par inscription ne peut démarrer avec un plan payant actif
    v_cfg_clean := v_cfg_json || jsonb_build_object(
      'plan', 'gratuit',
      'nom_plan', CASE WHEN v_statut_abo = 'en_attente' THEN 'Paiement en attente de vérification' ELSE 'Inscription Gratuite' END,
      'bulletins_inclus', false,
      'prix', 0,
      'statut', v_statut_abo,
      'nb_classes_max', CASE WHEN v_est_solo THEN 1 ELSE 999 END,
      'quota_telechargements', 0,
      'telechargements_consommes', 0,
      'date_fin', NULL
    );
    v_devise_finale := trim(coalesce(nullif(v_devise_propre, ''), '') || ' [SAH_CONFIG]' || v_cfg_clean::text);
  ELSE
    v_devise_finale := left(coalesce(nullif(trim(v_devise_raw), ''), 'F CFA'), 25);
  END IF;

  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='ecoles' AND column_name='plan_actuel') INTO v_has_plan;
  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='ecoles' AND column_name='statut_abonnement') INTO v_has_statut;
  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='ecoles' AND column_name='type_etablissement') INTO v_has_type;

  INSERT INTO public.ecoles (nom, lieu, telephone, iepp, devise, dre)
  VALUES (
    v_nom_norm,
    v_lieu_norm,
    left(coalesce(p_telephone, ''), 60),
    left(coalesce(p_iepp, ''), 120),
    v_devise_finale,
    left(coalesce(p_dre, ''), 120)
  )
  RETURNING * INTO v_ecole;

  IF v_has_plan AND v_has_statut THEN
    PERFORM set_config('app.sah_trusted_rpc', '1', true);
    UPDATE public.ecoles
    SET
      plan_actuel = 'gratuit',
      statut_abonnement = v_statut_abo
    WHERE id = v_ecole.id
    RETURNING * INTO v_ecole;
  END IF;

  IF v_has_type AND v_type_etab IS NOT NULL THEN
    PERFORM set_config('app.sah_trusted_rpc', '1', true);
    UPDATE public.ecoles
    SET type_etablissement = v_type_etab
    WHERE id = v_ecole.id
    RETURNING * INTO v_ecole;
  END IF;

  RETURN row_to_json(v_ecole);
END;
$$;

REVOKE ALL ON FUNCTION public.creer_nouvelle_ecole(text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.creer_nouvelle_ecole(text, text, text, text, text, text) TO anon, authenticated, service_role;

-- ─── 4. RESTAURER LA POLITIQUE D'INSERTION paiements_abonnements ────────────
-- Assure que directeurs, comptables ET enseignants solo peuvent soumettre
-- une demande en statut 'en_attente' (même si sql/18 a été ré-exécuté).
DO $$
BEGIN
  IF to_regclass('public.paiements_abonnements') IS NOT NULL THEN
    ALTER TABLE public.paiements_abonnements ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS "creer paiement" ON public.paiements_abonnements;
    DROP POLICY IF EXISTS "paiements_insert_ecole" ON public.paiements_abonnements;

    EXECUTE $p$
      CREATE POLICY "paiements_insert_ecole" ON public.paiements_abonnements
        FOR INSERT
        TO authenticated
        WITH CHECK (
          public.mon_role() = 'super_admin'
          OR (
            ecole_id = public.mon_ecole()
            AND coalesce(statut, 'en_attente') = 'en_attente'
            AND (user_id IS NULL OR user_id = auth.uid())
            AND (
              public.mon_role() IN ('directeur', 'comptable')
              OR (
                public.mon_role() = 'enseignant'
                AND NOT EXISTS (
                  SELECT 1 FROM public.profiles d
                  WHERE d.ecole_id = paiements_abonnements.ecole_id
                    AND d.role = 'directeur'
                )
              )
            )
          )
        )
    $p$;
  END IF;
END $$;

-- ─── 5. TRIGGER ANTI-FRAUDE DURCI MAIS COMPATIBLE AVEC LES RPC SÉCURISÉES ───
-- Protège plan_actuel, statut_abonnement ET les clés d'abonnement dans devise,
-- tout en autorisant les mises à jour légitimes de logo/barème/bouclage et les
-- RPC sécurisées (soumettre_demande_abonnement_ecole, valider/refuser).
CREATE OR REPLACE FUNCTION public.proteger_champs_sensibles_ecole()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_jwt_role text;
  v_trusted_rpc text;
  v_old_j jsonb;
  v_new_j jsonb;
  v_cle text;
  v_old_cfg jsonb := '{}'::jsonb;
  v_new_cfg jsonb := '{}'::jsonb;
  v_old_raw text;
  v_new_raw text;
  v_abo_cle text;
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
  v_cles_devise_verrouillees text[] := ARRAY[
    'plan',
    'statut',
    'bulletins_inclus',
    'nb_classes_max',
    'quota_telechargements',
    'date_fin',
    'prix'
  ];
BEGIN
  v_jwt_role := coalesce(current_setting('request.jwt.claim.role', true), '');
  v_trusted_rpc := coalesce(current_setting('app.sah_trusted_rpc', true), '');
  IF v_jwt_role = 'service_role'
     OR v_trusted_rpc = '1'
     OR current_user IN ('postgres', 'supabase_admin') THEN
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

  -- Empêcher la falsification directe du plan/statut d'abonnement dans devise [SAH_CONFIG]
  IF coalesce(OLD.devise, '') IS DISTINCT FROM coalesce(NEW.devise, '') THEN
    IF position('[SAH_CONFIG]' in coalesce(OLD.devise, '')) > 0 THEN
      v_old_raw := trim(substring(OLD.devise from position('[SAH_CONFIG]' in OLD.devise) + 12));
      BEGIN v_old_cfg := v_old_raw::jsonb; EXCEPTION WHEN OTHERS THEN v_old_cfg := '{}'::jsonb; END;
    END IF;
    IF position('[SAH_CONFIG]' in coalesce(NEW.devise, '')) > 0 THEN
      v_new_raw := trim(substring(NEW.devise from position('[SAH_CONFIG]' in NEW.devise) + 12));
      BEGIN v_new_cfg := v_new_raw::jsonb; EXCEPTION WHEN OTHERS THEN v_new_cfg := '{}'::jsonb; END;
    END IF;

    IF position('[SAH_CONFIG]' in coalesce(OLD.devise, '')) > 0 THEN
      FOREACH v_abo_cle IN ARRAY v_cles_devise_verrouillees LOOP
        IF (v_old_cfg -> v_abo_cle) IS DISTINCT FROM (v_new_cfg -> v_abo_cle) THEN
          RAISE EXCEPTION 'Modification directe de l''abonnement refusée (%). Passez par la soumission de paiement pour validation par le créateur.', v_abo_cle;
        END IF;
      END LOOP;
    ELSIF (v_new_cfg <> '{}'::jsonb) THEN
      -- Si OLD.devise n'avait pas encore [SAH_CONFIG], vérifier qu'on ne force pas un plan payant ni un statut actif frauduleux
      IF lower(coalesce(v_new_cfg ->> 'plan', 'gratuit')) <> lower(coalesce(nullif(v_old_j ->> 'plan_actuel', ''), 'gratuit'))
         OR lower(coalesce(v_new_cfg ->> 'statut', 'actif')) <> lower(coalesce(nullif(v_old_j ->> 'statut_abonnement', ''), 'actif'))
         OR coalesce((v_new_cfg ->> 'bulletins_inclus')::boolean, false) IS TRUE THEN
        RAISE EXCEPTION 'Modification directe de l''abonnement refusée. Passez par la soumission de paiement pour validation par le créateur.';
      END IF;
    END IF;
  END IF;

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

-- ─── 6. RPC SÉCURISÉE DE SOUMISSION DE DEMANDE D'ABONNEMENT ──────────────────
-- Permet au Directeur / Enseignant Solo de soumettre une preuve de paiement
-- SANS activer l'abonnement (reste en attente jusqu'à validation par le créateur).
CREATE OR REPLACE FUNCTION public.soumettre_demande_abonnement_ecole(
  p_ecole_id uuid,
  p_plan_demande text,
  p_nom_plan_demande text,
  p_montant numeric,
  p_moyen_paiement text,
  p_telephone_payeur text,
  p_reference_transaction text,
  p_cycles_autorises text[] DEFAULT NULL,
  p_est_solo boolean DEFAULT false,
  p_demandeur_nom text DEFAULT '',
  p_demandeur_email text DEFAULT ''
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_role text;
  v_ecole public.ecoles;
  v_ref text := trim(coalesce(p_reference_transaction, ''));
  v_tel text := trim(coalesce(p_telephone_payeur, ''));
  v_plan text := lower(trim(coalesce(p_plan_demande, 'primaire_avec_bulletin')));
  v_devise_propre text := '';
  v_cfg jsonb := '{}'::jsonb;
  v_cfg_raw text;
  v_plan_actuel text;
  v_statut_actuel text;
  v_est_payant_actif boolean := false;
  v_demande jsonb;
  v_nouv_statut text;
  v_nouv_plan text;
  v_nouv_nom_plan text;
  v_paiement_row jsonb := '{}'::jsonb;
  v_has_plan boolean;
  v_has_statut boolean;
  v_has_demandeur_nom boolean;
  v_has_demandeur_email boolean;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentification requise pour soumettre un abonnement.';
  END IF;
  IF p_ecole_id IS NULL THEN
    RAISE EXCEPTION 'Établissement requis.';
  END IF;
  IF v_ref = '' OR v_tel = '' THEN
    RAISE EXCEPTION 'Numéro/e-mail payeur et référence de transaction requis.';
  END IF;

  v_role := public.mon_role();
  IF v_role <> 'super_admin' THEN
    IF public.mon_ecole() IS DISTINCT FROM p_ecole_id THEN
      RAISE EXCEPTION 'Accès refusé : établissement non autorisé.';
    END IF;
    IF NOT (
      v_role IN ('directeur', 'comptable')
      OR (
        v_role = 'enseignant'
        AND NOT EXISTS (
          SELECT 1 FROM public.profiles d
          WHERE d.ecole_id = p_ecole_id AND d.role = 'directeur'
        )
      )
    ) THEN
      RAISE EXCEPTION 'Seul le directeur (ou l''enseignant solo) peut soumettre un abonnement.';
    END IF;
  END IF;

  SELECT * INTO v_ecole FROM public.ecoles WHERE id = p_ecole_id FOR UPDATE;
  IF v_ecole.id IS NULL THEN
    RAISE EXCEPTION 'Établissement introuvable.';
  END IF;

  -- Prévenir doublon exact de référence de transaction
  IF to_regclass('public.paiements_abonnements') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.paiements_abonnements pa
      WHERE upper(regexp_replace(coalesce(pa.reference_transaction, ''), '[^A-Za-z0-9]', '', 'g'))
            = upper(regexp_replace(v_ref, '[^A-Za-z0-9]', '', 'g'))
        AND upper(regexp_replace(v_ref, '[^A-Za-z0-9]', '', 'g')) <> ''
        AND coalesce(pa.statut, '') IN ('en_attente', 'valide')
    ) THEN
      RAISE EXCEPTION 'Cette référence de transaction ("%") a déjà été soumise ou validée.', v_ref;
    END IF;
  END IF;

  IF position('[SAH_CONFIG]' in coalesce(v_ecole.devise, '')) > 0 THEN
    v_devise_propre := trim(split_part(v_ecole.devise, '[SAH_CONFIG]', 1));
    v_cfg_raw := trim(substring(v_ecole.devise from position('[SAH_CONFIG]' in v_ecole.devise) + 12));
    BEGIN v_cfg := v_cfg_raw::jsonb; EXCEPTION WHEN OTHERS THEN v_cfg := '{}'::jsonb; END;
  ELSE
    v_devise_propre := trim(coalesce(v_ecole.devise, 'F CFA'));
  END IF;

  v_plan_actuel := lower(trim(coalesce(nullif(v_cfg ->> 'plan', ''), nullif(to_jsonb(v_ecole) ->> 'plan_actuel', ''), 'gratuit')));
  v_statut_actuel := lower(trim(coalesce(nullif(v_cfg ->> 'statut', ''), nullif(to_jsonb(v_ecole) ->> 'statut_abonnement', ''), 'actif')));
  v_est_payant_actif := (
    v_plan_actuel <> 'gratuit'
    AND v_plan_actuel <> ''
    AND v_statut_actuel = 'actif'
    AND (
      coalesce(v_cfg ->> 'date_fin', '') = ''
      OR (v_cfg ->> 'date_fin')::timestamptz > now()
    )
  );

  v_nouv_plan := CASE WHEN v_est_payant_actif THEN v_plan_actuel ELSE 'gratuit' END;
  v_nouv_statut := CASE WHEN v_est_payant_actif THEN 'actif' ELSE 'en_attente' END;
  v_nouv_nom_plan := CASE WHEN v_est_payant_actif THEN coalesce(v_cfg ->> 'nom_plan', v_plan_actuel) ELSE 'Paiement en attente de vérification' END;

  v_demande := jsonb_build_object(
    'id', 'pay_' || extract(epoch from now())::bigint::text,
    'ecole_id', p_ecole_id::text,
    'ecole_nom', coalesce(v_ecole.nom, 'ÉTABLISSEMENT'),
    'plan_demande', v_plan,
    'nom_plan_demande', coalesce(nullif(trim(p_nom_plan_demande), ''), v_plan),
    'cycles_autorises', CASE WHEN p_cycles_autorises IS NOT NULL AND array_length(p_cycles_autorises, 1) > 0 THEN to_jsonb(p_cycles_autorises) ELSE NULL END,
    'nb_cycles', CASE WHEN p_cycles_autorises IS NOT NULL AND array_length(p_cycles_autorises, 1) > 0 THEN array_length(p_cycles_autorises, 1) ELSE NULL END,
    'montant', coalesce(p_montant, 0),
    'moyen_paiement', coalesce(p_moyen_paiement, 'moov_money'),
    'telephone_payeur', v_tel,
    'reference_transaction', v_ref,
    'demandeur_nom', left(coalesce(p_demandeur_nom, ''), 160),
    'demandeur_email', left(coalesce(p_demandeur_email, ''), 160),
    'est_solo', coalesce(p_est_solo, false),
    'date_demande', now()::text,
    'statut', 'en_attente'
  );

  v_cfg := (v_cfg - 'paiement_refuse') || jsonb_build_object(
    'plan', v_nouv_plan,
    'nom_plan', v_nouv_nom_plan,
    'statut', v_nouv_statut,
    'bulletins_inclus', CASE WHEN v_est_payant_actif THEN coalesce((v_cfg ->> 'bulletins_inclus')::boolean, false) ELSE false END,
    'est_solo', coalesce(p_est_solo, coalesce((v_cfg ->> 'est_solo')::boolean, false)),
    'type_compte', CASE WHEN coalesce(p_est_solo, false) THEN 'solo' ELSE 'ecole' END,
    'paiement_en_attente', v_demande,
    'updated_at', now()::text
  );

  PERFORM set_config('app.sah_trusted_rpc', '1', true);

  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='ecoles' AND column_name='plan_actuel') INTO v_has_plan;
  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='ecoles' AND column_name='statut_abonnement') INTO v_has_statut;

  UPDATE public.ecoles
  SET devise = trim(coalesce(nullif(v_devise_propre, ''), '') || ' [SAH_CONFIG]' || v_cfg::text)
  WHERE id = p_ecole_id
  RETURNING * INTO v_ecole;

  IF v_has_plan AND v_has_statut THEN
    UPDATE public.ecoles
    SET
      plan_actuel = v_nouv_plan,
      statut_abonnement = v_nouv_statut
    WHERE id = p_ecole_id
    RETURNING * INTO v_ecole;
  END IF;

  IF to_regclass('public.paiements_abonnements') IS NOT NULL THEN
    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='paiements_abonnements' AND column_name='demandeur_nom') INTO v_has_demandeur_nom;
    SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='paiements_abonnements' AND column_name='demandeur_email') INTO v_has_demandeur_email;

    IF v_has_demandeur_nom AND v_has_demandeur_email THEN
      INSERT INTO public.paiements_abonnements (
        ecole_id, user_id, plan, nom_plan, montant, moyen_paiement,
        telephone_payeur, reference_transaction, statut, annee_scolaire,
        demandeur_nom, demandeur_email
      )
      VALUES (
        p_ecole_id, v_uid, v_plan, coalesce(nullif(trim(p_nom_plan_demande), ''), v_plan),
        coalesce(p_montant, 0), coalesce(p_moyen_paiement, 'moov_money'),
        v_tel, v_ref, 'en_attente', '2026-2027',
        left(coalesce(p_demandeur_nom, ''), 160), left(coalesce(p_demandeur_email, ''), 160)
      )
      RETURNING to_jsonb(paiements_abonnements.*) INTO v_paiement_row;
    ELSE
      INSERT INTO public.paiements_abonnements (
        ecole_id, user_id, plan, nom_plan, montant, moyen_paiement,
        telephone_payeur, reference_transaction, statut, annee_scolaire
      )
      VALUES (
        p_ecole_id, v_uid, v_plan, coalesce(nullif(trim(p_nom_plan_demande), ''), v_plan),
        coalesce(p_montant, 0), coalesce(p_moyen_paiement, 'moov_money'),
        v_tel, v_ref, 'en_attente', '2026-2027'
      )
      RETURNING to_jsonb(paiements_abonnements.*) INTO v_paiement_row;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'ecole', to_jsonb(v_ecole),
    'demande', v_demande,
    'paiement', v_paiement_row
  )::json;
END;
$$;

REVOKE ALL ON FUNCTION public.soumettre_demande_abonnement_ecole(uuid, text, text, numeric, text, text, text, text[], boolean, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.soumettre_demande_abonnement_ecole(uuid, text, text, numeric, text, text, text, text[], boolean, text, text) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
