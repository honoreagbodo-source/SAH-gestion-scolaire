-- ============================================================
-- 17. SUPPRESSION DÉFINITIVE DE TOUS LES COMPTES ET ÉCOLES DÉMO
-- & ACTIVATION DE L'ABONNEMENT ILLIMITÉ POUR CS LA MISSION DE DIEU
-- ============================================================
-- Ce script :
-- 1. Ajoute les colonnes manquantes (statut_abonnement, plan_actuel, etc.) de manière 100% sécurisée
-- 2. Évite l'erreur 42703 (colonne inexistante) grâce aux ALTER TABLE et au SQL dynamique EXECUTE
-- 3. Conserve UNIQUEMENT l'école réelle de l'utilisateur : "CS LA MISSION DE DIEU"
-- 4. Active l'abonnement institutionnel illimité pour l'école et tous ses utilisateurs
-- 5. Raccroche TOUS les comptes utilisateurs légitimes (enseignants, directeurs, comptables) à cette école
-- 6. Supprime "ÉCOLE LA RÉFÉRENCE", tous les faux comptes démo et toutes les données de test
-- ============================================================

-- ─── ÉTAPE A : AJOUT DES COLONNES NÉCESSAIRES (ÉVITE TOUTE ERREUR 42703) ───
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS statut_abonnement text DEFAULT 'actif';
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS plan_actuel text DEFAULT 'institutionnel';
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS classes_autorisees integer DEFAULT 100;
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS date_fin_abonnement timestamptz DEFAULT (now() + interval '365 days');
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS pays text DEFAULT 'République Togolaise';
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS region text DEFAULT '';
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS adresse text DEFAULT '';
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS email text DEFAULT '';
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS telephones jsonb DEFAULT '[]'::jsonb;
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS logo_url text DEFAULT '';
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS bareme_config jsonb DEFAULT '{}'::jsonb;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email text DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS identifiant text DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS nom_complet text DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role text DEFAULT 'en_attente';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS mot_de_passe text DEFAULT '';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS ecole_id uuid;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS classe_id uuid;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS matiere text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS titre text DEFAULT 'M.';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS telephone text DEFAULT '';

-- ─── ÉTAPE B : NETTOYAGE ET CONSERVATION STRICTE DE LA VRAIE ÉCOLE ───
DO $$
DECLARE
  v_mission_id uuid;
  v_devise text := 'Discipline - Travail - Succès [SAH_CONFIG]{"plan":"sur_mesure","nom_plan":"Pack Institutionnel Illimité","statut":"actif","nb_classes_max":999,"modules":["notes_bulletins","absences","comptabilite"],"quota_telechargements":999999,"illimite":true}';
BEGIN
  -- A. Garantir l'existence des colonnes en dynamique (évite 42703 même si seul ce bloc DO est copié)
  BEGIN
    EXECUTE 'ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS statut_abonnement text DEFAULT ''actif''';
    EXECUTE 'ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS plan_actuel text DEFAULT ''institutionnel''';
    EXECUTE 'ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS classes_autorisees integer DEFAULT 100';
    EXECUTE 'ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS date_fin_abonnement timestamptz DEFAULT (now() + interval ''365 days'')';
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  -- 1. Identifier ou créer l'école réelle : CS LA MISSION DE DIEU
  SELECT id INTO v_mission_id 
  FROM public.ecoles 
  WHERE nom ILIKE '%MISSION%DIEU%' OR nom ILIKE '%MISSION DE DIEU%'
  ORDER BY created_at ASC 
  LIMIT 1;

  IF v_mission_id IS NULL THEN
    -- Si aucune école avec ce nom, prendre la première école existante si présente pour ne pas perdre l'ID
    SELECT id INTO v_mission_id FROM public.ecoles ORDER BY created_at ASC LIMIT 1;
  END IF;

  IF v_mission_id IS NULL THEN
    v_mission_id := '00000000-0000-4000-a000-000000000001'::uuid;
    INSERT INTO public.ecoles (
      id, nom, lieu, telephone, iepp, devise, dre
    ) VALUES (
      v_mission_id,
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

  -- Mise à jour dynamique de l'école réelle pour garantir l'abonnement illimité sans erreur statique
  EXECUTE 'UPDATE public.ecoles 
           SET nom = ''CS LA MISSION DE DIEU'', 
               devise = $1, 
               statut_abonnement = ''actif'', 
               plan_actuel = ''institutionnel'', 
               classes_autorisees = 100,
               date_fin_abonnement = now() + interval ''365 days''
           WHERE id = $2'
  USING v_devise, v_mission_id;

  -- 2. Supprimer TOUTES les écoles fictives ou de démonstration (autre que LA MISSION DE DIEU)
  DELETE FROM public.ecoles 
  WHERE id != v_mission_id;

  -- 3. Raccrocher TOUTES les données légitimes à CS LA MISSION DE DIEU
  IF to_regclass('public.classes') IS NOT NULL THEN
    EXECUTE 'UPDATE public.classes SET ecole_id = $1 WHERE ecole_id != $1 OR ecole_id IS NULL' USING v_mission_id;
  END IF;

  IF to_regclass('public.eleves') IS NOT NULL THEN
    EXECUTE 'UPDATE public.eleves SET ecole_id = $1 WHERE ecole_id != $1 OR ecole_id IS NULL' USING v_mission_id;
  END IF;

  IF to_regclass('public.notes') IS NOT NULL THEN
    EXECUTE 'UPDATE public.notes SET ecole_id = $1 WHERE ecole_id != $1 OR ecole_id IS NULL' USING v_mission_id;
  END IF;

  IF to_regclass('public.absences') IS NOT NULL THEN
    EXECUTE 'UPDATE public.absences SET ecole_id = $1 WHERE ecole_id != $1 OR ecole_id IS NULL' USING v_mission_id;
  END IF;

  IF to_regclass('public.operations_comptables') IS NOT NULL THEN
    EXECUTE 'UPDATE public.operations_comptables SET ecole_id = $1 WHERE ecole_id != $1 OR ecole_id IS NULL' USING v_mission_id;
  END IF;

  -- 4. Purger STRICTEMENT les faux comptes démo (ne supprimer QUE les comptes qui sont explicitement démo/test)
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

  -- 5. Raccrocher TOUS les profils légitimes d'école (hors Créateur) à CS LA MISSION DE DIEU
  EXECUTE 'UPDATE public.profiles 
           SET ecole_id = $1 
           WHERE (ecole_id IS NULL OR ecole_id != $1)
             AND lower(coalesce(email, '''')) <> ''honoreagbodo@gmail.com''
             AND lower(coalesce(identifiant, '''')) <> ''honore''' 
  USING v_mission_id;

  -- 6. Rapatrier et sécuriser le compte Super Admin Fondateur Honoré Agbodo (aucun mot de passe codé en dur, aucune école imposée)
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
    INSERT INTO public.profiles (
      id, email, identifiant, nom_complet, role, ecole_id, mot_de_passe, titre
    ) VALUES (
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

  -- 7. Nettoyer les faux utilisateurs d'authentification Supabase si possible
  BEGIN
    DELETE FROM auth.users
    WHERE email NOT ILIKE 'honoreagbodo@gmail.com'
      AND (
        email ILIKE '%demo%'
        OR email ILIKE '%reference%'
        OR email ILIKE '%test%'
      );
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;

  RAISE NOTICE 'Succès : CS LA MISSION DE DIEU et tous les comptes sont rattachés et configurés en abonnement illimité.';
END $$;
