// ================================================================
//  PULSAR ECO GROUP — DEVIS (pack Professionnel)
//  Les quantités viennent du dimensionnement. Les prix sont ceux que
//  le professionnel saisit : Pulsar n'en propose aucun. Chaque prix est
//  gardé avec sa date et repris dans le devis suivant.
// ================================================================

function fcfaDevis(n) { return Math.round(n || 0).toLocaleString('fr-FR').replace(/\s/g, ' ') + ' FCFA'; }

function lignesDuDimensionnement(r) {
  var p = r.panneau, o = r.onduleur, b = ETAT.batterieChoisie || {};
  var l = [
    ['panneau|' + p.fabricant + ' ' + p.modele, 'Panneau solaire ' + p.fabricant + ' ' + p.modele + ', ' + p.puissance + ' W', r.NP],
    ['onduleur|' + (o ? o.fabricant + ' ' + o.modele : '?'), 'Onduleur ' + (o ? o.fabricant + ' ' + o.modele + ', ' + o.puissanceNominale + ' W' : ''), 1],
    ['batterie|' + b.fabricant + ' ' + b.modele, 'Batterie ' + b.fabricant + ' ' + b.modele + ', ' + r.Vsys + ' V ' + r.batterie.capacite + ' Ah', r.Nb],
    ['structure', 'Structure de fixation, par panneau', r.NP],
    ['cable-pv|' + r.S1.S_normalise, 'Câble des panneaux, en mètres', 2 * r.L1],
    ['cable-bat|' + r.S2.S_normalise, 'Câble des batteries, en mètres', 2 * r.L2],
    ['cable-ac|' + r.S3.S_normalise, 'Câble vers les appareils, en mètres', r.L3],
    ['disj-pv|' + r.D1.I, 'Disjoncteur continu panneaux, ' + r.D1.I + ' A', 1],
    ['disj-bat|' + r.D2.I, 'Disjoncteur continu batteries, ' + r.D2.I + ' A', 1],
    ['disj-ac|' + r.D3.I, 'Disjoncteur alternatif, ' + r.D3.I + ' A', 1],
    ['pose', 'Main-d\'œuvre et installation', 1],
    ['transport', 'Transport', 1]
  ];
  return l.map(function (x) { return { cle: x[0], lib: x[1], qte: x[2], pu: null }; });
}

// Reprend un devis commencé ; si le dimensionnement a changé, les quantités suivent et les prix restent
function preparerDevis(r, prix) {
  var d = ETAT.devis || (ETAT.devis = { lignes: [], retirees: [], remise: 0, tva: 0, validite: 15, conditions: '' });
  var signature = JSON.stringify(lignesDuDimensionnement(r));
  if (d.signature !== signature) {
    var libres = d.lignes.filter(function (l) { return !l.cle; });
    d.lignes = lignesDuDimensionnement(r).filter(function (l) { return d.retirees.indexOf(l.cle) < 0; }).map(function (l) {
      var avant = d.lignes.filter(function (x) { return x.cle === l.cle; })[0];
      if (avant) l.pu = avant.pu;
      return l;
    }).concat(libres);
    d.signature = signature;
  }
  d.lignes.forEach(function (l) { if (l.pu === null && prix[l.cle]) l.pu = prix[l.cle].prix; });
  return d;
}

function totauxDevis(d) {
  var brut = d.lignes.reduce(function (s, l) { return s + (l.qte || 0) * (l.pu || 0); }, 0);
  var remise = brut * (d.remise || 0) / 100, ht = brut - remise, tva = ht * (d.tva || 0) / 100;
  return { brut: brut, remise: remise, ht: ht, tva: tva, total: ht + tva };
}

var _prixDevis = {};
function afficherDevis() {
  var z = document.getElementById('devis-zone');
  if (estEtudiant() || !ETAT.resultatFinal) { z.innerHTML = ''; return; }
  var r = ETAT.resultatFinal, projet = ETAT.projetId;
  chargerProfilPro().then(function (profil) {
    if (ETAT.projetId !== projet || ETAT.resultatFinal !== r) return;
    _prixDevis = profil.prix;
    var d = preparerDevis(r, _prixDevis);
    z.innerHTML = '<section class="devis"><h3>Devis pour le client</h3>' +
      '<p class="w-hint">Écrivez vos prix du moment. Pulsar les garde pour vos prochains devis, et vous les changez quand le marché bouge.</p>' +
      '<div class="devis-table"><table class="w-table"><thead><tr><th>Désignation</th><th>Quantité</th><th>Prix unitaire (FCFA)</th><th>Total</th><th></th></tr></thead><tbody id="devis-lignes"></tbody></table></div>' +
      '<button type="button" class="w-btn-back" onclick="ajouterLigneDevis()">+ Ajouter une ligne</button>' +
      '<div class="devis-reglages">' +
        champDevis('remise', 'Remise (%)', d.remise, 100) + champDevis('tva', 'TVA (%)', d.tva, 100) + champDevis('validite', 'Validité (jours)', d.validite, 365) + '</div>' +
      '<label for="devis-conditions">Conditions (paiement, délai, garantie)</label><textarea id="devis-conditions" rows="3" maxlength="1000" oninput="ETAT.devis.conditions=this.value;sauvegardeDifferee()">' + esc(d.conditions) + '</textarea>' +
      '<div id="devis-totaux" role="status"></div>' +
      '<button type="button" class="pdf-btn" id="btn-devis" onclick="telechargerDevis()">📄 Télécharger le devis PDF</button></section>';
    dessinerLignesDevis();
  });
}
function champDevis(cle, lib, v, max) {
  return '<label>' + lib + ' <input type="number" id="devis-' + cle + '" min="0" max="' + max + '" step="any" value="' + esc(v) + '" oninput="reglerDevis(\'' + cle + '\', this)"></label>';
}
function nombreDevis(v, max) { var n = parseFloat(String(v).replace(',', '.')); return isFinite(n) && n >= 0 ? Math.min(n, max || 1e10) : null; }
function reglerDevis(cle, champ) { ETAT.devis[cle] = nombreDevis(champ.value, +champ.max) || 0; majTotauxDevis(); sauvegardeDifferee(); }

function dessinerLignesDevis() {
  document.getElementById('devis-lignes').innerHTML = ETAT.devis.lignes.map(function (l, i) {
    var p = l.cle && _prixDevis[l.cle];
    return '<tr><td><input type="text" aria-label="Désignation" maxlength="140" data-sans-traduction value="' + esc(l.cle ? T(l.lib) : l.lib) + '" oninput="changerLigneDevis(' + i + ',\'lib\',this)">' +
      (p ? '<small>Dernier prix : ' + dateFr(p.date).slice(0, 10) + '</small>' : '') + '</td>' +
      '<td><small class="devis-mobile" aria-hidden="true">Quantité</small><input type="number" aria-label="Quantité" min="0" step="any" value="' + esc(l.qte) + '" oninput="changerLigneDevis(' + i + ',\'qte\',this)"></td>' +
      '<td><small class="devis-mobile" aria-hidden="true">Prix unitaire (FCFA)</small><input type="number" aria-label="Prix unitaire (FCFA)" min="0" step="any" placeholder="à remplir" value="' + esc(l.pu === null ? '' : l.pu) + '" oninput="changerLigneDevis(' + i + ',\'pu\',this)" onchange="garderPrixDevis(' + i + ')"></td>' +
      '<td class="devis-total" id="devis-total-' + i + '"></td>' +
      '<td><button type="button" class="del-btn" aria-label="Retirer la ligne" onclick="retirerLigneDevis(' + i + ')">✕</button></td></tr>';
  }).join('');
  majTotauxDevis();
}
function changerLigneDevis(i, quoi, champ) {
  var l = ETAT.devis.lignes[i];
  l[quoi] = quoi === 'lib' ? champ.value : nombreDevis(champ.value);
  majTotauxDevis(); sauvegardeDifferee();
}
function garderPrixDevis(i) {
  var l = ETAT.devis.lignes[i];
  if (!l.cle || l.pu === null) return;
  _prixDevis[l.cle] = { prix: l.pu, date: new Date().toISOString() };
  clearTimeout(garderPrixDevis.minuterie);
  garderPrixDevis.minuterie = setTimeout(enregistrerProfilPro, 1500);
}
function ajouterLigneDevis() { ETAT.devis.lignes.push({ cle: null, lib: '', qte: 1, pu: null }); dessinerLignesDevis(); sauvegardeDifferee(); }
function retirerLigneDevis(i) {
  var l = ETAT.devis.lignes.splice(i, 1)[0];
  if (l.cle) ETAT.devis.retirees.push(l.cle);
  dessinerLignesDevis(); sauvegardeDifferee();
}
function majTotauxDevis() {
  var d = ETAT.devis, t = totauxDevis(d), sans = d.lignes.filter(function (l) { return l.pu === null; }).length;
  d.lignes.forEach(function (l, i) { document.getElementById('devis-total-' + i).textContent = l.pu === null ? '—' : fcfaDevis(l.qte * l.pu); });
  document.getElementById('devis-totaux').innerHTML = '<p><span>Total</span> <strong>' + fcfaDevis(t.total) + '</strong></p>' +
    (sans ? '<p class="w-hint">Prix à remplir : ' + sans + '</p>' : '');
}

function telechargerDevis() {
  var d = ETAT.devis, o = optionsRapport();
  if (!d.lignes.length || d.lignes.some(function (l) { return l.pu === null || l.qte === null || !String(l.lib).trim(); })) {
    alert('Remplissez le prix et la quantité de chaque ligne, ou retirez les lignes inutiles.'); return;
  }
  // Le nom de l'entreprise et le client peuvent avoir été tapés après la validation du rapport
  lireOptionsRapport();
  ETAT.nomEntreprise = document.getElementById('nom-entreprise').value.trim();
  var b = document.getElementById('btn-devis');
  b.disabled = true;
  enregistrerProfilPro(); sauvegardeDifferee();
  genererDevisPDF(d, { nom: ETAT.nomEntreprise, logo: ETAT.logoDataUrl, options: o, projet: ETAT.projetNom, ville: ETAT.ville && ETAT.ville.nom, reference: ETAT.projetReference }, ETAT.resultatFinal)
    .catch(function (e) { console.error(e); alert('Le PDF n\'a pas pu être créé. Vérifiez votre connexion internet puis réessayez.'); })
    .then(function () { b.disabled = false; });
}

function genererDevisPDF(d, c, r) {
  return nouveauPdf().then(function (doc) {
    var o = c.options || {}, C = couleursPdf(o.couleur), t = totauxDevis(d), auj = new Date(), numero = 'DEV-' + String(c.reference || Date.now()).replace(/^PEG-/, '');
    var limite = new Date(auj.getTime() + (d.validite || 0) * 864e5), nom = c.nom || 'PULSAR-ECO-GROUP-AI';
    bandeauPdf(doc, { nom: nom, logo: c.logo, titre: 'Devis : installation solaire', numero: numero, date: auj.toLocaleDateString('fr-FR'), couleur: C.fonce });
    var y = 48;
    var bloc = function (x, titre, lignes) {
      ecrirePdf(doc, titre, x, y, { taille: 8, couleur: C.gris });
      var yy = y + 6;
      lignes.filter(Boolean).forEach(function (l, i) {
        doc.setFont('Inter', i ? 'normal' : 'bold'); doc.setFontSize(i ? 9 : 11);
        doc.splitTextToSize(textePdf(l), 82).slice(0, 2).forEach(function (m) { ecrirePdf(doc, m, x, yy, { taille: i ? 9 : 11, gras: !i }); yy += 5; });
      });
      return yy;
    };
    y = Math.max(bloc(15, 'Entreprise', [nom, o.adresse, o.telephone, o.email]), bloc(110, 'Client', [o.client || '—', o.clientContact])) + 4;
    ecrirePdf(doc, textePdf((c.projet || '') + (c.ville ? ' · ' + c.ville : '')), 15, y, { taille: 10.5, gras: true, couleur: C.fonce });
    ecrirePdf(doc, ((r.NP * r.panneau.puissance) / 1000).toFixed(2) + ' kWc · ' + (r.Cb_Wh_total / 1000).toFixed(2) + ' kWh', 195, y, { taille: 9, couleur: C.gris, align: 'right' });
    doc.autoTable({
      startY: y + 5,
      head: [['Désignation', 'Quantité', 'Prix unitaire', 'Total']],
      body: d.lignes.map(function (l) { return [textePdf(l.lib), String(l.qte), fcfaDevis(l.pu), fcfaDevis(l.qte * l.pu)]; }),
      theme: 'plain', rowPageBreak: 'avoid',
      styles: { font: 'Inter', fontSize: 9, cellPadding: 2.2, textColor: [26, 38, 52], lineColor: C.trait, lineWidth: { bottom: 0.15 } },
      headStyles: { fillColor: C.fonce, textColor: 255, fontStyle: 'bold' },
      columnStyles: { 1: { halign: 'right', cellWidth: 20 }, 2: { halign: 'right', cellWidth: 32 }, 3: { halign: 'right', cellWidth: 34, fontStyle: 'bold' } },
      didParseCell: function (x) { if (x.column.index) x.cell.styles.halign = 'right'; },
      margin: { left: 15, right: 15, top: 20, bottom: 20 }
    });
    y = doc.lastAutoTable.finalY + 6;
    var totaux = [];
    if (d.remise) totaux.push(['Sous-total', fcfaDevis(t.brut)], ['Remise ' + d.remise + ' %', '- ' + fcfaDevis(t.remise)]);
    if (d.tva) totaux.push(['Total hors taxe', fcfaDevis(t.ht)], ['TVA ' + d.tva + ' %', fcfaDevis(t.tva)]);
    if (y + totaux.length * 6 + 50 > 280) { doc.addPage(); y = 22; }
    totaux.forEach(function (l) { ecrirePdf(doc, l[0], 115, y + 4, { taille: 9, couleur: C.gris }); ecrirePdf(doc, l[1], 192, y + 4, { taille: 9, align: 'right' }); y += 6; });
    doc.setFillColor.apply(doc, [232, 245, 233]); doc.roundedRect(110, y + 1, 85, 12, 1.5, 1.5, 'F');
    ecrirePdf(doc, 'Total à payer', 115, y + 8.8, { taille: 10, gras: true }); ecrirePdf(doc, fcfaDevis(t.total), 191, y + 8.8, { taille: 12, gras: true, align: 'right' });
    y += 23;
    ecrirePdf(doc, 'Prix valables jusqu\'au ' + limite.toLocaleDateString('fr-FR') + '. Le prix du matériel peut changer après cette date.', 15, y, { taille: 9 });
    y += 9;
    if (d.conditions) {
      ecrirePdf(doc, 'Conditions', 15, y, { taille: 10, gras: true, couleur: C.fonce }); y += 5.5;
      doc.setFont('Inter', 'normal'); doc.setFontSize(9);
      doc.splitTextToSize(textePdf(d.conditions), 180).forEach(function (l) { if (y > 278) { doc.addPage(); y = 22; } ecrirePdf(doc, l, 15, y, { taille: 9 }); y += 4.8; });
      y += 4;
    }
    if (y > 252) { doc.addPage(); y = 22; }
    ecrirePdf(doc, 'Signature de l\'entreprise', 15, y + 4, { taille: 9, couleur: C.gris }); ecrirePdf(doc, 'Bon pour accord, date et signature du client', 110, y + 4, { taille: 9, couleur: C.gris });
    doc.setDrawColor.apply(doc, C.trait); doc.roundedRect(15, y + 7, 80, 22, 1.5, 1.5); doc.roundedRect(110, y + 7, 85, 22, 1.5, 1.5);
    piedsPdf(doc, piedEntreprise(nom, o));
    doc.save('Devis_' + numero + '.pdf');
  });
}
