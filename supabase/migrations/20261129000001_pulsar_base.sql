-- ================================================================
--  PULSAR ECO GROUP — BASE DE DONNÉES (Supabase / PostgreSQL)
--  Projets, historique, catalogue partagé, sécurité par ligne (RLS).
--  À exécuter une fois : Supabase > SQL Editor > coller > Run
--  (ou : supabase db push). Voir CONFIGURATION.md.
-- ================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------
--  1. PROJETS : un projet = un utilisateur propriétaire
-- ---------------------------------------------------------------
create sequence if not exists public.projets_numero_seq;

create table if not exists public.projets (
  id            uuid primary key default gen_random_uuid(),
  reference     text not null unique,                  -- ex. PEG-2026-000123 (jamais réutilisée)
  uid           uuid not null references auth.users (id) on delete cascade default auth.uid(),
  nom_projet    text not null check (char_length(nom_projet) between 1 and 120),
  type_module   text not null check (type_module in ('Ménage', 'Agricole', 'Entreprise & Institution')),
  etape         smallint not null default 1 check (etape between 1 and 6),
  etat          jsonb not null default '{}'::jsonb,    -- état complet du parcours (saisies, cases, choix)
  resume        jsonb not null default '{}'::jsonb,    -- chiffres clés pour le tableau de bord
  statut        text not null default 'brouillon' check (statut in ('brouillon', 'en_cours', 'termine')),
  version       integer not null default 1,
  date_creation timestamptz not null default now(),
  date_maj      timestamptz not null default now()
);
create index if not exists projets_uid_maj_idx on public.projets (uid, date_maj desc);

-- Référence lisible générée par le serveur, unique, jamais modifiable
create or replace function public.projets_avant_insertion() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.uid := auth.uid();                                   -- le propriétaire est TOUJOURS l'utilisateur connecté
  if new.uid is null then raise exception 'Connexion requise'; end if;
  new.reference := 'PEG-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.projets_numero_seq')::text, 6, '0');
  new.version := 1;
  new.date_creation := now();
  new.date_maj := now();
  return new;
end $$;

create or replace function public.projets_avant_maj() returns trigger
language plpgsql as $$
begin
  new.id := old.id;
  new.reference := old.reference;                          -- la référence ne change jamais
  new.uid := old.uid;                                      -- un projet ne change pas de propriétaire
  new.date_creation := old.date_creation;
  new.version := old.version + 1;
  new.date_maj := now();
  return new;
end $$;

drop trigger if exists projets_insertion on public.projets;
create trigger projets_insertion before insert on public.projets
  for each row execute function public.projets_avant_insertion();
drop trigger if exists projets_maj on public.projets;
create trigger projets_maj before update on public.projets
  for each row execute function public.projets_avant_maj();

-- ---------------------------------------------------------------
--  2. HISTORIQUE : une entrée à chaque enregistrement d'étape
--     (écrit par le serveur seulement, lecture par le propriétaire)
-- ---------------------------------------------------------------
create table if not exists public.projets_historique (
  id          bigint generated always as identity primary key,
  projet_id   uuid not null references public.projets (id) on delete cascade,
  uid         uuid not null references auth.users (id) on delete cascade,
  reference   text not null,
  nom_projet  text not null,
  action      text not null,          -- creation | etape | renommage | duplication
  etape       smallint,
  version     integer,
  etat        jsonb,                  -- copie de l'état à cet instant (restauration possible)
  date_action timestamptz not null default now()
);
create index if not exists historique_uid_date_idx on public.projets_historique (uid, date_action desc);
create index if not exists historique_projet_idx on public.projets_historique (projet_id, date_action desc);

create or replace function public.projets_journaliser() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_action text;
begin
  if tg_op = 'INSERT' then
    v_action := coalesce(new.etat ->> '_origine', 'creation');
  elsif new.nom_projet is distinct from old.nom_projet and new.etat = old.etat then
    v_action := 'renommage';
  else
    v_action := 'etape';
  end if;
  insert into public.projets_historique (projet_id, uid, reference, nom_projet, action, etape, version, etat)
  values (new.id, new.uid, new.reference, new.nom_projet, v_action, new.etape, new.version, new.etat);
  -- On garde les 50 dernières versions par projet
  delete from public.projets_historique h
   where h.projet_id = new.id
     and h.id not in (select id from public.projets_historique where projet_id = new.id order by date_action desc, id desc limit 50);
  return null;
end $$;

drop trigger if exists projets_journal on public.projets;
create trigger projets_journal after insert or update on public.projets
  for each row execute function public.projets_journaliser();

-- ---------------------------------------------------------------
--  3. CATALOGUE PARTAGÉ : ajouts visibles par tous,
--     aucune modification ni suppression par les utilisateurs
-- ---------------------------------------------------------------
create table if not exists public.catalogue_partage (
  id          uuid primary key default gen_random_uuid(),
  categorie   text not null check (categorie in ('panneaux', 'batteries', 'onduleurs')),
  donnees     jsonb not null,
  ajoute_par  uuid references auth.users (id) on delete set null default auth.uid(),
  date_ajout  timestamptz not null default now()
);

create or replace function public.catalogue_avant_insertion() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.ajoute_par := auth.uid();
  if new.ajoute_par is null then raise exception 'Connexion requise'; end if;
  new.date_ajout := now();
  return new;
end $$;
drop trigger if exists catalogue_insertion on public.catalogue_partage;
create trigger catalogue_insertion before insert on public.catalogue_partage
  for each row execute function public.catalogue_avant_insertion();

-- ---------------------------------------------------------------
--  4. SÉCURITÉ PAR LIGNE : chacun ne voit et ne modifie QUE ses projets
-- ---------------------------------------------------------------
alter table public.projets enable row level security;
alter table public.projets_historique enable row level security;
alter table public.catalogue_partage enable row level security;

drop policy if exists projets_lecture on public.projets;
drop policy if exists projets_creation on public.projets;
drop policy if exists projets_modification on public.projets;
drop policy if exists projets_suppression on public.projets;
create policy projets_lecture on public.projets for select to authenticated using (uid = auth.uid());
create policy projets_creation on public.projets for insert to authenticated with check (auth.uid() is not null);
create policy projets_modification on public.projets for update to authenticated using (uid = auth.uid()) with check (uid = auth.uid());
create policy projets_suppression on public.projets for delete to authenticated using (uid = auth.uid());

drop policy if exists historique_lecture on public.projets_historique;
create policy historique_lecture on public.projets_historique for select to authenticated using (uid = auth.uid());
-- (aucune politique d'écriture : seul le déclencheur serveur écrit l'historique)

drop policy if exists catalogue_lecture on public.catalogue_partage;
drop policy if exists catalogue_ajout on public.catalogue_partage;
create policy catalogue_lecture on public.catalogue_partage for select to anon, authenticated using (true);
create policy catalogue_ajout on public.catalogue_partage for insert to authenticated with check (auth.uid() is not null);
-- (aucune politique update/delete : impossible de modifier ou supprimer un élément partagé)

revoke all on public.projets, public.projets_historique, public.catalogue_partage from anon;
grant select on public.catalogue_partage to anon;
grant select, insert, update, delete on public.projets to authenticated;
grant select on public.projets_historique to authenticated;
grant select, insert on public.catalogue_partage to authenticated;
