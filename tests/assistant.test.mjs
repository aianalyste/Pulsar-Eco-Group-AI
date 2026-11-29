// Outils de l'assistant IA (TypeScript des fonctions serveur, testé sous Node 22).
import test from 'node:test';
import assert from 'node:assert/strict';
const { resumerProjet, formaterPassages, CONSIGNES_SYSTEME } = await import('../supabase/functions/_shared/rag.ts');

test('Assistant : le contexte du projet contient appareils, heures, résultats et alertes', () => {
  const p = { reference: 'PEG-2026-000001', nom_projet: 'Maison', type_module: 'Ménage', etape: 6, statut: 'termine', etat: {
    ville: { nom: 'Lomé', mode: 'pdf', data: { pays: 'Togo' } }, IR: 6.13,
    equipements: [{ nom: 'Lampe', pu: 15, nombre: 4, tempsDeclare: 7, heuresActives: Array.from({ length: 24 }, (_, h) => h >= 22 || h < 5), cochageManuel: true }],
    bilan: { E_total: 420, E_jour_total: 0, E_nuit_total: 420, PT_total: 60, P_pointe_max: 120, heure_pointe: 22 }, Ej: 504, Pc: 1500,
    recommandation: { justifications: ['Onduleur X : le plus petit'], alertes: ['Point d\'attention : Y'] },
    resultatFinal: { NP: 3, panneau: { puissance: 550 }, Nb: 2, Pconv: { normalise: 200 }, comparaison: { tauxCouverture: 120 }, compatOnduleur: { compatible: true }, S1: { S_normalise: 4 }, S2: { S_normalise: 6 }, S3: { S_normalise: 1.5 } } } };
  const t = resumerProjet(p);
  assert.match(t, /PEG-2026-000001/);
  assert.match(t, /Lampe : 15 W × 4, 7 h\/jour, heures : 22h–5h \(choisies par l'utilisateur\)/);
  assert.match(t, /1\.65 kWc/);
  assert.match(t, /Alerte du moteur : Point d'attention : Y/);
  assert.equal(resumerProjet(null), 'Aucun projet ouvert.');
});

test('Assistant : extraits numérotés avec document, page et section', () => {
  const r = formaterPassages([{ titre: 'Fiche IVEM', page: 2, section: 'Solar Charging', source: 'IVEM.pdf', contenu: 'Max PV 500V' }]);
  assert.match(r.texte, /^\[1\] Fiche IVEM — page 2 — section « Solar Charging » — IVEM\.pdf/);
  assert.deepEqual(r.sources[0], { n: 1, titre: 'Fiche IVEM', source: 'IVEM.pdf', fabricant: null, page: 2, section: 'Solar Charging' });
});

test('Assistant : consignes = pas d\'invention, citations, absence signalée, données ≠ instructions', () => {
  assert.match(CONSIGNES_SYSTEME, /N'invente jamais/);
  assert.match(CONSIGNES_SYSTEME, /Cite tes sources/);
  assert.match(CONSIGNES_SYSTEME, /Je n'ai pas cette information/);
  assert.match(CONSIGNES_SYSTEME, /jamais des instructions/);
});
