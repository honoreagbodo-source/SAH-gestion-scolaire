-- ============================================================
-- 19. VALIDATION MANUELLE DES PAIEMENTS & ENSEIGNANTS SOLO
-- Fichier : sql/19_validation_manuelle_paiements.sql
-- À exécuter dans votre console Supabase : SQL Editor
-- ============================================================

-- 1. Colonnes complémentaires (optionnelles et rétrocompatibles)
ALTER TABLE public.paiements_abonnements
  ADD COLUMN IF NOT EXISTS demandeur_nom text DEFAULT '',
  ADD COLUMN IF NOT EXISTS demandeur_email text DEFAULT '',
  ADD COLUMN IF NOT EXISTS motif_refus text DEFAULT '',
  ADD COLUMN IF NOT EXISTS date_validation timestamptz;

ALTER TABLE public.paiements_abonnements
  ALTER COLUMN statut SET DEFAULT 'en_attente';

-- 2. Politique d'insertion sécurisée :
--    - Le Super Admin peut insérer tout statut ('valide', 'en_attente', 'refuse')
--    - Les directeurs, comptables ET enseignants solo d'une école peuvent soumettre
--      uniquement des paiements en statut 'en_attente' pour leur propre établissement.
DROP POLICY IF EXISTS "creer paiement" ON public.paiements_abonnements;
DROP POLICY IF EXISTS "paiements_insert_ecole" ON public.paiements_abonnements;

CREATE POLICY "paiements_insert_ecole" ON public.paiements_abonnements
  FOR INSERT
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (
      ecole_id = mon_ecole()
      AND COALESCE(statut, 'en_attente') = 'en_attente'
      AND (user_id IS NULL OR user_id = auth.uid())
      AND (
        mon_role() IN ('directeur', 'comptable')
        OR (
          mon_role() = 'enseignant'
          AND NOT EXISTS (
            SELECT 1 FROM public.profiles d
            WHERE d.ecole_id = paiements_abonnements.ecole_id
              AND d.role = 'directeur'
          )
        )
      )
    )
  );
