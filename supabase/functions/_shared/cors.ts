// ================================================================
//  En-têtes CORS communs aux fonctions serveur.
//  Secret facultatif ALLOWED_ORIGIN = adresse(s) du site, séparées par
//  des virgules, ex. : https://aianalyste.github.io
//  Une adresse avec un chemin (…github.io/Pulsar-Eco-Group-AI/) est
//  acceptée : seul « https://domaine » est gardé (sinon le navigateur
//  bloquerait la réponse). Sans ALLOWED_ORIGIN, tous les sites sont
//  acceptés : la sécurité repose sur la session de l'utilisateur.
// ================================================================

export function originesAutorisees(valeur: string | undefined | null): string[] {
  return String(valeur || '').split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    try { return new URL(s).origin; } catch { return s.replace(/\/+$/, ''); }
  });
}

const ORIGINES = originesAutorisees(Deno.env.get('ALLOWED_ORIGIN'));

export function origineReponse(origineDemande: string | null, autorisees: string[] = ORIGINES): string {
  if (!autorisees.length || autorisees.includes('*')) return '*';
  if (origineDemande && autorisees.includes(origineDemande)) return origineDemande;
  // Tests en local (fichier ouvert sur l'ordinateur ou petit serveur local)
  if (origineDemande && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origineDemande)) return origineDemande;
  return autorisees[0];
}

export function enTetes(req: Request): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origineReponse(req.headers.get('Origin')),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Vary': 'Origin',
  };
}

export function reponseJson(req: Request, corps: unknown, statut = 200): Response {
  return new Response(JSON.stringify(corps), { status: statut, headers: { ...enTetes(req), 'Content-Type': 'application/json; charset=utf-8' } });
}

export function reponseOptions(req: Request): Response {
  return new Response('ok', { headers: enTetes(req) });
}
