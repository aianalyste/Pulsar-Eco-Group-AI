// ================================================================
//  Accès à Supabase depuis les fonctions serveur.
//  Les variables SUPABASE_URL, SUPABASE_ANON_KEY et
//  SUPABASE_SERVICE_ROLE_KEY sont fournies AUTOMATIQUEMENT par Supabase
//  aux Edge Functions : rien à configurer.
// ================================================================
import { createClient } from 'npm:@supabase/supabase-js@2';

export function cleAnon(req: Request): string {
  return Deno.env.get('SUPABASE_ANON_KEY') || req.headers.get('apikey') || '';
}

// Client avec les droits DE L'UTILISATEUR (sécurité par ligne) + utilisateur vérifié
export async function utilisateurConnecte(req: Request) {
  const entete = req.headers.get('Authorization') || '';
  if (!entete.startsWith('Bearer ')) return null;
  const jeton = entete.slice(7);
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, cleAnon(req), {
    global: { headers: { Authorization: entete } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await sb.auth.getUser(jeton);
  if (error || !data?.user) return null;
  return { sb, user: data.user };
}

// Client administrateur (clé service_role, côté serveur uniquement)
export function clientAdmin() {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
