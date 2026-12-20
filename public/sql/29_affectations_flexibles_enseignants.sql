-- ============================================================
--  SAH GESTION SCOLAIRE — MIGRATION 29
--  AFFECTATIONS FLEXIBLES DES ENSEIGNANTS & FORMATEURS
--  (Collège, Lycée général, Lycée technique, Professionnel,
--   Supérieur, Centres de formation — 100 % additif, zéro perte)
-- ============================================================

-- 1. Garantir l'existence de la table (déjà créée par sql/23)
CREATE TABLE IF NOT EXISTS public.affectations_enseignants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  enseignant_id uuid NOT NULL,
  enseignant_nom text DEFAULT '',
  classe_id uuid REFERENCES public.classes(id) ON DELETE CASCADE,
  matiere_nom text DEFAULT '',
  peut_saisir boolean DEFAULT true,
  peut_modifier boolean DEFAULT true,
  annee_scolaire text DEFAULT '2026-2027',
  created_at timestamptz DEFAULT now()
);

-- 2. Ajouter les colonnes complémentaires sans modifier les données existantes
ALTER TABLE public.affectations_enseignants
  ADD COLUMN IF NOT EXISTS cycle_code text DEFAULT '',
  ADD COLUMN IF NOT EXISTS classe_nom text DEFAULT '',
  ADD COLUMN IF NOT EXISTS matiere_nom text DEFAULT '',
  ADD COLUMN IF NOT EXISTS peut_saisir boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS peut_modifier boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS annee_scolaire text DEFAULT '2026-2027',
  ADD COLUMN IF NOT EXISTS actif boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz DEFAULT now();

-- 3. Index de performance & unicité logique anti-doublon d'affectation
--    Autorise :
--      - 1 enseignant -> plusieurs classes
--      - 1 enseignant -> plusieurs matières dans la même classe
--      - 1 matière    -> plusieurs enseignants selon les classes
--    Interdit uniquement la saisie en double exacte :
--      (école + enseignant + classe + matière + année scolaire)
CREATE INDEX IF NOT EXISTS idx_aff_ens_ecole_prof
  ON public.affectations_enseignants(ecole_id, enseignant_id);

CREATE INDEX IF NOT EXISTS idx_aff_ens_ecole_classe
  ON public.affectations_enseignants(ecole_id, classe_id);

CREATE INDEX IF NOT EXISTS idx_aff_ens_annee
  ON public.affectations_enseignants(ecole_id, annee_scolaire);

CREATE UNIQUE INDEX IF NOT EXISTS idx_aff_ens_unique_attribution
  ON public.affectations_enseignants(
    ecole_id,
    enseignant_id,
    COALESCE(classe_id::text, ''),
    LOWER(TRIM(COALESCE(matiere_nom, ''))),
    COALESCE(NULLIF(TRIM(annee_scolaire), ''), '2026-2027')
  );

-- 4. Reprise automatique NON DESTRUCTIVE des affectations existantes (profiles.classe_id / matiere)
--    Ne crée aucun doublon de profil et n'écrase aucune donnée existante.
DO $$
DECLARE
  r record;
  v_mat text;
  v_mats text[];
  v_cycle text;
BEGIN
  FOR r IN
    SELECT
      p.id AS enseignant_id,
      p.ecole_id,
      COALESCE(NULLIF(TRIM(p.nom_complet), ''), NULLIF(TRIM(p.identifiant), ''), 'Enseignant') AS enseignant_nom,
      p.classe_id,
      COALESCE(TRIM(p.matiere), '') AS matiere_raw,
      c.nom AS classe_nom,
      COALESCE(NULLIF(TRIM(c.niveau_base), ''), '') AS niveau_base,
      COALESCE(NULLIF(TRIM(c.annee_scolaire), ''), '2026-2027') AS annee_scolaire,
      COALESCE(e.type_etablissement, '') AS type_etablissement
    FROM public.profiles p
    INNER JOIN public.classes c ON c.id = p.classe_id AND c.ecole_id = p.ecole_id
    INNER JOIN public.ecoles e ON e.id = p.ecole_id
    WHERE p.role = 'enseignant'
      AND p.ecole_id IS NOT NULL
      AND p.classe_id IS NOT NULL
  LOOP
    -- Déduire le cycle sans mélanger les configurations
    v_cycle := CASE
      WHEN r.niveau_base ~* '^(6e|5e|4e|3e|sixi|cinqui|quatri|troisi)' THEN 'college'
      WHEN r.niveau_base ~* '^(cp|ce|cm|ci|mat|petite|moyenne|grande|pré|pre)' THEN 'primaire'
      WHEN r.type_etablissement <> '' THEN LOWER(r.type_etablissement)
      ELSE 'autre'
    END;

    -- Gérer aussi les profils contenant plusieurs matières séparées par virgule ou point-virgule
    IF r.matiere_raw <> '' THEN
      v_mats := regexp_split_to_array(r.matiere_raw, '[,;|]+');
      FOREACH v_mat IN ARRAY v_mats LOOP
        v_mat := TRIM(v_mat);
        IF v_mat <> '' THEN
          INSERT INTO public.affectations_enseignants (
            ecole_id, enseignant_id, enseignant_nom, classe_id, classe_nom,
            cycle_code, matiere_nom, peut_saisir, peut_modifier, annee_scolaire, actif
          )
          VALUES (
            r.ecole_id, r.enseignant_id, r.enseignant_nom, r.classe_id, COALESCE(r.classe_nom, ''),
            v_cycle, v_mat, true, true, r.annee_scolaire, true
          )
          ON CONFLICT DO NOTHING;
        END IF;
      END LOOP;
    ELSE
      -- Enseignant titulaire sans matière précisée (ex: Primaire) : liaison classe uniquement
      INSERT INTO public.affectations_enseignants (
        ecole_id, enseignant_id, enseignant_nom, classe_id, classe_nom,
        cycle_code, matiere_nom, peut_saisir, peut_modifier, annee_scolaire, actif
      )
      VALUES (
        r.ecole_id, r.enseignant_id, r.enseignant_nom, r.classe_id, COALESCE(r.classe_nom, ''),
        v_cycle, '', true, true, r.annee_scolaire, true
      )
      ON CONFLICT DO NOTHING;
    END IF;
  END LOOP;
END $$;

-- 5. Sécurité RLS stricte par établissement et rôle
ALTER TABLE public.affectations_enseignants ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "affectations_enseignants_select_ecole" ON public.affectations_enseignants;
DROP POLICY IF EXISTS "affectations_enseignants_write_ecole" ON public.affectations_enseignants;
DROP POLICY IF EXISTS "aff_ens_select_strict" ON public.affectations_enseignants;
DROP POLICY IF EXISTS "aff_ens_insert_strict" ON public.affectations_enseignants;
DROP POLICY IF EXISTS "aff_ens_update_strict" ON public.affectations_enseignants;
DROP POLICY IF EXISTS "aff_ens_delete_strict" ON public.affectations_enseignants;

CREATE POLICY "aff_ens_select_strict" ON public.affectations_enseignants
  FOR SELECT TO authenticated
  USING (
    public.mon_role() = 'super_admin'
    OR enseignant_id = auth.uid()
    OR ecole_id = public.mon_ecole()
  );

CREATE POLICY "aff_ens_insert_strict" ON public.affectations_enseignants
  FOR INSERT TO authenticated
  WITH CHECK (
    public.mon_role() = 'super_admin'
    OR (ecole_id = public.mon_ecole() AND public.mon_role() IN ('directeur', 'secretaire'))
  );

CREATE POLICY "aff_ens_update_strict" ON public.affectations_enseignants
  FOR UPDATE TO authenticated
  USING (
    public.mon_role() = 'super_admin'
    OR (ecole_id = public.mon_ecole() AND public.mon_role() IN ('directeur', 'secretaire'))
  )
  WITH CHECK (
    public.mon_role() = 'super_admin'
    OR (ecole_id = public.mon_ecole() AND public.mon_role() IN ('directeur', 'secretaire'))
  );

CREATE POLICY "aff_ens_delete_strict" ON public.affectations_enseignants
  FOR DELETE TO authenticated
  USING (
    public.mon_role() = 'super_admin'
    OR (ecole_id = public.mon_ecole() AND public.mon_role() IN ('directeur', 'secretaire'))
  );

-- 6. Horodatage updated_at automatique
CREATE OR REPLACE FUNCTION public.sah_aff_ens_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_aff_ens_updated_at ON public.affectations_enseignants;
CREATE TRIGGER trg_aff_ens_updated_at
  BEFORE UPDATE ON public.affectations_enseignants
  FOR EACH ROW
  EXECUTE FUNCTION public.sah_aff_ens_touch_updated_at();

-- 7. Journalisation automatique dans SAH Security Center (si sql/28 est installé)
DO $$
BEGIN
  IF to_regprocedure('public.sah_trigger_audit_log()') IS NOT NULL THEN
    EXECUTE 'DROP TRIGGER IF EXISTS trg_audit_affectations_enseignants ON public.affectations_enseignants';
    EXECUTE 'CREATE TRIGGER trg_audit_affectations_enseignants
      AFTER INSERT OR UPDATE OR DELETE ON public.affectations_enseignants
      FOR EACH ROW EXECUTE FUNCTION public.sah_trigger_audit_log()';
  END IF;
END $$;
