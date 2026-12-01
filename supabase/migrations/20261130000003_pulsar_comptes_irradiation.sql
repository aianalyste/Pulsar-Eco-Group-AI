-- ================================================================
--  PULSAR — Migration 3 (à exécuter APRÈS les migrations 1 et 2)
--  1. Création de compte immédiate (fonction serveur « creer-compte ») :
--     recherche d'un compte par email + journal anti-abus par adresse IP.
--  2. Cache des données d'irradiation (fonction serveur « irradiation ») :
--     évite de repayer une API payante pour la même ville.
--  Ces objets ne sont accessibles QU'AU SERVEUR (clé service_role) :
--  ni les visiteurs ni les comptes clients ne peuvent les lire.
-- ================================================================

-- 1a. Compte existant ? (id + email confirmé ou non) — réservé au serveur
create or replace function public.pulsar_compte_par_email(p_email text)
returns table (id uuid, confirme boolean)
language sql
security definer
set search_path = auth, public
as $$
  select u.id, (u.email_confirmed_at is not null) as confirme
  from auth.users u
  where lower(u.email) = lower(trim(p_email))
  limit 1;
$$;
revoke all on function public.pulsar_compte_par_email(text) from public;
revoke all on function public.pulsar_compte_par_email(text) from anon, authenticated;
grant execute on function public.pulsar_compte_par_email(text) to service_role;

-- 1b. Journal des créations de compte (limite : 10 par heure et par adresse IP)
create table if not exists public.pulsar_inscriptions (
  id bigserial primary key,
  ip text not null,
  date_creation timestamptz not null default now()
);
create index if not exists pulsar_inscriptions_ip_date on public.pulsar_inscriptions (ip, date_creation desc);
alter table public.pulsar_inscriptions enable row level security;   -- aucune règle : invisible pour anon/authenticated
revoke all on public.pulsar_inscriptions from anon, authenticated;
grant all on public.pulsar_inscriptions to service_role;
grant usage, select on sequence public.pulsar_inscriptions_id_seq to service_role;

-- 2. Cache d'irradiation (clé = source + coordonnées arrondies)
create table if not exists public.irradiation_cache (
  cle text primary key,
  donnees jsonb not null,
  date_maj timestamptz not null default now()
);
alter table public.irradiation_cache enable row level security;      -- aucune règle : réservé au serveur
revoke all on public.irradiation_cache from anon, authenticated;
grant all on public.irradiation_cache to service_role;
