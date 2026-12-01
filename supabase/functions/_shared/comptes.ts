// ================================================================
//  Création de compte immédiate (logique testable, sans dépendance).
//  - Compte créé DÉJÀ CONFIRMÉ : aucun email à ouvrir, le client se
//    connecte tout de suite.
//  - Ancien compte resté « non confirmé » (ancien système par email) :
//    il est confirmé avec le mot de passe saisi, le client n'est plus bloqué.
//    (Un compte non confirmé n'a jamais pu se connecter : il ne contient
//    aucun projet, rien n'est donc exposé.)
//  - Compte déjà actif : on ne touche à rien (message « connectez-vous »).
// ================================================================

export const MOT_DE_PASSE_MIN = 8;
export const LIMITE_PAR_HEURE = 10;

export function emailValide(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

export type Resultat = { statut: number; code: string; message: string };

export interface DependancesComptes {
  creerUtilisateur(email: string, motDePasse: string): Promise<{ erreur?: { code?: string; message?: string; status?: number } }>;
  chercherCompte(email: string): Promise<{ id: string; confirme: boolean } | null>;
  confirmerAvecMotDePasse(id: string, motDePasse: string): Promise<{ erreur?: { message?: string } }>;
  nombreInscriptionsRecentes(ip: string): Promise<number>;
  journaliser(ip: string): Promise<void>;
}

export async function creerOuReparerCompte(d: DependancesComptes, emailBrut: unknown, mdpBrut: unknown, ip: string): Promise<Resultat> {
  const email = String(emailBrut || '').trim().toLowerCase();
  const mdp = String(mdpBrut || '');
  if (!emailValide(email)) return { statut: 400, code: 'email_invalide', message: 'Adresse email invalide. Exemple : nom@gmail.com' };
  if (mdp.length < MOT_DE_PASSE_MIN) return { statut: 400, code: 'mot_de_passe_court', message: `Mot de passe trop court : ${MOT_DE_PASSE_MIN} caractères minimum.` };

  if ((await d.nombreInscriptionsRecentes(ip)) >= LIMITE_PAR_HEURE) {
    return { statut: 429, code: 'trop_de_demandes', message: 'Trop de comptes créés depuis cette connexion. Réessayez dans une heure.' };
  }

  const r = await d.creerUtilisateur(email, mdp);
  if (!r.erreur) {
    await d.journaliser(ip);
    return { statut: 201, code: 'cree', message: 'Compte créé.' };
  }
  const e = r.erreur;
  if (e.code === 'weak_password') return { statut: 400, code: 'mot_de_passe_faible', message: 'Mot de passe trop simple : mélangez lettres et chiffres (8 caractères minimum).' };
  const existe = e.code === 'email_exists' || e.code === 'user_already_exists' || /already (been )?registered|already exists/i.test(e.message || '');
  if (!existe) return { statut: 500, code: 'erreur', message: 'La création du compte a échoué. Réessayez dans un instant.' };

  const c = await d.chercherCompte(email);
  if (c && !c.confirme) {
    const rep = await d.confirmerAvecMotDePasse(c.id, mdp);
    if (rep.erreur) return { statut: 500, code: 'erreur', message: 'La création du compte a échoué. Réessayez dans un instant.' };
    await d.journaliser(ip);
    return { statut: 200, code: 'repare', message: 'Compte activé.' };
  }
  return { statut: 409, code: 'compte_existe', message: 'Un compte existe déjà avec cet email.' };
}
