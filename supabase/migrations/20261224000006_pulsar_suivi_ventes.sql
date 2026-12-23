-- ================================================================
--  PULSAR — Migration 6 (à exécuter APRÈS la migration 5)
--  REÇUS ET SUIVI DES VENTES
--  - Chaque paiement garde son mode (test ou réel) : un paiement
--    d'essai ne compte jamais dans les ventes.
--  - Le suivi des clients et des ventes n'est lisible que par les
--    comptes inscrits dans « administrateurs ». C'est la base qui
--    contrôle, pas le site.
--  Peut être relancée sans risque : aucune donnée n'est effacée.
-- ================================================================

alter table public.paiements add column if not exists mode text check (mode in ('test', 'reel'));
-- Tous les paiements créés avant cette migration l'ont été avec la clé sandbox de FedaPay
update public.paiements set mode = 'test' where mode is null and date_creation < '2026-12-24';

create table if not exists public.administrateurs (
  uid       uuid primary key references auth.users (id) on delete cascade,
  ajoute_le timestamptz not null default now()
);
alter table public.administrateurs enable row level security;   -- aucune règle : personne ne lit ni n'écrit depuis le site
revoke all on public.administrateurs from anon, authenticated;

create or replace function public.pulsar_est_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.administrateurs where uid = auth.uid());
$$;
revoke all on function public.pulsar_est_admin() from public, anon;
grant execute on function public.pulsar_est_admin() to authenticated, service_role;

-- Le site apprend ici s'il doit montrer l'entrée « Suivi des ventes »
create or replace function public.pulsar_mon_acces() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'actif',     public.pulsar_acces_actif(),
    'gratuit',   coalesce((select a.gratuit from public.abonnements a where a.uid = auth.uid()), false),
    'expire_le', (select a.expire_le from public.abonnements a where a.uid = auth.uid()),
    'admin',     public.pulsar_est_admin(),
    'maintenant', now()
  );
$$;

-- Clients et ventes. Les totaux ne comptent que l'argent réel ; les mois sont ceux de Lomé.
create or replace function public.pulsar_suivi_ventes() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_mois date := date_trunc('month', now() at time zone 'Africa/Lome')::date;
begin
  if not public.pulsar_est_admin() then raise exception 'Réservé aux administrateurs' using errcode = '42501'; end if;
  return jsonb_build_object(
    'totaux', (select jsonb_build_object(
        'clients',         (select count(*) from auth.users),
        'actifs',          (select count(*) from public.abonnements where gratuit or expire_le > now()),
        'nb_ventes',       count(*),
        'recettes',        coalesce(sum(montant), 0),
        'recettes_mois',   coalesce(sum(montant) filter (where (date_validation at time zone 'Africa/Lome')::date >= v_mois), 0))
      from public.paiements where date_validation is not null and mode = 'reel'),
    'mois', (select coalesce(jsonb_agg(jsonb_build_object('mois', to_char(m, 'YYYY-MM'), 'recettes', (
          select coalesce(sum(p.montant), 0) from public.paiements p
           where p.mode = 'reel' and p.date_validation is not null
             and date_trunc('month', p.date_validation at time zone 'Africa/Lome') = m)) order by m), '[]')
      from generate_series(v_mois - interval '5 months', v_mois, interval '1 month') m),
    'clients', (select coalesce(jsonb_agg(c order by c.inscrit_le desc), '[]') from (
        select u.email, u.created_at as inscrit_le, a.plan_id, coalesce(a.gratuit, false) as gratuit, a.expire_le,
               coalesce(a.gratuit or a.expire_le > now(), false) as actif,
               (select count(*) from public.projets j where j.uid = u.id) as projets,
               (select coalesce(sum(p.montant), 0) from public.paiements p where p.uid = u.id and p.mode = 'reel' and p.date_validation is not null) as total
          from auth.users u left join public.abonnements a on a.uid = u.id
         order by u.created_at desc limit 1000) c),
    'ventes', (select coalesce(jsonb_agg(v order by v.date_validation desc), '[]') from (
        select u.email, p.montant, p.mode, p.fedapay_id, p.date_validation, p.plan_id,
               jsonb_build_object('libelle', f.libelle, 'pack', f.pack) as pulsar_plans
          from public.paiements p join auth.users u on u.id = p.uid join public.pulsar_plans f on f.id = p.plan_id
         where p.date_validation is not null
         order by p.date_validation desc limit 1000) v)
  );
end $$;
revoke all on function public.pulsar_suivi_ventes() from public, anon;
grant execute on function public.pulsar_suivi_ventes() to authenticated;

-- Depuis Supabase > SQL Editor uniquement :
--   select public.pulsar_nommer_admin('moi@exemple.com');         -- donner le suivi des ventes à ce compte
--   select public.pulsar_nommer_admin('moi@exemple.com', false);  -- le retirer
create or replace function public.pulsar_nommer_admin(p_email text, p_admin boolean default true) returns text
language plpgsql security definer set search_path = public as $$
declare v_uid uuid;
begin
  select u.id into v_uid from auth.users u where lower(u.email) = lower(trim(p_email));
  if v_uid is null then raise exception 'Aucun compte avec cet email : %', p_email; end if;
  if p_admin then insert into public.administrateurs (uid) values (v_uid) on conflict do nothing;
  else delete from public.administrateurs where uid = v_uid; end if;
  return case when p_admin then 'Administrateur : ' else 'N''est plus administrateur : ' end || p_email;
end $$;
revoke all on function public.pulsar_nommer_admin(text, boolean) from public, anon, authenticated, service_role;
