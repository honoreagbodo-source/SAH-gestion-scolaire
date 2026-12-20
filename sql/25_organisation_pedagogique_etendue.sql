-- ============================================================================
-- MIGRATION ADDITIVE : ORGANISATION PÉDAGOGIQUE ÉTENDUE
-- Lycées généraux, Lycées techniques, Établissements professionnels & Centres de formation
-- 100 % compatible Primaire & Collège — Aucune suppression de données
-- À exécuter dans Supabase SQL Editor
-- ============================================================================

-- 1. S'assurer que la colonne bareme_config (JSONB) existe sur ecoles
ALTER TABLE public.ecoles
  ADD COLUMN IF NOT EXISTS bareme_config JSONB DEFAULT '{}'::jsonb;

-- 2. Colonnes optionnelles de séparation pédagogique sur classes (sans impact sur l'existant)
ALTER TABLE public.classes
  ADD COLUMN IF NOT EXISTS type_etablissement TEXT,
  ADD COLUMN IF NOT EXISTS serie TEXT,
  ADD COLUMN IF NOT EXISTS filiere TEXT,
  ADD COLUMN IF NOT EXISTS formation TEXT;

-- 3. Table d'historique immuable (snapshots) des bulletins étendus par établissement / année / classe / période
CREATE TABLE IF NOT EXISTS public.pedagogie_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id UUID NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  annee_scolaire TEXT NOT NULL,
  classe_id UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  periode TEXT NOT NULL,
  type_etablissement TEXT NOT NULL,
  classe_code TEXT,
  serie_filiere TEXT,
  regles_matieres JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (ecole_id, annee_scolaire, classe_id, periode)
);

CREATE INDEX IF NOT EXISTS idx_pedagogie_snapshots_ecole_annee
  ON public.pedagogie_snapshots (ecole_id, annee_scolaire, classe_id);

-- 4. Isolation stricte multi-établissements via RLS
ALTER TABLE public.pedagogie_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "pedagogie_snapshots_select_same_school" ON public.pedagogie_snapshots;
CREATE POLICY "pedagogie_snapshots_select_same_school"
  ON public.pedagogie_snapshots
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (p.role = 'super_admin' OR p.ecole_id = pedagogie_snapshots.ecole_id)
    )
  );

DROP POLICY IF EXISTS "pedagogie_snapshots_write_direction" ON public.pedagogie_snapshots;
CREATE POLICY "pedagogie_snapshots_write_direction"
  ON public.pedagogie_snapshots
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (p.role = 'super_admin' OR (p.role IN ('directeur', 'secretaire') AND p.ecole_id = pedagogie_snapshots.ecole_id))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (p.role = 'super_admin' OR (p.role IN ('directeur', 'secretaire') AND p.ecole_id = pedagogie_snapshots.ecole_id))
    )
  );
