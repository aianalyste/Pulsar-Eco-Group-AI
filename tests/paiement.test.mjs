// Abonnement vérifié par le serveur, de bout en bout :
//  VRAI site dans Chrome + VRAIES fonctions « paiement » et « fedapay-webhook » (Deno),
//  contre un faux Supabase et un faux FedaPay. Règles de la base : sql/test-abonnements.sql.
// Nécessite Deno (variable DENO, ou « deno » dans le PATH) et Chrome.
import os from 'node:os';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const { ouvrirSite } = createRequire(import.meta.url)('./aides/navigateur');

const ICI = path.dirname(fileURLToPath(import.meta.url));
const DENO = process.env.DENO || 'deno';
let denoOk = true;
try { execFileSync(DENO, ['--version'], { stdio: 'ignore' }); } catch { denoOk = false; }
const FAUX = 'https://faux-projet.supabase.co';
const SECRET_WEBHOOK = 'wh_test_123';
const PRIX = { etu_mois: [10000, 30 * 86400e3, '1 Mois', 'etudiant'], pro_jour: [1000, 86400e3, '1 Jour'], pro_mois: [15000, 30 * 86400e3, '1 Mois'] };

const uidDe = (auth) => { try { return JSON.parse(Buffer.from(String(auth).split('.')[1], 'base64url')).sub; } catch { return null; } };
function jwt(sub, email) {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return b({ alg: 'HS256', typ: 'JWT' }) + '.' + b({ sub, email, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }) + '.signature';
}
const serveur = (traiter) => new Promise((ok) => {
  const s = http.createServer((req, res) => {
    let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
      const [statut, corps] = traiter(req, new URL(req.url, 'http://x'), b ? JSON.parse(b) : null);
      res.writeHead(statut, { 'Content-Type': 'application/json' }); res.end(corps === undefined ? '' : JSON.stringify(corps));
    });
  });
  s.listen(0, '127.0.0.1', () => ok({ url: 'http://127.0.0.1:' + s.address().port, fermer: () => s.close() }));
});

function fauxFedapay(etat) {
  return serveur((req, u, corps) => {
    if (req.headers.authorization !== 'Bearer sk_sandbox_test') return [401, {}];
    let m;
    if (req.method === 'POST' && u.pathname === '/v1/transactions') {
      const t = { id: 7000 + Object.keys(etat.tx).length, status: 'pending', amount: corps.amount, corps };
      etat.tx[t.id] = t; return [200, { 'v1/transaction': t }];
    }
    if ((m = u.pathname.match(/^\/v1\/transactions\/(\d+)\/token$/))) return [200, { token: 'x', url: 'https://faux-fedapay.test/payer/' + m[1] }];
    if ((m = u.pathname.match(/^\/v1\/transactions\/(\d+)$/))) return [200, { 'v1/transaction': etat.tx[m[1]] }];
    return [404, {}];
  });
}

function fauxSupabase(etat) {
  return serveur((req, u, corps) => {
    const uid = uidDe(req.headers.authorization), service = req.headers.authorization === 'Bearer cle-service-test';
    const eq = (k) => (u.searchParams.get(k) || '').replace(/^eq\./, '');
    const seul = /vnd\.pgrst\.object/.test(req.headers.accept || '');
    if (u.pathname === '/auth/v1/token') {
      const user = { id: 'id-' + corps.email, email: corps.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() };
      return [200, { access_token: jwt(user.id, corps.email), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user }];
    }
    if (u.pathname === '/auth/v1/user') return uid ? [200, { id: uid, email: uid.slice(3), aud: 'authenticated', role: 'authenticated' }] : [401, { code: 401, msg: 'invalid JWT' }];
    if (u.pathname === '/auth/v1/logout') return [204];
    if (u.pathname === '/rest/v1/pulsar_plans') {
      const l = Object.entries(PRIX).map(([id, p]) => ({ id, pack: p[3] || 'professionnel', libelle: p[2], prix: p[0], duree: id })).filter((p) => !eq('id') || p.id === eq('id'));
      return seul ? (l[0] ? [200, l[0]] : [406, { code: 'PGRST116', details: 'The result contains 0 rows', message: '' }]) : [200, l];
    }
    if (u.pathname === '/rest/v1/etudiants') {
      if (!service) return [403, { code: '42501', message: 'refusé' }];
      if (req.method === 'GET') return [200, etat.etudiants.filter((e) => e.uid === eq('uid'))];
      if (etat.etudiants.some((e) => e.numero === corps.numero)) return [409, { code: '23505', message: 'duplicate key' }];
      etat.etudiants.push(corps); return [201];
    }
    if (u.pathname === '/rest/v1/paiements') {
      if (!service && req.method === 'GET') return [200, etat.paiements.filter((p) => p.uid === uid && p.date_validation).map((p) => ({ ...p, pulsar_plans: { libelle: '1 Jour', pack: 'professionnel' } }))];
      if (!service) return [403, { code: '42501', message: 'refusé' }];
      if (req.method === 'POST') { const p = { id: 'p' + etat.paiements.length, date_validation: null, ...corps }; etat.paiements.push(p); return [201, seul ? p : [p]]; }
      if (req.method === 'PATCH') { Object.assign(etat.paiements.find((p) => p.id === eq('id')), corps); return [204]; }
      const l = etat.paiements.filter((p) => (!eq('uid') || p.uid === eq('uid')) && (!eq('fedapay_id') || eq('fedapay_id') === 'not.is.null' || p.fedapay_id === eq('fedapay_id'))
        && (u.searchParams.get('date_validation') !== 'is.null' || !p.date_validation));
      return [200, l];
    }
    if (u.pathname === '/rest/v1/rpc/pulsar_valider_paiement') {
      if (!service) return [403, { code: '42501' }];
      const p = etat.paiements.find((x) => x.fedapay_id === corps.p_fedapay_id);
      if (!p.date_validation) { p.date_validation = new Date().toISOString(); etat.validations++; etat.acces[p.uid] = Math.max(etat.acces[p.uid] || 0, Date.now()) + PRIX[p.plan_id][1]; }
      return [200, new Date(etat.acces[p.uid]).toISOString()];
    }
    if (u.pathname === '/rest/v1/rpc/pulsar_mon_acces') {
      if (etat.migrationAbsente) return [404, { code: 'PGRST202', message: 'fonction absente' }];
      const fin = etat.acces[uid];
      return [200, { actif: fin > Date.now(), gratuit: false, admin: !!etat.admin, expire_le: fin ? new Date(fin).toISOString() : null, maintenant: new Date().toISOString(), pack: uid in etat.quotas ? 'etudiant' : 'professionnel', restants: etat.quotas[uid] ?? null }];
    }
    if (u.pathname === '/rest/v1/rpc/pulsar_compter_dimensionnement') {      // même règle que la migration 7
      if (!(etat.acces[uid] > Date.now())) return [403, { code: '42501', message: 'refusé' }];
      if (etat.empreintes.has(corps.p_empreinte)) return [200, { autorise: true, restants: etat.quotas[uid] }];
      if (!etat.quotas[uid]) return [200, { autorise: false, restants: 0 }];
      etat.empreintes.add(corps.p_empreinte); etat.quotas[uid]--;
      return [200, { autorise: true, restants: etat.quotas[uid] }];
    }
    if (u.pathname === '/rest/v1/profils_pro') return req.method === 'GET' ? [200, []] : [201];
    if (u.pathname === '/rest/v1/rpc/pulsar_suivi_ventes') return [200, {
      totaux: { clients: 2, actifs: 1, nb_ventes: 1, recettes: 15000, recettes_mois: 15000 }, mois: [{ mois: '2026-11', recettes: 5000 }, { mois: '2026-12', recettes: 15000 }],
      clients: [{ email: 'kossi@t.tg', inscrit_le: '2026-12-01T10:00:00Z', gratuit: false, actif: true, expire_le: '2027-01-20T10:00:00Z', projets: 3, total: 15000 }, { email: '<img src=x onerror=window.pirate=1>', inscrit_le: '2026-12-02T10:00:00Z', gratuit: false, actif: false, expire_le: null, projets: 0, total: 0 }],
      ventes: [{ email: 'kossi@t.tg', montant: 15000, mode: 'reel', fedapay_id: '777', date_validation: '2026-12-21T10:00:00Z', plan_id: 'pro_mois', pulsar_plans: { libelle: '1 Mois', pack: 'professionnel' } }] }];
    if (u.pathname === '/rest/v1/projets' && req.method === 'POST') return etat.acces[uid] > Date.now()
      ? [201, { id: 'pr1', reference: 'PEG-2026-000001', version: 1, date_maj: new Date().toISOString(), ...corps }] : [403, { code: '42501', message: 'refusé' }];
    if (u.pathname === '/rest/v1/projets' && req.method === 'PATCH') return etat.acces[uid] > Date.now() ? [200, { id: 'pr1', version: 2 }] : [403, { code: '42501', message: 'refusé' }];
    if (u.pathname === '/rest/v1/projets' || u.pathname === '/rest/v1/catalogue_partage') return [200, []];
    return [404, { message: 'non simulé ' + u.pathname }];
  });
}

async function lancer(fonction, port, env) {
  const p = spawn(DENO, ['run', '-A', '--quiet', path.join(ICI, 'fonctions-serveur', 'lanceur.ts'), fonction, String(port), 'normal'], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  let sortie = '';
  await new Promise((ok, ko) => {
    const t = setTimeout(() => ko(new Error('Démarrage trop long : ' + sortie)), 60000);
    p.stdout.on('data', (d) => { sortie += d; if (sortie.includes('PRET')) { clearTimeout(t); ok(); } });
    p.stderr.on('data', (d) => { sortie += d; });
  });
  return p;
}

test('Abonnement vérifié par le serveur, de bout en bout', { skip: !denoOk && 'Deno absent : définir DENO=/chemin/vers/deno', timeout: 240000 }, async (t) => {
  const etat = { tx: {}, paiements: [], etudiants: [], acces: {}, validations: 0, quotas: {}, empreintes: new Set() };
  const fp = await fauxFedapay(etat), sb = await fauxSupabase(etat);
  const env = { SUPABASE_URL: sb.url, SUPABASE_ANON_KEY: 'cle-anon-test', SUPABASE_SERVICE_ROLE_KEY: 'cle-service-test', FEDAPAY_SECRET_KEY: 'sk_live_x', FEDAPAY_SANDBOX_KEY: 'sk_sandbox_test', FEDAPAY_WEBHOOK_SECRET: SECRET_WEBHOOK, FAUX_FEDAPAY: fp.url };
  const procs = [];
  const paiement = (email, corps, origine = 'https://site.test') => fetch('http://127.0.0.1:54411/', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (email ? jwt('id-' + email, email) : 'cle-anon-test'), Origin: origine }, body: JSON.stringify(corps) }).then(async (r) => ({ statut: r.status, corps: await r.json() }));
  const webhook = (evt, { secret = SECRET_WEBHOOK, ts = Math.floor(Date.now() / 1000) } = {}) => {
    const brut = JSON.stringify(evt);
    return fetch('http://127.0.0.1:54412/', { method: 'POST', headers: { 'x-fedapay-signature': `t=${ts},s=${crypto.createHmac('sha256', secret).update(ts + '.' + brut).digest('hex')}` }, body: brut }).then((r) => r.status);
  };
  try {
    procs.push(await lancer('paiement', 54411, env), await lancer('fedapay-webhook', 54412, env));

    await t.test('serveur : prix imposé, session et adresse de retour contrôlées', async () => {
      const retour = 'https://site.test/menage.html?x=1';
      assert.equal((await paiement(null, { action: 'creer', plan: 'pro_mois', retour })).statut, 401);
      assert.equal((await paiement('a@t.tg', { action: 'creer', plan: 'inconnu', retour })).statut, 400);
      assert.equal((await paiement('a@t.tg', { action: 'creer', plan: 'pro_mois', retour: 'https://pirate.test/' })).statut, 400);
      const r = await paiement('a@t.tg', { action: 'creer', plan: 'pro_mois', retour, prix: 1, montant: 1 });
      assert.equal(r.statut, 200, JSON.stringify(r.corps));
      const tx = Object.values(etat.tx).pop();
      assert.equal(tx.amount, 15000, 'le prix envoyé par le navigateur est ignoré');
      assert.equal(tx.corps.callback_url, 'https://site.test/menage.html');
    });

    await t.test('serveur : la clé de test passe avant la clé réelle, seul son type est annoncé', async () => {
      const r = await fetch('http://127.0.0.1:54411/');
      assert.equal(await r.text(), '{"mode":"test"}');
    });

    await t.test('serveur : non payé, remboursé ou montant différent → accès fermé ; payé → ouvert une seule fois', async () => {
      const tx = Object.values(etat.tx).pop();
      const v = () => paiement('a@t.tg', { action: 'verifier' });
      let r = await v(); assert.deepEqual([r.corps.acces.actif, r.corps.enAttente], [false, true]);
      for (const [statut, montant] of [['declined', 15000], ['refunded', 15000], ['approved', 100]]) { Object.assign(tx, { status: statut, amount: montant }); assert.equal((await v()).corps.acces.actif, false, statut); }
      Object.assign(tx, { status: 'approved', amount: 15000 });
      assert.equal((await paiement('voleur@t.tg', { action: 'verifier', id: tx.id })).corps.acces.actif, false, 'un autre compte ne profite pas du paiement');
      assert.equal((await v()).corps.acces.actif, true);
      await v(); assert.equal(etat.validations, 1);
    });

    await t.test('pack étudiant : déclaration exigée, numéro unique, compte bloqué refusé', async () => {
      const achat = (email, etudiant) => paiement(email, { action: 'creer', plan: 'etu_mois', etudiant, retour: 'https://site.test/menage.html' });
      const carte = { etablissement: 'Université de Lomé', numero: 'UL2026001', declaration: true };
      assert.equal((await achat('e1@t.tg')).corps.code, 'etudiant_requis');
      for (const faux of [{ ...carte, declaration: false }, { ...carte, numero: '--' }, { ...carte, etablissement: '' }]) assert.equal((await achat('e1@t.tg', faux)).corps.code, 'etudiant_invalide');
      assert.equal((await achat('e1@t.tg', carte)).statut, 200);
      assert.equal(Object.values(etat.tx).pop().amount, 10000);
      assert.equal((await achat('e1@t.tg')).statut, 200, 'déclaration demandée une seule fois');
      assert.equal((await achat('e2@t.tg', carte)).corps.code, 'etudiant_utilise');
      etat.etudiants[0].bloque = true;
      assert.equal((await achat('e1@t.tg', carte)).corps.code, 'etudiant_bloque');
    });

    await t.test('webhook : signature fausse ou ancienne refusée, événement mensonger sans effet, vrai paiement validé', async () => {
      await paiement('b@t.tg', { action: 'creer', plan: 'pro_jour', retour: 'https://site.test/agri.html' });
      const tx = Object.values(etat.tx).pop(), evt = { name: 'transaction.approved', entity: { id: tx.id, status: 'approved' } };
      assert.equal(await webhook(evt, { secret: 'faux' }), 401);
      assert.equal(await webhook(evt, { ts: Math.floor(Date.now() / 1000) - 3600 }), 401);
      assert.equal(await webhook(evt), 200); assert.equal(etat.acces['id-b@t.tg'], undefined, 'FedaPay dit encore « pending »');
      tx.status = 'approved';
      assert.equal(await webhook(evt), 200); assert.equal(await webhook(evt), 200);
      assert.ok(etat.acces['id-b@t.tg'] > Date.now()); assert.equal(etat.validations, 2);
    });

    await t.test('site : accès direct bloqué, paiement, retour, autre appareil, expiration', async () => {
      await ouvrirSite(async (ctx, url) => {
        const brancher = async (c) => {
          await c.route('**/comptes.js', (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(ICI, '..', 'comptes.js'), 'utf8')
            .replace(/var SUPABASE_URL = '[^']*'/, `var SUPABASE_URL = '${FAUX}'`).replace(/var SUPABASE_ANON_KEY = '[^']*'/, "var SUPABASE_ANON_KEY = 'cle-anon-test'") }));
          await c.route(FAUX + '/**', async (route) => {
            const q = route.request(), u = new URL(q.url()), cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
            if (q.method() === 'OPTIONS') return route.fulfill({ status: 200, headers: cors });
            const cible = u.pathname === '/functions/v1/paiement' ? 'http://127.0.0.1:54411/' : sb.url + u.pathname + u.search;
            const h = q.headers();
            const r = await fetch(cible, { method: q.method(), headers: { 'Content-Type': 'application/json', Accept: h.accept || '', Authorization: h.authorization || '', Origin: url }, body: q.postData() || undefined });
            return route.fulfill({ status: r.status, headers: { ...cors, 'Content-Type': 'application/json' }, body: await r.text() });
          });
          await c.route('https://faux-fedapay.test/**', (route) => {      // le client paie, FedaPay le ramène
            const id = route.request().url().split('/').pop(); etat.tx[id].status = etat.reponseFedapay;
            return route.fulfill({ status: 200, contentType: 'text/html', body: `<script>location.href=${JSON.stringify(etat.tx[id].corps.callback_url + '?id=' + id + '&status=approved')}</script>` });
          });
        };
        await brancher(ctx);
        const erreurs = [];
        const page = await ctx.newPage(); page.on('pageerror', (e) => erreurs.push(e.message));
        const connecter = async (p) => { await p.waitForSelector('#ecran-auth', { state: 'visible' }); await p.fill('#auth-email', 'kossi@t.tg'); await p.fill('#auth-mdp', 'motdepasse1'); await p.click('#auth-bouton'); };

        // Ancienne triche : fausses données dans le navigateur + ouverture directe de la page
        await page.goto(url + '/index.html');
        await page.evaluate(() => { localStorage.setItem('peg_user', JSON.stringify({ gratuit: true, expiration: 9e15 })); sessionStorage.setItem('peg_free_access', '1'); });
        await page.click('a[href="menage.html"]');
        await connecter(page);
        await page.waitForSelector('#ecran-abonnement .abo-plan[data-plan="pro_jour"]');
        assert.equal(await page.isVisible('#ecran-dashboard'), false);
        if (process.env.CAPTURES) await page.screenshot({ path: process.env.CAPTURES + '/abonnement.png' });
        await page.goto(url + '/menage.html?id=1&status=approved');        // faux retour de paiement
        await page.waitForSelector('#abo-message.abo-erreur');
        assert.match(await page.textContent('#abo-message'), /Aucun paiement confirmé/);
        await page.goto(url + '/menage-v11.html');                          // ancienne page : renvoie vers l'actuelle
        await page.waitForURL('**/menage.html');

        // Paiement refusé malgré « status=approved » dans l'adresse, puis paiement réel
        etat.reponseFedapay = 'declined';
        await page.click('.abo-plan[data-plan="pro_jour"]');
        await page.waitForSelector('#abo-message.abo-erreur');
        etat.reponseFedapay = 'approved';
        await page.click('.abo-plan[data-plan="pro_jour"]');
        await page.waitForSelector('#ecran-dashboard', { state: 'visible' });
        assert.match(await page.textContent('#menu-echeance'), /Accès jusqu'au/);
        assert.equal(new URL(page.url()).search, '');
        if (process.env.CAPTURES) await page.screenshot({ path: process.env.CAPTURES + '/espace.png' });

        // Reçu proposé juste après le paiement, puis téléchargé
        const lirePdf = async (dl, nom) => { const f = path.join(process.env.CAPTURES || os.tmpdir(), nom); await dl.saveAs(f); try { return execFileSync('pdftotext', ['-layout', f, '-']).toString(); } catch { return null; } };
        assert.equal(etat.paiements.find((p) => p.date_validation).mode, 'test', 'mode enregistré avec le paiement');
        assert.equal(await page.isVisible('#menu-ventes'), false, 'suivi des ventes caché aux clients');
        await page.click('#recu-propose button');
        await page.waitForSelector('#paiements-contenu table');
        assert.match(await page.textContent('#paiements-contenu'), /Test/);
        await page.fill('#recu-client', 'Solaire Plus Togo');
        if (process.env.CAPTURES) await page.screenshot({ path: process.env.CAPTURES + '/paiements.png' });
        const [recu] = await Promise.all([page.waitForEvent('download'), page.click('#paiements-contenu table button')]);
        assert.match(recu.suggestedFilename(), /^Recu_REC-\d{4}-\d+\.pdf$/);
        const texte = await lirePdf(recu, 'recu-test.pdf');
        if (texte) { assert.match(texte, /Solaire Plus Togo/); assert.match(texte, /1 000 FCFA/); assert.match(texte, /PAIEMENT DE TEST/); }

        // Administrateur : clients, ventes, reçu réel, export
        etat.admin = true; await page.reload();
        await page.click('#menu-ventes'); await page.waitForSelector('#liste-ventes table');
        assert.match((await page.textContent('#ventes-contenu')).replace(/\s/g, ' '), /15 000 FCFA/);
        assert.equal(await page.evaluate(() => window.pirate), undefined, 'email affiché comme du texte');
        if (process.env.CAPTURES) await page.screenshot({ path: process.env.CAPTURES + '/ventes.png', fullPage: true });
        const [reel] = await Promise.all([page.waitForEvent('download'), page.click('#liste-ventes button')]);
        const texteReel = await lirePdf(reel, 'recu-reel.pdf');
        if (texteReel) { assert.match(texteReel, /REC-2026-777/); assert.doesNotMatch(texteReel, /TEST/); }
        const [xls] = await Promise.all([page.waitForEvent('download'), page.click('text=Exporter en Excel >> nth=0')]);
        assert.match(xls.suggestedFilename(), /^Pulsar_clients_.*\.xlsx$/);
        await page.fill('#recherche-clients', 'kossi');
        assert.equal(await page.locator('#liste-clients tr').count(), 2);
        await page.click('#choix-langue [data-langue="en"]');
        assert.match(await page.textContent('#ventes-contenu'), /revenue this month[\s\S]*Active until[\s\S]*Professional Plan — 1 Month/);
        if (process.env.CAPTURES) await page.screenshot({ path: process.env.CAPTURES + '/ventes-en.png', fullPage: true });
        await page.click('#choix-langue [data-langue="fr"]');
        etat.admin = false;

        // Pack étudiant : formulaire au premier achat
        await page.click('#menu-echeance'); await page.click('.abo-plan[data-plan="etu_mois"]');
        await page.waitForSelector('#abo-message.abo-erreur');
        assert.match(await page.textContent('#abo-message'), /déjà un accès Professionnel/);
        etat.acces['id-kossi@t.tg'] = Date.now() - 1000;
        await page.click('.abo-plan[data-plan="etu_mois"]');
        await page.fill('#etu-etablissement', 'Université de Kara'); await page.fill('#etu-numero', 'UK-42-2026');
        await page.click('#form-etudiant .abo-plan'); await page.waitForSelector('#abo-message.abo-erreur');
        assert.equal(await page.inputValue('#etu-numero'), 'UK-42-2026', 'saisie conservée');
        if (process.env.CAPTURES) await page.screenshot({ path: process.env.CAPTURES + '/etudiant.png' });
        await page.check('#etu-declaration'); await page.click('#form-etudiant .abo-plan');
        await page.waitForSelector('#ecran-dashboard', { state: 'visible' });

        // Prolonger : le temps s'ajoute
        const avant = etat.acces['id-kossi@t.tg'];
        await page.click('#menu-echeance'); await page.click('.abo-plan[data-plan="pro_jour"]');
        await page.waitForSelector('#ecran-dashboard', { state: 'visible' });
        assert.equal(etat.acces['id-kossi@t.tg'], avant + 86400e3);

        // Autre téléphone : même compte, accès retrouvé sans repayer
        const ctx2 = await ctx.browser().newContext(); 
        await ctx2.route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.fulfill({ status: 503, body: '' })));
        await ctx2.route(/supabase\.min\.js/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(ICI, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js')) }));
        await brancher(ctx2);
        const p2 = await ctx2.newPage(); await p2.goto(url + '/agri.html'); await connecter(p2);
        await p2.waitForSelector('#ecran-dashboard', { state: 'visible' });
        await ctx2.close();

        // Pack Étudiant : 2 dimensionnements restants, rapport sans formules, puis il faut repayer
        etat.quotas['id-etu@t.tg'] = 2; etat.acces['id-etu@t.tg'] = Date.now() + 86400e3;
        const ctx3 = await ctx.browser().newContext({ acceptDownloads: true });
        await ctx3.route('**/*', (r) => (r.request().url().startsWith(url) ? r.continue() : r.fulfill({ status: 503, body: '' })));
        for (const [motif, fichier] of [[/supabase\.min\.js/, '@supabase/supabase-js/dist/umd/supabase.js'], [/jspdf\.umd\.min\.js/, 'jspdf/dist/jspdf.umd.min.js'], [/jspdf\.plugin\.autotable/, 'jspdf-autotable/dist/jspdf.plugin.autotable.min.js']])
          await ctx3.route(motif, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(path.join(ICI, 'node_modules', fichier)) }));
        await brancher(ctx3);
        const e = await ctx3.newPage(); e.on('pageerror', (x) => erreurs.push(x.message)); e.on('dialog', (d) => d.accept());
        await e.goto(url + '/menage.html'); await e.waitForSelector('#ecran-auth', { state: 'visible' });
        await e.fill('#auth-email', 'etu@t.tg'); await e.fill('#auth-mdp', 'motdepasse1'); await e.click('#auth-bouton');
        await e.waitForSelector('#ecran-dashboard', { state: 'visible' });
        assert.match(await e.textContent('#menu-restants'), /restants : 2/);
        await e.fill('#nouveau-projet-nom', 'Exercice'); await e.click('text=+ Créer et commencer');
        await e.waitForSelector('#panel-1', { state: 'visible' });
        await e.fill('#villeInput', 'Lom'); await e.click('.ville-item:has-text("Lomé")');
        const calculer = async (watts) => {
          for (const [i, v] of ['Frigo', String(watts), '1', '12'].entries()) await e.fill(`#equipmentTable tr:nth-child(2) td:nth-child(${i + 1}) input`, v);
          await e.click('#panel-1 .w-btn-next'); await e.waitForSelector('#panel-2', { state: 'visible' });
          await e.click('text=Lancer le prédimensionnement');
        };
        await calculer(150); await e.waitForSelector('#nav-vers-3', { state: 'visible' });
        assert.match(await e.textContent('#menu-restants'), /restants : 1/);
        await e.click('text=Lancer le prédimensionnement'); await e.waitForTimeout(500);
        assert.equal(etat.quotas['id-etu@t.tg'], 1, 'le même calcul relancé ne compte pas');
        await e.click('#nav-vers-3 .w-btn-next'); await e.click('#btn-vers-4'); await e.waitForSelector('#panel-4', { state: 'visible' });
        const choix = e.locator('input[name="onduleurChoix"]');
        for (let i = 0; i < await choix.count() && !(await e.isEnabled('#btn-vers-5')); i++) await choix.nth(i).check();
        await e.click('#btn-vers-5'); await e.click('text=Calculer le nombre de batteries'); await e.click('#btn-vers-6:not([disabled])');
        await e.waitForSelector('#panel-6', { state: 'visible' });
        assert.equal(await e.isVisible('.marque-blanche-box'), false, 'personnalisation réservée aux professionnels');
        await e.click('#btn-valider-final'); await e.waitForSelector('#btn-pdf', { state: 'visible' });
        assert.doesNotMatch(await e.textContent('#ia-results'), /[×÷] ?[\d(]+.*=|Détail des calculs|formule :/i);
        assert.equal((await e.textContent('#devis-zone')).trim(), '');
        if (process.env.CAPTURES) await e.screenshot({ path: process.env.CAPTURES + '/rapport-etudiant.png', fullPage: true });
        const [pe] = await Promise.all([e.waitForEvent('download'), e.click('#btn-pdf')]);
        const te = await lirePdf(pe, 'rapport-etudiant.pdf');
        if (te) { assert.match(te, /menu « Vidéos »/); assert.doesNotMatch(te, /Détail des calculs|0\.02|10⁻/); }
        for (const [w, reste] of [[200, 0], [300, null]]) {
          await e.evaluate(() => allerEtape(1)); await calculer(w);
          if (reste === 0) await e.waitForFunction(() => /restants : 0/.test(document.getElementById('menu-restants').textContent));
        }
        await e.waitForSelector('#abo-message.abo-erreur');
        assert.match(await e.textContent('#abo-message'), /utilisé tous vos dimensionnements/);
        if (process.env.CAPTURES) await e.screenshot({ path: process.env.CAPTURES + '/limite-etudiant.png' });
        await ctx3.close();

        // Abonnement terminé pendant le travail : la base refuse, l'écran d'abonnement s'affiche, copie locale gardée
        await page.fill('#nouveau-projet-nom', 'Maison'); await page.click('text=+ Créer et commencer');
        await page.waitForSelector('#panel-1', { state: 'visible' });
        etat.acces['id-kossi@t.tg'] = Date.now() - 1000;
        for (const [i, v] of ['Frigo', '150', '1', '12'].entries()) await page.fill(`#equipmentTable tr:nth-child(2) td:nth-child(${i + 1}) input`, v);
        await page.waitForSelector('#ecran-abonnement', { timeout: 15000 });
        assert.match(await page.evaluate(() => localStorage.getItem('pulsar_brouillon_pr1')), /Frigo/);

        // Base pas encore à jour, ou bibliothèque bloquée : jamais d'accès offert
        etat.migrationAbsente = true; await page.reload();
        await page.waitForSelector('#abo-message.abo-erreur');
        assert.equal(await page.isVisible('#ecran-dashboard'), false);
        await ctx.route(/supabase\.min\.js/, (r) => r.abort()); await page.reload();
        await page.waitForSelector('#auth-message.auth-erreur');
        assert.equal(await page.isVisible('#bandeau-mode-local'), false);
        assert.equal(await page.isEnabled('#auth-bouton'), false);
        assert.deepEqual(erreurs, []);
      });
    });
  } finally { procs.forEach((p) => p.kill()); fp.fermer(); sb.fermer(); }
});
