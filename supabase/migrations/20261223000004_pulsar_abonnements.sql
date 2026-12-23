-- ================================================================
--  PULSAR — Migration 4 (à exécuter APRÈS les migrations 1, 2 et 3)
--  ABONNEMENTS ET PAIEMENTS VÉRIFIÉS PAR LE SERVEUR
--  - L'accès payé est lié au COMPTE du client, plus au téléphone.
--  - Seul le serveur (service_role) écrit un paiement ou un abonnement,
--    après avoir interrogé FedaPay (fonctions « paiement » et
--    « fedapay-webhook »). Un client ne peut que LIRE les siens.
--  - Sans abonnement actif, la base refuse de créer ou modifier un
--    projet. Les projets existants restent conservés et lisibles.
--  Peut être relancée sans risque : aucune donnée n'est effacée.
-- ================================================================

-- ---------------------------------------------------------------
--  1. FORMULES : le prix et la durée viennent d'ici, jamais du navigateur
--     Deux packs : professionnel et étudiant. Le pack étudiant n'apparaît
--     sur le site qu'une fois ses formules ajoutées ici.
-- ---------------------------------------------------------------
create table if not exists public.pulsar_plans (
  id       text primary key,
  pack     text not null check (pack in ('professionnel', 'etudiant')),
  libelle  text not null,
  prix     integer not null check (prix > 0),      -- FCFA (XOF)
  duree    interval not null check (duree > interval '0'),
  ordre    smallint not null default 0,
  actif    boolean not null default true
);
insert into public.pulsar_plans (id, pack, libelle, prix, duree, ordre) values
  ('pro_jour',    'professionnel', '1 Jour',    1000,  interval '24 hours', 1),
  ('pro_semaine', 'professionnel', '1 Semaine', 5000,  interval '7 days',   2),
  ('pro_mois',    'professionnel', '1 Mois',    15000, interval '30 days',  3)
on conflict (id) do nothing;                         -- ne remplace pas un prix que vous auriez modifié

-- ---------------------------------------------------------------
--  2. ABONNEMENTS (un par compte) et PAIEMENTS (un par tentative)
-- ---------------------------------------------------------------
create table if not exists public.abonnements (
  uid       uuid primary key references auth.users (id) on delete cascade,
  plan_id   text references public.pulsar_plans (id),
  gratuit   boolean not null default false,          -- accès illimité offert par l'administrateur
  expire_le timestamptz,
  date_maj  timestamptz not null default now()
);

create table if not exists public.paiements (
  id              uuid primary key default gen_random_uuid(),
  uid             uuid not null references auth.users (id) on delete cascade,
  plan_id         text not null references public.pulsar_plans (id),
  montant         integer not null,
  duree           interval not null,                 -- durée achetée, figée au moment de l'achat
  fedapay_id      text unique,
  statut          text not null default 'en_attente',-- en_attente | valide | autre statut FedaPay
  date_creation   timestamptz not null default now(),
  date_validation timestamptz
);
create index if not exists paiements_uid_date_idx on public.paiements (uid, date_creation desc);

alter table public.pulsar_plans enable row level security;
alter table public.abonnements  enable row level security;
alter table public.paiements    enable row level security;

drop policy if exists plans_lecture on public.pulsar_plans;
create policy plans_lecture on public.pulsar_plans for select to anon, authenticated using (actif);
drop policy if exists abonnements_lecture on public.abonnements;
create policy abonnements_lecture on public.abonnements for select to authenticated using (uid = auth.uid());
drop policy if exists paiements_lecture on public.paiements;
create policy paiements_lecture on public.paiements for select to authenticated using (uid = auth.uid());
-- (aucune politique d'écriture : seul le serveur écrit)

revoke all on public.pulsar_plans, public.abonnements, public.paiements from anon, authenticated;
grant select on public.pulsar_plans to anon, authenticated;
grant select on public.abonnements, public.paiements to authenticated;
grant all on public.pulsar_plans, public.abonnements, public.paiements to service_role;

-- ---------------------------------------------------------------
--  3. L'ACCÈS EST-IL OUVERT ? (utilisateur connecté, horloge du serveur)
-- ---------------------------------------------------------------
create or replace function public.pulsar_acces_actif() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.abonnements a
    where a.uid = auth.uid() and (a.gratuit or a.expire_le > now())
  );
$$;

create or replace function public.pulsar_mon_acces() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'actif',     public.pulsar_acces_actif(),
    'gratuit',   coalesce((select a.gratuit from public.abonnements a where a.uid = auth.uid()), false),
    'expire_le', (select a.expire_le from public.abonnements a where a.uid = auth.uid()),
    'maintenant', now()
  );
$$;
revoke all on function public.pulsar_acces_actif() from public, anon;
revoke all on function public.pulsar_mon_acces()   from public, anon;
grant execute on function public.pulsar_acces_actif(), public.pulsar_mon_acces() to authenticated, service_role;

-- ---------------------------------------------------------------
--  4. VALIDER UN PAIEMENT — serveur uniquement
--     Un paiement ne compte qu'UNE fois, même si FedaPay prévient
--     plusieurs fois. Un renouvellement s'ajoute au temps restant.
-- ---------------------------------------------------------------
create or replace function public.pulsar_valider_paiement(p_fedapay_id text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare p public.paiements; v_expire timestamptz;
begin
  select * into p from public.paiements where fedapay_id = p_fedapay_id for update;
  if not found then raise exception 'Paiement inconnu'; end if;
  if p.date_validation is null then
    update public.paiements set statut = 'valide', date_validation = now() where id = p.id;
    insert into public.abonnements as a (uid, plan_id, expire_le) values (p.uid, p.plan_id, now() + p.duree)
    on conflict (uid) do update
      set plan_id = excluded.plan_id,
          expire_le = greatest(coalesce(a.expire_le, now()), now()) + p.duree,
          date_maj = now();
  end if;
  select expire_le into v_expire from public.abonnements where uid = p.uid;
  return v_expire;
end $$;
revoke all on function public.pulsar_valider_paiement(text) from public, anon, authenticated;
grant execute on function public.pulsar_valider_paiement(text) to service_role;

-- ---------------------------------------------------------------
--  5. ACCÈS DONNÉ À LA MAIN — uniquement depuis Supabase > SQL Editor
--     Le client doit d'abord avoir créé son compte sur le site.
--       select public.pulsar_accorder_acces('client@exemple.com');          -- illimité
--       select public.pulsar_accorder_acces('client@exemple.com', 'pro_mois');  -- 30 jours
--       select public.pulsar_retirer_acces('client@exemple.com');
-- ---------------------------------------------------------------
create or replace function public.pulsar_accorder_acces(p_email text, p_plan text default null) returns text
language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_duree interval; v_expire timestamptz;
begin
  select u.id into v_uid from auth.users u where lower(u.email) = lower(trim(p_email));
  if v_uid is null then raise exception 'Aucun compte avec cet email : %', p_email; end if;
  if p_plan is null then
    insert into public.abonnements (uid, gratuit) values (v_uid, true)
    on conflict (uid) do update set gratuit = true, date_maj = now();
    return 'Accès illimité pour ' || p_email;
  end if;
  select duree into v_duree from public.pulsar_plans where id = p_plan;
  if v_duree is null then raise exception 'Formule inconnue : %', p_plan; end if;
  insert into public.abonnements as a (uid, plan_id, expire_le) values (v_uid, p_plan, now() + v_duree)
  on conflict (uid) do update
    set plan_id = excluded.plan_id, expire_le = greatest(coalesce(a.expire_le, now()), now()) + v_duree, date_maj = now()
  returning expire_le into v_expire;
  return 'Accès jusqu''au ' || to_char(v_expire at time zone 'Africa/Lome', 'DD/MM/YYYY HH24:MI') || ' pour ' || p_email;
end $$;

create or replace function public.pulsar_retirer_acces(p_email text) returns text
language plpgsql security definer set search_path = public as $$
begin
  update public.abonnements set gratuit = false, expire_le = now(), date_maj = now()
   where uid = (select u.id from auth.users u where lower(u.email) = lower(trim(p_email)));
  if not found then raise exception 'Aucun abonnement pour cet email : %', p_email; end if;
  return 'Accès retiré pour ' || p_email;
end $$;
revoke all on function public.pulsar_accorder_acces(text, text) from public, anon, authenticated, service_role;
revoke all on function public.pulsar_retirer_acces(text)        from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------
--  6. PROJETS : créer ou modifier exige un abonnement actif
--     (lecture et suppression de ses propres projets : inchangées)
-- ---------------------------------------------------------------
drop policy if exists projets_creation on public.projets;
create policy projets_creation on public.projets for insert to authenticated
  with check (uid = auth.uid() and (select public.pulsar_acces_actif()));
drop policy if exists projets_modification on public.projets;
create policy projets_modification on public.projets for update to authenticated
  using (uid = auth.uid())
  with check (uid = auth.uid() and (select public.pulsar_acces_actif()));
drop policy if exists catalogue_ajout on public.catalogue_partage;
create policy catalogue_ajout on public.catalogue_partage for insert to authenticated
  with check ((select public.pulsar_acces_actif()));
