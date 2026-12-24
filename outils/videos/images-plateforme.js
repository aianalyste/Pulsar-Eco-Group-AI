// Vidéo « Utiliser Pulsar pas à pas » : vrais écrans du site (mode démonstration, aucun compte réel).
// node images-plateforme.js <dossier de travail>
'use strict';
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const { ouvrirSite } = require('../../tests/aides/navigateur');
const CSS = fs.readFileSync(path.join(__dirname, 'style-video.css'), 'utf8');
const LARGEUR = 1060, HAUTEUR = 505;          // taille de l'écran filmé, agrandi à 1280 × 610
const PLANS = [['etudiant', 'etu_jour', '1 Jour', 1000, 5], ['etudiant', 'etu_semaine', '1 Semaine', 3000, 25], ['etudiant', 'etu_mois', '1 Mois', 10000, 100],
  ['professionnel', 'pro_jour', '1 Jour', 1000, null], ['professionnel', 'pro_semaine', '1 Semaine', 5000, null], ['professionnel', 'pro_mois', '1 Mois', 15000, null]].map(([pack, id, libelle, prix, quota]) => ({ pack, id, libelle, prix, quota }));
const APPAREILS = [['Télé salon', 100, 1, 5], ['Réfrigérateur', 150, 1, 12], ['Fer à repasser', 1000, 1, 1], ['Lampe terrasse', 15, 4, 12], ['Pompe immergée', 750, 1, 5]];
const PRIX_EXEMPLE = [100000, 600000, 700000, 15000, 1000, 5000, 800, 15000, 40000, 8000, 250000, 50000];

(async () => {
  const travail = path.resolve(process.argv[2]), etapes = [];
  await ouvrirSite(async (ctx, url) => {
    const nav = ctx.browser();
    const c2 = await nav.newContext({ viewport: { width: LARGEUR, height: HAUTEUR }, deviceScaleFactor: 1920 / LARGEUR, acceptDownloads: true });
    const page = await ctx.newPage(); await page.close();
    // Mêmes réglages réseau que les tests, avec un écran plus net
    const { CDN, comptesModeLocal } = require('../../tests/aides/navigateur');
    await c2.route('**/*', (r) => {
      const u = r.request().url();
      if (u === url + '/comptes.js') return r.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: comptesModeLocal() });
      if (u.startsWith(url)) return r.continue();
      const l = CDN.find(([re]) => re.test(u));
      return l ? r.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(l[1]) }) : r.fulfill({ status: 503, body: '' });
    });
    const p = await c2.newPage(); p.on('dialog', (d) => d.accept());
    await p.addInitScript(() => addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '#bandeau-mode-local,#bandeau-mode-local-tdb,.bandeau-local,#statut-sauvegarde{display:none!important} #cadre-video{position:absolute;z-index:99999;border:4px solid #f57c00;border-radius:12px;box-shadow:0 0 0 4000px rgba(13,34,68,.34);pointer-events:none}'; document.head.appendChild(s); }));
    const fiche = await (await nav.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 })).newPage();
    const composer = async (corps, cl) => {
      await fiche.setContent(`<!doctype html><meta charset="utf-8"><style>${CSS}</style><body class="${cl || ''}">${corps}<div id="barre"></div>`);
      await fiche.waitForFunction(() => [...document.images].every((i) => i.complete));
      const image = path.join(travail, `plateforme-${etapes.length}.png`);
      await fiche.screenshot({ path: image });
      return image;
    };
    const dire = (image, fr, en, pause) => etapes.push({ image, fr, en, pause: pause || 0 });
    const bandeau = (n, t) => `<div class="bandeau">${n ? `<b>${n}</b>` : ''}${t}</div>`;
    // Photographie l'écran, un élément entouré (sélecteurs séparés par « && » : cadre commun)
    const montrer = async (n, legende, sel, fr, en) => {
      await p.evaluate((sel) => {
        document.getElementById('cadre-video')?.remove();
        if (!sel) return;
        const l = sel.split(' && ').map((s) => document.querySelector(s));
        l[0].scrollIntoView({ block: 'center', behavior: 'instant' });
        const b = l.map((e) => e.getBoundingClientRect()), m = 7;
        const haut = Math.max(Math.min(...b.map((r) => r.top)) - m, 2), bas = Math.min(Math.max(...b.map((r) => r.bottom)) + m, innerHeight - 2), g = Math.max(Math.min(...b.map((r) => r.left)) - m, 2), d = Math.min(Math.max(...b.map((r) => r.right)) + m, innerWidth - 2);
        const c = document.createElement('div'); c.id = 'cadre-video';
        c.style.cssText = `position:fixed;left:${g}px;top:${haut}px;width:${d - g}px;height:${bas - haut}px`;
        document.body.appendChild(c);
      }, sel);
      await p.waitForTimeout(350);
      const img = (await p.screenshot({ animations: 'disabled' })).toString('base64');
      dire(await composer(`<img class="ecran" src="data:image/png;base64,${img}">${bandeau(n, legende)}`), fr, en);
      await p.evaluate(() => document.getElementById('cadre-video')?.remove());
    };
    const pdf = async (dl, n, pages, legende, fr, en) => {
      const f = path.join(travail, 'doc.pdf'); await dl.saveAs(f);
      execFileSync('pdftoppm', ['-r', '110', '-png', '-l', String(pages), f, path.join(travail, 'doc')]);
      const l = fs.readdirSync(travail).filter((x) => /^doc-\d+\.png$/.test(x)).sort();
      const imgs = l.map((x) => { const b = fs.readFileSync(path.join(travail, x)).toString('base64'); fs.unlinkSync(path.join(travail, x)); return `<img style="height:570px;box-shadow:0 6px 24px #0d224455" src="data:image/png;base64,${b}">`; });
      dire(await composer(`<div style="position:absolute;inset:0 0 110px;display:flex;align-items:center;justify-content:center;gap:26px;background:#dfe6f1">${imgs.join('')}</div>${bandeau(n, legende)}`), fr, en);
    };

    // ---- Début
    const couv = await composer(`<main><div class="couv"><p class="num">Prise en main</p><h1>Utiliser<br><span style="white-space:nowrap">PULSAR-ECO-GROUP-AI</span><br>pas à pas</h1><p class="sous">Du compte au rapport PDF et au devis</p></div></main>`, 'couverture');
    dire(couv, 'Bienvenue sur PULSAR-ECO-GROUP-AI. Ce site calcule une installation solaire complète, à partir des appareils de votre client.', 'Welcome to PULSAR-ECO-GROUP-AI. This site calculates a complete solar system from your client\'s appliances.');
    dire(couv, 'Cette vidéo montre chaque étape, tranquillement. Vous pouvez la mettre en pause et la revoir quand vous voulez.', 'This video shows every step, slowly. You can pause it and watch it again whenever you like.');

    await p.goto(url + '/index.html'); await p.evaluate(async () => { document.querySelectorAll('img').forEach((i) => { i.loading = 'eager'; }); await document.fonts.ready; });
    await montrer(1, 'Choisissez votre profil', '#profils a[href="menage.html"]', 'Sur la page d\'accueil, choisissez votre profil : une maison, une entreprise, ou une ferme. Ici, nous prenons la maison.', 'On the home page, choose your profile: a house, a business, or a farm. Here, we choose the house.');
    await p.goto(url + '/menage.html'); await p.waitForSelector('#ecran-auth', { state: 'visible' });
    await p.click('#onglet-inscription'); await p.fill('#auth-email', 'kossi@exemple.com');
    await montrer(2, 'Créez votre compte', '#auth-email && #auth-bouton', 'Créez votre compte avec votre adresse email et un mot de passe d\'au moins huit caractères. La prochaine fois, il suffira de vous connecter.', 'Create your account with your email address and a password of at least eight characters. Next time, you will only need to sign in.');
    await p.fill('#auth-mdp', 'motdepasse1'); await p.click('#auth-bouton'); await p.waitForSelector('#ecran-dashboard', { state: 'visible' });
    await p.evaluate((plans) => { const r = { select: () => r, order: () => r, then: (a, b) => Promise.resolve({ data: plans, error: null }).then(a, b) }; _sb = { from: () => r }; afficherEcranAbonnement(); }, PLANS);
    await p.waitForSelector('.abo-plan[data-plan="pro_mois"]');
    await montrer(3, 'Choisissez votre pack et la durée', '.abo-plan[data-plan="pro_jour"] && .abo-plan[data-plan="pro_mois"]', 'Choisissez ensuite votre pack et la durée. Le pack Professionnel donne des calculs illimités, un rapport détaillé et le devis.', 'Then choose your plan and how long you need it. The Professional Plan gives unlimited calculations, a detailed report and the quote.');
    await montrer(3, 'Payez par T-Money ou Flooz', '.abo-plan[data-plan="pro_jour"]', 'Vous payez avec T-Money ou Flooz, sur une page sécurisée. Validez sur votre téléphone, puis revenez sur Pulsar. Votre accès s\'ouvre tout seul.', 'You pay with T-Money or Flooz on a secure page. Confirm on your phone, then come back to Pulsar. Your access opens by itself.');
    await p.reload(); await p.waitForSelector('#ecran-dashboard', { state: 'visible' });
    await montrer(4, 'Votre tableau de bord', '#menu-lateral .menu-bloc', 'Voici votre espace. Le menu de gauche permet de créer un projet, de retrouver vos anciens projets, vos paiements et vos vidéos.', 'This is your space. The menu on the left lets you create a project and find your past projects, payments and videos.');
    await p.click('.tdb-onglet[data-section="nouveau"]'); await p.fill('#nouveau-projet-nom', 'Maison Kossi');
    await montrer(4, 'Créez un projet', '.nouveau-projet-box', 'Cliquez sur Nouveau projet. Donnez un nom, par exemple Maison Kossi, puis cliquez sur Créer et commencer.', 'Click New project. Give it a name, for example Maison Kossi, then click Create and start.');
    await p.click('text=+ Créer et commencer'); await p.waitForSelector('#panel-1', { state: 'visible' });
    await p.fill('#villeInput', 'Lom'); await p.click('.ville-item:has-text("Lomé")');
    await montrer(5, 'Choisissez la ville', '#villeInput', 'Il y a six étapes. À la première, tapez la ville du client et choisissez-la dans la liste. Pulsar connaît le soleil de cette ville.', 'There are six steps. In the first one, type the client\'s town and choose it in the list. Pulsar knows how much sun that town gets.');
    for (let i = 0; i < APPAREILS.length; i++) {
      if (i) await p.click('text=+ Ajouter un équipement');
      for (let c = 0; c < 4; c++) await p.locator('#equipmentTable tr').nth(i + 1).locator(`td:nth-child(${c + 1}) input`).fill(String(APPAREILS[i][c]));
    }
    await montrer(5, 'Écrivez les appareils', '#equipmentTable', 'Écrivez ensuite chaque appareil : son nom, sa puissance en watts, le nombre, et les heures d\'utilisation par jour. La puissance est écrite sur l\'étiquette de l\'appareil.', 'Then enter each appliance: its name, its power in watts, how many there are, and the hours of use per day. The power is written on the appliance label.');
    await montrer(5, 'Ajoutez une ligne pour chaque appareil', '.add-btn', 'Pour un autre appareil, cliquez sur Ajouter un équipement. Quand la liste est complète, cliquez sur Étape suivante.', 'For another appliance, click Add an appliance. When the list is complete, click Next step.');
    await p.click('#panel-1 .w-btn-next'); await p.waitForSelector('#panel-2', { state: 'visible' });
    await montrer(6, 'Vérifiez les heures', '#bande24h-container', 'À la deuxième étape, Pulsar propose les heures d\'utilisation. Si elles ne correspondent pas à la vie du client, décochez une heure, et cochez-en une autre.', 'In step two, Pulsar suggests the hours of use. If they do not match the client\'s habits, untick one hour and tick another.');
    await montrer(6, 'Lancez le calcul', '#panel-2 .w-nav .w-btn-next', 'Cliquez ensuite sur Lancer le prédimensionnement. Le calcul se fait tout seul.', 'Then click Start the pre-sizing. The calculation runs by itself.');
    await p.click('text=Lancer le prédimensionnement'); await p.waitForSelector('#nav-vers-3', { state: 'visible' });
    await montrer(6, 'Lisez les premiers résultats', '#predim-resultats', 'Les premiers résultats s\'affichent. Vous n\'avez aucun calcul à faire. Continuez avec le bouton vert, en bas.', 'The first results appear. You have no calculation to do. Continue with the green button at the bottom.');
    await p.click('#nav-vers-3 .w-btn-next'); await p.waitForSelector('#panel-3', { state: 'visible' });
    await montrer(7, 'Les panneaux', '#panel-3 tr:has(input:checked)', 'À la troisième étape, Pulsar propose les panneaux. Vous pouvez garder ce choix, ou prendre un autre modèle dans la liste.', 'In step three, Pulsar suggests the panels. You can keep this choice or pick another model from the list.');
    await p.click('#btn-vers-4'); await p.waitForSelector('#panel-4', { state: 'visible' });
    const radios = p.locator('input[name="onduleurChoix"]');
    for (let i = 0; i < await radios.count() && !(await p.isEnabled('#btn-vers-5')); i++) await radios.nth(i).check();
    await montrer(8, 'L\'onduleur', '#panel-4 tr:has(input:checked)', 'À la quatrième étape, choisissez l\'onduleur. Pulsar vérifie s\'il convient aux panneaux et aux batteries. S\'il ne convient pas, un message vous le dit.', 'In step four, choose the inverter. Pulsar checks that it suits the panels and the batteries. If it does not, a message tells you.');
    await p.click('#btn-vers-5'); await p.waitForSelector('#panel-5', { state: 'visible' });
    await p.click('text=Calculer le nombre de batteries'); await p.waitForSelector('#btn-vers-6:not([disabled])');
    await montrer(9, 'Les batteries', '#jours-autonomie', 'À la cinquième étape, indiquez le nombre de jours pendant lesquels les batteries doivent tenir sans soleil. Un jour suffit souvent. Puis cliquez sur Calculer le nombre de batteries.', 'In step five, enter how many days the batteries must last without sun. One day is often enough. Then click Calculate the number of batteries.');
    await p.click('#btn-vers-6'); await p.waitForSelector('#panel-6', { state: 'visible' });
    await p.fill('#nom-entreprise', 'Solaire Exemple'); await p.click('#options-rapport summary');
    await p.fill('#opt-telephone', '+228 90 00 00 00'); await p.fill('#opt-client', 'Kossi');
    await montrer(10, 'Mettez votre nom et votre logo', '#nom-entreprise && #logo-client', 'À la dernière étape, écrivez le nom de votre entreprise, et ajoutez votre logo.', 'In the last step, enter your company name and add your logo.');
    await montrer(10, 'Personnalisez le rapport, si vous voulez', '#opt-client && #opt-couleur', 'Avec Plus d\'options, vous ajoutez votre téléphone, le nom du client et votre couleur. Vous choisissez aussi les parties du rapport. Tout cela est facultatif.', 'With More options, you add your phone number, the client\'s name and your colour. You also choose the parts of the report. All of this is optional.');
    await p.click('#btn-valider-final'); await p.waitForSelector('#btn-pdf', { state: 'visible' }); await p.waitForSelector('#devis-lignes tr'); await p.waitForTimeout(500);
    await montrer(10, 'Téléchargez le rapport', '#btn-pdf', 'Cliquez sur Valider. Le rapport complet s\'affiche. Le bouton Télécharger le rapport PDF l\'enregistre sur votre appareil.', 'Click Validate. The full report appears. The Download the PDF report button saves it on your device.');
    const [r] = await Promise.all([p.waitForEvent('download'), p.click('#btn-pdf')]);
    await pdf(r, 10, 3, 'Votre rapport, prêt à envoyer', 'Voici le rapport, avec votre nom et le détail des calculs. Vous pouvez l\'imprimer, ou l\'envoyer à votre client par WhatsApp.', 'Here is the report, with your name and the calculation details. You can print it or send it to your client on WhatsApp.');
    const prix = p.locator('#devis-lignes input[aria-label="Prix unitaire (FCFA)"]');
    for (let i = 0; i < await prix.count(); i++) await prix.nth(i).fill(String(PRIX_EXEMPLE[i]));
    await montrer(11, 'Le devis : écrivez vos prix <small style="font-weight:400;font-size:24px">(ici, des prix d\'exemple)</small>', '.devis-table', 'Sous le rapport, vous trouvez le devis. Les quantités sont déjà remplies. Écrivez vos prix du moment : ici, ce sont seulement des exemples. Pulsar garde vos prix pour le prochain devis.', 'Below the report, you will find the quote. The quantities are already filled in. Enter your current prices: the ones here are only examples. Pulsar keeps your prices for the next quote.');
    await montrer(11, 'Remise, taxe et conditions', '.devis-reglages && #btn-devis', 'Ajoutez une remise, une taxe, ou vos conditions de paiement. Le total se calcule tout seul. Puis téléchargez le devis.', 'Add a discount, a tax, or your payment terms. The total is calculated for you. Then download the quote.');
    await p.fill('#devis-conditions', 'Acompte de 50 % à la commande, solde à la mise en service.');
    const [d] = await Promise.all([p.waitForEvent('download'), p.click('#btn-devis')]);
    await pdf(d, 11, 1, 'Votre devis, à vos couleurs', 'Le devis contient votre nom, celui du client, la date de validité, et une place pour les signatures.', 'The quote contains your name, the client\'s name, the validity date, and a space for signatures.');
    await p.evaluate(() => quitterVersTableauDeBord('projets')); await p.waitForSelector('#liste-projets', { state: 'visible' }); await p.waitForTimeout(600);
    await montrer(12, 'Retrouvez vos projets', '#tdb-projets', 'Votre travail est enregistré tout seul. Dans Mes projets, vous pouvez rouvrir un projet et le modifier, même depuis un autre téléphone.', 'Your work is saved automatically. In My projects, you can reopen a project and change it, even from another phone.');
    await montrer(12, 'Besoin d\'aide ?', '#menu-assistant', 'Une question ? L\'assistant répond dans le menu, en bas. Vous pouvez aussi nous écrire sur WhatsApp, au numéro affiché en bas de chaque page.', 'Any question? The assistant answers from the menu, at the bottom. You can also write to us on WhatsApp, at the number shown at the bottom of every page.');
    dire(await composer(`<main><div class="couv"><p class="num">À vous maintenant</p><h1>Créez votre premier projet</h1><p class="sous">Compte · Ville et appareils · Panneaux · Onduleur · Batteries · Rapport et devis</p></div></main>`, 'couverture'), 'Vous connaissez maintenant toutes les étapes. Créez votre premier projet, et revenez voir cette vidéo si besoin. À bientôt sur PULSAR-ECO-GROUP-AI.', 'You now know every step. Create your first project, and come back to this video if you need to. See you soon on PULSAR-ECO-GROUP-AI.');
  });
  fs.writeFileSync(path.join(travail, 'plateforme.json'), JSON.stringify(etapes));
  console.log(etapes.length, 'étapes');
})().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
