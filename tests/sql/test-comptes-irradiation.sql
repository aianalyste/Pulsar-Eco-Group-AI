-- Migration 3 : la recherche de compte et les tables du serveur sont INVISIBLES pour les visiteurs et les clients.
reset role;
insert into auth.users (id, email, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'Actif@Pulsar.tg', now()),
  ('aaaaaaaa-0000-4000-8000-000000000002', 'bloque@pulsar.tg', null) on conflict do nothing;
do $$ declare r record; begin
  select * into r from public.pulsar_compte_par_email(' actif@pulsar.tg ');
  if r.id is null or not r.confirme then raise exception 'compte actif non trouvé'; end if;
  select * into r from public.pulsar_compte_par_email('BLOQUE@pulsar.tg');
  if r.confirme then raise exception 'compte bloqué vu comme confirmé'; end if;
  raise notice 'OK  recherche de compte par email (insensible à la casse), confirmé ou non';
end $$;

set role anon;
do $$ begin
  begin perform public.pulsar_compte_par_email('actif@pulsar.tg'); raise exception 'un visiteur peut chercher un compte';
  exception when insufficient_privilege then null; end;
  begin perform count(*) from public.pulsar_inscriptions; raise exception 'un visiteur lit le journal';
  exception when insufficient_privilege then null; end;
  begin perform count(*) from public.irradiation_cache; raise exception 'un visiteur lit le cache';
  exception when insufficient_privilege then null; end;
  raise notice 'OK  visiteur : recherche de compte, journal et cache inaccessibles';
end $$;
reset role; set role authenticated;
do $$ begin
  begin perform public.pulsar_compte_par_email('actif@pulsar.tg'); raise exception 'un client peut chercher un compte';
  exception when insufficient_privilege then null; end;
  begin insert into public.pulsar_inscriptions (ip) values ('x'); raise exception 'un client écrit le journal';
  exception when insufficient_privilege then null; end;
  raise notice 'OK  client connecté : recherche de compte et journal inaccessibles';
end $$;
reset role; set role service_role;
do $$ begin
  insert into public.pulsar_inscriptions (ip) values ('1.2.3.4');
  insert into public.irradiation_cache (cle, donnees) values ('pvgis:6.137:1.212', '{}') on conflict (cle) do update set donnees = excluded.donnees;
  perform public.pulsar_compte_par_email('actif@pulsar.tg');
  raise notice 'OK  serveur (service_role) : accès autorisé';
end $$;
reset role;
