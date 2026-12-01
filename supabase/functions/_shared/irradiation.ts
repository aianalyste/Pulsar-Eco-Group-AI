// ================================================================
//  IRRADIATION « MÉTÉO MONDIALE » — lecture des sources (sans dépendance)
//  Toutes les valeurs sont rendues en kWh/m²/jour, mois par mois.
//  Sources :
//   - PVGIS (Commission européenne, satellite SARAH-3, gratuit, sans clé)
//     → irradiation sur panneaux INCLINÉS à l'angle optimal + horizontale
//   - NASA POWER (gratuit, sans clé) → moyenne réelle (tous temps) et
//     « ciel clair » (jours sans nuages = irradiation haute réelle)
//   - Solcast (PAYANT, clé SOLCAST_API_KEY) → année type (TMY) satellite,
//     panneaux inclinés, moyenne réelle et ciel clair
//  Le moteur de calcul n'est pas modifié : on lui donne seulement la
//  valeur d'irradiation choisie (comme l'Option 1 « PDF Afrique »).
// ================================================================

export const MOIS_FR = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
const MOIS_EN = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function joursDansMois(annee: number, mois: number): number {   // mois 1..12
  return new Date(Date.UTC(annee, mois, 0)).getUTCDate();
}
const arrondi = (v: number) => Math.round(v * 100) / 100;

export interface Serie { mensuel: number[]; max: number; moisMax: string; moyenne: number }

export function serie(mensuel: (number | null)[]): Serie {
  const v = mensuel.map((x) => (typeof x === 'number' && isFinite(x) && x >= 0 ? arrondi(x) : null));
  if (v.some((x) => x === null)) throw new Error('Données mensuelles incomplètes pour ce lieu');
  const m = v as number[];
  const max = Math.max(...m);
  return { mensuel: m, max, moisMax: MOIS_FR[m.indexOf(max)], moyenne: arrondi(m.reduce((a, b) => a + b, 0) / 12) };
}

// ---------------- PVGIS MRcalc (outputformat=json, horirrad=1, optrad=1)
export function analyserPvgis(json: any): { incline: Serie; horizontal: Serie; angle: number | null; periode: string } {
  const lignes: any[] = json?.outputs?.monthly;
  if (!Array.isArray(lignes) || !lignes.length) throw new Error('Réponse PVGIS inattendue');
  const somme = (cle: string) => {
    const tot = new Array(12).fill(0), nb = new Array(12).fill(0);
    lignes.forEach((l) => {
      const v = Number(l[cle]);
      if (!isFinite(v) || !(l.month >= 1 && l.month <= 12)) return;
      tot[l.month - 1] += v / joursDansMois(Number(l.year) || 2001, l.month);   // kWh/m²/mois -> kWh/m²/jour
      nb[l.month - 1] += 1;
    });
    return tot.map((t, i) => (nb[i] ? t / nb[i] : null));
  };
  const annees = lignes.map((l) => Number(l.year)).filter(isFinite);
  const angle = json?.inputs?.plane?.['fixed(i_opt)']?.slope?.value ?? json?.inputs?.mounting_system?.fixed?.slope?.value ?? null;
  return {
    incline: serie(somme('H(i_opt)_m')),
    horizontal: serie(somme('H(h)_m')),
    angle: typeof angle === 'number' ? angle : null,
    periode: annees.length ? `${Math.min(...annees)}–${Math.max(...annees)}` : '',
  };
}

// ---------------- NASA POWER climatologie (un ou plusieurs paramètres)
export function analyserPower(json: any, parametre: string): Serie {
  const p = json?.properties?.parameter?.[parametre];
  if (!p) throw new Error('Réponse NASA POWER inattendue (' + parametre + ')');
  const rempl = json?.header?.fill_value ?? -999;
  return serie(MOIS_EN.map((m) => { const v = Number(p[m]); return isFinite(v) && v !== rempl ? v : null; }));
}

// ---------------- Solcast TMY (format=json, period=PT60M, output_parameters=gti,clearsky_gti)
export function analyserSolcast(json: any): { incline: Serie; cielClair: Serie } {
  const l: any[] = json?.estimated_actuals;
  if (!Array.isArray(l) || !l.length) throw new Error('Réponse Solcast inattendue');
  const jours: Record<string, { m: number; gti: number; cs: number }> = {};
  l.forEach((r) => {
    const fin = Date.parse(r.period_end);
    const h = /PT(\d+)M/.exec(r.period || 'PT60M');
    const duree = (h ? Number(h[1]) : 60) / 60;          // heures
    if (!isFinite(fin)) return;
    const debut = new Date(fin - duree * 3600_000);
    const cle = debut.toISOString().slice(0, 10);
    const j = jours[cle] || (jours[cle] = { m: debut.getUTCMonth(), gti: 0, cs: 0 });
    j.gti += (Number(r.gti) || 0) * duree;
    j.cs += (Number(r.clearsky_gti) || 0) * duree;
  });
  const tot = Array.from({ length: 12 }, () => ({ gti: 0, cs: 0, n: 0 }));
  Object.values(jours).forEach((j) => { tot[j.m].gti += j.gti; tot[j.m].cs += j.cs; tot[j.m].n += 1; });
  return {
    incline: serie(tot.map((t) => (t.n ? t.gti / t.n / 1000 : null))),
    cielClair: serie(tot.map((t) => (t.n ? t.cs / t.n / 1000 : null))),
  };
}

// ---------------- Liste des valeurs proposées à l'utilisateur
export interface Valeur { id: string; libelle: string; source: string; payant: boolean; type: 'moyenne' | 'ciel_clair'; serie: Serie; detail: string }

export function valeursProposees(r: { pvgis?: ReturnType<typeof analyserPvgis>; nasaTous?: Serie; nasaClair?: Serie; solcast?: ReturnType<typeof analyserSolcast> }): Valeur[] {
  const v: Valeur[] = [];
  if (r.solcast) {
    v.push({ id: 'solcast_incline', libelle: 'Solcast — panneaux inclinés, moyenne réelle du meilleur mois', source: 'Solcast (TMY satellite, payant)', payant: true, type: 'moyenne', serie: r.solcast.incline, detail: 'Année type 2007–2025, plan incliné.' });
    v.push({ id: 'solcast_clair', libelle: 'Solcast — panneaux inclinés, jours de ciel clair', source: 'Solcast (payant)', payant: true, type: 'ciel_clair', serie: r.solcast.cielClair, detail: 'Irradiation des journées sans nuages.' });
  }
  if (r.pvgis) v.push({ id: 'pvgis_incline', libelle: 'PVGIS — panneaux inclinés à l\'angle optimal, moyenne réelle du meilleur mois', source: 'PVGIS / Commission européenne (satellite SARAH-3)', payant: false, type: 'moyenne', serie: r.pvgis.incline, detail: `Angle optimal ${r.pvgis.angle ?? '?'}°, années ${r.pvgis.periode}.` });
  if (r.nasaClair) v.push({ id: 'nasa_clair', libelle: 'NASA POWER — jours de ciel clair (irradiation haute réelle)', source: 'NASA POWER (CLRSKY_SFC_SW_DWN)', payant: false, type: 'ciel_clair', serie: r.nasaClair, detail: 'Moyenne des journées sans nuages, plan horizontal.' });
  if (r.nasaTous) v.push({ id: 'nasa_tous', libelle: 'NASA POWER — moyenne réelle du meilleur mois, plan horizontal', source: 'NASA POWER (ALLSKY_SFC_SW_DWN)', payant: false, type: 'moyenne', serie: r.nasaTous, detail: 'Moyenne climatologique, tous temps confondus.' });
  if (r.pvgis) v.push({ id: 'pvgis_horizontal', libelle: 'PVGIS — moyenne réelle du meilleur mois, plan horizontal', source: 'PVGIS / Commission européenne', payant: false, type: 'moyenne', serie: r.pvgis.horizontal, detail: `Années ${r.pvgis.periode}.` });
  return v;
}

// Valeur proposée par défaut : la plus élevée des MOYENNES RÉELLES (le ciel clair reste un choix explicite)
export function valeurParDefaut(v: Valeur[]): string | null {
  const moy = v.filter((x) => x.type === 'moyenne').sort((a, b) => b.serie.max - a.serie.max);
  return moy.length ? moy[0].id : (v[0] ? v[0].id : null);
}
