-- Suivi des ventes : réservé aux administrateurs, paiements de test exclus des recettes
reset role;
insert into public.paiements (uid, plan_id, montant, duree, fedapay_id, statut, date_validation, mode) values
  ('cccccccc-0000-4000-8000-000000000001', 'pro_mois', 15000, interval '30 days', 'ventes-reel', 'valide', now(), 'reel'),
  ('cccccccc-0000-4000-8000-000000000001', 'pro_jour', 1000, interval '1 day', 'ventes-test', 'valide', now(), 'test'),
  ('cccccccc-0000-4000-8000-000000000002', 'pro_jour', 1000, interval '1 day', 'ventes-non-payee', 'declined', null, 'reel');

set role authenticated;
select set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-8000-000000000002', false);
do $$ declare n int; begin
  if (public.pulsar_mon_acces() ->> 'admin')::boolean then raise exception 'client vu comme administrateur'; end if;
  begin perform public.pulsar_suivi_ventes(); raise exception 'suivi lisible par un client' using errcode = 'P0002';
  exception when insufficient_privilege then null; end;
  begin insert into public.administrateurs (uid) values (auth.uid()); raise exception 'un client se nomme administrateur' using errcode = 'P0002';
  exception when insufficient_privilege then null; end;
  begin perform public.pulsar_nommer_admin('autre@test.tg'); raise exception 'nomination ouverte aux clients' using errcode = 'P0002';
  exception when insufficient_privilege then null; end;
  select count(*) into n from public.paiements where uid <> auth.uid(); if n <> 0 then raise exception 'paiements d''un autre visibles'; end if;
  raise notice 'OK  client : pas de suivi des ventes, pas de nomination';
end $$;

reset role;
do $$ begin raise notice 'OK  %', public.pulsar_nommer_admin('Autre@test.tg'); end $$;
set role authenticated;
do $$ declare s jsonb; begin
  s := public.pulsar_suivi_ventes();
  if (s #>> '{totaux,recettes}')::int <> 15000 or (s #>> '{totaux,nb_ventes}')::int <> 1 or (s #>> '{totaux,recettes_mois}')::int <> 15000 then raise exception 'totaux faux : %', s -> 'totaux'; end if;
  if jsonb_array_length(s -> 'mois') <> 6 or (s #>> '{mois,5,recettes}')::int <> 15000 then raise exception 'mois faux : %', s -> 'mois'; end if;
  if exists (select 1 from jsonb_array_elements(s -> 'ventes') v where v ->> 'fedapay_id' = 'ventes-non-payee') then raise exception 'vente non payée listée'; end if;
  if not exists (select 1 from jsonb_array_elements(s -> 'clients') c where c ->> 'email' = 'Payant@test.tg' and (c ->> 'total')::int = 15000) then raise exception 'client faux : %', s -> 'clients'; end if;
  raise notice 'OK  administrateur : clients, ventes et recettes réelles seulement';
end $$;
reset role;
do $$ begin
  perform public.pulsar_nommer_admin('autre@test.tg', false);
  if exists (select 1 from public.administrateurs) then raise exception 'administrateur non retiré'; end if;
  raise notice 'OK  administrateur retiré';
end $$;
