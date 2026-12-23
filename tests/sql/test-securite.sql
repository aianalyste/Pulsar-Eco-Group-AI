-- ================================================================
--  Tests de sécurité de la base (isolation stricte par utilisateur).
--  Chaque bloc lève une erreur si la règle n'est pas respectée.
-- ================================================================
\set ON_ERROR_STOP 1
insert into auth.users values ('11111111-1111-1111-1111-111111111111', 'a@test.tg'), ('22222222-2222-2222-2222-222222222222', 'b@test.tg');

-- Abonnement actif pour les deux (exigé depuis la migration 4)
insert into public.abonnements (uid, gratuit) select id, true from auth.users where email in ('a@test.tg', 'b@test.tg');

-- Utilisateur A crée deux projets
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
insert into public.projets (nom_projet, type_module) values ('Maison Kossi', 'Ménage');
insert into public.projets (nom_projet, type_module, uid, reference) values ('Ferme', 'Agricole', '22222222-2222-2222-2222-222222222222', 'PEG-FAUX');

do $$ declare n int; r text; begin
  select count(*) into n from public.projets;
  if n <> 2 then raise exception 'A devrait voir ses 2 projets, voit %', n; end if;
  if exists (select 1 from public.projets where uid <> '11111111-1111-1111-1111-111111111111') then raise exception 'uid imposé par le client accepté'; end if;
  if exists (select 1 from public.projets where reference = 'PEG-FAUX') then raise exception 'référence imposée par le client acceptée'; end if;
  select reference into r from public.projets where nom_projet = 'Maison Kossi';
  if r !~ '^PEG-[0-9]{4}-[0-9]{6}$' then raise exception 'format de référence invalide : %', r; end if;
  raise notice 'OK  A : 2 projets, propriétaire et référence imposés par le serveur (%)', r;
end $$;

-- Mise à jour : version incrémentée, référence et propriétaire figés, historique écrit
update public.projets set etape = 3, etat = '{"x":1}', reference = 'PEG-0000-000000', uid = '22222222-2222-2222-2222-222222222222' where nom_projet = 'Maison Kossi';
do $$ declare p record; h int; begin
  select * into p from public.projets where nom_projet = 'Maison Kossi';
  if p.version <> 2 or p.etape <> 3 then raise exception 'version/étape incorrectes'; end if;
  if p.reference = 'PEG-0000-000000' or p.uid <> '11111111-1111-1111-1111-111111111111' then raise exception 'référence ou propriétaire modifiés'; end if;
  select count(*) into h from public.projets_historique where projet_id = p.id;
  if h <> 2 then raise exception 'historique attendu 2 lignes, % trouvées', h; end if;
  raise notice 'OK  A : mise à jour versionnée, référence figée, historique = %', h;
end $$;

-- Utilisateur B ne voit rien, ne modifie rien, ne supprime rien
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$ declare n int; begin
  select count(*) into n from public.projets; if n <> 0 then raise exception 'B voit % projet(s) de A', n; end if;
  select count(*) into n from public.projets_historique; if n <> 0 then raise exception 'B voit l''historique de A'; end if;
  update public.projets set nom_projet = 'piraté'; get diagnostics n = row_count; if n <> 0 then raise exception 'B a modifié % projet(s)', n; end if;
  delete from public.projets; get diagnostics n = row_count; if n <> 0 then raise exception 'B a supprimé % projet(s)', n; end if;
  raise notice 'OK  B : aucun accès aux projets ni à l''historique de A';
end $$;

-- Personne ne peut écrire directement dans l'historique
do $$ begin
  begin
    insert into public.projets_historique (projet_id, uid, reference, nom_projet, action) select id, uid, reference, nom_projet, 'faux' from public.projets limit 1;
    raise exception 'écriture directe dans l''historique acceptée';
  exception when insufficient_privilege then raise notice 'OK  écriture directe dans l''historique refusée';
  end;
end $$;

-- Catalogue partagé : ajout oui, modification et suppression non
insert into public.catalogue_partage (categorie, donnees) values ('onduleurs', '{"fabricant":"Test","modele":"X"}');
do $$ begin
  begin update public.catalogue_partage set donnees = '{}'; raise exception 'modification du catalogue acceptée';
  exception when insufficient_privilege then null; end;
  begin delete from public.catalogue_partage; raise exception 'suppression du catalogue acceptée';
  exception when insufficient_privilege then null; end;
  raise notice 'OK  catalogue : ajout accepté, modification et suppression refusées';
end $$;

-- Visiteur non connecté : aucun projet, catalogue lisible
reset role; set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ declare n int; begin
  begin
    select count(*) into n from public.projets; raise exception 'un visiteur anonyme lit les projets';
  exception when insufficient_privilege then raise notice 'OK  visiteur : projets inaccessibles';
  end;
  select count(*) into n from public.catalogue_partage; if n <> 1 then raise exception 'catalogue non lisible'; end if;
  raise notice 'OK  visiteur : catalogue lisible';
end $$;

-- Références uniques
reset role;
do $$ begin
  if exists (select reference from public.projets group by reference having count(*) > 1) then raise exception 'référence en double'; end if;
  raise notice 'OK  références uniques';
end $$;
