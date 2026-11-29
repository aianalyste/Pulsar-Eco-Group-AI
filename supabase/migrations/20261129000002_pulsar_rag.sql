-- ================================================================
--  PULSAR ECO GROUP — BASE DOCUMENTAIRE DE L'ASSISTANT IA (RAG)
--  Documents (fiches, guides, catalogues) découpés en passages,
--  recherche hybride : plein texte français + similarité vectorielle.
-- ================================================================

create extension if not exists vector;

create table if not exists public.rag_documents (
  id          uuid primary key default gen_random_uuid(),
  titre       text not null,
  source      text,                       -- URL officielle ou nom du fichier d'origine
  fabricant   text,
  categorie   text,                       -- fiche_technique | guide | catalogue | methode
  uid         uuid references auth.users (id) on delete cascade,  -- null = document public ; sinon document privé
  empreinte   text unique,                -- évite d'indexer deux fois le même fichier
  date_ajout  timestamptz not null default now()
);

create table if not exists public.rag_passages (
  id           bigint generated always as identity primary key,
  document_id  uuid not null references public.rag_documents (id) on delete cascade,
  ordre        integer not null,
  page         integer,
  section      text,
  titre_doc    text,                       -- titre du document (amélioré la recherche plein texte)
  contenu      text not null,
  embedding    vector(1024),              -- null si aucune clé d'embeddings n'est configurée
  tsv          tsvector generated always as (to_tsvector('french', coalesce(titre_doc, '') || ' ' || coalesce(section, '') || ' ' || contenu)) stored
);
create index if not exists rag_passages_tsv_idx on public.rag_passages using gin (tsv);
create index if not exists rag_passages_doc_idx on public.rag_passages (document_id, ordre);
create index if not exists rag_passages_vec_idx on public.rag_passages using hnsw (embedding vector_cosine_ops);

alter table public.rag_documents enable row level security;
alter table public.rag_passages enable row level security;

drop policy if exists rag_documents_lecture on public.rag_documents;
create policy rag_documents_lecture on public.rag_documents for select to authenticated
  using (uid is null or uid = auth.uid());
drop policy if exists rag_passages_lecture on public.rag_passages;
create policy rag_passages_lecture on public.rag_passages for select to authenticated
  using (exists (select 1 from public.rag_documents d where d.id = document_id and (d.uid is null or d.uid = auth.uid())));
-- Écriture : uniquement par le script d'indexation (clé service_role, hors du site)

revoke all on public.rag_documents, public.rag_passages from anon;
grant select on public.rag_documents, public.rag_passages to authenticated;

-- Recherche hybride (fusion des rangs « Reciprocal Rank Fusion »).
-- S'exécute avec les droits de l'appelant : les règles ci-dessus s'appliquent.
create or replace function public.rechercher_passages(texte text, vecteur vector(1024) default null, nombre int default 6)
returns table (passage_id bigint, document_id uuid, titre text, source text, fabricant text, page integer, section text, contenu text, score double precision)
language sql stable security invoker set search_path = public as $$
  with plein_texte as (
    select p.id, row_number() over (order by ts_rank_cd(p.tsv, q) desc) as rang
    from public.rag_passages p,
         websearch_to_tsquery('french', regexp_replace(trim(texte), '\s+', ' or ', 'g')) q   -- au moins un des mots, classés par pertinence
    where p.tsv @@ q
    order by ts_rank_cd(p.tsv, q) desc
    limit 30
  ),
  semantique as (
    select p.id, row_number() over (order by p.embedding <=> vecteur) as rang
    from public.rag_passages p
    where vecteur is not null and p.embedding is not null
    order by p.embedding <=> vecteur
    limit 30
  ),
  fusion as (
    select coalesce(t.id, s.id) as id,
           coalesce(1.0 / (60 + t.rang), 0) + coalesce(1.0 / (60 + s.rang), 0) as score
    from plein_texte t full outer join semantique s on s.id = t.id
  )
  select p.id, d.id, d.titre, d.source, d.fabricant, p.page, p.section, p.contenu, f.score
  from fusion f
  join public.rag_passages p on p.id = f.id
  join public.rag_documents d on d.id = p.document_id
  order by f.score desc
  limit greatest(1, least(nombre, 12));
$$;
grant execute on function public.rechercher_passages(text, vector, int) to authenticated;
