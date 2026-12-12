-- ============================================================
-- SAH GESTION SCOLAIRE — SCRIPT DE PASSAGE EN MODE PRO / ILLIMITÉ
-- Fichier : sql/13_activer_abonnement_pro_ecoles.sql
-- À exécuter dans votre console Supabase : SQL Editor
-- (https://supabase.com/dashboard/project/zvrhylsllyeuoxgzvpoo/sql/new)
-- ============================================================

-- 0. AJOUT DES COLONNES NÉCESSAIRES (ÉVITE TOUTE ERREUR 42703)
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS statut_abonnement text DEFAULT 'actif';
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS plan_actuel text DEFAULT 'institutionnel';
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS classes_autorisees integer DEFAULT 100;
ALTER TABLE public.ecoles ADD COLUMN IF NOT EXISTS date_fin_abonnement timestamptz DEFAULT (now() + interval '365 days');

-- 1. ACTIVER LE PACK INSTITUTIONNEL ILLIMITÉ SUR TOUTES LES ÉCOLES
-- Débloque immédiatement : classes illimitées, tous les modules (Notes, Absences, Compta),
-- et les impressions/téléchargements illimités de bulletins pour tous les comptes enseignants/directeurs.
UPDATE public.ecoles
SET 
  statut_abonnement = 'actif',
  plan_actuel = 'institutionnel',
  classes_autorisees = 100,
  date_fin_abonnement = now() + interval '365 days',
  devise = CASE 
    WHEN devise LIKE '%[SAH_CONFIG]%' THEN 
      split_part(devise, '[SAH_CONFIG]', 1) || ' [SAH_CONFIG]{"plan":"sur_mesure","nom_plan":"Pack Institutionnel Illimité","nb_classes_max":999,"modules":["notes_bulletins","absences","comptabilite"],"statut":"actif","quota_telechargements":999999,"telechargements_consommes":0,"illimite":true}'
    ELSE 
      coalesce(nullif(devise,''), 'Discipline - Travail - Succès') || ' [SAH_CONFIG]{"plan":"sur_mesure","nom_plan":"Pack Institutionnel Illimité","nb_classes_max":999,"modules":["notes_bulletins","absences","comptabilite"],"statut":"actif","quota_telechargements":999999,"telechargements_consommes":0,"illimite":true}'
  END;

-- 2. VÉRIFICATION DU RÉSULTAT
SELECT id, nom, lieu, statut_abonnement, plan_actuel, classes_autorisees, devise 
FROM public.ecoles;
