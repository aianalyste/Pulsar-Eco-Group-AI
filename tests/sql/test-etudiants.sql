-- Migration 5 : pack étudiant (à lancer après test-abonnements.sql)
\set ON_ERROR_STOP 1
reset role;
set role service_role;
do $$ begin
  insert into public.etudiants (uid, etablissement, numero) values ('cccccccc-0000-4000-8000-000000000001', 'Université de Lomé', 'UL-2026 001');
  begin insert into public.etudiants (uid, etablissement, numero) values ('cccccccc-0000-4000-8000-000000000002', 'université de lomé', 'ul2026001');
    raise exception 'même numéro accepté pour deux comptes' using errcode = 'P0002';
  exception when unique_violation then null; end;
  raise notice 'OK  un numéro d''étudiant ne sert qu''à un compte';
end $$;
reset role; set role authenticated;
select set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-8000-000000000001', false);
do $$ begin
  if (select count(*) from public.pulsar_plans where pack = 'etudiant') <> 4 then raise exception 'formules étudiantes invisibles'; end if;
  begin perform 1 from public.etudiants; raise exception 'un client lit la table des étudiants';
  exception when insufficient_privilege then null; end;
  begin update public.etudiants set bloque = false; raise exception 'un client se débloque';
  exception when insufficient_privilege then null; end;
  begin perform public.pulsar_bloquer_etudiant('payant@test.tg'); raise exception 'un client bloque un étudiant';
  exception when insufficient_privilege then null; end;
  raise notice 'OK  client : formules visibles, déclarations inaccessibles';
end $$;
reset role;
do $$ begin
  perform public.pulsar_bloquer_etudiant('Payant@test.tg');
  if not (select bloque from public.etudiants where uid = 'cccccccc-0000-4000-8000-000000000001') then raise exception 'non bloqué'; end if;
  raise notice 'OK  administrateur : pack étudiant bloqué par email';
end $$;
