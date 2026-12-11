-- ============================================================
-- 14. ISOLATION STRICTE DES COMPTES ET DES ÉTABLISSEMENTS SCOLAIRES
-- ============================================================
-- Ce script renforce le cloisonnement multi-écoles dans Supabase :
-- 1. Chaque profil appartient strictement à une école (sauf le super_admin).
-- 2. Empêche un utilisateur de voir ou modifier les données d'une autre école.
-- 3. Assure que lors de la connexion, le profil est verrouillé à son école.

-- 1. Sécuriser les fonctions d'aide
CREATE OR REPLACE FUNCTION public.mon_ecole()
RETURNS UUID AS $$
  SELECT ecole_id FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.mon_role()
RETURNS TEXT AS $$
  SELECT COALESCE(role, 'en_attente') FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public;

-- 2. Activer RLS sur les profils et les écoles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ecoles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.eleves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;

-- 3. Politiques d'isolation sur profiles
DROP POLICY IF EXISTS "lecture_profiles_ecole" ON public.profiles;
CREATE POLICY "lecture_profiles_ecole" ON public.profiles
FOR SELECT USING (
  mon_role() = 'super_admin'
  OR auth.uid() = id
  OR (ecole_id IS NOT NULL AND ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable'))
);

DROP POLICY IF EXISTS "modification_profiles_ecole" ON public.profiles;
CREATE POLICY "modification_profiles_ecole" ON public.profiles
FOR UPDATE USING (
  mon_role() = 'super_admin'
  OR (mon_role() = 'directeur' AND ecole_id = mon_ecole() AND COALESCE(role, 'en_attente') <> 'super_admin')
  OR auth.uid() = id
) WITH CHECK (
  mon_role() = 'super_admin'
  OR (mon_role() = 'directeur' AND ecole_id = mon_ecole() AND COALESCE(role, 'en_attente') IN ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent', 'en_attente'))
  OR (auth.uid() = id AND COALESCE(role, 'en_attente') <> 'super_admin' AND COALESCE(role, 'en_attente') = mon_role() AND ecole_id IS NOT DISTINCT FROM mon_ecole())
);

-- 4. Politiques d'isolation sur ecoles
DROP POLICY IF EXISTS "lecture_ecoles_toutes" ON public.ecoles;
CREATE POLICY "lecture_ecoles_toutes" ON public.ecoles
FOR SELECT USING (true); -- Liste déroulante des écoles à la connexion

DROP POLICY IF EXISTS "modification_ecoles" ON public.ecoles;
CREATE POLICY "modification_ecoles" ON public.ecoles
FOR UPDATE USING (
  mon_role() = 'super_admin'
  OR (
    id = mon_ecole()
    AND (
      mon_role() = 'directeur'
      OR (mon_role() = 'enseignant' AND NOT EXISTS (SELECT 1 FROM public.profiles d WHERE d.ecole_id = ecoles.id AND d.role = 'directeur' AND d.id <> auth.uid()))
    )
  )
) WITH CHECK (
  mon_role() = 'super_admin'
  OR (
    id = mon_ecole()
    AND (
      mon_role() = 'directeur'
      OR (mon_role() = 'enseignant' AND NOT EXISTS (SELECT 1 FROM public.profiles d WHERE d.ecole_id = ecoles.id AND d.role = 'directeur' AND d.id <> auth.uid()))
    )
  )
);

-- 5. Politiques d'isolation sur classes
DROP POLICY IF EXISTS "lecture_classes_ecole" ON public.classes;
CREATE POLICY "lecture_classes_ecole" ON public.classes
FOR SELECT USING (
  mon_role() = 'super_admin'
  OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent'))
);

DROP POLICY IF EXISTS "modification_classes_ecole" ON public.classes;
CREATE POLICY "modification_classes_ecole" ON public.classes
FOR ALL USING (
  mon_role() = 'super_admin'
  OR (mon_role() = 'directeur' AND ecole_id = mon_ecole())
) WITH CHECK (
  mon_role() = 'super_admin'
  OR (mon_role() = 'directeur' AND ecole_id = mon_ecole())
);

-- 6. Politiques d'isolation sur élèves
DROP POLICY IF EXISTS "lecture_eleves_ecole" ON public.eleves;
CREATE POLICY "lecture_eleves_ecole" ON public.eleves
FOR SELECT USING (
  mon_role() = 'super_admin'
  OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent'))
);

DROP POLICY IF EXISTS "modification_eleves_ecole" ON public.eleves;
CREATE POLICY "modification_eleves_ecole" ON public.eleves
FOR ALL USING (
  mon_role() = 'super_admin'
  OR (mon_role() IN ('directeur', 'enseignant', 'secretaire') AND ecole_id = mon_ecole())
) WITH CHECK (
  mon_role() = 'super_admin'
  OR (mon_role() IN ('directeur', 'enseignant', 'secretaire') AND ecole_id = mon_ecole())
);
