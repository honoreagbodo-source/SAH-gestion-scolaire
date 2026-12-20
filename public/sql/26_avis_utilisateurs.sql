-- ============================================================================
-- MIGRATION ADDITIVE : AVIS ET NOTES (1 À 5 ÉTOILES) LORS DE LA DÉCONNEXION
-- Visibles exclusivement par le créateur / Super Admin (honoreagbodo@gmail.com)
-- À exécuter dans Supabase SQL Editor (sans aucune suppression de données)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.avis_utilisateurs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  user_nom TEXT,
  user_email TEXT,
  user_role TEXT,
  ecole_id UUID REFERENCES public.ecoles(id) ON DELETE SET NULL,
  ecole_nom TEXT,
  note INTEGER NOT NULL CHECK (note >= 1 AND note <= 5),
  commentaire TEXT,
  page_origine TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_avis_utilisateurs_created_at
  ON public.avis_utilisateurs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_avis_utilisateurs_note
  ON public.avis_utilisateurs (note);

ALTER TABLE public.avis_utilisateurs ENABLE ROW LEVEL SECURITY;

-- Tout utilisateur authentifié peut enregistrer sa propre note (1 à 5 étoiles)
DROP POLICY IF EXISTS "avis_utilisateurs_insert_authenticated" ON public.avis_utilisateurs;
CREATE POLICY "avis_utilisateurs_insert_authenticated"
  ON public.avis_utilisateurs
  FOR INSERT
  TO authenticated
  WITH CHECK (
    auth.uid() IS NOT NULL
    AND (user_id IS NULL OR user_id = auth.uid())
    AND note >= 1 AND note <= 5
  );

-- Lecture strictement réservée au créateur (Super Admin)
DROP POLICY IF EXISTS "avis_utilisateurs_select_super_admin" ON public.avis_utilisateurs;
CREATE POLICY "avis_utilisateurs_select_super_admin"
  ON public.avis_utilisateurs
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'super_admin'
    )
    OR LOWER(COALESCE(auth.jwt() ->> 'email', '')) = 'honoreagbodo@gmail.com'
  );

-- Suppression strictement réservée au créateur (Super Admin)
DROP POLICY IF EXISTS "avis_utilisateurs_delete_super_admin" ON public.avis_utilisateurs;
CREATE POLICY "avis_utilisateurs_delete_super_admin"
  ON public.avis_utilisateurs
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role = 'super_admin'
    )
    OR LOWER(COALESCE(auth.jwt() ->> 'email', '')) = 'honoreagbodo@gmail.com'
  );
