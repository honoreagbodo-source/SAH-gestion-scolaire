-- ============================================================
-- SAH GESTION SCOLAIRE — MIGRATION : RENSEIGNEMENTS SUR L'ÉCOLE, BARÈME ET LOGO
-- Fichier : sql/03_renseignements_ecole_bareme_logo.sql
-- À exécuter dans votre console Supabase SQL Editor si nécessaire
-- ============================================================

-- 1. Ajout des colonnes pour l'école
alter table public.ecoles add column if not exists pays text default 'République Togolaise';
alter table public.ecoles add column if not exists region text default '';
alter table public.ecoles add column if not exists adresse text default '';
alter table public.ecoles add column if not exists email text default '';
alter table public.ecoles add column if not exists telephones jsonb default '[]'::jsonb;
alter table public.ecoles add column if not exists logo_url text default '';
alter table public.ecoles add column if not exists bareme_config jsonb default '{}'::jsonb;

-- Commentaire descriptif
comment on column public.ecoles.pays is 'Pays ou République officielle (ex: République Togolaise)';
comment on column public.ecoles.region is 'Région administrative de l''école';
comment on column public.ecoles.email is 'Adresse Gmail ou email officiel de l''établissement';
comment on column public.ecoles.telephones is 'Liste des numéros de téléphone de l''établissement (un ou plusieurs)';
comment on column public.ecoles.logo_url is 'Image du logo officiel (en-tête centré et filigrane des documents)';
comment on column public.ecoles.bareme_config is 'Configuration personnalisée des points maximums et coefficients';
