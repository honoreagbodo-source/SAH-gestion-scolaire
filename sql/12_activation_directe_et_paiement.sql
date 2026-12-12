-- ============================================================
-- SAH — Script d'activation directe & Gestion des paiements
-- Fichier : sql/12_activation_directe_et_paiement.sql
-- À exécuter dans votre console Supabase : SQL Editor
-- (https://supabase.com/dashboard/project/zvrhylsllyeuoxgzvpoo/sql/new)
-- ============================================================

-- ────────────────────────────────────────────────────────────
-- 1. TABLE DES TRANSACTIONS & PAIEMENTS D'ABONNEMENTS
-- Supporte : T-Money (Togocom), Flooz (Moov Togo), Wave, Carte, Espèces/Virement
-- ────────────────────────────────────────────────────────────
create table if not exists public.paiements_abonnements (
  id uuid primary key default gen_random_uuid(),
  ecole_id uuid references public.ecoles(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  plan text not null,
  nom_plan text not null,
  montant numeric(12,2) not null default 0,
  devise_monetaire text not null default 'F CFA',
  moyen_paiement text not null, -- 'tmoney', 'flooz', 'wave', 'carte', 'especes', 'essai_gratuit'
  telephone_payeur text default '',
  reference_transaction text default '',
  statut text not null default 'valide', -- 'valide', 'en_cours', 'essai'
  annee_scolaire text default '2026-2027',
  created_at timestamptz default now()
);

-- RLS sur les paiements
alter table public.paiements_abonnements enable row level security;

drop policy if exists "lire paiements" on public.paiements_abonnements;
create policy "lire paiements" on public.paiements_abonnements
  for select using (
    mon_role() = 'super_admin'
    or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'comptable'))
    or auth.uid() = user_id
  );

drop policy if exists "creer paiement" on public.paiements_abonnements;
create policy "creer paiement" on public.paiements_abonnements
  for insert with check (
    mon_role() = 'super_admin'
    or (
      ecole_id = mon_ecole()
      and mon_role() in ('directeur', 'comptable')
      and (user_id is null or user_id = auth.uid())
    )
  );

drop policy if exists "gerer paiements" on public.paiements_abonnements;
create policy "gerer paiements" on public.paiements_abonnements
  for update using (mon_role() = 'super_admin')
  with check (mon_role() = 'super_admin');


-- ────────────────────────────────────────────────────────────
-- 2. TRIGGER D'INSCRIPTION : ATTRIBUTION SÉCURISÉE DU RÔLE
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
  v_identifiant text;
  v_email text;
begin
  v_email := lower(coalesce(new.email, ''));
  v_demande := coalesce(new.raw_user_meta_data->>'demande_role', new.raw_user_meta_data->>'role', 'en_attente');

  v_nom := coalesce(new.raw_user_meta_data->>'nom_complet', '');
  v_titre := coalesce(new.raw_user_meta_data->>'titre', '');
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
    id,
    email,
    role,
    demande_role,
    nom_complet,
    titre,
    telephone,
    ecole_id,
    classe_id,
    matiere,
    identifiant
  )
  values (
    new.id,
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
  on conflict (id) do update set
    email = coalesce(nullif(excluded.email,''), profiles.email),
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

-- Réattacher le trigger
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();


-- ────────────────────────────────────────────────────────────
-- 3. POLITIQUES RLS SUR LA TABLE PROFILES
-- ────────────────────────────────────────────────────────────
alter table public.profiles enable row level security;

drop policy if exists "lire les profils" on public.profiles;
create policy "lire les profils" on public.profiles
  for select using (
    mon_role() = 'super_admin'
    or auth.uid() = id
    or (ecole_id is not null and ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire', 'comptable'))
  );

drop policy if exists "inserer son profil" on public.profiles;
create policy "inserer son profil" on public.profiles
  for insert with check (
    mon_role() = 'super_admin'
    or (mon_role() = 'directeur' and ecole_id = mon_ecole() and coalesce(role, 'en_attente') in ('enseignant', 'secretaire', 'comptable', 'parent', 'en_attente'))
    or (auth.uid() = id and coalesce(role, 'en_attente') in ('enseignant', 'secretaire', 'comptable', 'parent', 'en_attente'))
  );

drop policy if exists "modifier son profil" on public.profiles;
drop policy if exists "gerer profils" on public.profiles;
create policy "modifier son profil" on public.profiles
  for update using (
    mon_role() = 'super_admin'
    or (mon_role() = 'directeur' and ecole_id = mon_ecole() and coalesce(role, 'en_attente') <> 'super_admin')
    or auth.uid() = id
  )
  with check (
    mon_role() = 'super_admin'
    or (mon_role() = 'directeur' and ecole_id = mon_ecole() and coalesce(role, 'en_attente') in ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent', 'en_attente'))
    or (auth.uid() = id and coalesce(role, 'en_attente') <> 'super_admin' and coalesce(role, 'en_attente') = mon_role() and ecole_id is not distinct from mon_ecole())
  );


-- ────────────────────────────────────────────────────────────
-- 4. FONCTION RPC SÉCURISÉE POUR ACTIVER SON PROPRE COMPTE
-- ────────────────────────────────────────────────────────────
create or replace function public.activer_mon_compte(p_role text default null)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid;
  v_role_final text;
  v_profile public.profiles;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'Non authentifié';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found then
    raise exception 'Profil introuvable';
  end if;

  if lower(coalesce(v_profile.email, '')) = 'honoreagbodo@gmail.com' then
    v_role_final := 'super_admin';
  else
    v_role_final := coalesce(p_role, v_profile.demande_role, v_profile.role, 'en_attente');
    if v_role_final not in ('directeur','enseignant','secretaire','comptable','parent','en_attente') then
      v_role_final := 'en_attente';
    end if;
    if v_role_final = 'directeur' then
      if v_profile.ecole_id is null or exists (select 1 from public.profiles p where p.ecole_id = v_profile.ecole_id and p.role = 'directeur' and p.id <> v_uid) then
        v_role_final := 'en_attente';
      end if;
    end if;
  end if;

  update public.profiles
  set role = v_role_final
  where id = v_uid
  returning * into v_profile;

  return row_to_json(v_profile);
end;
$$;

grant execute on function public.activer_mon_compte(text) to authenticated, service_role;
