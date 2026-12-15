-- ============================================================
-- 18. SÉCURITÉ MAXIMALE — RLS DURCI, ANTI-ESCALADE & RPC SÉCURISÉES
-- Fichier : sql/18_securite_maximale_rls_durci.sql
-- À exécuter dans votre console Supabase : SQL Editor
-- ============================================================
-- Ce script :
-- 1. Supprime toutes les anciennes politiques permissives USING (true) / WITH CHECK (true)
--    et supprime les brèches auth.uid() IS NULL / auth.uid() IS NOT NULL.
-- 2. Supprime tout rôle par défaut privilégié ('directeur' -> 'en_attente').
-- 3. Verrouille super_admin strictement sur 'honoreagbodo@gmail.com'.
-- 4. Empêche toute usurpation du rôle 'directeur' sur un établissement existant.
-- 5. Cloisonne strictement toutes les données privées par établissement (mon_ecole()).
-- 6. Fournit des RPC SECURITY DEFINER sûres pour la pré-connexion (sans exposer mot_de_passe).
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─── 1. FONCTIONS HELPER SÉCURISÉES ─────────────────────────
CREATE OR REPLACE FUNCTION public.mon_ecole()
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT ecole_id FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.mon_role()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN lower(coalesce(auth.jwt() ->> 'email', '')) = 'honoreagbodo@gmail.com' THEN 'super_admin'
    ELSE COALESCE((SELECT role FROM public.profiles WHERE id = auth.uid()), 'en_attente')
  END;
$$;

REVOKE ALL ON FUNCTION public.mon_ecole() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mon_ecole() TO authenticated, service_role;

REVOKE ALL ON FUNCTION public.mon_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mon_role() TO authenticated, service_role;

-- ─── 2. SCHÉMA PAR DÉFAUT SÉCURISÉ SUR PROFILES & CLASSES ────
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email text DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS identifiant text DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS demande_role text DEFAULT 'en_attente';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS mot_de_passe text DEFAULT '';
ALTER TABLE public.profiles ALTER COLUMN role SET DEFAULT 'en_attente';
ALTER TABLE public.profiles ALTER COLUMN demande_role SET DEFAULT 'en_attente';
ALTER TABLE public.profiles ALTER COLUMN mot_de_passe SET DEFAULT '';

ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS enseignant_id uuid;
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS enseignant_nom text DEFAULT '';
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS enseignant_titre text DEFAULT 'M.';

-- ─── 3. ACTIVATION RLS & PURGE DE TOUTES LES ANCIENNES POLITIQUES ───
DO $$
DECLARE
  r RECORD;
  t text;
  tables text[] := ARRAY[
    'ecoles',
    'profiles',
    'classes',
    'eleves',
    'notes',
    'absences',
    'operations_comptables',
    'paiements_abonnements',
    'notifications',
    'devoirs'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
      FOR r IN
        SELECT policyname
        FROM pg_policies
        WHERE schemaname = 'public' AND tablename = t
      LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', r.policyname, t);
      END LOOP;
    END IF;
  END LOOP;
END $$;

-- ─── 4. POLITIQUES RLS STRICTES PAR TABLE ───────────────────

-- A. ECOLES (seule la liste de sélection publique est lisible ; écriture strictement contrôlée)
CREATE POLICY "ecoles_select_public" ON public.ecoles
  FOR SELECT
  USING (true);

CREATE POLICY "ecoles_insert_auth" ON public.ecoles
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "ecoles_update_strict" ON public.ecoles
  FOR UPDATE
  USING (
    mon_role() = 'super_admin'
    OR (
      id = mon_ecole()
      AND (
        mon_role() = 'directeur'
        OR (
          mon_role() = 'enseignant'
          AND NOT EXISTS (
            SELECT 1 FROM public.profiles d
            WHERE d.ecole_id = ecoles.id
              AND d.role = 'directeur'
              AND d.id <> auth.uid()
          )
        )
      )
    )
  )
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (
      id = mon_ecole()
      AND (
        mon_role() = 'directeur'
        OR (
          mon_role() = 'enseignant'
          AND NOT EXISTS (
            SELECT 1 FROM public.profiles d
            WHERE d.ecole_id = ecoles.id
              AND d.role = 'directeur'
              AND d.id <> auth.uid()
          )
        )
      )
    )
  );

CREATE POLICY "ecoles_delete_super_admin" ON public.ecoles
  FOR DELETE
  USING (mon_role() = 'super_admin');

-- B. PROFILES (aucun accès anonyme direct ; aucune auto-élévation de privilège)
CREATE POLICY "profiles_select_ecole" ON public.profiles
  FOR SELECT
  USING (
    mon_role() = 'super_admin'
    OR auth.uid() = id
    OR (
      ecole_id IS NOT NULL
      AND ecole_id = mon_ecole()
      AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable')
    )
  );

CREATE POLICY "profiles_insert_strict" ON public.profiles
  FOR INSERT
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (
      mon_role() = 'directeur'
      AND ecole_id = mon_ecole()
      AND COALESCE(role, 'en_attente') IN ('enseignant', 'secretaire', 'comptable', 'parent', 'en_attente')
    )
    OR (
      auth.uid() = id
      AND COALESCE(role, 'en_attente') IN ('enseignant', 'secretaire', 'comptable', 'parent', 'en_attente')
    )
  );

CREATE POLICY "profiles_update_strict" ON public.profiles
  FOR UPDATE
  USING (
    mon_role() = 'super_admin'
    OR (mon_role() = 'directeur' AND ecole_id = mon_ecole() AND COALESCE(role, 'en_attente') <> 'super_admin')
    OR auth.uid() = id
  )
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (
      mon_role() = 'directeur'
      AND ecole_id = mon_ecole()
      AND COALESCE(role, 'en_attente') IN ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent', 'en_attente')
    )
    OR (
      auth.uid() = id
      AND COALESCE(role, 'en_attente') <> 'super_admin'
      AND COALESCE(role, 'en_attente') = mon_role()
      AND ecole_id IS NOT DISTINCT FROM mon_ecole()
    )
  );

CREATE POLICY "profiles_delete_strict" ON public.profiles
  FOR DELETE
  USING (
    mon_role() = 'super_admin'
    OR (
      mon_role() = 'directeur'
      AND ecole_id = mon_ecole()
      AND COALESCE(role, 'en_attente') <> 'super_admin'
      AND id <> auth.uid()
    )
  );

-- C. CLASSES (isolation stricte par école)
CREATE POLICY "classes_select_ecole" ON public.classes
  FOR SELECT
  USING (
    mon_role() = 'super_admin'
    OR (
      ecole_id = mon_ecole()
      AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent')
    )
  );

CREATE POLICY "classes_insert_ecole" ON public.classes
  FOR INSERT
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (mon_role() = 'directeur' AND ecole_id = mon_ecole())
  );

CREATE POLICY "classes_update_ecole" ON public.classes
  FOR UPDATE
  USING (
    mon_role() = 'super_admin'
    OR (mon_role() = 'directeur' AND ecole_id = mon_ecole())
  )
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (mon_role() = 'directeur' AND ecole_id = mon_ecole())
  );

CREATE POLICY "classes_delete_ecole" ON public.classes
  FOR DELETE
  USING (
    mon_role() = 'super_admin'
    OR (mon_role() = 'directeur' AND ecole_id = mon_ecole())
  );

-- D. ELEVES (isolation stricte par école)
CREATE POLICY "eleves_select_ecole" ON public.eleves
  FOR SELECT
  USING (
    mon_role() = 'super_admin'
    OR (
      ecole_id = mon_ecole()
      AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent')
    )
  );

CREATE POLICY "eleves_insert_ecole" ON public.eleves
  FOR INSERT
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire'))
  );

CREATE POLICY "eleves_update_ecole" ON public.eleves
  FOR UPDATE
  USING (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire'))
  )
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire'))
  );

CREATE POLICY "eleves_delete_ecole" ON public.eleves
  FOR DELETE
  USING (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'secretaire'))
  );

-- E. NOTES (isolation stricte par école & rôles pédagogiques)
CREATE POLICY "notes_select_ecole" ON public.notes
  FOR SELECT
  USING (
    mon_role() = 'super_admin'
    OR (
      ecole_id = mon_ecole()
      AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'parent')
    )
  );

CREATE POLICY "notes_insert_ecole" ON public.notes
  FOR INSERT
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant'))
  );

CREATE POLICY "notes_update_ecole" ON public.notes
  FOR UPDATE
  USING (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant'))
  )
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant'))
  );

CREATE POLICY "notes_delete_ecole" ON public.notes
  FOR DELETE
  USING (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant'))
  );

-- F. ABSENCES
CREATE POLICY "absences_select_ecole" ON public.absences
  FOR SELECT
  USING (
    mon_role() = 'super_admin'
    OR (
      ecole_id = mon_ecole()
      AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'parent')
    )
  );

CREATE POLICY "absences_insert_ecole" ON public.absences
  FOR INSERT
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire'))
  );

CREATE POLICY "absences_update_ecole" ON public.absences
  FOR UPDATE
  USING (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire'))
  )
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire'))
  );

CREATE POLICY "absences_delete_ecole" ON public.absences
  FOR DELETE
  USING (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire'))
  );

-- G. OPERATIONS COMPTABLES
CREATE POLICY "compta_select_ecole" ON public.operations_comptables
  FOR SELECT
  USING (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'comptable', 'secretaire'))
  );

CREATE POLICY "compta_insert_ecole" ON public.operations_comptables
  FOR INSERT
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'comptable', 'secretaire'))
  );

CREATE POLICY "compta_update_ecole" ON public.operations_comptables
  FOR UPDATE
  USING (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'comptable', 'secretaire'))
  )
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'comptable', 'secretaire'))
  );

CREATE POLICY "compta_delete_ecole" ON public.operations_comptables
  FOR DELETE
  USING (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'comptable'))
  );

-- H. PAIEMENTS ABONNEMENTS
CREATE POLICY "paiements_select_ecole" ON public.paiements_abonnements
  FOR SELECT
  USING (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'comptable'))
    OR auth.uid() = user_id
  );

CREATE POLICY "paiements_insert_ecole" ON public.paiements_abonnements
  FOR INSERT
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (
      ecole_id = mon_ecole()
      AND mon_role() IN ('directeur', 'comptable')
      AND (user_id IS NULL OR user_id = auth.uid())
    )
  );

CREATE POLICY "paiements_update_super_admin" ON public.paiements_abonnements
  FOR UPDATE
  USING (mon_role() = 'super_admin')
  WITH CHECK (mon_role() = 'super_admin');

CREATE POLICY "paiements_delete_super_admin" ON public.paiements_abonnements
  FOR DELETE
  USING (mon_role() = 'super_admin');

-- I. NOTIFICATIONS
CREATE POLICY "notifs_select_ecole" ON public.notifications
  FOR SELECT
  USING (
    mon_role() = 'super_admin'
    OR (
      ecole_id = mon_ecole()
      AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent')
    )
  );

CREATE POLICY "notifs_insert_ecole" ON public.notifications
  FOR INSERT
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable'))
  );

CREATE POLICY "notifs_update_ecole" ON public.notifications
  FOR UPDATE
  USING (
    mon_role() = 'super_admin'
    OR (
      ecole_id = mon_ecole()
      AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent')
    )
  )
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (
      ecole_id = mon_ecole()
      AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent')
    )
  );

CREATE POLICY "notifs_delete_ecole" ON public.notifications
  FOR DELETE
  USING (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() = 'directeur')
  );

-- J. DEVOIRS
CREATE POLICY "devoirs_select_ecole" ON public.devoirs
  FOR SELECT
  USING (
    mon_role() = 'super_admin'
    OR (
      ecole_id = mon_ecole()
      AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'parent')
    )
  );

CREATE POLICY "devoirs_insert_ecole" ON public.devoirs
  FOR INSERT
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant'))
  );

CREATE POLICY "devoirs_update_ecole" ON public.devoirs
  FOR UPDATE
  USING (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant'))
  )
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant'))
  );

CREATE POLICY "devoirs_delete_ecole" ON public.devoirs
  FOR DELETE
  USING (
    mon_role() = 'super_admin'
    OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant'))
  );

-- ─── 5. TRIGGER ANTI-ESCALADE SUR PROFILES & AUTH.USERS ───────
CREATE OR REPLACE FUNCTION public.proteger_escalation_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text;
BEGIN
  v_email := lower(coalesce(NEW.email, ''));

  -- Seul honoreagbodo@gmail.com peut détenir le rôle super_admin
  IF NEW.role = 'super_admin' AND v_email <> 'honoreagbodo@gmail.com' THEN
    RAISE EXCEPTION 'Attribution non autorisée du rôle super_admin.';
  END IF;

  -- Interdire qu'une école ait plusieurs directeurs concurrents par contournement
  IF NEW.role = 'directeur' AND NEW.ecole_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.ecole_id = NEW.ecole_id
        AND p.role = 'directeur'
        AND p.id <> NEW.id
    ) THEN
      RAISE EXCEPTION 'Cet établissement possède déjà un directeur enregistré.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_proteger_escalation_profile ON public.profiles;
CREATE TRIGGER trg_proteger_escalation_profile
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE PROCEDURE public.proteger_escalation_profile();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_demande text;
  v_nom text;
  v_titre text;
  v_tel text;
  v_ecole_id uuid;
  v_classe_id uuid;
  v_matiere text;
  v_identifiant text;
  v_email text;
BEGIN
  v_email := lower(coalesce(NEW.email, ''));
  v_demande := coalesce(NEW.raw_user_meta_data->>'demande_role', NEW.raw_user_meta_data->>'role', 'en_attente');

  v_nom := coalesce(NEW.raw_user_meta_data->>'nom_complet', '');
  v_titre := coalesce(NEW.raw_user_meta_data->>'titre', 'M.');
  v_tel := coalesce(NEW.raw_user_meta_data->>'telephone', '');
  v_identifiant := coalesce(NEW.raw_user_meta_data->>'identifiant', '');
  v_matiere := nullif(NEW.raw_user_meta_data->>'matiere', '');

  BEGIN
    v_ecole_id := nullif(NEW.raw_user_meta_data->>'ecole_id', '')::uuid;
  EXCEPTION WHEN OTHERS THEN
    v_ecole_id := null;
  END;

  BEGIN
    v_classe_id := nullif(NEW.raw_user_meta_data->>'classe_id', '')::uuid;
  EXCEPTION WHEN OTHERS THEN
    v_classe_id := null;
  END;

  -- Détermination sécurisée du rôle :
  -- 1. super_admin réservé uniquement au compte fondateur vérifié (sans école imposée)
  IF v_email = 'honoreagbodo@gmail.com' THEN
    v_role := 'super_admin';
    v_demande := 'super_admin';
    v_ecole_id := NULL;
    v_classe_id := NULL;
    v_identifiant := coalesce(nullif(v_identifiant, ''), 'honore');
  ELSE
    v_role := coalesce(NEW.raw_user_meta_data->>'role', v_demande, 'en_attente');
    -- Refuser toute tentative d'élévation vers super_admin via metadata
    IF v_role NOT IN ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent', 'en_attente') THEN
      v_role := 'en_attente';
    END IF;
    -- Refuser l'attribution du rôle directeur si l'école n'existe pas ou a déjà un directeur
    IF v_role = 'directeur' THEN
      IF v_ecole_id IS NULL OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.ecole_id = v_ecole_id
          AND p.role = 'directeur'
          AND p.id <> NEW.id
      ) THEN
        v_role := 'en_attente';
      END IF;
    END IF;
  END IF;

  INSERT INTO public.profiles (
    id, email, role, demande_role, nom_complet, titre, telephone, ecole_id, classe_id, matiere, identifiant
  )
  VALUES (
    NEW.id,
    v_email,
    v_role,
    v_demande,
    v_nom,
    v_titre,
    v_tel,
    v_ecole_id,
    v_classe_id,
    v_matiere,
    v_identifiant
  )
  ON CONFLICT (id) DO UPDATE SET
    email = coalesce(nullif(EXCLUDED.email, ''), profiles.email),
    role = CASE WHEN lower(coalesce(EXCLUDED.email, profiles.email, '')) = 'honoreagbodo@gmail.com' THEN 'super_admin' ELSE profiles.role END,
    demande_role = CASE WHEN lower(coalesce(EXCLUDED.email, profiles.email, '')) = 'honoreagbodo@gmail.com' THEN 'super_admin' ELSE profiles.demande_role END,
    nom_complet = coalesce(nullif(EXCLUDED.nom_complet, ''), profiles.nom_complet),
    titre = coalesce(nullif(EXCLUDED.titre, ''), profiles.titre),
    telephone = coalesce(nullif(EXCLUDED.telephone, ''), profiles.telephone),
    ecole_id = CASE WHEN lower(coalesce(EXCLUDED.email, profiles.email, '')) = 'honoreagbodo@gmail.com' THEN NULL ELSE coalesce(profiles.ecole_id, EXCLUDED.ecole_id) END,
    classe_id = CASE WHEN lower(coalesce(EXCLUDED.email, profiles.email, '')) = 'honoreagbodo@gmail.com' THEN NULL ELSE coalesce(profiles.classe_id, EXCLUDED.classe_id) END,
    matiere = coalesce(profiles.matiere, EXCLUDED.matiere),
    identifiant = coalesce(nullif(EXCLUDED.identifiant, ''), profiles.identifiant);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- ─── 6. FONCTIONS RPC SÉCURISÉES ──────────────────────────────

-- A. Aperçu minimal pour l'écran de connexion (jamais de mot_de_passe exposé !)
CREATE OR REPLACE FUNCTION public.rechercher_profil_connexion(p_email text)
RETURNS TABLE (
  id uuid,
  identifiant text,
  email text,
  ecole_id uuid,
  role text,
  nom_complet text,
  a_mot_de_passe boolean
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT
    p.id,
    p.identifiant,
    p.email,
    CASE
      WHEN lower(coalesce(p.email, '')) = 'honoreagbodo@gmail.com' THEN NULL::uuid
      ELSE p.ecole_id
    END AS ecole_id,
    p.role,
    p.nom_complet,
    CASE
      WHEN lower(coalesce(p.email, '')) = 'honoreagbodo@gmail.com'
        THEN (COALESCE(p.mot_de_passe, '') LIKE 'pbkdf2_sha256$%' OR COALESCE(p.mot_de_passe, '') LIKE 'sha256_v1$%')
      ELSE (COALESCE(trim(p.mot_de_passe), '') <> '')
    END AS a_mot_de_passe
  FROM public.profiles p
  WHERE coalesce(p_email, '') !~ '\s'
    AND (
      (
        coalesce(p_email, '') LIKE '%@%'
        AND lower(coalesce(p.email, '')) = lower(coalesce(p_email, ''))
      )
      OR (
        coalesce(p_email, '') NOT LIKE '%@%'
        AND lower(coalesce(p.identifiant, '')) = lower(coalesce(p_email, ''))
      )
    )
  LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.rechercher_profil_connexion(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rechercher_profil_connexion(text) TO anon, authenticated, service_role;

-- B. Liste des classes et disponibilité enseignant pour l'inscription (sans exposer les profils)
CREATE OR REPLACE FUNCTION public.lister_classes_disponibles_ecole(p_ecole_id uuid)
RETURNS TABLE (
  id uuid,
  ecole_id uuid,
  nom text,
  niveau_base text,
  annee_scolaire text,
  occupee boolean
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT
    c.id,
    c.ecole_id,
    c.nom,
    c.niveau_base,
    c.annee_scolaire,
    (
      c.enseignant_id IS NOT NULL
      OR COALESCE(trim(c.enseignant_nom), '') <> ''
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.classe_id = c.id
          AND p.ecole_id = c.ecole_id
          AND p.role = 'enseignant'
      )
    ) AS occupee
  FROM public.classes c
  WHERE c.ecole_id = p_ecole_id
  ORDER BY c.nom;
$$;

REVOKE ALL ON FUNCTION public.lister_classes_disponibles_ecole(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.lister_classes_disponibles_ecole(uuid) TO anon, authenticated, service_role;

-- C. Création d'école (contrôlée)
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
BEGIN
  IF coalesce(trim(p_nom), '') = '' THEN
    RAISE EXCEPTION 'Le nom de l''établissement est obligatoire.';
  END IF;

  INSERT INTO public.ecoles (nom, lieu, telephone, iepp, devise, dre)
  VALUES (
    trim(upper(p_nom)),
    coalesce(p_lieu, ''),
    coalesce(p_telephone, ''),
    coalesce(p_iepp, ''),
    coalesce(p_devise, 'F CFA'),
    coalesce(p_dre, '')
  )
  RETURNING * INTO v_ecole;

  RETURN row_to_json(v_ecole);
END;
$$;

REVOKE ALL ON FUNCTION public.creer_nouvelle_ecole(text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.creer_nouvelle_ecole(text, text, text, text, text, text) TO anon, authenticated, service_role;

-- D. Création de classe (contrôlée par école appelante)
CREATE OR REPLACE FUNCTION public.creer_nouvelle_classe(
  p_ecole_id uuid,
  p_niveau_base text,
  p_suffixe text DEFAULT '',
  p_annee_scolaire text DEFAULT '2026-2027'
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nom text;
  v_classe public.classes;
  v_mon_ecole uuid;
  v_mon_role text;
BEGIN
  IF p_ecole_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.ecoles WHERE id = p_ecole_id) THEN
    RAISE EXCEPTION 'Établissement invalide.';
  END IF;

  IF auth.uid() IS NOT NULL THEN
    v_mon_ecole := public.mon_ecole();
    v_mon_role := public.mon_role();
    IF v_mon_role <> 'super_admin' AND v_mon_ecole IS NOT NULL AND v_mon_ecole <> p_ecole_id THEN
      RAISE EXCEPTION 'Accès refusé pour cet établissement.';
    END IF;
  END IF;

  IF p_suffixe IS NOT NULL AND trim(p_suffixe) <> '' THEN
    v_nom := trim(p_niveau_base) || ' ' || trim(p_suffixe);
  ELSE
    v_nom := trim(p_niveau_base);
  END IF;

  INSERT INTO public.classes (ecole_id, nom, niveau_base, annee_scolaire)
  VALUES (p_ecole_id, v_nom, trim(p_niveau_base), coalesce(nullif(trim(p_annee_scolaire), ''), '2026-2027'))
  RETURNING * INTO v_classe;

  RETURN row_to_json(v_classe);
END;
$$;

REVOKE ALL ON FUNCTION public.creer_nouvelle_classe(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.creer_nouvelle_classe(uuid, text, text, text) TO anon, authenticated, service_role;

-- E. Activation de compte sécurisée (jamais d'auto-promotion super_admin ni usurpation de directeur)
CREATE OR REPLACE FUNCTION public.activer_mon_compte(p_role text DEFAULT NULL)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid;
  v_role_final text;
  v_profile public.profiles;
BEGIN
  v_uid := auth.uid();
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Non authentifié';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profil introuvable';
  END IF;

  IF lower(coalesce(v_profile.email, '')) = 'honoreagbodo@gmail.com' THEN
    v_role_final := 'super_admin';
  ELSE
    v_role_final := coalesce(p_role, v_profile.demande_role, v_profile.role, 'en_attente');
    IF v_role_final NOT IN ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent', 'en_attente') THEN
      v_role_final := 'en_attente';
    END IF;
    IF v_role_final = 'directeur' THEN
      IF v_profile.ecole_id IS NULL OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.ecole_id = v_profile.ecole_id
          AND p.role = 'directeur'
          AND p.id <> v_uid
      ) THEN
        v_role_final := 'en_attente';
      END IF;
    END IF;
  END IF;

  UPDATE public.profiles
  SET role = v_role_final
  WHERE id = v_uid
  RETURNING * INTO v_profile;

  RETURN row_to_json(v_profile);
END;
$$;

REVOKE ALL ON FUNCTION public.activer_mon_compte(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.activer_mon_compte(text) TO authenticated, service_role;

-- F. Vérification anonyme d'identité de compte avant récupération par code (masquée, interdit au compte Créateur)
CREATE OR REPLACE FUNCTION public.verifier_compte_pour_recuperation(
  p_ecole_id uuid,
  p_role text,
  p_identifiant text
)
RETURNS TABLE (
  trouve boolean,
  nom_ecole text,
  nom_complet text,
  role text,
  a_email boolean,
  email_masque text,
  a_telephone boolean,
  tel_masque text
)
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_prof public.profiles;
  v_ecole_nom text;
  v_saisie text;
  v_role text;
  v_em text;
  v_tel text;
  v_em_mask text := '';
  v_tel_mask text := '';
BEGIN
  v_saisie := lower(trim(coalesce(p_identifiant, '')));
  v_role := lower(trim(coalesce(p_role, '')));

  IF p_ecole_id IS NULL OR v_saisie = '' OR v_role = '' OR v_role = 'super_admin' OR v_saisie IN ('honore', 'honoreagbodo@gmail.com') THEN
    RETURN QUERY SELECT false, ''::text, ''::text, ''::text, false, ''::text, false, ''::text;
    RETURN;
  END IF;

  SELECT e.nom INTO v_ecole_nom FROM public.ecoles e WHERE e.id = p_ecole_id;

  SELECT p.* INTO v_prof
  FROM public.profiles p
  WHERE p.ecole_id = p_ecole_id
    AND lower(coalesce(p.role, '')) = v_role
    AND lower(coalesce(p.role, '')) <> 'super_admin'
    AND lower(coalesce(p.email, '')) <> 'honoreagbodo@gmail.com'
    AND (
      lower(trim(coalesce(p.identifiant, ''))) = v_saisie
      OR lower(trim(coalesce(p.nom_complet, ''))) = v_saisie
      OR lower(trim(coalesce(p.email, ''))) = v_saisie
      OR (
        length(regexp_replace(v_saisie, '[^0-9]', '', 'g')) >= 8
        AND length(regexp_replace(coalesce(p.telephone, ''), '[^0-9]', '', 'g')) >= 8
        AND right(regexp_replace(coalesce(p.telephone, ''), '[^0-9]', '', 'g'), 8) = right(regexp_replace(v_saisie, '[^0-9]', '', 'g'), 8)
      )
    )
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, coalesce(v_ecole_nom, '')::text, ''::text, ''::text, false, ''::text, false, ''::text;
    RETURN;
  END IF;

  v_em := trim(coalesce(v_prof.email, ''));
  IF position('@' IN v_em) > 1 AND lower(v_em) NOT LIKE '%@sah-ecole.local' THEN
    v_em_mask := left(split_part(v_em, '@', 1), 2) || '***@' || split_part(v_em, '@', 2);
  END IF;

  v_tel := regexp_replace(coalesce(v_prof.telephone, ''), '[^0-9+]', '', 'g');
  IF length(v_tel) >= 4 THEN
    v_tel_mask := '•••• ' || right(v_tel, 4);
  END IF;

  RETURN QUERY SELECT
    true,
    coalesce(v_ecole_nom, '')::text,
    coalesce(v_prof.nom_complet, v_prof.identifiant, '')::text,
    coalesce(v_prof.role, '')::text,
    (v_em_mask <> ''),
    v_em_mask,
    (v_tel_mask <> ''),
    v_tel_mask;
END;
$$;

REVOKE ALL ON FUNCTION public.verifier_compte_pour_recuperation(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verifier_compte_pour_recuperation(uuid, text, text) TO anon, authenticated, service_role;

-- G. Vérification serveur que le Gmail ou Téléphone saisi correspond bien au compte identifié
CREATE OR REPLACE FUNCTION public.verifier_contact_recuperation(
  p_ecole_id uuid,
  p_role text,
  p_identifiant text,
  p_canal text,
  p_contact text
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_saisie text;
  v_role text;
  v_contact text;
  v_canal text;
  v_prof public.profiles;
  v_tel_prof text;
  v_tel_saisi text;
BEGIN
  v_saisie := lower(trim(coalesce(p_identifiant, '')));
  v_role := lower(trim(coalesce(p_role, '')));
  v_canal := lower(trim(coalesce(p_canal, '')));
  v_contact := trim(coalesce(p_contact, ''));

  IF p_ecole_id IS NULL OR v_saisie = '' OR v_role = '' OR v_contact = '' OR v_role = 'super_admin' OR v_saisie IN ('honore', 'honoreagbodo@gmail.com') THEN
    RETURN false;
  END IF;

  SELECT p.* INTO v_prof
  FROM public.profiles p
  WHERE p.ecole_id = p_ecole_id
    AND lower(coalesce(p.role, '')) = v_role
    AND lower(coalesce(p.role, '')) <> 'super_admin'
    AND lower(coalesce(p.email, '')) <> 'honoreagbodo@gmail.com'
    AND (
      lower(trim(coalesce(p.identifiant, ''))) = v_saisie
      OR lower(trim(coalesce(p.nom_complet, ''))) = v_saisie
      OR lower(trim(coalesce(p.email, ''))) = v_saisie
      OR (
        length(regexp_replace(v_saisie, '[^0-9]', '', 'g')) >= 8
        AND length(regexp_replace(coalesce(p.telephone, ''), '[^0-9]', '', 'g')) >= 8
        AND right(regexp_replace(coalesce(p.telephone, ''), '[^0-9]', '', 'g'), 8) = right(regexp_replace(v_saisie, '[^0-9]', '', 'g'), 8)
      )
    )
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_canal = 'email' THEN
    IF lower(v_contact) LIKE '%@sah-ecole.local' OR lower(coalesce(v_prof.email, '')) LIKE '%@sah-ecole.local' THEN
      RETURN false;
    END IF;
    RETURN lower(trim(coalesce(v_prof.email, ''))) = lower(v_contact);
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.verifier_contact_recuperation(uuid, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verifier_contact_recuperation(uuid, text, text, text, text) TO anon, authenticated, service_role;

-- ─── 7. NORMALISATION DU COMPTE CRÉATEUR (AUCUNE ÉCOLE ATTRIBUÉE) ───
DO $$
BEGIN
  IF to_regclass('public.profiles') IS NOT NULL THEN
    UPDATE public.profiles
    SET
      ecole_id = NULL,
      classe_id = NULL,
      role = 'super_admin',
      demande_role = 'super_admin',
      identifiant = 'honore',
      email = 'honoreagbodo@gmail.com',
      mot_de_passe = CASE
        WHEN coalesce(mot_de_passe, '') LIKE 'pbkdf2_sha256$%' OR coalesce(mot_de_passe, '') LIKE 'sha256_v1$%'
          THEN mot_de_passe
        ELSE ''
      END
    WHERE lower(coalesce(email, '')) = 'honoreagbodo@gmail.com'
       OR lower(coalesce(identifiant, '')) = 'honore';
  END IF;
END $$;
