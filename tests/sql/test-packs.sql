-- Migration 7 : prix, limites du pack Étudiant, profil professionnel (à lancer après test-ventes.sql)
reset role;
do $$ begin
  if (select string_agg(id || prix || coalesce(quota::text, '-'), ' ' order by ordre) from public.pulsar_plans where pack = 'etudiant' and actif) <> 'etu_jour10005 etu_semaine300025 etu_mois10000100' then raise exception 'formules étudiantes fausses'; end if;
  if exists (select 1 from public.pulsar_plans where pack = 'professionnel' and quota is not null) then raise exception 'professionnel limité'; end if;
  raise notice 'OK  prix et limites';
end $$;
insert into auth.users (id, email) values ('dddddddd-0000-4000-8000-000000000001', 'etu-quota@test.tg'), ('dddddddd-0000-4000-8000-000000000002', 'pro-quota@test.tg');
do $$ begin perform public.pulsar_accorder_acces('etu-quota@test.tg', 'etu_jour'); perform public.pulsar_accorder_acces('pro-quota@test.tg', 'pro_jour'); end $$;

set role authenticated;
select set_config('request.jwt.claim.sub', 'dddddddd-0000-4000-8000-000000000001', false);
do $$ declare p uuid; r jsonb; i int; begin
  insert into public.projets (uid, nom_projet, type_module) values (auth.uid(), 'Quota', 'Ménage') returning id into p;
  if public.pulsar_mon_acces() ->> 'pack' <> 'etudiant' or (public.pulsar_mon_acces() ->> 'restants')::int <> 5 then raise exception 'accès faux : %', public.pulsar_mon_acces(); end if;
  for i in 1..5 loop
    r := public.pulsar_compter_dimensionnement(p, 'calcul' || i);
    if not (r ->> 'autorise')::boolean or (r ->> 'restants')::int <> 5 - i then raise exception 'compte faux % : %', i, r; end if;
  end loop;
  r := public.pulsar_compter_dimensionnement(p, 'calcul3');
  if not (r ->> 'autorise')::boolean then raise exception 'même calcul refusé'; end if;
  r := public.pulsar_compter_dimensionnement(p, 'calcul6');
  if (r ->> 'autorise')::boolean then raise exception '6e calcul accepté'; end if;
  begin perform public.pulsar_compter_dimensionnement(gen_random_uuid(), 'x'); raise exception 'projet inconnu accepté' using errcode = 'P0002'; exception when insufficient_privilege then null; end;
  begin update public.abonnements set quota_restant = 99; raise exception 'quota modifiable' using errcode = 'P0002'; exception when insufficient_privilege then null; end;
  begin delete from public.dimensionnements; raise exception 'compteur effaçable' using errcode = 'P0002'; exception when insufficient_privilege then null; end;
  begin insert into public.profils_pro (entreprise) values ('{}'); raise exception 'profil pro ouvert aux étudiants' using errcode = 'P0002'; exception when insufficient_privilege then null; end;
  begin perform public.pulsar_ouvrir_acces(auth.uid(), 'pro_mois', interval '1 year'); raise exception 'accès ouvert par un client' using errcode = 'P0002'; exception when insufficient_privilege then null; end;
  raise notice 'OK  étudiant : 5 dimensionnements, pas un de plus, compteur protégé';
end $$;
reset role;
do $$ declare a public.abonnements; begin
  perform public.pulsar_accorder_acces('etu-quota@test.tg', 'etu_semaine');
  select * into a from public.abonnements where uid = 'dddddddd-0000-4000-8000-000000000001';
  if a.quota_restant <> 25 or a.expire_le < now() + interval '7 days 23 hours' then raise exception 'rachat faux : %', a; end if;
  perform public.pulsar_accorder_acces('etu-quota@test.tg', 'pro_jour');
  select * into a from public.abonnements where uid = 'dddddddd-0000-4000-8000-000000000001';
  if a.quota_restant is not null or a.expire_le > now() + interval '25 hours' then raise exception 'temps étudiant converti en temps pro : %', a; end if;
  perform public.pulsar_accorder_acces('etu-quota@test.tg', 'etu_jour');
  select * into a from public.abonnements where uid = 'dddddddd-0000-4000-8000-000000000001';
  if a.plan_id <> 'pro_jour' or a.quota_restant is not null then raise exception 'pack pro perdu : %', a; end if;
  update public.abonnements set expire_le = now() - interval '1 hour', plan_id = 'etu_mois', quota_restant = 40 where uid = a.uid;
  perform public.pulsar_accorder_acces('etu-quota@test.tg', 'etu_jour');
  if (select quota_restant from public.abonnements where uid = a.uid) <> 5 then raise exception 'reste d''un accès terminé reporté'; end if;
  raise notice 'OK  rachat, passage au pack professionnel, accès terminé';
end $$;
set role authenticated;
select set_config('request.jwt.claim.sub', 'dddddddd-0000-4000-8000-000000000002', false);
do $$ declare p uuid; begin
  insert into public.projets (uid, nom_projet, type_module) values (auth.uid(), 'Pro', 'Ménage') returning id into p;
  for i in 1..30 loop if not (public.pulsar_compter_dimensionnement(p, 'c' || i) ->> 'autorise')::boolean then raise exception 'pro limité'; end if; end loop;
  insert into public.profils_pro (entreprise, prix) values ('{"nom":"Solaire Plus"}', '{"a":{"prix":1}}');
  update public.profils_pro set prix = '{"a":{"prix":2}}';
  raise notice 'OK  professionnel : illimité, profil enregistré';
end $$;
select set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-8000-000000000001', false);
do $$ begin if exists (select 1 from public.profils_pro) then raise exception 'profil d''un autre visible'; end if; raise notice 'OK  profil professionnel privé'; end $$;
reset role;
