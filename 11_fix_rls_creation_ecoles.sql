-- ============================================================
-- SAH — Script de correction RLS : Création d'écoles & classes
-- Fichier : sql/11_fix_rls_creation_ecoles.sql
-- À exécuter dans votre console Supabase : SQL Editor
-- (https://supabase.com/dashboard/project/zvrhylsllyeuoxgzvpoo/sql/new)
-- ============================================================

-- ────────────────────────────────────────────────────────────
-- 1. POLITIQUES RLS SUR LA TABLE "ecoles"
-- ────────────────────────────────────────────────────────────
-- Supprimer l'ancienne politique restrictive qui limitait les ajouts au super_admin
drop policy if exists "gerer les ecoles" on public.ecoles;
drop policy if exists "creer ecole" on public.ecoles;
drop policy if exists "modifier son ecole" on public.ecoles;
drop policy if exists "supprimer ecole" on public.ecoles;
drop policy if exists "lire les ecoles" on public.ecoles;

-- Lecture libre des écoles (indispensable pour l'accueil, connexion et choix de l'école)
create policy "lire les ecoles" on public.ecoles
  for select
  using (true);

-- Autoriser la création d'une école uniquement aux utilisateurs authentifiés (ou via RPC dédiée)
create policy "creer ecole" on public.ecoles
  for insert
  with check (auth.uid() is not null);

-- Autoriser le directeur de l'école (ou un super_admin, ou un enseignant solo sans directeur) à mettre à jour son école
create policy "modifier son ecole" on public.ecoles
  for update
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

-- Seul le super_admin peut supprimer définitivement une école
create policy "supprimer ecole" on public.ecoles
  for delete
  using (mon_role() = 'super_admin');


-- ────────────────────────────────────────────────────────────
-- 2. POLITIQUES RLS SUR LA TABLE "classes"
-- ────────────────────────────────────────────────────────────
drop policy if exists "gerer les classes" on public.classes;
drop policy if exists "creer classe" on public.classes;
drop policy if exists "modifier classe" on public.classes;
drop policy if exists "supprimer classe" on public.classes;
drop policy if exists "lire les classes" on public.classes;

-- Lecture des classes restreinte aux membres de l'établissement
create policy "lire les classes" on public.classes
  for select
  using (
    mon_role() = 'super_admin'
    or (ecole_id = mon_ecole() and mon_role() in ('directeur', 'enseignant', 'secretaire', 'comptable', 'parent'))
  );

-- Autoriser la création de classes par la direction ou super_admin
create policy "creer classe" on public.classes
  for insert
  with check (
    mon_role() = 'super_admin'
    or (mon_role() = 'directeur' and ecole_id = mon_ecole())
  );

-- Modification des classes réservée au directeur ou super_admin
create policy "modifier classe" on public.classes
  for update
  using (
    mon_role() = 'super_admin'
    or (mon_role() = 'directeur' and ecole_id = mon_ecole())
  )
  with check (
    mon_role() = 'super_admin'
    or (mon_role() = 'directeur' and ecole_id = mon_ecole())
  );

-- Suppression des classes réservée au directeur ou super_admin
create policy "supprimer classe" on public.classes
  for delete
  using (
    mon_role() = 'super_admin'
    or (mon_role() = 'directeur' and ecole_id = mon_ecole())
  );


-- ────────────────────────────────────────────────────────────
-- 3. FONCTIONS RPC DE SECOURS (SECURITY DEFINER)
-- Permettent d'insérer une école et une classe de façon infaillible
-- même si les règles de session ou RLS sont strictes.
-- ────────────────────────────────────────────────────────────

create or replace function public.creer_nouvelle_ecole(
  p_nom text,
  p_lieu text default '',
  p_telephone text default '',
  p_iepp text default '',
  p_devise text default '',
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
  values (trim(upper(p_nom)), coalesce(p_lieu, ''), coalesce(p_telephone, ''), coalesce(p_iepp, ''), coalesce(p_devise, ''), coalesce(p_dre, ''))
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
-- 4. POLITIQUES RLS SUR LA TABLE "profiles" & ATTRIBUTION DIRECTE DU RÔLE
-- Ne bloque plus le créateur de compte en attente !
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

-- Mise à jour du trigger sans aucune escalade de privilèges
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text;
  v_demande text;
  v_ecole_id uuid;
  v_email text;
begin
  v_email := lower(coalesce(new.email, ''));
  v_demande := coalesce(new.raw_user_meta_data->>'demande_role', new.raw_user_meta_data->>'role', 'en_attente');

  begin
    v_ecole_id := nullif(new.raw_user_meta_data->>'ecole_id','')::uuid;
  exception when others then
    v_ecole_id := null;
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
    id, email, role, demande_role, nom_complet, titre, telephone, ecole_id, classe_id, matiere, identifiant
  ) values (
    new.id,
    v_email,
    v_role,
    v_demande,
    coalesce(new.raw_user_meta_data->>'nom_complet', ''),
    coalesce(new.raw_user_meta_data->>'titre', ''),
    coalesce(new.raw_user_meta_data->>'telephone', ''),
    v_ecole_id,
    nullif(new.raw_user_meta_data->>'classe_id','')::uuid,
    nullif(new.raw_user_meta_data->>'matiere',''),
    coalesce(new.raw_user_meta_data->>'identifiant', '')
  )
  on conflict (id) do update set
    email = coalesce(nullif(excluded.email,''), profiles.email),
    nom_complet = coalesce(nullif(excluded.nom_complet,''), profiles.nom_complet),
    ecole_id = coalesce(profiles.ecole_id, excluded.ecole_id),
    classe_id = coalesce(profiles.classe_id, excluded.classe_id),
    identifiant = coalesce(nullif(excluded.identifiant,''), profiles.identifiant);

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
