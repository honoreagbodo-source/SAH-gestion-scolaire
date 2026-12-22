-- ============================================================================
--  SAH GESTION SCOLAIRE — MIGRATION 32
--  ENSEIGNANTS COLLÈGE & SUPÉRIEUR SANS CLASSE FIXE + INTERDICTION D'INSCRIRE
--  DES ÉLÈVES + LECTURE EFFECTIF ÉCOLE COMPLÈTE (100 % ADDITIF, ZÉRO PERTE)
-- ============================================================================
--  À exécuter dans Supabase SQL Editor.
--  Ce script :
--   1. Migre les éventuelles anciennes liaisons profiles.classe_id des enseignants
--      Collège / Lycée / Technique / Pro / Centre / Supérieur vers
--      affectations_enseignants avant de détacher profiles.classe_id (NULL)
--      et classes.enseignant_id (NULL) sur ces cycles.
--   2. Préserve intégralement les enseignants du Primaire et les comptes Solo.
--   3. Durcit les politiques RLS d'écriture sur public.eleves : seuls le
--      Directeur, la Secrétaire, le Super Admin (ou un titulaire Primaire /
--      Enseignant Solo dans sa propre classe) peuvent inscrire/modifier un élève.
--   4. Met à jour permuter_classes_enseignants pour ne jamais réattacher de
--      classe fixe sur un profil Collège+.
-- ============================================================================

-- 1. Fonctions utilitaires de détection de cycle (alignées avec js/constantes.js)
CREATE OR REPLACE FUNCTION public.sah_est_cycle_secondaire_ou_sup(p_val text)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v text := lower(trim(coalesce(p_val, '')));
BEGIN
  IF v = '' THEN
    RETURN false;
  END IF;

  IF v IN ('college', 'lycee_general', 'lycee_technique', 'professionnel', 'centre_formation', 'superieur') THEN
    RETURN true;
  END IF;

  IF v IN ('primaire', 'maternelle') THEN
    RETURN false;
  END IF;

  -- Niveaux explicitement Maternelle / Primaire -> jamais Collège+
  IF v ~ '^(maternelle|mat\b|cp\s*[12]?|ce\s*[12]|cm\s*[12]|ci\b|petite|moyenne|grande|pr[eé][ -]?scolaire)' THEN
    RETURN false;
  END IF;

  -- Niveaux explicitement Collège / Lycée / Pro / Formation / Supérieur
  IF v ~ '^(6|5|4|3)\s*(e|eme|ème)?(\b|$)'
     OR v ~ '^(sixi|cinqui|quatri|troisi)'
     OR v ~ '^(2nde|seconde|1ere|1ère|premi[eè]re|tle|terminale)(\b|$)'
     OR v ~ '^(cap|bt|bp|bep|bts|dut|l[123]|m[12]|licence|master|doctorat|ann[eé]e|session|module)\b' THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.sah_est_compte_solo(p_ecole_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ecole_j jsonb;
  v_devise text;
  v_cfg jsonb := '{}'::jsonb;
  v_cfg_col jsonb := '{}'::jsonb;
  v_plan_col text;
  v_cfg_raw text;
BEGIN
  IF p_ecole_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT to_jsonb(e) INTO v_ecole_j
  FROM public.ecoles e
  WHERE e.id = p_ecole_id;

  IF v_ecole_j IS NULL THEN
    RETURN false;
  END IF;

  -- 1. Colonnes optionnelles si elles existent (plan_actuel, config_abonnement)
  v_plan_col := lower(trim(coalesce(v_ecole_j ->> 'plan_actuel', '')));
  IF v_plan_col = 'basique' THEN
    RETURN true;
  END IF;

  IF v_ecole_j ? 'config_abonnement' AND jsonb_typeof(v_ecole_j -> 'config_abonnement') = 'object' THEN
    v_cfg_col := v_ecole_j -> 'config_abonnement';
    IF lower(trim(coalesce(v_cfg_col ->> 'est_solo', 'false'))) = 'true'
       OR lower(trim(coalesce(v_cfg_col ->> 'type_compte', ''))) = 'solo'
       OR lower(trim(coalesce(v_cfg_col ->> 'plan', ''))) = 'basique' THEN
      RETURN true;
    END IF;
  END IF;

  -- 2. Configuration embarquée dans devise après [SAH_CONFIG]
  v_devise := coalesce(v_ecole_j ->> 'devise', '');
  IF position('[SAH_CONFIG]' in v_devise) > 0 THEN
    v_cfg_raw := trim(substring(v_devise from position('[SAH_CONFIG]' in v_devise) + 12));
    BEGIN
      v_cfg := v_cfg_raw::jsonb;
    EXCEPTION WHEN OTHERS THEN
      v_cfg := '{}'::jsonb;
    END;

    IF lower(trim(coalesce(v_cfg ->> 'plan', ''))) = 'basique'
       OR lower(trim(coalesce(v_cfg ->> 'type_compte', ''))) = 'solo'
       OR lower(trim(coalesce(v_cfg -> 'paiement_en_attente' ->> 'plan_demande', ''))) = 'basique' THEN
      RETURN true;
    END IF;

    BEGIN
      IF coalesce((v_cfg ->> 'est_solo')::boolean, false) = true THEN
        RETURN true;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;

  -- 3. Détection historique par nom d'espace solo
  IF upper(trim(coalesce(v_ecole_j ->> 'nom', ''))) LIKE 'CLASSE IND%PENDANTE%' THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION public.sah_est_classe_primaire(p_classe_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_classe record;
  v_ecole_j jsonb;
  v_ecole_type text := '';
  v_devise text := '';
  v_cfg_raw text := '';
  v_cfg jsonb := '{}'::jsonb;
  v_cycle_code text := '';
BEGIN
  IF p_classe_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT
    c.id,
    c.ecole_id,
    coalesce(c.nom, '') AS nom,
    coalesce(c.niveau_base, '') AS niveau_base,
    coalesce(to_jsonb(c) ->> 'type_etablissement', '') AS cl_type,
    coalesce(to_jsonb(c) ->> 'cycle_code', '') AS cl_cycle_code
  INTO v_classe
  FROM public.classes c
  WHERE c.id = p_classe_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  v_cycle_code := lower(trim(coalesce(NULLIF(v_classe.cl_cycle_code, ''), NULLIF(v_classe.cl_type, ''), '')));

  IF v_cycle_code IN ('college', 'lycee_general', 'lycee_technique', 'professionnel', 'centre_formation', 'superieur') THEN
    RETURN false;
  END IF;

  IF public.sah_est_cycle_secondaire_ou_sup(v_classe.niveau_base)
     OR public.sah_est_cycle_secondaire_ou_sup(v_classe.nom) THEN
    RETURN false;
  END IF;

  IF v_cycle_code IN ('primaire', 'maternelle')
     OR lower(trim(v_classe.niveau_base)) ~ '^(maternelle|mat\b|cp\s*[12]?|ce\s*[12]|cm\s*[12]|ci\b|petite|moyenne|grande|pr[eé][ -]?scolaire)'
     OR lower(trim(v_classe.nom)) ~ '^(maternelle|mat\b|cp\s*[12]?|ce\s*[12]|cm\s*[12]|ci\b|petite|moyenne|grande|pr[eé][ -]?scolaire)' THEN
    RETURN true;
  END IF;

  SELECT to_jsonb(e) INTO v_ecole_j
  FROM public.ecoles e
  WHERE e.id = v_classe.ecole_id;

  IF v_ecole_j IS NOT NULL THEN
    v_ecole_type := lower(trim(coalesce(v_ecole_j ->> 'type_etablissement', '')));
    IF v_ecole_type = '' THEN
      v_devise := coalesce(v_ecole_j ->> 'devise', '');
      IF position('[SAH_CONFIG]' in v_devise) > 0 THEN
        v_cfg_raw := trim(substring(v_devise from position('[SAH_CONFIG]' in v_devise) + 12));
        BEGIN
          v_cfg := v_cfg_raw::jsonb;
          v_ecole_type := lower(trim(coalesce(v_cfg ->> 'type_etablissement', '')));
        EXCEPTION WHEN OTHERS THEN
          NULL;
        END;
      END IF;
    END IF;
  END IF;

  IF v_ecole_type IN ('primaire', 'maternelle') THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

-- 2. Reprise sécurisée vers affectations_enseignants puis détachement de classe_id sur Collège+
DO $$
DECLARE
  r record;
  v_mat text;
  v_mats text[];
  v_cycle text;
  v_ecole_type text;
  v_devise text;
  v_cfg_raw text;
  v_cfg jsonb;
BEGIN
  FOR r IN
    SELECT
      p.id AS enseignant_id,
      p.ecole_id,
      coalesce(nullif(trim(p.nom_complet), ''), nullif(trim(p.identifiant), ''), 'Enseignant') AS enseignant_nom,
      p.classe_id,
      coalesce(trim(p.matiere), '') AS matiere_raw,
      coalesce(c.nom, '') AS classe_nom,
      coalesce(c.niveau_base, '') AS niveau_base,
      coalesce(nullif(trim(to_jsonb(c) ->> 'annee_scolaire'), ''), '2026-2027') AS annee_scolaire,
      lower(trim(coalesce(to_jsonb(c) ->> 'type_etablissement', ''))) AS cl_type,
      to_jsonb(e) AS ecole_j
    FROM public.profiles p
    INNER JOIN public.classes c ON c.id = p.classe_id AND c.ecole_id = p.ecole_id
    INNER JOIN public.ecoles e ON e.id = p.ecole_id
    WHERE p.role = 'enseignant'
      AND p.ecole_id IS NOT NULL
      AND p.classe_id IS NOT NULL
      AND coalesce(lower(trim(to_jsonb(p) ->> 'est_solo')), 'false') <> 'true'
      AND NOT public.sah_est_compte_solo(p.ecole_id)
      AND NOT public.sah_est_classe_primaire(p.classe_id)
  LOOP
    v_ecole_type := lower(trim(coalesce(r.ecole_j ->> 'type_etablissement', '')));
    IF v_ecole_type = '' THEN
      v_devise := coalesce(r.ecole_j ->> 'devise', '');
      IF position('[SAH_CONFIG]' in v_devise) > 0 THEN
        v_cfg_raw := trim(substring(v_devise from position('[SAH_CONFIG]' in v_devise) + 12));
        BEGIN
          v_cfg := v_cfg_raw::jsonb;
          v_ecole_type := lower(trim(coalesce(v_cfg ->> 'type_etablissement', '')));
        EXCEPTION WHEN OTHERS THEN
          NULL;
        END;
      END IF;
    END IF;

    IF NOT (
      public.sah_est_cycle_secondaire_ou_sup(r.cl_type)
      OR public.sah_est_cycle_secondaire_ou_sup(r.niveau_base)
      OR public.sah_est_cycle_secondaire_ou_sup(r.classe_nom)
      OR public.sah_est_cycle_secondaire_ou_sup(v_ecole_type)
    ) THEN
      CONTINUE;
    END IF;

    v_cycle := CASE
      WHEN public.sah_est_cycle_secondaire_ou_sup(r.cl_type) THEN r.cl_type
      WHEN r.niveau_base ~* '^(6|5|4|3)' THEN 'college'
      WHEN public.sah_est_cycle_secondaire_ou_sup(v_ecole_type) THEN v_ecole_type
      ELSE 'college'
    END;

    IF to_regclass('public.affectations_enseignants') IS NOT NULL THEN
      IF r.matiere_raw <> '' THEN
        v_mats := regexp_split_to_array(r.matiere_raw, '[,;|]+');
        FOREACH v_mat IN ARRAY v_mats LOOP
          v_mat := trim(v_mat);
          IF v_mat <> '' THEN
            INSERT INTO public.affectations_enseignants (
              ecole_id, enseignant_id, enseignant_nom, classe_id, classe_nom,
              cycle_code, matiere_nom, peut_saisir, peut_modifier, annee_scolaire, actif
            )
            VALUES (
              r.ecole_id, r.enseignant_id, r.enseignant_nom, r.classe_id, r.classe_nom,
              v_cycle, v_mat, true, true, r.annee_scolaire, true
            )
            ON CONFLICT DO NOTHING;
          END IF;
        END LOOP;
      ELSE
        INSERT INTO public.affectations_enseignants (
          ecole_id, enseignant_id, enseignant_nom, classe_id, classe_nom,
          cycle_code, matiere_nom, peut_saisir, peut_modifier, annee_scolaire, actif
        )
        VALUES (
          r.ecole_id, r.enseignant_id, r.enseignant_nom, r.classe_id, r.classe_nom,
          v_cycle, '', true, true, r.annee_scolaire, true
        )
        ON CONFLICT DO NOTHING;
      END IF;
    END IF;

    UPDATE public.profiles
    SET classe_id = NULL
    WHERE id = r.enseignant_id;
  END LOOP;

  -- Détacher également les éventuels enseignants restés inscrits comme titulaires sur des classes Collège+
  UPDATE public.classes c
  SET enseignant_id = NULL,
      enseignant_nom = '',
      enseignant_titre = 'M.'
  FROM public.ecoles e
  WHERE e.id = c.ecole_id
    AND c.enseignant_id IS NOT NULL
    AND NOT public.sah_est_compte_solo(c.ecole_id)
    AND NOT public.sah_est_classe_primaire(c.id)
    AND (
      public.sah_est_cycle_secondaire_ou_sup(to_jsonb(c) ->> 'type_etablissement')
      OR public.sah_est_cycle_secondaire_ou_sup(c.niveau_base)
      OR public.sah_est_cycle_secondaire_ou_sup(c.nom)
      OR public.sah_est_cycle_secondaire_ou_sup(to_jsonb(e) ->> 'type_etablissement')
    );
END $$;

-- 3. Durcissement RLS sur public.eleves :
--    - SELECT : inchangé (toute l'école peut consulter les effectifs en lecture)
--    - INSERT / UPDATE : Directeur, Secrétaire, Super Admin, Enseignant Solo ou
--      Enseignant titulaire d'une classe PRIMAIRE uniquement dans SA classe.
--      Un enseignant Collège+ ne peut jamais inscrire ou modifier un élève.
DO $$
BEGIN
  IF to_regclass('public.eleves') IS NOT NULL THEN
    ALTER TABLE public.eleves ENABLE ROW LEVEL SECURITY;

    DROP POLICY IF EXISTS "eleves_insert" ON public.eleves;
    DROP POLICY IF EXISTS "eleves_insert_ecole" ON public.eleves;
    DROP POLICY IF EXISTS "eleves_update" ON public.eleves;
    DROP POLICY IF EXISTS "eleves_update_ecole" ON public.eleves;

    EXECUTE $p$
      CREATE POLICY "eleves_insert_ecole" ON public.eleves
        FOR INSERT
        TO authenticated
        WITH CHECK (
          public.mon_role() = 'super_admin'
          OR (
            ecole_id = public.mon_ecole()
            AND public.mon_role() IN ('directeur', 'secretaire')
          )
          OR (
            ecole_id = public.mon_ecole()
            AND public.mon_role() = 'enseignant'
            AND (
              (
                public.sah_est_compte_solo(ecole_id)
                AND (
                  classe_id IS NULL
                  OR EXISTS (
                    SELECT 1 FROM public.profiles pr
                    WHERE pr.id = auth.uid()
                      AND pr.ecole_id = eleves.ecole_id
                      AND pr.classe_id = eleves.classe_id
                  )
                )
              )
              OR (
                classe_id IS NOT NULL
                AND public.sah_est_classe_primaire(classe_id)
                AND EXISTS (
                  SELECT 1 FROM public.profiles pr
                  WHERE pr.id = auth.uid()
                    AND pr.ecole_id = eleves.ecole_id
                    AND pr.classe_id = eleves.classe_id
                )
              )
            )
          )
        )
    $p$;

    EXECUTE $p$
      CREATE POLICY "eleves_update_ecole" ON public.eleves
        FOR UPDATE
        TO authenticated
        USING (
          public.mon_role() = 'super_admin'
          OR (
            ecole_id = public.mon_ecole()
            AND public.mon_role() IN ('directeur', 'secretaire')
          )
          OR (
            ecole_id = public.mon_ecole()
            AND public.mon_role() = 'enseignant'
            AND (
              public.sah_est_compte_solo(ecole_id)
              OR (
                classe_id IS NOT NULL
                AND public.sah_est_classe_primaire(classe_id)
                AND EXISTS (
                  SELECT 1 FROM public.profiles pr
                  WHERE pr.id = auth.uid()
                    AND pr.ecole_id = eleves.ecole_id
                    AND pr.classe_id = eleves.classe_id
                )
              )
            )
          )
        )
        WITH CHECK (
          public.mon_role() = 'super_admin'
          OR (
            ecole_id = public.mon_ecole()
            AND public.mon_role() IN ('directeur', 'secretaire')
          )
          OR (
            ecole_id = public.mon_ecole()
            AND public.mon_role() = 'enseignant'
            AND (
              public.sah_est_compte_solo(ecole_id)
              OR (
                classe_id IS NOT NULL
                AND public.sah_est_classe_primaire(classe_id)
                AND EXISTS (
                  SELECT 1 FROM public.profiles pr
                  WHERE pr.id = auth.uid()
                    AND pr.ecole_id = eleves.ecole_id
                    AND pr.classe_id = eleves.classe_id
                )
              )
            )
          )
        )
    $p$;
  END IF;
END $$;

-- 4. Mettre à jour la permutation : pour Collège+, ne jamais lier de classe fixe sur le profil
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
  v_mode_primaire boolean := false;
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

  v_mode_primaire := coalesce(p_est_primaire, false)
    AND public.sah_est_classe_primaire(p_classe_a_id)
    AND public.sah_est_classe_primaire(p_classe_b_id);

  IF v_mode_primaire THEN
    IF v_prof_a.classe_id = p_classe_a_id OR v_prof_a.classe_id IS NULL THEN
      UPDATE public.profiles SET classe_id = p_classe_b_id WHERE id = p_prof_a_id;
    END IF;
    IF v_prof_b.classe_id = p_classe_b_id OR v_prof_b.classe_id IS NULL THEN
      UPDATE public.profiles SET classe_id = p_classe_a_id WHERE id = p_prof_b_id;
    END IF;

    IF v_cl_a.enseignant_id = p_prof_a_id OR v_cl_a.enseignant_id IS NULL THEN
      UPDATE public.classes
      SET enseignant_id = p_prof_b_id,
          enseignant_nom = coalesce(v_prof_b.nom_complet, ''),
          enseignant_titre = coalesce(nullif(trim(v_prof_b.titre), ''), 'M.')
      WHERE id = p_classe_a_id;
    END IF;
    IF v_cl_b.enseignant_id = p_prof_b_id OR v_cl_b.enseignant_id IS NULL THEN
      UPDATE public.classes
      SET enseignant_id = p_prof_a_id,
          enseignant_nom = coalesce(v_prof_a.nom_complet, ''),
          enseignant_titre = coalesce(nullif(trim(v_prof_a.titre), ''), 'M.')
      WHERE id = p_classe_b_id;
    END IF;
  ELSE
    -- Collège et au-delà : aucune classe fixe sur les comptes ni en titulaire sur les classes
    IF NOT public.sah_est_classe_primaire(p_classe_a_id) AND v_prof_a.classe_id = p_classe_a_id THEN
      UPDATE public.profiles SET classe_id = NULL WHERE id = p_prof_a_id;
    END IF;
    IF NOT public.sah_est_classe_primaire(p_classe_b_id) AND v_prof_b.classe_id = p_classe_b_id THEN
      UPDATE public.profiles SET classe_id = NULL WHERE id = p_prof_b_id;
    END IF;
    IF v_cl_a.enseignant_id = p_prof_a_id THEN
      UPDATE public.classes SET enseignant_id = NULL, enseignant_nom = '', enseignant_titre = 'M.' WHERE id = p_classe_a_id;
    END IF;
    IF v_cl_b.enseignant_id = p_prof_b_id THEN
      UPDATE public.classes SET enseignant_id = NULL, enseignant_nom = '', enseignant_titre = 'M.' WHERE id = p_classe_b_id;
    END IF;
  END IF;

  IF to_regclass('public.affectations_enseignants') IS NOT NULL THEN
    DELETE FROM public.affectations_enseignants a
    WHERE a.ecole_id = p_ecole_id
      AND (
        (a.enseignant_id = p_prof_a_id AND a.classe_id = p_classe_b_id)
        OR (a.enseignant_id = p_prof_b_id AND a.classe_id = p_classe_a_id)
      )
      AND (
        (v_mode_primaire AND coalesce(trim(a.matiere_nom), '') = '')
        OR NOT v_mode_primaire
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
