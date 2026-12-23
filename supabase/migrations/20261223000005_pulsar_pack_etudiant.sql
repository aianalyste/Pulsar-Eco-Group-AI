-- ================================================================
--  PULSAR — Migration 5 (à exécuter APRÈS la migration 4)
--  PACK ÉTUDIANT, ouvert 24 h/24 sans validation manuelle :
--  le client donne son établissement et son numéro d'étudiant et
--  déclare sur l'honneur être étudiant. Un numéro ne sert qu'à UN compte.
--  L'administrateur contrôle après coup et peut bloquer un compte.
-- ================================================================
insert into public.pulsar_plans (id, pack, libelle, prix, duree, ordre) values
  ('etu_heure',   'etudiant', '1 Heure',   500,   interval '1 hour',   1),
  ('etu_jour',    'etudiant', '1 Jour',    1000,  interval '24 hours', 2),
  ('etu_semaine', 'etudiant', '1 Semaine', 4500,  interval '7 days',   3),
  ('etu_mois',    'etudiant', '1 Mois',    14000, interval '30 days',  4)
on conflict (id) do nothing;

create table if not exists public.etudiants (
  uid           uuid primary key references auth.users (id) on delete cascade,
  etablissement text not null check (char_length(etablissement) between 2 and 120),
  numero        text not null check (char_length(numero) between 3 and 40),
  declare_le    timestamptz not null default now(),   -- date de la déclaration sur l'honneur
  bloque        boolean not null default false
);
-- Même numéro dans le même établissement : un seul compte (majuscules, espaces et tirets ignorés)
create unique index if not exists etudiants_numero_unique on public.etudiants
  (regexp_replace(lower(etablissement), '[^[:alnum:]]', '', 'g'), regexp_replace(lower(numero), '[^[:alnum:]]', '', 'g'));

alter table public.etudiants enable row level security;  -- aucune règle : réservé au serveur
revoke all on public.etudiants from anon, authenticated;
grant all on public.etudiants to service_role;

-- Depuis Supabase > SQL Editor :
--   select public.pulsar_bloquer_etudiant('client@exemple.com');         -- plus de pack étudiant pour ce compte
--   select public.pulsar_bloquer_etudiant('client@exemple.com', false);  -- débloquer
-- Pour couper aussi l'accès déjà payé : select public.pulsar_retirer_acces('client@exemple.com');
create or replace function public.pulsar_bloquer_etudiant(p_email text, p_bloquer boolean default true) returns text
language plpgsql security definer set search_path = public as $$
begin
  update public.etudiants set bloque = p_bloquer
   where uid = (select u.id from auth.users u where lower(u.email) = lower(trim(p_email)));
  if not found then raise exception 'Aucune déclaration d''étudiant pour cet email : %', p_email; end if;
  return case when p_bloquer then 'Pack étudiant bloqué pour ' else 'Pack étudiant autorisé pour ' end || p_email;
end $$;
revoke all on function public.pulsar_bloquer_etudiant(text, boolean) from public, anon, authenticated, service_role;
