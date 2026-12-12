-- ============================================================
-- SAH GESTION SCOLAIRE — SCHÉMA COMPLET & SÉCURITÉ SUPABASE
-- Fichier : sql/01_schema_complet_supabase.sql
-- À exécuter dans votre console Supabase : SQL Editor
-- (https://supabase.com/dashboard/project/zvrhylsllyeuoxgzvpoo/sql/new)
-- ============================================================

-- 1. EXTENSIONS
create extension if not exists "pgcrypto";
create extension if not exists "uuid-ossp";

-- ────────────────────────────────────────────────────────────
-- 2. TABLES PRINCIPALES
-- ────────────────────────────────────────────────────────────

-- TABLE : ÉCOLES
create table if not exists public.ecoles (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  lieu text default '',
  telephone text default '',
  iepp text default '',
  devise text default 'F CFA',
  dre text default '',
  statut_abonnement text default 'actif',
  plan_actuel text default 'standard',
  classes_autorisees integer default 6,
  date_fin_abonnement timestamptz default (now() + interval '365 days'),
  created_at timestamptz default now()
);

-- TABLE : CLASSES
create table if not exists public.classes (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid not null references public.ecoles(id) on delete cascade,
  nom text not null,
  niveau_base text not null,
  annee_scolaire text default '2026-2027',
  created_at timestamptz default now()
);

-- TABLE : PROFILS UTILISATEURS
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text default 'en_attente',
  demande_role text default 'en_attente',
  nom_complet text default '',
  titre text default 'M.',
  telephone text default '',
  identifiant text default '',
  ecole_id uuid references public.ecoles(id) on delete set null,
  classe_id uuid references public.classes(id) on delete set null,
  matiere text default null,
  created_at timestamptz default now()
);

-- TABLE : ÉLÈVES
create table if not exists public.eleves (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid not null references public.ecoles(id) on delete cascade,
  classe_id uuid not null references public.classes(id) on delete cascade,
  nom text not null,
  prenom text default '',
  sexe text default 'M',
  genre text default 'M',
  date_naissance date,
  matricule text default '',
  nom_parent text default '',
  telephone_parent text default '',
  annee_scolaire text default '2026-2027',
  created_at timestamptz default now()
);

-- TABLE : NOTES & ÉVALUATIONS
create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid not null references public.ecoles(id) on delete cascade,
  classe_id uuid not null references public.classes(id) on delete cascade,
  eleve_id uuid not null references public.eleves(id) on delete cascade,
  matiere text not null,
  type_note text not null default 'COMPOSITION', -- 'COMPOSITION', 'DEVOIR', 'INTERROGATION'
  valeur numeric not null default 0,
  periode text default 'COMPOSITION DU PREMIER TRIMESTRE',
  annee_scolaire text default '2026-2027',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- TABLE : ABSENCES & PRÉSENCES
create table if not exists public.absences (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid not null references public.ecoles(id) on delete cascade,
  classe_id uuid not null references public.classes(id) on delete cascade,
  eleve_id uuid not null references public.eleves(id) on delete cascade,
  date_presence date not null default current_date,
  statut text not null default 'absent', -- 'absent', 'retard', 'present'
  justifie boolean default false,
  motif text default '',
  created_at timestamptz default now()
);

-- TABLE : COMPTABILITÉ (RECETTES & DÉPENSES)
create table if not exists public.operations_comptables (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid not null references public.ecoles(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  type text not null, -- 'recette', 'depense'
  libelle text not null,
  montant numeric(12,2) not null default 0,
  date_operation date default current_date,
  created_at timestamptz default now()
);

-- TABLE : NOTIFICATIONS & MESSAGES INTERNES
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid references public.ecoles(id) on delete cascade,
  titre text not null,
  message text not null,
  type text default 'info',
  lue_par text[] default '{}',
  created_at timestamptz default now()
);

-- TABLE : DEVOIRS & TRAVAUX
create table if not exists public.devoirs (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid not null references public.ecoles(id) on delete cascade,
  classe_id uuid not null references public.classes(id) on delete cascade,
  matiere text not null,
  titre text not null,
  description text default '',
  date_echeance date,
  created_at timestamptz default now()
);

-- TABLE : PAIEMENTS & ABONNEMENTS
create table if not exists public.paiements_abonnements (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid references public.ecoles(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  plan text not null,
  nom_plan text not null,
  montant numeric(12,2) not null default 0,
  devise_monetaire text not null default 'F CFA',
  moyen_paiement text not null,
  telephone_payeur text default '',
  reference_transaction text default '',
  statut text not null default 'valide',
  annee_scolaire text default '2026-2027',
  created_at timestamptz default now()
);

-- ────────────────────────────────────────────────────────────
-- 3. INDEX DE RECHERCHE RAPIDE
-- ────────────────────────────────────────────────────────────
create index if not exists idx_classes_ecole on public.classes(ecole_id);
create index if not exists idx_eleves_classe on public.eleves(classe_id);
create index if not exists idx_eleves_ecole on public.eleves(ecole_id);
create index if not exists idx_notes_eleve on public.notes(eleve_id);
create index if not exists idx_notes_classe on public.notes(classe_id);
create index if not exists idx_notes_periode on public.notes(periode);
create index if not exists idx_absences_eleve on public.absences(eleve_id);
create index if not exists idx_profiles_ecole on public.profiles(ecole_id);
create index if not exists idx_compta_ecole on public.operations_comptables(ecole_id);

-- ────────────────────────────────────────────────────────────
-- 4. FONCTIONS HELPER UTILISATEUR
-- ────────────────────────────────────────────────────────────
create or replace function public.mon_role()
returns text
language sql
security definer
stable
set search_path = public
as $$
  select coalesce(role, 'en_attente') from public.profiles where id = auth.uid();
$$;

create or replace function public.mon_ecole()
returns uuid
language sql
security definer
stable
set search_path = public
as $$
  select ecole_id from public.profiles where id = auth.uid();
$$;

-- ────────────────────────────────────────────────────────────
-- 5. POLITIQUES DE SÉCURITÉ ROW LEVEL SECURITY (RLS)
-- ────────────────────────────────────────────────────────────

-- Activer RLS sur toutes les tables
alter table public.ecoles enable row level security;
alter table public.classes enable row level security;
alter table public.profiles enable row level security;
alter table public.eleves enable row level security;
alter table public.notes enable row level security;
alter table public.absences enable row level security;
alter table public.operations_comptables enable row level security;
alter table public.notifications enable row level security;
alter table public.devoirs enable row level security;
alter table public.paiements_abonnements enable row level security;

-- POLITIQUES : ECOLES
drop policy if exists "ecoles_select" on public.ecoles;
create policy "ecoles_select" on public.ecoles for select using (true);

drop policy if exists "ecoles_insert" on public.ecoles;
create policy "ecoles_insert" on public.ecoles for insert with check (auth.uid() is not null);

drop policy if exists "ecoles_update" on public.ecoles;
create policy "ecoles_update" on public.ecoles for update
  using (
    mon_role() = 'super_admin'
    or (
      id = mon_ecole()
      and (
        mon_role() = 'directeur'
        or (mon_role() = 'enseignant' and not exists (select 1 from public.profiles d where d.ecole_id = ecoles.id and d.role = 'directeur' and d.id <> auth.uid()))
      )
    )
  )
  with check (
    mon_role() = 'super_admin'
    or (
      id = mon_ecole()
      and (
        mon_role() = 'directeur'
        or (mon_role() = 'enseignant' and not exists (select 1 from public.profiles d where d.ecole_id = ecoles.id and d.role = 'directeur' and d.id <> auth.uid()))
      )
    )
  );

drop policy if exists "ecoles_delete" on public.ecoles;
create policy "ecoles_delete" on public.ecoles for delete using (
  mon_role() = 'super_admin'
);

-- POLITIQUES : CLASSES
drop policy if exists "classes_select" on public.classes;
create policy "classes_select" on public.classes for select using (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent'))
);

drop policy if exists "classes_insert" on public.classes;
create policy "classes_insert" on public.classes for insert with check (
  mon_role() = 'super_admin' or (mon_role() = 'directeur' and ecole_id = mon_ecole())
);

drop policy if exists "classes_update" on public.classes;
create policy "classes_update" on public.classes for update
  using (mon_role() = 'super_admin' or (mon_role() = 'directeur' and ecole_id = mon_ecole()))
  with check (mon_role() = 'super_admin' or (mon_role() = 'directeur' and ecole_id = mon_ecole()));

drop policy if exists "classes_delete" on public.classes;
create policy "classes_delete" on public.classes for delete using (
  mon_role() = 'super_admin' or (mon_role() = 'directeur' and ecole_id = mon_ecole())
);

-- POLITIQUES : PROFILES
drop policy if exists "profiles_select" on public.profiles;
create policy "profiles_select" on public.profiles for select using (
  mon_role() = 'super_admin'
  or auth.uid() = id
  or (ecole_id is not null and ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire', 'comptable'))
);

drop policy if exists "profiles_insert" on public.profiles;
create policy "profiles_insert" on public.profiles for insert with check (
  mon_role() = 'super_admin'
  or (mon_role() = 'directeur' and ecole_id = mon_ecole() and coalesce(role, 'en_attente') in ('enseignant', 'secretaire', 'comptable', 'parent', 'en_attente'))
  or (auth.uid() = id and coalesce(role, 'en_attente') in ('enseignant', 'secretaire', 'comptable', 'parent', 'en_attente'))
);

drop policy if exists "profiles_update" on public.profiles;
create policy "profiles_update" on public.profiles for update
  using (
    mon_role() = 'super_admin'
    or (mon_role() = 'directeur' and ecole_id = mon_ecole() and coalesce(role, 'en_attente') <> 'super_admin')
    or auth.uid() = id
  )
  with check (
    mon_role() = 'super_admin'
    or (mon_role() = 'directeur' and ecole_id = mon_ecole() and coalesce(role, 'en_attente') in ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent', 'en_attente'))
    or (auth.uid() = id and coalesce(role, 'en_attente') <> 'super_admin' and coalesce(role, 'en_attente') = mon_role() and ecole_id is not distinct from mon_ecole())
  );

drop policy if exists "profiles_delete" on public.profiles;
create policy "profiles_delete" on public.profiles for delete using (
  mon_role() = 'super_admin' or (mon_role() = 'directeur' and ecole_id = mon_ecole() and coalesce(role, 'en_attente') <> 'super_admin' and id <> auth.uid())
);

-- POLITIQUES : ELEVES
drop policy if exists "eleves_select" on public.eleves;
create policy "eleves_select" on public.eleves for select using (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent'))
);

drop policy if exists "eleves_insert" on public.eleves;
create policy "eleves_insert" on public.eleves for insert with check (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire'))
);

drop policy if exists "eleves_update" on public.eleves;
create policy "eleves_update" on public.eleves for update
  using (mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire')))
  with check (mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire')));

drop policy if exists "eleves_delete" on public.eleves;
create policy "eleves_delete" on public.eleves for delete using (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'secretaire'))
);

-- POLITIQUES : NOTES
drop policy if exists "notes_select" on public.notes;
create policy "notes_select" on public.notes for select using (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire', 'parent'))
);

drop policy if exists "notes_insert" on public.notes;
create policy "notes_insert" on public.notes for insert with check (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant'))
);

drop policy if exists "notes_update" on public.notes;
create policy "notes_update" on public.notes for update
  using (mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant')))
  with check (mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant')));

drop policy if exists "notes_delete" on public.notes;
create policy "notes_delete" on public.notes for delete using (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant'))
);

-- POLITIQUES : ABSENCES
drop policy if exists "absences_select" on public.absences;
create policy "absences_select" on public.absences for select using (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire', 'parent'))
);

drop policy if exists "absences_insert" on public.absences;
create policy "absences_insert" on public.absences for insert with check (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire'))
);

drop policy if exists "absences_update" on public.absences;
create policy "absences_update" on public.absences for update
  using (mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire')))
  with check (mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire')));

drop policy if exists "absences_delete" on public.absences;
create policy "absences_delete" on public.absences for delete using (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire'))
);

-- POLITIQUES : OPERATIONS COMPTABLES
drop policy if exists "compta_select" on public.operations_comptables;
create policy "compta_select" on public.operations_comptables for select using (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'comptable', 'secretaire'))
);

drop policy if exists "compta_insert" on public.operations_comptables;
create policy "compta_insert" on public.operations_comptables for insert with check (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'comptable', 'secretaire'))
);

drop policy if exists "compta_update" on public.operations_comptables;
create policy "compta_update" on public.operations_comptables for update
  using (mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'comptable', 'secretaire')))
  with check (mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'comptable', 'secretaire')));

drop policy if exists "compta_delete" on public.operations_comptables;
create policy "compta_delete" on public.operations_comptables for delete using (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'comptable'))
);

-- POLITIQUES : NOTIFICATIONS & DEVOIRS
drop policy if exists "notifs_select" on public.notifications;
create policy "notifs_select" on public.notifications for select using (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent'))
);
drop policy if exists "notifs_insert" on public.notifications;
create policy "notifs_insert" on public.notifications for insert with check (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire', 'comptable'))
);
drop policy if exists "notifs_update" on public.notifications;
create policy "notifs_update" on public.notifications for update
  using (mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent')))
  with check (mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent')));

drop policy if exists "devoirs_select" on public.devoirs;
create policy "devoirs_select" on public.devoirs for select using (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire', 'parent'))
);
drop policy if exists "devoirs_insert" on public.devoirs;
create policy "devoirs_insert" on public.devoirs for insert with check (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant'))
);
drop policy if exists "devoirs_update" on public.devoirs;
create policy "devoirs_update" on public.devoirs for update
  using (mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant')))
  with check (mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant')));

-- POLITIQUES : PAIEMENTS
drop policy if exists "paiements_select" on public.paiements_abonnements;
create policy "paiements_select" on public.paiements_abonnements for select using (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'comptable')) or auth.uid() = user_id
);
drop policy if exists "paiements_insert" on public.paiements_abonnements;
create policy "paiements_insert" on public.paiements_abonnements for insert with check (
  mon_role() = 'super_admin' or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'comptable') and (user_id is null or user_id = auth.uid()))
);
drop policy if exists "paiements_update" on public.paiements_abonnements;
create policy "paiements_update" on public.paiements_abonnements for update
  using (mon_role() = 'super_admin')
  with check (mon_role() = 'super_admin');

-- ────────────────────────────────────────────────────────────
-- 6. FONCTIONS RPC DE CRÉATION RAPIDE
-- ────────────────────────────────────────────────────────────
create or replace function public.creer_nouvelle_ecole(
  p_nom text,
  p_lieu text default '',
  p_telephone text default '',
  p_iepp text default '',
  p_devise text default 'F CFA',
  p_dre text default ''
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ecole public.ecoles;
begin
  insert into public.ecoles (nom, lieu, telephone, iepp, devise, dre)
  values (trim(upper(p_nom)), coalesce(p_lieu, ''), coalesce(p_telephone, ''), coalesce(p_iepp, ''), coalesce(p_devise, 'F CFA'), coalesce(p_dre, ''))
  returning * into v_ecole;

  return row_to_json(v_ecole);
end;
$$;

grant execute on function public.creer_nouvelle_ecole(text, text, text, text, text, text) to anon, authenticated, service_role;

create or replace function public.creer_nouvelle_classe(
  p_ecole_id uuid,
  p_niveau_base text,
  p_suffixe text default '',
  p_annee_scolaire text default '2026-2027'
)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nom text;
  v_classe public.classes;
begin
  if p_suffixe is not null and trim(p_suffixe) != '' then
    v_nom := p_niveau_base || ' ' || trim(p_suffixe);
  else
    v_nom := p_niveau_base;
  end if;

  insert into public.classes (ecole_id, nom, niveau_base, annee_scolaire)
  values (p_ecole_id, v_nom, p_niveau_base, p_annee_scolaire)
  returning * into v_classe;

  return row_to_json(v_classe);
end;
$$;

grant execute on function public.creer_nouvelle_classe(uuid, text, text, text) to anon, authenticated, service_role;

-- ────────────────────────────────────────────────────────────
-- 7. TRIGGER UTILISATEURS (AUTH.USERS -> PROFILES)
-- ────────────────────────────────────────────────────────────
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_demande text;
  v_nom text;
  v_titre text;
  v_tel text;
  v_ecole_id uuid;
  v_classe_id uuid;
  v_matiere text;
  v_email text;
begin
  v_email := lower(coalesce(new.email, ''));
  v_demande := coalesce(new.raw_user_meta_data->>'demande_role', new.raw_user_meta_data->>'role', 'en_attente');

  v_nom := coalesce(new.raw_user_meta_data->>'nom_complet', '');
  v_titre := coalesce(new.raw_user_meta_data->>'titre', 'M.');
  v_tel := coalesce(new.raw_user_meta_data->>'telephone', '');
  v_identifiant := coalesce(new.raw_user_meta_data->>'identifiant', '');
  v_matiere := nullif(new.raw_user_meta_data->>'matiere', '');

  begin
    v_ecole_id := nullif(new.raw_user_meta_data->>'ecole_id', '')::uuid;
  exception when others then
    v_ecole_id := null;
  end;

  begin
    v_classe_id := nullif(new.raw_user_meta_data->>'classe_id', '')::uuid;
  exception when others then
    v_classe_id := null;
  end;

  if v_email = 'honoreagbodo@gmail.com' then
    v_role := 'super_admin';
    v_demande := 'super_admin';
  else
    v_role := coalesce(new.raw_user_meta_data->>'role', v_demande, 'en_attente');
    if v_role not in ('directeur','enseignant','secretaire','comptable','parent','en_attente') then
      v_role := 'en_attente';
    end if;
    if v_role = 'directeur' then
      if v_ecole_id is null or exists (select 1 from public.profiles p where p.ecole_id = v_ecole_id and p.role = 'directeur' and p.id <> new.id) then
        v_role := 'en_attente';
      end if;
    end if;
  end if;

  insert into public.profiles (
    id, role, demande_role, nom_complet, titre, telephone, ecole_id, classe_id, matiere, identifiant
  )
  values (
    new.id,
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
  on conflict (id) do update set
    nom_complet = coalesce(nullif(excluded.nom_complet,''), profiles.nom_complet),
    titre = coalesce(nullif(excluded.titre,''), profiles.titre),
    telephone = coalesce(nullif(excluded.telephone,''), profiles.telephone),
    ecole_id = coalesce(profiles.ecole_id, excluded.ecole_id),
    classe_id = coalesce(profiles.classe_id, excluded.classe_id),
    matiere = coalesce(excluded.matiere, profiles.matiere),
    identifiant = coalesce(nullif(excluded.identifiant,''), profiles.identifiant);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
