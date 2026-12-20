-- ============================================================
-- 23. EXTENSION SAH GESTION SCOLAIRE
--     Lycées généraux, Lycées techniques, Établissements professionnels
--     & Centres de formation professionnelle et technique
-- Fichier : sql/23_extension_lycees_technique_formation.sql
-- À exécuter dans la console Supabase : SQL Editor
-- ============================================================
-- RÈGLE DE SÉCURITÉ & RÉVERSIBILITÉ :
-- - Migration 100 % ADDITIVE : aucune table, colonne ou donnée
--   existante (Primaire / Collège / Comptes / Abonnements / Récupération)
--   n'est supprimée ni modifiée.
-- - Toutes les nouvelles colonnes acceptent NULL / ont une valeur par défaut.
-- - Toutes les nouvelles tables activent RLS avec cloisonnement strict
--   par établissement (public.mon_ecole() / public.mon_role()).
-- - Pour annuler proprement si besoin (uniquement avant saisie de données) :
--   DROP TABLE IF EXISTS public.transferts_eleves, public.stages,
--     public.entreprises_partenaires, public.paiements_eleves,
--     public.frais_scolarite, public.historique_saisies,
--     public.evaluations_config, public.affectations_enseignants,
--     public.affectations_matieres, public.modules_formation,
--     public.matieres_referentiel, public.periodes_evaluation,
--     public.sessions_formation, public.formations,
--     public.specialites, public.filieres, public.series,
--     public.niveaux, public.cycles CASCADE;
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ─── 1. COLONNES ADDITIVES SUR LES TABLES EXISTANTES ─────────

ALTER TABLE public.ecoles
  ADD COLUMN IF NOT EXISTS type_etablissement text DEFAULT 'auto',
  ADD COLUMN IF NOT EXISTS mode_organisation_pedagogique text DEFAULT 'trimestrielle',
  ADD COLUMN IF NOT EXISTS regles_calcul jsonb DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS config_extension jsonb DEFAULT '{}'::jsonb;

ALTER TABLE public.classes
  ADD COLUMN IF NOT EXISTS cycle_id uuid,
  ADD COLUMN IF NOT EXISTS niveau_id uuid,
  ADD COLUMN IF NOT EXISTS serie_id uuid,
  ADD COLUMN IF NOT EXISTS filiere_id uuid,
  ADD COLUMN IF NOT EXISTS specialite_id uuid,
  ADD COLUMN IF NOT EXISTS option_label text DEFAULT '',
  ADD COLUMN IF NOT EXISTS groupe_label text DEFAULT '',
  ADD COLUMN IF NOT EXISTS nb_annees_formation integer DEFAULT 1,
  ADD COLUMN IF NOT EXISTS capacite_max integer DEFAULT 60;

ALTER TABLE public.eleves
  ADD COLUMN IF NOT EXISTS statut_eleve text DEFAULT 'actif',
  ADD COLUMN IF NOT EXISTS type_apprenant text DEFAULT 'eleve',
  ADD COLUMN IF NOT EXISTS formation_id uuid,
  ADD COLUMN IF NOT EXISTS session_id uuid,
  ADD COLUMN IF NOT EXISTS redoublant boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS date_inscription date DEFAULT current_date,
  ADD COLUMN IF NOT EXISTS observations_admin text DEFAULT '';

ALTER TABLE public.notes
  ADD COLUMN IF NOT EXISTS session_id uuid,
  ADD COLUMN IF NOT EXISTS module_id uuid,
  ADD COLUMN IF NOT EXISTS coefficient numeric DEFAULT 1,
  ADD COLUMN IF NOT EXISTS bareme_max numeric DEFAULT 20,
  ADD COLUMN IF NOT EXISTS ponderation numeric DEFAULT 1,
  ADD COLUMN IF NOT EXISTS saisi_par uuid,
  ADD COLUMN IF NOT EXISTS commentaire text DEFAULT '';

-- ─── 2. STRUCTURE PÉDAGOGIQUE DYNAMIQUE ──────────────────────

CREATE TABLE IF NOT EXISTS public.cycles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  code text NOT NULL DEFAULT '',
  nom text NOT NULL,
  description text DEFAULT '',
  nb_annees integer DEFAULT 3,
  ordre integer DEFAULT 1,
  actif boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.niveaux (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  cycle_id uuid REFERENCES public.cycles(id) ON DELETE RESTRICT,
  code text DEFAULT '',
  nom text NOT NULL,
  ordre integer DEFAULT 1,
  actif boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  cycle_id uuid REFERENCES public.cycles(id) ON DELETE SET NULL,
  code text NOT NULL,
  nom text NOT NULL,
  categorie text DEFAULT 'generale', -- 'generale' | 'technique' | 'professionnelle' | 'personnalisee'
  description text DEFAULT '',
  actif boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.filieres (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  domaine text DEFAULT '',
  code text DEFAULT '',
  nom text NOT NULL,
  description text DEFAULT '',
  actif boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.specialites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  filiere_id uuid REFERENCES public.filieres(id) ON DELETE SET NULL,
  serie_id uuid REFERENCES public.series(id) ON DELETE SET NULL,
  code text DEFAULT '',
  nom text NOT NULL,
  option_label text DEFAULT '',
  actif boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

-- ─── 3. CENTRES DE FORMATION & SESSIONS ──────────────────────

CREATE TABLE IF NOT EXISTS public.formations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  filiere_id uuid REFERENCES public.filieres(id) ON DELETE SET NULL,
  specialite_id uuid REFERENCES public.specialites(id) ON DELETE SET NULL,
  nom text NOT NULL,
  domaine_professionnel text DEFAULT '',
  specialite_nom text DEFAULT '',
  niveau_entree text DEFAULT '',
  mode_organisation text DEFAULT 'modulaire', -- 'trimestrielle' | 'semestrielle' | 'modulaire' | 'annuelle' | 'session'
  duree_valeur integer DEFAULT 12,
  duree_unite text DEFAULT 'mois', -- 'mois' | 'annees' | 'semaines'
  nb_modules integer DEFAULT 0,
  volume_horaire_total numeric DEFAULT 0,
  conditions_validation text DEFAULT 'Moyenne >= 10/20 et validation de tous les modules obligatoires',
  diplome_delivre text DEFAULT 'Attestation de fin de formation',
  seuil_validation numeric DEFAULT 10,
  actif boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sessions_formation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  formation_id uuid REFERENCES public.formations(id) ON DELETE SET NULL,
  code text DEFAULT '',
  nom text NOT NULL,
  annee_scolaire text DEFAULT '2026-2027',
  date_debut date,
  date_fin date,
  statut text DEFAULT 'ouverte', -- 'planifiee' | 'ouverte' | 'cloturee'
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.periodes_evaluation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  session_id uuid REFERENCES public.sessions_formation(id) ON DELETE SET NULL,
  type_periode text NOT NULL DEFAULT 'trimestre', -- 'trimestre' | 'semestre' | 'module' | 'session'
  code text DEFAULT '',
  libelle text NOT NULL,
  annee_scolaire text DEFAULT '2026-2027',
  ordre integer DEFAULT 1,
  date_debut date,
  date_fin date,
  cloturee boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

-- ─── 4. MATIÈRES, MODULES & AFFECTATIONS ─────────────────────

CREATE TABLE IF NOT EXISTS public.matieres_referentiel (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  code text DEFAULT '',
  nom text NOT NULL,
  type_cours text DEFAULT 'theorique', -- 'theorique' | 'pratique' | 'mixte' | 'td' | 'tp' | 'atelier' | 'stage' | 'soutenance'
  volume_horaire numeric DEFAULT 0,
  coefficient_defaut numeric DEFAULT 1,
  bareme_max_defaut numeric DEFAULT 20,
  obligatoire boolean DEFAULT true,
  description text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.modules_formation (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  formation_id uuid REFERENCES public.formations(id) ON DELETE CASCADE,
  code text DEFAULT '',
  nom text NOT NULL,
  type_module text DEFAULT 'mixte', -- 'theorique' | 'pratique' | 'atelier' | 'stage' | 'soutenance' | 'mixte'
  ordre integer DEFAULT 1,
  volume_horaire numeric DEFAULT 0,
  coefficient numeric DEFAULT 1,
  bareme_max numeric DEFAULT 20,
  seuil_validation numeric DEFAULT 10,
  obligatoire boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.affectations_matieres (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  matiere_id uuid NOT NULL REFERENCES public.matieres_referentiel(id) ON DELETE CASCADE,
  classe_id uuid REFERENCES public.classes(id) ON DELETE CASCADE,
  serie_id uuid REFERENCES public.series(id) ON DELETE CASCADE,
  niveau_id uuid REFERENCES public.niveaux(id) ON DELETE CASCADE,
  formation_id uuid REFERENCES public.formations(id) ON DELETE CASCADE,
  coefficient numeric DEFAULT 1,
  bareme_max numeric DEFAULT 20,
  volume_horaire numeric DEFAULT 0,
  obligatoire boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.affectations_enseignants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  enseignant_id uuid NOT NULL,
  enseignant_nom text DEFAULT '',
  classe_id uuid REFERENCES public.classes(id) ON DELETE CASCADE,
  serie_id uuid REFERENCES public.series(id) ON DELETE CASCADE,
  matiere_id uuid REFERENCES public.matieres_referentiel(id) ON DELETE SET NULL,
  module_id uuid REFERENCES public.modules_formation(id) ON DELETE SET NULL,
  matiere_nom text DEFAULT '',
  peut_saisir boolean DEFAULT true,
  peut_modifier boolean DEFAULT true,
  annee_scolaire text DEFAULT '2026-2027',
  created_at timestamptz DEFAULT now()
);

-- ─── 5. PONDÉRATIONS D'ÉVALUATIONS & HISTORIQUE DE SAISIE ────

CREATE TABLE IF NOT EXISTS public.evaluations_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  type_note text NOT NULL, -- INTERROGATION, DEVOIR_SURVEILLE, COMPOSITION, EXAMEN_BLANC, EXAMEN_SEMESTRIEL, EXAMEN_FINAL, TP, ORAL, EVAL_PRO, STAGE, SOUTENANCE, RATTRAPAGE
  libelle text NOT NULL,
  ponderation numeric DEFAULT 1,
  bareme_max numeric DEFAULT 20,
  actif boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.historique_saisies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  user_id uuid,
  user_nom text DEFAULT '',
  action text NOT NULL, -- 'creation' | 'modification' | 'suppression'
  classe_id uuid,
  periode text DEFAULT '',
  matiere_nom text DEFAULT '',
  eleve_id uuid,
  ancienne_valeur numeric,
  nouvelle_valeur numeric,
  details text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

-- ─── 6. FINANCES SCOLAIRES, TRANSFERTS & STAGES ──────────────

CREATE TABLE IF NOT EXISTS public.frais_scolarite (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  classe_id uuid REFERENCES public.classes(id) ON DELETE SET NULL,
  serie_id uuid REFERENCES public.series(id) ON DELETE SET NULL,
  formation_id uuid REFERENCES public.formations(id) ON DELETE SET NULL,
  libelle text NOT NULL,
  type_frais text DEFAULT 'scolarite', -- 'inscription' | 'reinscription' | 'scolarite' | 'formation' | 'atelier' | 'examen' | 'autre'
  montant_total numeric(12,2) NOT NULL DEFAULT 0,
  devise_monetaire text DEFAULT 'F CFA',
  annee_scolaire text DEFAULT '2026-2027',
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.paiements_eleves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  eleve_id uuid NOT NULL REFERENCES public.eleves(id) ON DELETE CASCADE,
  frais_id uuid REFERENCES public.frais_scolarite(id) ON DELETE SET NULL,
  libelle text DEFAULT 'Paiement scolarité',
  montant_paye numeric(12,2) NOT NULL DEFAULT 0,
  moyen_paiement text DEFAULT 'especes', -- 'especes' | 'tmoney' | 'flooz' | 'virement' | 'cheque'
  reference_recu text DEFAULT '',
  date_paiement date DEFAULT current_date,
  encaisse_par text DEFAULT '',
  observations text DEFAULT '',
  annee_scolaire text DEFAULT '2026-2027',
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.entreprises_partenaires (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  nom text NOT NULL,
  secteur text DEFAULT '',
  adresse text DEFAULT '',
  contact_nom text DEFAULT '',
  telephone text DEFAULT '',
  email text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  eleve_id uuid NOT NULL REFERENCES public.eleves(id) ON DELETE CASCADE,
  formation_id uuid REFERENCES public.formations(id) ON DELETE SET NULL,
  entreprise_id uuid REFERENCES public.entreprises_partenaires(id) ON DELETE SET NULL,
  entreprise_nom text DEFAULT '',
  maitre_stage text DEFAULT '',
  date_debut date,
  date_fin date,
  note_stage numeric,
  appreciation text DEFAULT '',
  statut text DEFAULT 'planifie', -- 'planifie' | 'en_cours' | 'termine' | 'valide' | 'non_valide'
  annee_scolaire text DEFAULT '2026-2027',
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.transferts_eleves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ecole_id uuid NOT NULL REFERENCES public.ecoles(id) ON DELETE CASCADE,
  eleve_id uuid NOT NULL REFERENCES public.eleves(id) ON DELETE CASCADE,
  type_mouvement text NOT NULL DEFAULT 'transfert_interne', -- 'inscription' | 'reinscription' | 'transfert_interne' | 'transfert_sortant' | 'redoublement' | 'radiation'
  classe_source text DEFAULT '',
  classe_destination text DEFAULT '',
  etablissement_destination text DEFAULT '',
  motif text DEFAULT '',
  date_mouvement date DEFAULT current_date,
  annee_scolaire text DEFAULT '2026-2027',
  created_at timestamptz DEFAULT now()
);

-- ─── 7. INDEX DE PERFORMANCE ─────────────────────────────────

CREATE INDEX IF NOT EXISTS idx_cycles_ecole ON public.cycles(ecole_id);
CREATE INDEX IF NOT EXISTS idx_niveaux_ecole ON public.niveaux(ecole_id);
CREATE INDEX IF NOT EXISTS idx_series_ecole ON public.series(ecole_id);
CREATE INDEX IF NOT EXISTS idx_filieres_ecole ON public.filieres(ecole_id);
CREATE INDEX IF NOT EXISTS idx_specialites_ecole ON public.specialites(ecole_id);
CREATE INDEX IF NOT EXISTS idx_formations_ecole ON public.formations(ecole_id);
CREATE INDEX IF NOT EXISTS idx_sessions_ecole ON public.sessions_formation(ecole_id);
CREATE INDEX IF NOT EXISTS idx_periodes_ecole ON public.periodes_evaluation(ecole_id);
CREATE INDEX IF NOT EXISTS idx_matieres_ref_ecole ON public.matieres_referentiel(ecole_id);
CREATE INDEX IF NOT EXISTS idx_modules_form_ecole ON public.modules_formation(ecole_id);
CREATE INDEX IF NOT EXISTS idx_aff_mat_ecole ON public.affectations_matieres(ecole_id);
CREATE INDEX IF NOT EXISTS idx_aff_ens_ecole ON public.affectations_enseignants(ecole_id, enseignant_id);
CREATE INDEX IF NOT EXISTS idx_eval_cfg_ecole ON public.evaluations_config(ecole_id);
CREATE INDEX IF NOT EXISTS idx_hist_saisies_ecole ON public.historique_saisies(ecole_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_frais_ecole ON public.frais_scolarite(ecole_id);
CREATE INDEX IF NOT EXISTS idx_paiements_eleves_ecole ON public.paiements_eleves(ecole_id, eleve_id);
CREATE INDEX IF NOT EXISTS idx_entreprises_ecole ON public.entreprises_partenaires(ecole_id);
CREATE INDEX IF NOT EXISTS idx_stages_ecole ON public.stages(ecole_id, eleve_id);
CREATE INDEX IF NOT EXISTS idx_transferts_ecole ON public.transferts_eleves(ecole_id, eleve_id);

-- ─── 8. SÉCURITÉ RLS STRICTE SUR TOUTES LES NOUVELLES TABLES ──

DO $$
DECLARE
  t text;
  nouvelles_tables text[] := ARRAY[
    'cycles', 'niveaux', 'series', 'filieres', 'specialites',
    'formations', 'sessions_formation', 'periodes_evaluation',
    'matieres_referentiel', 'modules_formation',
    'affectations_matieres', 'affectations_enseignants',
    'evaluations_config', 'historique_saisies',
    'frais_scolarite', 'paiements_eleves',
    'entreprises_partenaires', 'stages', 'transferts_eleves'
  ];
BEGIN
  FOREACH t IN ARRAY nouvelles_tables LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS "%s_select_ecole" ON public.%I', t, t);
    EXECUTE format('DROP POLICY IF EXISTS "%s_write_ecole" ON public.%I', t, t);

    -- Lecture : strictement cloisonnée à l'établissement (ou super_admin)
    EXECUTE format(
      'CREATE POLICY "%s_select_ecole" ON public.%I FOR SELECT USING (
        public.mon_role() = ''super_admin''
        OR ecole_id = public.mon_ecole()
      )',
      t, t
    );

    -- Écriture : réservée à super_admin / directeur / secretaire (sauf historique_saisies où l'enseignant peut journaliser ses saisies)
    IF t = 'historique_saisies' THEN
      EXECUTE format(
        'CREATE POLICY "%s_write_ecole" ON public.%I FOR ALL USING (
          public.mon_role() = ''super_admin''
          OR (ecole_id = public.mon_ecole() AND public.mon_role() IN (''directeur'',''secretaire'',''enseignant''))
        ) WITH CHECK (
          public.mon_role() = ''super_admin''
          OR (ecole_id = public.mon_ecole() AND public.mon_role() IN (''directeur'',''secretaire'',''enseignant''))
        )',
        t, t
      );
    ELSE
      EXECUTE format(
        'CREATE POLICY "%s_write_ecole" ON public.%I FOR ALL USING (
          public.mon_role() = ''super_admin''
          OR (ecole_id = public.mon_ecole() AND public.mon_role() IN (''directeur'',''secretaire''))
        ) WITH CHECK (
          public.mon_role() = ''super_admin''
          OR (ecole_id = public.mon_ecole() AND public.mon_role() IN (''directeur'',''secretaire''))
        )',
        t, t
      );
    END IF;
  END LOOP;
END $$;

-- Recharger immédiatement le cache de schéma PostgREST
NOTIFY pgrst, 'reload schema';
