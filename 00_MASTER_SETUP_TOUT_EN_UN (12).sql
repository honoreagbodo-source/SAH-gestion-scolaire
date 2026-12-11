-- ============================================================
-- SAH GESTION SCOLAIRE — SCRIPT MAÎTRE COMPLET (TOUT-EN-UN)
-- Fichier : sql/00_MASTER_SETUP_TOUT_EN_UN.sql
-- À COPIER ET COLLER DANS VOTRE CONSOLE SUPABASE : SQL EDITOR
-- (https://supabase.com/dashboard/project/zvrhylsllyeuoxgzvpoo/sql/new)
-- ============================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. TABLE : ECOLES
CREATE TABLE IF NOT EXISTS public.ecoles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nom text NOT NULL,
  lieu text DEFAULT '',
  telephone text DEFAULT '',
  iepp text DEFAULT '',
  devise text DEFAULT 'Discipline - Travail - Succès',
  dre text DEFAULT '',
  pays text DEFAULT 'République Togolaise',
  region text DEFAULT '',
  adresse text DEFAULT '',
  email text DEFAULT '',
  telephones jsonb DEFAULT '[]'::jsonb,
  logo_url text DEFAULT '',
  bareme_config jsonb DEFAULT '{}'::jsonb,
  statut_abonnement text DEFAULT 'actif',
  plan_actuel text DEFAULT 'pro',
  classes_autorisees integer DEFAULT 15,
  date_fin_abonnement timestamptz DEFAULT (now() + interval '365 days'),
  created_at timestamptz DEFAULT now()
);

-- Colonnes additionnelles pour ecoles (si existait déjà)
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS pays text DEFAULT 'République Togolaise';
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS region text DEFAULT '';
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS adresse text DEFAULT '';
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS email text DEFAULT '';
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS telephones jsonb DEFAULT '[]'::jsonb;
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS logo_url text DEFAULT '';
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS bareme_config jsonb DEFAULT '{}'::jsonb;
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS statut_abonnement text DEFAULT 'actif';
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS plan_actuel text DEFAULT 'pro';
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS classes_autorisees integer DEFAULT 15;
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS date_fin_abonnement timestamptz DEFAULT (now() + interval '365 days');

-- 3. TABLE : PROFILES (Comptes utilisateurs & personnels)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text DEFAULT '',
  identifiant text DEFAULT '',
  nom_complet text DEFAULT '',
  titre text DEFAULT 'M.',
  telephone text DEFAULT '',
  role text DEFAULT 'en_attente',
  demande_role text DEFAULT 'en_attente',
  ecole_id uuid REFERENCES public.ecoles(id) ON DELETE SET NULL,
  classe_id uuid,
  matiere text DEFAULT NULL,
  mot_de_passe text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email text DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS identifiant text DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS nom_complet text DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS titre text DEFAULT 'M.';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS telephone text DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role text DEFAULT 'en_attente';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS demande_role text DEFAULT 'en_attente';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS ecole_id uuid;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS classe_id uuid;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS matiere text DEFAULT NULL;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS mot_de_passe text DEFAULT '';

-- 4. TABLE : CLASSES
CREATE TABLE IF NOT EXISTS public.classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid REFERENCES public.ecoles(id) ON DELETE CASCADE,
  nom text NOT NULL,
  niveau_base text NOT NULL,
  annee_scolaire text NOT NULL DEFAULT '2026-2027',
  enseignant_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  titre_enseignant text DEFAULT 'M.',
  nom_enseignant text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS enseignant_id uuid;
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS titre_enseignant text DEFAULT 'M.';
ALTER TABLE public.classes ADD COLUMN IF NOT EXISTS nom_enseignant text DEFAULT '';

-- 5. TABLE : ELEVES
CREATE TABLE IF NOT EXISTS public.eleves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid REFERENCES public.ecoles(id) ON DELETE CASCADE,
  classe_id uuid REFERENCES public.classes(id) ON DELETE CASCADE,
  nom text NOT NULL,
  sexe text NOT NULL CHECK (sexe IN ('M', 'F')),
  matricule text DEFAULT '',
  date_naissance date,
  lieu_naissance text DEFAULT '',
  nom_parent text DEFAULT '',
  telephone_parent text DEFAULT '',
  adresse_parent text DEFAULT '',
  annee_scolaire text NOT NULL DEFAULT '2026-2027',
  created_at timestamptz DEFAULT now()
);

-- 6. TABLE : NOTES
CREATE TABLE IF NOT EXISTS public.notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid REFERENCES public.ecoles(id) ON DELETE CASCADE,
  eleve_id uuid REFERENCES public.eleves(id) ON DELETE CASCADE,
  classe_id uuid REFERENCES public.classes(id) ON DELETE CASCADE,
  matiere text NOT NULL,
  trimestre integer NOT NULL CHECK (trimestre IN (1, 2, 3)),
  type_note text NOT NULL CHECK (type_note IN ('interrogation', 'devoir1', 'devoir2', 'composition')),
  valeur numeric(4,2) CHECK (valeur >= 0 AND valeur <= 20),
  annee_scolaire text NOT NULL DEFAULT '2026-2027',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  UNIQUE (eleve_id, matiere, trimestre, type_note, annee_scolaire)
);

-- 7. TABLE : ABSENCES
CREATE TABLE IF NOT EXISTS public.absences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid REFERENCES public.ecoles(id) ON DELETE CASCADE,
  eleve_id uuid REFERENCES public.eleves(id) ON DELETE CASCADE,
  classe_id uuid REFERENCES public.classes(id) ON DELETE CASCADE,
  date_absence date NOT NULL,
  justifiee boolean DEFAULT false,
  motif text DEFAULT '',
  periode text DEFAULT 'journee',
  annee_scolaire text NOT NULL DEFAULT '2026-2027',
  created_at timestamptz DEFAULT now()
);

-- 8. TABLE : OPERATIONS COMPTABLES
CREATE TABLE IF NOT EXISTS public.operations_comptables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid REFERENCES public.ecoles(id) ON DELETE CASCADE,
  eleve_id uuid REFERENCES public.eleves(id) ON DELETE SET NULL,
  type text NOT NULL CHECK (type IN ('entree', 'sortie', 'recette', 'depense')),
  categorie text NOT NULL,
  montant numeric(12,2) NOT NULL DEFAULT 0,
  date_operation date NOT NULL DEFAULT CURRENT_DATE,
  mode_paiement text DEFAULT 'especes',
  reference text DEFAULT '',
  description text DEFAULT '',
  annee_scolaire text NOT NULL DEFAULT '2026-2027',
  created_at timestamptz DEFAULT now()
);

-- 9. TABLE : PAIEMENTS D'ABONNEMENTS
CREATE TABLE IF NOT EXISTS public.paiements_abonnements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid REFERENCES public.ecoles(id) ON DELETE CASCADE,
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  plan text NOT NULL,
  nom_plan text NOT NULL,
  montant numeric(12,2) NOT NULL DEFAULT 0,
  devise_monetaire text NOT NULL DEFAULT 'XOF',
  moyen_paiement text NOT NULL,
  reference_paiement text DEFAULT '',
  statut text NOT NULL DEFAULT 'valide',
  date_paiement timestamptz DEFAULT now(),
  date_expiration timestamptz DEFAULT (now() + interval '365 days'),
  created_at timestamptz DEFAULT now()
);

-- 10. TABLE : NOTIFICATIONS
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid REFERENCES public.ecoles(id) ON DELETE CASCADE,
  destinataire_role text DEFAULT 'tous',
  titre text NOT NULL,
  message text NOT NULL,
  type text DEFAULT 'info',
  lue boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

-- 11. TABLE : DEVOIRS
CREATE TABLE IF NOT EXISTS public.devoirs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid REFERENCES public.ecoles(id) ON DELETE CASCADE,
  classe_id uuid REFERENCES public.classes(id) ON DELETE CASCADE,
  matiere text NOT NULL,
  titre text NOT NULL,
  description text DEFAULT '',
  date_rendu date,
  created_at timestamptz DEFAULT now()
);

-- ─── 12. ROW LEVEL SECURITY (RLS) STRICT ET CLOISONNÉ PAR ÉTABLISSEMENT ───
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
  SELECT COALESCE(role, 'en_attente') FROM public.profiles WHERE id = auth.uid();
$$;

ALTER TABLE public.ecoles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.eleves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.absences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operations_comptables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paiements_abonnements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.devoirs ENABLE ROW LEVEL SECURITY;

-- ÉCOLES : Seule la lecture pour sélecteur est publique ; écriture restreinte
DROP POLICY IF EXISTS "lecture_ecoles_universelle" ON public.ecoles;
CREATE POLICY "lecture_ecoles_universelle" ON public.ecoles FOR SELECT USING (true);

DROP POLICY IF EXISTS "insertion_ecoles_universelle" ON public.ecoles;
CREATE POLICY "insertion_ecoles_universelle" ON public.ecoles FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "modification_ecoles_universelle" ON public.ecoles;
CREATE POLICY "modification_ecoles_universelle" ON public.ecoles FOR UPDATE
  USING (
    mon_role() = 'super_admin'
    OR (
      id = mon_ecole()
      AND (
        mon_role() = 'directeur'
        OR (mon_role() = 'enseignant' AND NOT EXISTS (SELECT 1 FROM public.profiles d WHERE d.ecole_id = ecoles.id AND d.role = 'directeur' AND d.id <> auth.uid()))
      )
    )
  )
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (
      id = mon_ecole()
      AND (
        mon_role() = 'directeur'
        OR (mon_role() = 'enseignant' AND NOT EXISTS (SELECT 1 FROM public.profiles d WHERE d.ecole_id = ecoles.id AND d.role = 'directeur' AND d.id <> auth.uid()))
      )
    )
  );

DROP POLICY IF EXISTS "suppression_ecoles_universelle" ON public.ecoles;
CREATE POLICY "suppression_ecoles_universelle" ON public.ecoles FOR DELETE USING (mon_role() = 'super_admin');

-- PROFILS : Cloisonnement strict par établissement, aucune auto-élévation
DROP POLICY IF EXISTS "lecture_profiles_universelle" ON public.profiles;
CREATE POLICY "lecture_profiles_universelle" ON public.profiles FOR SELECT USING (
  mon_role() = 'super_admin'
  OR auth.uid() = id
  OR (ecole_id IS NOT NULL AND ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable'))
);

DROP POLICY IF EXISTS "insertion_profiles_universelle" ON public.profiles;
CREATE POLICY "insertion_profiles_universelle" ON public.profiles FOR INSERT WITH CHECK (
  mon_role() = 'super_admin'
  OR (mon_role() = 'directeur' AND ecole_id = mon_ecole() AND COALESCE(role, 'en_attente') IN ('enseignant', 'secretaire', 'comptable', 'parent', 'en_attente'))
  OR (auth.uid() = id AND COALESCE(role, 'en_attente') IN ('enseignant', 'secretaire', 'comptable', 'parent', 'en_attente'))
);

DROP POLICY IF EXISTS "modification_profiles_universelle" ON public.profiles;
CREATE POLICY "modification_profiles_universelle" ON public.profiles FOR UPDATE
  USING (
    mon_role() = 'super_admin'
    OR (mon_role() = 'directeur' AND ecole_id = mon_ecole() AND COALESCE(role, 'en_attente') <> 'super_admin')
    OR auth.uid() = id
  )
  WITH CHECK (
    mon_role() = 'super_admin'
    OR (mon_role() = 'directeur' AND ecole_id = mon_ecole() AND COALESCE(role, 'en_attente') IN ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent', 'en_attente'))
    OR (auth.uid() = id AND COALESCE(role, 'en_attente') <> 'super_admin' AND COALESCE(role, 'en_attente') = mon_role() AND ecole_id IS NOT DISTINCT FROM mon_ecole())
  );

DROP POLICY IF EXISTS "suppression_profiles_universelle" ON public.profiles;
CREATE POLICY "suppression_profiles_universelle" ON public.profiles FOR DELETE USING (
  mon_role() = 'super_admin'
  OR (mon_role() = 'directeur' AND ecole_id = mon_ecole() AND COALESCE(role, 'en_attente') <> 'super_admin' AND id <> auth.uid())
);

-- CLASSES : Cloisonnement strict par établissement
DROP POLICY IF EXISTS "classes_toutes_operations" ON public.classes;
CREATE POLICY "classes_select_ecole" ON public.classes FOR SELECT USING (
  mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent'))
);
CREATE POLICY "classes_ecriture_direction" ON public.classes FOR ALL
  USING (mon_role() = 'super_admin' OR (mon_role() = 'directeur' AND ecole_id = mon_ecole()))
  WITH CHECK (mon_role() = 'super_admin' OR (mon_role() = 'directeur' AND ecole_id = mon_ecole()));

-- ELEVES : Cloisonnement strict par établissement
DROP POLICY IF EXISTS "eleves_toutes_operations" ON public.eleves;
CREATE POLICY "eleves_select_ecole" ON public.eleves FOR SELECT USING (
  mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent'))
);
CREATE POLICY "eleves_ecriture_ecole" ON public.eleves FOR ALL
  USING (mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire')))
  WITH CHECK (mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire')));

-- NOTES : Cloisonnement strict par établissement
DROP POLICY IF EXISTS "notes_toutes_operations" ON public.notes;
CREATE POLICY "notes_select_ecole" ON public.notes FOR SELECT USING (
  mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'parent'))
);
CREATE POLICY "notes_ecriture_ecole" ON public.notes FOR ALL
  USING (mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant')))
  WITH CHECK (mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant')));

-- ABSENCES : Cloisonnement strict par établissement
DROP POLICY IF EXISTS "absences_toutes_operations" ON public.absences;
CREATE POLICY "absences_select_ecole" ON public.absences FOR SELECT USING (
  mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'parent'))
);
CREATE POLICY "absences_ecriture_ecole" ON public.absences FOR ALL
  USING (mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire')))
  WITH CHECK (mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire')));

-- COMPTABILITE : Cloisonnement strict par établissement
DROP POLICY IF EXISTS "compta_toutes_operations" ON public.operations_comptables;
CREATE POLICY "compta_ecole" ON public.operations_comptables FOR ALL
  USING (mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'comptable', 'secretaire')))
  WITH CHECK (mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'comptable', 'secretaire')));

-- PAIEMENTS : Cloisonnement strict par établissement
DROP POLICY IF EXISTS "paiements_toutes_operations" ON public.paiements_abonnements;
CREATE POLICY "paiements_select_ecole" ON public.paiements_abonnements FOR SELECT USING (
  mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'comptable')) OR auth.uid() = user_id
);
CREATE POLICY "paiements_insert_ecole" ON public.paiements_abonnements FOR INSERT WITH CHECK (
  mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'comptable') AND (user_id IS NULL OR user_id = auth.uid()))
);
CREATE POLICY "paiements_gestion_super_admin" ON public.paiements_abonnements FOR ALL
  USING (mon_role() = 'super_admin')
  WITH CHECK (mon_role() = 'super_admin');

-- NOTIFICATIONS : Cloisonnement strict par établissement
DROP POLICY IF EXISTS "notifs_toutes_operations" ON public.notifications;
CREATE POLICY "notifs_select_ecole" ON public.notifications FOR SELECT USING (
  mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent'))
);
CREATE POLICY "notifs_ecriture_ecole" ON public.notifications FOR ALL
  USING (mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable')))
  WITH CHECK (mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'comptable')));

-- DEVOIRS : Cloisonnement strict par établissement
DROP POLICY IF EXISTS "devoirs_toutes_operations" ON public.devoirs;
CREATE POLICY "devoirs_select_ecole" ON public.devoirs FOR SELECT USING (
  mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant', 'secretaire', 'parent'))
);
CREATE POLICY "devoirs_ecriture_ecole" ON public.devoirs FOR ALL
  USING (mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant')))
  WITH CHECK (mon_role() = 'super_admin' OR (ecole_id = mon_ecole() AND mon_role() IN ('directeur', 'enseignant')));

-- ─── 13. PURGE DÉFINITIVE DES COMPTES ET ÉCOLES DÉMO (SEULE CS LA MISSION DE DIEU CONSERVÉE) ───
DO $$
DECLARE
  v_ecole_id uuid;
  v_devise text := 'Discipline - Travail - Succès [SAH_CONFIG]{"plan":"sur_mesure","nom_plan":"Pack Institutionnel Illimité","statut":"actif","nb_classes_max":999,"modules":["notes_bulletins","absences","comptabilite"],"quota_telechargements":999999,"illimite":true}';
BEGIN
  -- A. Garantir l'existence des colonnes (évite l'erreur 42703)
  BEGIN
    EXECUTE 'ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS statut_abonnement text DEFAULT ''actif''';
    EXECUTE 'ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS plan_actuel text DEFAULT ''institutionnel''';
    EXECUTE 'ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS classes_autorisees integer DEFAULT 100';
    EXECUTE 'ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS date_fin_abonnement timestamptz DEFAULT (now() + interval ''365 days'')';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  -- 1. Identifier l'école réelle créée par l'utilisateur : CS LA MISSION DE DIEU
  SELECT id INTO v_ecole_id FROM public.ecoles 
  WHERE nom ILIKE '%MISSION%DIEU%' OR nom ILIKE '%MISSION DE DIEU%'
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_ecole_id IS NULL THEN
    SELECT id INTO v_ecole_id FROM public.ecoles ORDER BY created_at ASC LIMIT 1;
  END IF;

  -- 2. Si l'école n'existe pas encore sous ce nom, l'insérer proprement
  IF v_ecole_id IS NULL THEN
    v_ecole_id := '00000000-0000-4000-a000-000000000001'::uuid;
    INSERT INTO public.ecoles (
      id, nom, lieu, telephone, iepp, devise, dre
    ) VALUES (
      v_ecole_id,
      'CS LA MISSION DE DIEU',
      'Lomé, Togo',
      '+228 90 00 00 00',
      'Lomé Centre',
      v_devise,
      'Grand Lomé'
    )
    ON CONFLICT (id) DO UPDATE SET
      nom = 'CS LA MISSION DE DIEU',
      devise = v_devise;
  END IF;

  -- Mise à jour dynamique pour éviter toute erreur de compilation PL/pgSQL
  EXECUTE 'UPDATE public.ecoles
           SET nom = ''CS LA MISSION DE DIEU'',
               devise = $1,
               statut_abonnement = ''actif'',
               plan_actuel = ''institutionnel'',
               classes_autorisees = 100,
               date_fin_abonnement = now() + interval ''365 days''
           WHERE id = $2'
  USING v_devise, v_ecole_id;

  -- 3. Supprimer TOUTES les écoles fictives ou de démonstration (autre que LA MISSION DE DIEU)
  DELETE FROM public.ecoles 
  WHERE id != v_ecole_id;

  -- 4. Raccrocher les données existantes à LA MISSION DE DIEU
  IF to_regclass('public.classes') IS NOT NULL THEN
    EXECUTE 'UPDATE public.classes SET ecole_id = $1 WHERE ecole_id != $1 OR ecole_id IS NULL' USING v_ecole_id;
  END IF;
  IF to_regclass('public.eleves') IS NOT NULL THEN
    EXECUTE 'UPDATE public.eleves SET ecole_id = $1 WHERE ecole_id != $1 OR ecole_id IS NULL' USING v_ecole_id;
  END IF;
  IF to_regclass('public.notes') IS NOT NULL THEN
    EXECUTE 'UPDATE public.notes SET ecole_id = $1 WHERE ecole_id != $1 OR ecole_id IS NULL' USING v_ecole_id;
  END IF;
  IF to_regclass('public.absences') IS NOT NULL THEN
    EXECUTE 'UPDATE public.absences SET ecole_id = $1 WHERE ecole_id != $1 OR ecole_id IS NULL' USING v_ecole_id;
  END IF;
  IF to_regclass('public.operations_comptables') IS NOT NULL THEN
    EXECUTE 'UPDATE public.operations_comptables SET ecole_id = $1 WHERE ecole_id != $1 OR ecole_id IS NULL' USING v_ecole_id;
  END IF;

  -- 5. Nettoyer UNIQUEMENT les faux profils démo
  DELETE FROM public.profiles
  WHERE (
    (email NOT ILIKE 'honoreagbodo@gmail.com' AND identifiant != 'honore')
    AND (
      email ILIKE '%demo%'
      OR identifiant ILIKE '%demo%'
      OR email ILIKE '%reference%'
      OR identifiant ILIKE '%reference%'
      OR email ILIKE '%test%'
      OR nom_complet ILIKE '%démo%'
      OR nom_complet ILIKE '%demo%'
    )
  );

  -- Raccrocher tous les profils légitimes (hors compte Créateur) à LA MISSION DE DIEU
  EXECUTE 'UPDATE public.profiles SET ecole_id = $1 WHERE (ecole_id IS NULL OR ecole_id != $1) AND lower(coalesce(email, '''')) <> ''honoreagbodo@gmail.com'' AND lower(coalesce(identifiant, '''')) <> ''honore''' USING v_ecole_id;

  -- 6. Mettre à jour et sécuriser le compte Super Admin Fondateur Honore Agbodo (aucun mot de passe par défaut codé en dur, aucune école imposée)
  IF EXISTS (SELECT 1 FROM public.profiles WHERE email ILIKE 'honoreagbodo@gmail.com' OR identifiant = 'honore') THEN
    UPDATE public.profiles
    SET 
      email = 'honoreagbodo@gmail.com',
      identifiant = 'honore',
      nom_complet = 'Honoré Agbodo',
      role = 'super_admin',
      mot_de_passe = CASE WHEN coalesce(mot_de_passe, '') LIKE 'pbkdf2_sha256$%' OR coalesce(mot_de_passe, '') LIKE 'sha256_v1$%' THEN mot_de_passe ELSE '' END,
      ecole_id = NULL,
      titre = 'M.'
    WHERE email ILIKE 'honoreagbodo@gmail.com' OR identifiant = 'honore';
  ELSE
    INSERT INTO public.profiles (id, email, identifiant, nom_complet, role, ecole_id, mot_de_passe, titre)
    VALUES (
      'a0000000-0000-4000-a000-000000000001',
      'honoreagbodo@gmail.com',
      'honore',
      'Honoré Agbodo',
      'super_admin',
      NULL,
      '',
      'M.'
    );
  END IF;
END $$;

-- ============================================================
-- FIN DU SCRIPT MAÎTRE — BASE DE DONNÉES PRÊTE ET MULTI-APPAREILS
-- ============================================================
