-- ============================================================================
-- 34_signature_directeur.sql
-- Ajoute la colonne signature_url pour stocker la signature PNG officielle
-- du directeur sur chaque établissement (optionnel : js/db.js dispose aussi
-- d'un repli automatique dans ecoles.devise [SAH_CONFIG]).
-- ============================================================================

ALTER TABLE public.ecoles
  ADD COLUMN IF NOT EXISTS signature_url text;

COMMENT ON COLUMN public.ecoles.signature_url IS
  'Signature PNG (DataURL optimisée ou URL) du directeur affichée automatiquement sur les bulletins officiels.';
