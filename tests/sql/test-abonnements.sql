-- Migration 4 : l'abonnement est écrit par le serveur seulement et exigé pour créer ou modifier un projet.
\set ON_ERROR_STOP 1
reset role;
insert into auth.users (id, email) values ('cccccccc-0000-4000-8000-000000000001', 'Payant@test.tg'), ('cccccccc-0000-4000-8000-000000000002', 'autre@test.tg');
insert into public.paiements (id, uid, plan_id, montant, duree, fedapay_id) values
  ('dddddddd-0000-4000-8000-000000000001', 'cccccccc-0000-4000-8000-000000000001', 'pro_jour', 1000, interval '24 hours', '9001'),
  ('dddddddd-0000-4000-8000-000000000002', 'cccccccc-0000-4000-8000-000000000001', 'pro_semaine', 5000, interval '7 days', '9002');

set role authenticated;
select set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-8000-000000000001', false);
do $$ begin
  if public.pulsar_acces_actif() then raise exception 'accès ouvert sans paiement'; end if;
  begin insert into public.projets (nom_projet, type_module) values ('X', 'Ménage'); raise exception 'projet créé sans abonnement';
  exception when insufficient_privilege then null; end;
  begin insert into public.abonnements (uid, gratuit) values (auth.uid(), true); raise exception 'un client s''offre un abonnement';
  exception when insufficient_privilege then null; end;
  begin update public.paiements set statut = 'valide', date_validation = now(); raise exception 'un client valide son paiement';
  exception when insufficient_privilege then null; end;
  begin update public.pulsar_plans set prix = 1; raise exception 'un client change un prix';
  exception when insufficient_privilege then null; end;
  begin perform public.pulsar_valider_paiement('9001'); raise exception 'un client appelle la validation';
  exception when insufficient_privilege then null; end;
  begin perform public.pulsar_accorder_acces('payant@test.tg'); raise exception 'un client s''accorde l''accès';
  exception when insufficient_privilege then null; end;
  raise notice 'OK  sans paiement : accès fermé, aucune écriture possible par le client';
end $$;

reset role; set role service_role;
do $$ declare a timestamptz; b timestamptz; begin
  a := public.pulsar_valider_paiement('9001');
  b := public.pulsar_valider_paiement('9001');
  if a <> b then raise exception 'paiement compté deux fois'; end if;
  if a <> now() + interval '24 hours' then raise exception 'durée incorrecte'; end if;
  b := public.pulsar_valider_paiement('9002');
  if b <> a + interval '7 days' then raise exception 'le renouvellement ne s''ajoute pas au temps restant'; end if;
  raise notice 'OK  serveur : paiement compté une seule fois, renouvellement ajouté';
end $$;

reset role; set role authenticated;
do $$ declare n int; begin
  if not (public.pulsar_mon_acces() ->> 'actif')::boolean then raise exception 'accès fermé après paiement'; end if;
  insert into public.projets (nom_projet, type_module) values ('Projet payé', 'Ménage');
  update public.projets set etape = 2 where nom_projet = 'Projet payé'; get diagnostics n = row_count;
  if n <> 1 then raise exception 'modification impossible avec abonnement'; end if;
  raise notice 'OK  après paiement : création et modification acceptées';
end $$;
select set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-8000-000000000002', false);
do $$ declare n int; begin
  if public.pulsar_acces_actif() then raise exception 'l''abonnement profite à un autre compte'; end if;
  select count(*) into n from public.abonnements; if n <> 0 then raise exception 'abonnement d''un autre visible'; end if;
  select count(*) into n from public.paiements; if n <> 0 then raise exception 'paiements d''un autre visibles'; end if;
  raise notice 'OK  autre compte : ni accès, ni visibilité';
end $$;

-- Expiration : les projets restent lisibles, mais ne se modifient plus
reset role;
update public.abonnements set expire_le = now() - interval '1 second' where uid = 'cccccccc-0000-4000-8000-000000000001';
set role authenticated;
select set_config('request.jwt.claim.sub', 'cccccccc-0000-4000-8000-000000000001', false);
do $$ declare n int; begin
  select count(*) into n from public.projets; if n <> 1 then raise exception 'projet perdu après expiration'; end if;
  begin update public.projets set etape = 3; raise exception 'modification acceptée après expiration';
  exception when insufficient_privilege then null; end;
  raise notice 'OK  abonnement expiré : projets conservés et lisibles, modification refusée';
end $$;

reset role;
do $$ begin
  raise notice 'OK  %', public.pulsar_accorder_acces('autre@TEST.tg');
  raise notice 'OK  %', public.pulsar_accorder_acces('payant@test.tg', 'pro_mois');
  if not (select gratuit from public.abonnements where uid = 'cccccccc-0000-4000-8000-000000000002') then raise exception 'accès gratuit non enregistré'; end if;
  perform public.pulsar_retirer_acces('autre@test.tg');
  if (select gratuit from public.abonnements where uid = 'cccccccc-0000-4000-8000-000000000002') then raise exception 'accès non retiré'; end if;
  begin perform public.pulsar_accorder_acces('inconnu@test.tg'); raise exception 'compte inexistant accepté' using errcode = 'P0002';
  exception when raise_exception then null; end;
  raise notice 'OK  administrateur : accès accordé et retiré par email';
end $$;
