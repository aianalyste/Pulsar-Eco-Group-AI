-- ================================================================
--  PULSAR — Migration 7 (à exécuter APRÈS la migration 6)
--  DEUX PACKS DIFFÉRENTS
--  - Nouveaux prix du pack Étudiant : 1 000 F le jour, 3 000 F la
--    semaine, 10 000 F le mois. La formule d'une heure est retirée.
--  - Pack Étudiant : nombre limité de dimensionnements, compté par le
--    serveur. Un dimensionnement = un projet avec ses appareils et sa
--    ville. Changer de panneau, d'onduleur ou de batterie ne compte pas.
--  - Pack Professionnel : profil de l'entreprise et prix du matériel
--    enregistrés pour les devis, lisibles par leur propriétaire seul.
--  Peut être relancée sans risque : aucune donnée n'est effacée.
-- ================================================================

-- ---------------------------------------------------------------
--  1. PRIX ET LIMITES (quota vide = illimité)
--     Pour changer une limite : update public.pulsar_plans set quota = 120 where id = 'etu_mois';
-- ---------------------------------------------------------------
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pulsar_plans' and column_name = 'quota') then
    alter table public.pulsar_plans add column quota integer check (quota > 0);
    -- Seulement au premier passage : ne remplace pas un prix que vous auriez modifié ensuite
    update public.pulsar_plans set actif = false, quota = 1 where id = 'etu_heure';
    update public.pulsar_plans set prix = 1000,  quota = 5   where id = 'etu_jour';
    update public.pulsar_plans set prix = 3000,  quota = 25  where id = 'etu_semaine';
    update public.pulsar_plans set prix = 10000, quota = 100 where id = 'etu_mois';
  end if;
end $$;

-- Dimensionnements restants du compte ; vide = illimité (professionnel, gratuit, ou achat d'avant cette migration)
alter table public.abonnements add column if not exists quota_restant integer check (quota_restant >= 0);

create table if not exists public.dimensionnements (
  uid       uuid not null references auth.users (id) on delete cascade,
  projet_id uuid not null,
  empreinte text not null check (char_length(empreinte) between 1 and 80),
  date      timestamptz not null default now(),
  primary key (uid, projet_id, empreinte)
);
alter table public.dimensionnements enable row level security;   -- aucune règle : réservé au serveur
revoke all on public.dimensionnements from anon, authenticated;
grant all on public.dimensionnements to service_role;

-- ---------------------------------------------------------------
--  2. OUVERTURE DE L'ACCÈS : une seule règle pour les paiements et les accès donnés à la main
--     - Même pack : le temps et les dimensionnements s'ajoutent.
--     - Étudiant vers Professionnel : le pack Professionnel commence tout de suite,
--       le temps étudiant restant n'est pas converti en temps professionnel.
-- ---------------------------------------------------------------
create or replace function public.pulsar_ouvrir_acces(p_uid uuid, p_plan text, p_duree interval) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v public.pulsar_plans; a public.abonnements; v_pack text; v_actif boolean; v_debut timestamptz; v_quota integer; v_fin timestamptz;
begin
  select * into v from public.pulsar_plans where id = p_plan;
  if not found then raise exception 'Formule inconnue : %', p_plan; end if;
  insert into public.abonnements (uid) values (p_uid) on conflict (uid) do nothing;
  select * into a from public.abonnements where uid = p_uid for update;
  select pack into v_pack from public.pulsar_plans where id = a.plan_id;
  v_actif := coalesce(a.expire_le > now(), false);
  v_debut := case when v_actif and not (v_pack = 'etudiant' and v.pack = 'professionnel') then a.expire_le else now() end;
  v_quota := case when v.quota is null then null
                  when v_actif and v_pack = 'etudiant' and a.quota_restant is null then null
                  when v_actif and v_pack = 'etudiant' then a.quota_restant + v.quota
                  else v.quota end;
  -- Achat étudiant pendant un accès professionnel (refusé par le site) : le compte garde le pack professionnel
  if v_actif and v_pack = 'professionnel' and v.pack = 'etudiant' then
    update public.abonnements set expire_le = v_debut + p_duree, date_maj = now() where uid = p_uid returning expire_le into v_fin;
  else
    update public.abonnements set plan_id = v.id, expire_le = v_debut + p_duree, quota_restant = v_quota, date_maj = now() where uid = p_uid returning expire_le into v_fin;
  end if;
  return v_fin;
end $$;
revoke all on function public.pulsar_ouvrir_acces(uuid, text, interval) from public, anon, authenticated;

create or replace function public.pulsar_valider_paiement(p_fedapay_id text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare p public.paiements;
begin
  select * into p from public.paiements where fedapay_id = p_fedapay_id for update;
  if not found then raise exception 'Paiement inconnu'; end if;
  if p.date_validation is null then
    update public.paiements set statut = 'valide', date_validation = now() where id = p.id;
    return public.pulsar_ouvrir_acces(p.uid, p.plan_id, p.duree);
  end if;
  return (select expire_le from public.abonnements where uid = p.uid);
end $$;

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
  v_expire := public.pulsar_ouvrir_acces(v_uid, p_plan, v_duree);
  return 'Accès jusqu''au ' || to_char(v_expire at time zone 'Africa/Lome', 'DD/MM/YYYY HH24:MI') || ' pour ' || p_email;
end $$;

-- ---------------------------------------------------------------
--  3. QUEL PACK, COMBIEN DE DIMENSIONNEMENTS RESTANTS ?
-- ---------------------------------------------------------------
-- Pack de l'accès en cours ; un accès offert a tous les outils
create or replace function public.pulsar_mon_pack() returns text
language sql stable security definer set search_path = public as $$
  select case when a.gratuit then 'professionnel' else coalesce(f.pack, 'professionnel') end
    from public.abonnements a left join public.pulsar_plans f on f.id = a.plan_id
   where a.uid = auth.uid() and (a.gratuit or a.expire_le > now());
$$;
revoke all on function public.pulsar_mon_pack() from public, anon;
grant execute on function public.pulsar_mon_pack() to authenticated, service_role;

create or replace function public.pulsar_mon_acces() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'actif',     public.pulsar_acces_actif(),
    'gratuit',   coalesce((select a.gratuit from public.abonnements a where a.uid = auth.uid()), false),
    'expire_le', (select a.expire_le from public.abonnements a where a.uid = auth.uid()),
    'admin',     public.pulsar_est_admin(),
    'pack',      public.pulsar_mon_pack(),
    'restants',  case when public.pulsar_mon_pack() = 'etudiant' then (select a.quota_restant from public.abonnements a where a.uid = auth.uid()) end,
    'maintenant', now()
  );
$$;

-- Appelée avant chaque dimensionnement. Refaire le même calcul ne compte qu'une fois.
create or replace function public.pulsar_compter_dimensionnement(p_projet uuid, p_empreinte text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_reste integer;
begin
  if public.pulsar_mon_pack() is null then raise exception 'Abonnement terminé' using errcode = '42501'; end if;
  if not exists (select 1 from public.projets where id = p_projet and uid = auth.uid()) then raise exception 'Projet inconnu' using errcode = '42501'; end if;
  if public.pulsar_mon_pack() <> 'etudiant' then return jsonb_build_object('autorise', true, 'restants', null); end if;
  select quota_restant into v_reste from public.abonnements where uid = auth.uid() for update;
  if v_reste is null or exists (select 1 from public.dimensionnements where uid = auth.uid() and projet_id = p_projet and empreinte = p_empreinte)
    then return jsonb_build_object('autorise', true, 'restants', v_reste); end if;
  if v_reste = 0 then return jsonb_build_object('autorise', false, 'restants', 0); end if;
  insert into public.dimensionnements (uid, projet_id, empreinte) values (auth.uid(), p_projet, p_empreinte);
  update public.abonnements set quota_restant = quota_restant - 1, date_maj = now() where uid = auth.uid() returning quota_restant into v_reste;
  return jsonb_build_object('autorise', true, 'restants', v_reste);
end $$;
revoke all on function public.pulsar_compter_dimensionnement(uuid, text) from public, anon;
grant execute on function public.pulsar_compter_dimensionnement(uuid, text) to authenticated;

-- ---------------------------------------------------------------
--  4. PROFIL PROFESSIONNEL : entreprise et prix du matériel (devis)
-- ---------------------------------------------------------------
create table if not exists public.profils_pro (
  uid        uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  entreprise jsonb not null default '{}' check (pg_column_size(entreprise) < 700000),   -- nom, contacts, logo
  prix       jsonb not null default '{}' check (pg_column_size(prix) < 200000),         -- { article : { prix, date } }
  date_maj   timestamptz not null default now()
);
alter table public.profils_pro enable row level security;
drop policy if exists profils_pro_lecture on public.profils_pro;
create policy profils_pro_lecture on public.profils_pro for select to authenticated using (uid = auth.uid());
drop policy if exists profils_pro_creation on public.profils_pro;
create policy profils_pro_creation on public.profils_pro for insert to authenticated with check (uid = auth.uid() and (select public.pulsar_mon_pack()) = 'professionnel');
drop policy if exists profils_pro_modification on public.profils_pro;
create policy profils_pro_modification on public.profils_pro for update to authenticated
  using (uid = auth.uid()) with check (uid = auth.uid() and (select public.pulsar_mon_pack()) = 'professionnel');
revoke all on public.profils_pro from anon, authenticated;
grant select, insert, update on public.profils_pro to authenticated;
grant all on public.profils_pro to service_role;
