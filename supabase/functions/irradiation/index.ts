// ================================================================
//  FONCTION SERVEUR « irradiation » — Option 2 « Météo mondiale »
//  Interroge, depuis le serveur, PVGIS (gratuit), NASA POWER (gratuit)
//  et Solcast (PAYANT, seulement si la clé existe), puis renvoie les
//  valeurs mois par mois en kWh/m²/jour. Résultats gardés 30 jours en
//  cache (365 jours pour Solcast) : une API payante n'est pas
//  rappelée pour la même ville.
//
//  ⚠️ Clé payante facultative (jamais dans le code du site) :
//     supabase secrets set SOLCAST_API_KEY=VOTRE_CLE_SOLCAST
//  Déploiement : supabase functions deploy irradiation --no-verify-jwt
// ================================================================
import { reponseJson, reponseOptions } from '../_shared/cors.ts';
import { utilisateurConnecte, clientAdmin } from '../_shared/supabase.ts';
import { analyserPvgis, analyserPower, analyserSolcast, valeursProposees, valeurParDefaut } from '../_shared/irradiation.ts';

const JOUR = 86400_000;

async function lireJson(url: string, entetes: Record<string, string> = {}, delai = 25000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), delai);
  try {
    const r = await fetch(url, { headers: { Accept: 'application/json', ...entetes }, signal: ctrl.signal });
    const texte = await r.text();
    if (!r.ok) throw new Error('HTTP ' + r.status + (texte ? ' — ' + texte.slice(0, 160) : ''));
    return JSON.parse(texte);
  } finally { clearTimeout(t); }
}

async function avecCache(admin: any, cle: string, dureeMs: number, charger: () => Promise<any>) {
  try {
    const { data } = await admin.from('irradiation_cache').select('donnees,date_maj').eq('cle', cle).maybeSingle();
    if (data && Date.now() - Date.parse(data.date_maj) < dureeMs) return data.donnees;
  } catch { /* cache indisponible : on continue */ }
  const d = await charger();
  try { await admin.from('irradiation_cache').upsert({ cle, donnees: d, date_maj: new Date().toISOString() }); } catch { /* */ }
  return d;
}

Deno.serve(async (req) => {
  try { return await traiter(req); } catch (e) {
    console.error(e);
    return reponseJson(req, { code: 'erreur', erreur: 'Erreur inattendue du serveur. Réessayez dans un instant.' }, 500);
  }
});

async function traiter(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return reponseOptions(req);
  if (req.method !== 'POST') return reponseJson(req, { erreur: 'Méthode non autorisée' }, 405);
  const u = await utilisateurConnecte(req);
  if (!u) return reponseJson(req, { erreur: 'Votre session a expiré : reconnectez-vous.' }, 401);
  let corps: any;
  try { corps = await req.json(); } catch { return reponseJson(req, { erreur: 'Requête invalide' }, 400); }
  const lat = Number(corps.lat), lon = Number(corps.lon);
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return reponseJson(req, { erreur: 'Coordonnées invalides' }, 400);
  const la = lat.toFixed(3), lo = lon.toFixed(3);
  const admin = clientAdmin();
  const erreurs: Record<string, string> = {};
  const res: any = {};

  const taches = [
    avecCache(admin, `pvgis:${la}:${lo}`, 30 * JOUR, () =>
      lireJson(`https://re.jrc.ec.europa.eu/api/v5_3/MRcalc?lat=${la}&lon=${lo}&horirrad=1&optrad=1&outputformat=json`)
        .catch(() => lireJson(`https://re.jrc.ec.europa.eu/api/v5_2/MRcalc?lat=${la}&lon=${lo}&horirrad=1&optrad=1&outputformat=json`)))
      .then((j) => { res.pvgis = analyserPvgis(j); })
      .catch((e) => { erreurs.pvgis = String(e.message || e); }),
    avecCache(admin, `nasa:${la}:${lo}`, 30 * JOUR, () =>
      lireJson(`https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=ALLSKY_SFC_SW_DWN,CLRSKY_SFC_SW_DWN&community=RE&longitude=${lo}&latitude=${la}&format=JSON`))
      .then((j) => { res.nasaTous = analyserPower(j, 'ALLSKY_SFC_SW_DWN'); res.nasaClair = analyserPower(j, 'CLRSKY_SFC_SW_DWN'); })
      .catch((e) => { erreurs.nasa = String(e.message || e); }),
  ];

  const cleSolcast = Deno.env.get('SOLCAST_API_KEY');
  if (cleSolcast) {
    const tilt = Math.max(5, Math.min(35, Math.round(Math.abs(lat))));    // inclinaison ≈ latitude (5° min. pour l'auto-nettoyage)
    const azimut = lat >= 0 ? 180 : 0;                                      // plein sud au nord de l'équateur
    taches.push(
      avecCache(admin, `solcast:${la}:${lo}:${tilt}`, 365 * JOUR, () =>
        lireJson(`https://api.solcast.com.au/data/tmy/radiation_and_weather?latitude=${la}&longitude=${lo}&period=PT60M&array_type=fixed&tilt=${tilt}&azimuth=${azimut}&time_zone=utc&output_parameters=gti,clearsky_gti&format=json`,
          { Authorization: 'Bearer ' + cleSolcast }, 40000))
        .then((j) => { res.solcast = analyserSolcast(j); })
        .catch((e) => { erreurs.solcast = String(e.message || e); }),
    );
  }

  await Promise.all(taches);
  const valeurs = valeursProposees(res);
  if (!valeurs.length) return reponseJson(req, { erreur: 'Aucune source d\'irradiation n\'a répondu. Réessayez plus tard ou utilisez l\'Option 1.', erreurs }, 502);
  return reponseJson(req, { valeurs, parDefaut: valeurParDefaut(valeurs), erreurs, solcastConfigure: !!cleSolcast });
}
