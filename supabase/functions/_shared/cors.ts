// En-têtes CORS : remplacez ALLOWED_ORIGIN (secret Supabase) par l'adresse de votre site.
const ORIGINE = Deno.env.get('ALLOWED_ORIGIN') || '*';

export const enTetesCors = {
  'Access-Control-Allow-Origin': ORIGINE,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function reponseJson(corps: unknown, statut = 200): Response {
  return new Response(JSON.stringify(corps), { status: statut, headers: { ...enTetesCors, 'Content-Type': 'application/json; charset=utf-8' } });
}
