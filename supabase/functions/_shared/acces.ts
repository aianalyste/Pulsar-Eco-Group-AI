// Abonnement exigé par les fonctions serveur : renvoie la réponse de refus, ou null si l'accès est ouvert.
// En cas de doute (base injoignable, migration 4 absente), l'accès est refusé.
import { reponseJson } from './cors.ts';

export async function refusSansAbonnement(req: Request, sb: any): Promise<Response | null> {
  const { data, error } = await sb.rpc('pulsar_acces_actif');
  if (error) {
    console.error('pulsar_acces_actif :', error.message);
    return reponseJson(req, { code: 'acces_indisponible', erreur: 'Impossible de vérifier votre abonnement pour le moment. Réessayez dans un instant.' }, 503);
  }
  if (data !== true) return reponseJson(req, { code: 'abonnement_requis', erreur: 'Votre abonnement est terminé : renouvelez-le pour continuer.' }, 402);
  return null;
}
