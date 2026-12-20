-- ============================================================
-- 24. SYSTÈME ANTI-DOUBLONS, IDEMPOTENCE, ARCHIVAGE LOGIQUE
--     & FUSION SÉCURISÉE — SAH GESTION SCOLAIRE (SUPABASE)
-- Fichier : sql/24_anti_doublons_securite.sql
-- À exécuter dans la console Supabase : SQL Editor
-- ============================================================
-- RÈGLE ABSOLUE :
-- - 100 % ADDITIF : aucune table ou donnée existante n'est supprimée.
-- - Indépendance stricte de chaque établissement (ecole_id).
-- - Prise en compte OBLIGATOIRE du sexe dans l'unicité des élèves.
-- - Les réinscriptions d'une année scolaire à une autre restent autorisées.
-- - Transactions SQL atomiques contre les enregistrements simultanés.
-- ============================================================

-- ─── 1. COLONNES ADDITIVES (ARCHIVAGE LOGIQUE & IDEMPOTENCE) ───

ALTER TABLE public.eleves
  ADD COLUMN IF NOT EXISTS archived_at timestamptz,
  ADD COLUMN IF NOT EXISTS archived_by uuid,
  ADD COLUMN IF NOT EXISTS merged_into_id uuid,
  ADD COLUMN IF NOT EXISTS idempotency_key text;

ALTER TABLE public.ecoles
  ADD COLUMN IF NOT EXISTS archived_at timestamptz;

ALTER TABLE public.paiements_abonnements
  ADD COLUMN IF NOT EXISTS idempotency_key text;

-- ─── 2. INDEX UNIQUES PARTIELS (GARDE SERVEUR ANTI-CONCURRENCE) ───

-- 2.1 Établissements : empêche 2 établissements identiques (nom + lieu)
CREATE UNIQUE INDEX IF NOT EXISTS uq_ecoles_nom_lieu_actif
  ON public.ecoles (
    lower(trim(regexp_replace(nom, '\s+', ' ', 'g'))),
    lower(trim(coalesce(lieu, '')))
  )
  WHERE archived_at IS NULL;

-- 2.2 Classes : empêche 2 classes identiques dans le même établissement et la même année scolaire
CREATE UNIQUE INDEX IF NOT EXISTS uq_classes_ecole_nom_annee
  ON public.classes (
    ecole_id,
    lower(trim(regexp_replace(nom, '\s+', ' ', 'g'))),
    lower(trim(coalesce(annee_scolaire, '2026-2027')))
  );

-- 2.3 Élèves : unicité stricte par (ecole_id, annee_scolaire, nom, SEXE, date_naissance)
-- IMPORTANT : un garçon (M) et une fille (F) avec le même nom et la même date sont TOUS DEUX autorisés.
-- Un même élève inscrit dans deux années scolaires différentes est TOUJOURS autorisé.
CREATE UNIQUE INDEX IF NOT EXISTS uq_eleves_ecole_annee_identite_sexe
  ON public.eleves (
    ecole_id,
    lower(trim(coalesce(annee_scolaire, '2026-2027'))),
    lower(trim(regexp_replace(nom, '\s+', ' ', 'g'))),
    upper(coalesce(nullif(trim(sexe), ''), 'M')),
    date_naissance
  )
  WHERE date_naissance IS NOT NULL AND archived_at IS NULL;

-- 2.4 Élèves : clé d'idempotence (protège contre les doubles soumissions simultanées)
CREATE UNIQUE INDEX IF NOT EXISTS uq_eleves_idempotency
  ON public.eleves (ecole_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL AND idempotency_key <> '';

-- 2.5 Élèves : unicité du numéro_eleve / matricule dans un même établissement et une même année
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'eleves' AND column_name = 'numero_eleve'
  ) THEN
    EXECUTE $idx$
      CREATE UNIQUE INDEX IF NOT EXISTS uq_eleves_ecole_annee_numero
      ON public.eleves (
        ecole_id,
        lower(trim(coalesce(annee_scolaire, '2026-2027'))),
        upper(regexp_replace(trim(numero_eleve), '[^A-Za-z0-9]', '', 'g'))
      )
      WHERE numero_eleve IS NOT NULL AND trim(numero_eleve) <> '' AND archived_at IS NULL
    $idx$;
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'eleves' AND column_name = 'matricule'
  ) THEN
    EXECUTE $idx$
      CREATE UNIQUE INDEX IF NOT EXISTS uq_eleves_ecole_annee_matricule
      ON public.eleves (
        ecole_id,
        lower(trim(coalesce(annee_scolaire, '2026-2027'))),
        upper(regexp_replace(trim(matricule), '[^A-Za-z0-9]', '', 'g'))
      )
      WHERE matricule IS NOT NULL AND trim(matricule) <> '' AND archived_at IS NULL
    $idx$;
  END IF;
END $$;

-- 2.6 Paiements abonnements : empêche 2 paiements pour une même référence de transaction
CREATE UNIQUE INDEX IF NOT EXISTS uq_paiements_abo_reference
  ON public.paiements_abonnements (
    upper(regexp_replace(trim(reference_transaction), '[^A-Za-z0-9]', '', 'g'))
  )
  WHERE reference_transaction IS NOT NULL
    AND trim(reference_transaction) <> ''
    AND lower(coalesce(statut, '')) <> 'refuse';

CREATE UNIQUE INDEX IF NOT EXISTS uq_paiements_abo_idempotency
  ON public.paiements_abonnements (idempotency_key)
  WHERE idempotency_key IS NOT NULL AND idempotency_key <> '';

-- 2.7 Tables d'extension (sql/23) si elles existent déjà
DO $$
BEGIN
  IF to_regclass('public.series') IS NOT NULL THEN
    EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS uq_series_ecole_code ON public.series (ecole_id, upper(regexp_replace(trim(code), ''[^A-Za-z0-9]'', '''', ''g''))) WHERE trim(code) <> ''''';
  END IF;

  IF to_regclass('public.filieres') IS NOT NULL THEN
    EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS uq_filieres_ecole_nom ON public.filieres (ecole_id, lower(trim(regexp_replace(nom, ''\s+'', '' '', ''g''))))';
  END IF;

  IF to_regclass('public.matieres_referentiel') IS NOT NULL THEN
    EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS uq_matieres_ref_ecole_nom_type ON public.matieres_referentiel (ecole_id, lower(trim(regexp_replace(nom, ''\s+'', '' '', ''g''))), lower(coalesce(type_cours, ''theorique'')))';
  END IF;

  IF to_regclass('public.modules_formation') IS NOT NULL THEN
    EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS uq_modules_form_ecole_nom ON public.modules_formation (ecole_id, formation_id, lower(trim(regexp_replace(nom, ''\s+'', '' '', ''g''))))';
  END IF;

  IF to_regclass('public.paiements_eleves') IS NOT NULL THEN
    EXECUTE 'CREATE UNIQUE INDEX IF NOT EXISTS uq_paiements_eleves_ecole_ref ON public.paiements_eleves (ecole_id, upper(regexp_replace(trim(reference_recu), ''[^A-Za-z0-9]'', '''', ''g''))) WHERE reference_recu IS NOT NULL AND trim(reference_recu) <> ''''';
  END IF;
END $$;

-- ─── 3. TABLE D'AUDIT DES DOUBLONS, FUSIONS & ARCHIVAGES ───────

CREATE TABLE IF NOT EXISTS public.historique_doublons_fusions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  type_action text NOT NULL, -- 'fusion_eleves' | 'archivage_eleve' | 'blocage_doublon' | 'confirmation_homonyme'
  entite_type text NOT NULL DEFAULT 'eleve',
  principal_id uuid,
  doublon_id uuid,
  details jsonb DEFAULT '{}'::jsonb,
  auteur_id uuid,
  auteur_nom text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hist_doublons_ecole ON public.historique_doublons_fusions(ecole_id, created_at DESC);

ALTER TABLE public.historique_doublons_fusions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "hist_doublons_select" ON public.historique_doublons_fusions;
CREATE POLICY "hist_doublons_select" ON public.historique_doublons_fusions FOR SELECT USING (
  public.mon_role() = 'super_admin'
  OR (ecole_id = public.mon_ecole() AND public.mon_role() IN ('directeur', 'secretaire'))
);

DROP POLICY IF EXISTS "hist_doublons_insert" ON public.historique_doublons_fusions;
CREATE POLICY "hist_doublons_insert" ON public.historique_doublons_fusions FOR INSERT WITH CHECK (
  public.mon_role() = 'super_admin'
  OR (ecole_id = public.mon_ecole() AND public.mon_role() IN ('directeur', 'secretaire'))
);

-- ─── 4. RPC TRANSACTIONNELLE : FUSION SÉCURISÉE MÊME ÉCOLE ────

CREATE OR REPLACE FUNCTION public.fusionner_eleves_meme_ecole(
  p_ecole_id uuid,
  p_principal_id uuid,
  p_doublon_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_ecole_user uuid;
  v_principal public.eleves;
  v_doublon public.eleves;
  v_notes_transferees integer := 0;
  v_absences_transferees integer := 0;
BEGIN
  v_role := public.mon_role();
  v_ecole_user := public.mon_ecole();

  IF v_role NOT IN ('super_admin', 'directeur', 'secretaire') THEN
    RAISE EXCEPTION 'Action réservée à la direction, au secrétariat ou au Super Admin.';
  END IF;

  IF v_role <> 'super_admin' AND v_ecole_user IS DISTINCT FROM p_ecole_id THEN
    RAISE EXCEPTION 'Fusion interdite : vous ne pouvez agir que dans votre propre établissement.';
  END IF;

  IF p_principal_id = p_doublon_id THEN
    RAISE EXCEPTION 'Impossible de fusionner une fiche avec elle-même.';
  END IF;

  -- Verrou transactionnel ordonné pour éviter tout interblocage
  SELECT * INTO v_principal FROM public.eleves WHERE id = p_principal_id FOR UPDATE;
  SELECT * INTO v_doublon FROM public.eleves WHERE id = p_doublon_id FOR UPDATE;

  IF v_principal.id IS NULL OR v_doublon.id IS NULL THEN
    RAISE EXCEPTION 'Une des deux fiches élèves est introuvable.';
  END IF;

  IF v_principal.ecole_id <> p_ecole_id OR v_doublon.ecole_id <> p_ecole_id THEN
    RAISE EXCEPTION 'Fusion interdite : les deux élèves doivent appartenir au même établissement.';
  END IF;

  -- Compléter les champs vides de la fiche principale sans écraser les données existantes
  UPDATE public.eleves SET
    date_naissance = coalesce(date_naissance, v_doublon.date_naissance),
    matricule = coalesce(nullif(matricule, ''), v_doublon.matricule)
  WHERE id = p_principal_id AND ecole_id = p_ecole_id;

  -- Transférer les notes non conflictuelles vers la fiche principale
  WITH moved AS (
    UPDATE public.notes n_dup
    SET eleve_id = p_principal_id
    WHERE n_dup.eleve_id = p_doublon_id
      AND n_dup.ecole_id = p_ecole_id
      AND NOT EXISTS (
        SELECT 1 FROM public.notes n_prin
        WHERE n_prin.eleve_id = p_principal_id
          AND n_prin.periode = n_dup.periode
          AND n_prin.matiere = n_dup.matiere
          AND n_prin.type_note = n_dup.type_note
      )
    RETURNING 1
  )
  SELECT count(*) INTO v_notes_transferees FROM moved;

  -- Transférer les absences
  WITH moved_abs AS (
    UPDATE public.absences
    SET eleve_id = p_principal_id
    WHERE eleve_id = p_doublon_id AND ecole_id = p_ecole_id
    RETURNING 1
  )
  SELECT count(*) INTO v_absences_transferees FROM moved_abs;

  -- Transférer paiements / stages / transferts si les tables existent
  IF to_regclass('public.paiements_eleves') IS NOT NULL THEN
    EXECUTE 'UPDATE public.paiements_eleves SET eleve_id = $1 WHERE eleve_id = $2 AND ecole_id = $3'
      USING p_principal_id, p_doublon_id, p_ecole_id;
  END IF;

  IF to_regclass('public.stages') IS NOT NULL THEN
    EXECUTE 'UPDATE public.stages SET eleve_id = $1 WHERE eleve_id = $2 AND ecole_id = $3'
      USING p_principal_id, p_doublon_id, p_ecole_id;
  END IF;

  IF to_regclass('public.transferts_eleves') IS NOT NULL THEN
    EXECUTE 'UPDATE public.transferts_eleves SET eleve_id = $1 WHERE eleve_id = $2 AND ecole_id = $3'
      USING p_principal_id, p_doublon_id, p_ecole_id;
  END IF;

  -- Archivage logique de la fiche doublon (jamais de suppression définitive)
  UPDATE public.eleves SET
    archived_at = now(),
    archived_by = auth.uid(),
    merged_into_id = p_principal_id
  WHERE id = p_doublon_id AND ecole_id = p_ecole_id;

  -- Historisation
  INSERT INTO public.historique_doublons_fusions (
    ecole_id, type_action, entite_type, principal_id, doublon_id, details, auteur_id
  ) VALUES (
    p_ecole_id,
    'fusion_eleves',
    'eleve',
    p_principal_id,
    p_doublon_id,
    jsonb_build_object(
      'principal_nom', v_principal.nom,
      'doublon_nom', v_doublon.nom,
      'notes_transferees', v_notes_transferees,
      'absences_transferees', v_absences_transferees
    ),
    auth.uid()
  );

  RETURN json_build_object(
    'ok', true,
    'principal_id', p_principal_id,
    'doublon_id', p_doublon_id,
    'notes_transferees', v_notes_transferees,
    'absences_transferees', v_absences_transferees
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.fusionner_eleves_meme_ecole(uuid, uuid, uuid) TO authenticated, service_role;

-- ─── 5. SÉCURISATION DES RPC DE CRÉATION (ÉCOLE & CLASSE) ─────

CREATE OR REPLACE FUNCTION public.creer_nouvelle_ecole(
  p_nom text,
  p_lieu text default '',
  p_telephone text default '',
  p_iepp text default '',
  p_devise text default 'F CFA',
  p_dre text default ''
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
BEGIN
  v_nom_norm := trim(regexp_replace(upper(coalesce(p_nom, '')), '\s+', ' ', 'g'));
  v_lieu_norm := trim(coalesce(p_lieu, ''));

  IF v_nom_norm = '' THEN
    RAISE EXCEPTION 'Le nom de l''établissement est requis.';
  END IF;

  -- Prévention serveur de doublon d'établissement
  IF EXISTS (
    SELECT 1 FROM public.ecoles
    WHERE archived_at IS NULL
      AND lower(trim(regexp_replace(nom, '\s+', ' ', 'g'))) = lower(v_nom_norm)
      AND lower(trim(coalesce(lieu, ''))) = lower(v_lieu_norm)
  ) THEN
    RAISE EXCEPTION 'Un établissement nommé "%" (%) existe déjà.', v_nom_norm, coalesce(nullif(v_lieu_norm, ''), 'même localité');
  END IF;

  INSERT INTO public.ecoles (nom, lieu, telephone, iepp, devise, dre)
  VALUES (v_nom_norm, v_lieu_norm, coalesce(p_telephone, ''), coalesce(p_iepp, ''), coalesce(p_devise, 'F CFA'), coalesce(p_dre, ''))
  RETURNING * INTO v_ecole;

  RETURN row_to_json(v_ecole);
END;
$$;

GRANT EXECUTE ON FUNCTION public.creer_nouvelle_ecole(text, text, text, text, text, text) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.creer_nouvelle_classe(
  p_ecole_id uuid,
  p_niveau_base text,
  p_suffixe text default '',
  p_annee_scolaire text default '2026-2027'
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
BEGIN
  IF p_suffixe IS NOT NULL AND trim(p_suffixe) <> '' THEN
    v_nom := trim(p_niveau_base) || ' ' || trim(p_suffixe);
  ELSE
    v_nom := trim(p_niveau_base);
  END IF;
  v_annee := coalesce(nullif(trim(p_annee_scolaire), ''), '2026-2027');

  IF EXISTS (
    SELECT 1 FROM public.classes
    WHERE ecole_id = p_ecole_id
      AND lower(trim(regexp_replace(nom, '\s+', ' ', 'g'))) = lower(trim(regexp_replace(v_nom, '\s+', ' ', 'g')))
      AND lower(trim(coalesce(annee_scolaire, '2026-2027'))) = lower(v_annee)
  ) THEN
    RAISE EXCEPTION 'La classe "%" existe déjà dans cet établissement pour l''année %.', v_nom, v_annee;
  END IF;

  INSERT INTO public.classes (ecole_id, nom, niveau_base, annee_scolaire)
  VALUES (p_ecole_id, v_nom, p_niveau_base, v_annee)
  RETURNING * INTO v_classe;

  RETURN row_to_json(v_classe);
END;
$$;

GRANT EXECUTE ON FUNCTION public.creer_nouvelle_classe(uuid, text, text, text) TO anon, authenticated, service_role;

-- Recharger immédiatement le cache de schéma PostgREST
NOTIFY pgrst, 'reload schema';
