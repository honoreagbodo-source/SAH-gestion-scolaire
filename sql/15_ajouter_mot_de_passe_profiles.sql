-- ============================================================
-- 15. AJOUT DE MOT_DE_PASSE ET EMAIL DANS PROFILES POUR COMPTES MULTI-APPAREILS
-- ============================================================
-- Ce script permet aux enseignants, comptables et secrétaires
-- de se connecter sur n'importe quel appareil (ordinateur, mobile, tablette)
-- avec leur identifiant et mot de passe générés.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email text default '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS mot_de_passe text default '';

-- Assurer que la politique d'insertion et lecture cloisonne strictement les profils par établissement
DROP POLICY IF EXISTS "inserer_profiles_direction" ON public.profiles;
CREATE POLICY "inserer_profiles_direction" ON public.profiles
FOR INSERT WITH CHECK (
  mon_role() = 'super_admin'
  OR (mon_role() = 'directeur' AND ecole_id = mon_ecole() AND COALESCE(role, 'en_attente') IN ('enseignant', 'secretaire', 'comptable', 'parent', 'en_attente'))
  OR (auth.uid() = id AND COALESCE(role, 'en_attente') IN ('enseignant', 'secretaire', 'comptable', 'parent', 'en_attente'))
);

DROP POLICY IF EXISTS "lecture_profiles_libre" ON public.profiles;
CREATE POLICY "lecture_profiles_libre" ON public.profiles
FOR SELECT USING (
  mon_role() = 'super_admin'
  OR auth.uid() = id
  OR (ecole_id IS NOT NULL AND ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable'))
);
