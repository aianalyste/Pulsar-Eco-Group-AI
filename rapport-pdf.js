// ================================================================
//  PULSAR ECO GROUP — DOCUMENTS PDF (rapport et reçu)
//  Mise en page seulement : toutes les valeurs du rapport viennent de
//  construireSectionsRapport (rapport.js), rien n'est recalculé ici.
//  Police Inter (dossier polices/) : les polices standard d'un PDF ne
//  connaissent pas → ≤ ✓ ⚠ ni les lettres éwé (ɖ, ɛ, ŋ, ɔ).
// ================================================================

var PDF_COULEURS = { fonce: [13, 34, 68], bleu: [21, 101, 192], vert: [46, 125, 50], rouge: [183, 28, 28], gris: [96, 112, 128], clair: [244, 247, 251], trait: [207, 216, 224] };
var PDF_CONTACT = 'pulsarecogroup@gmail.com · Lomé, Togo';
var _policesPdf = null;

// Couleur choisie par le professionnel : assombrie si besoin pour que le texte blanc reste lisible
function couleursPdf(hex) {
  var C = Object.assign({}, PDF_COULEURS);
  if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return C;
  var c = [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16); }), l = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  C.fonce = l > 110 ? c.map(function (v) { return Math.round(v * 110 / l); }) : c;
  return C;
}
function piedEntreprise(nom, o) { return [nom, o.telephone, o.email].filter(Boolean).join(' · '); }

function chargerPolicesPdf() {
  if (!_policesPdf) {
    _policesPdf = Promise.all(['Inter-Normal.ttf', 'Inter-Gras.ttf'].map(function (f) {
      return fetch('polices/' + f).then(function (r) {
        if (!r.ok) throw new Error('Police ' + f + ' : ' + r.status);
        return r.arrayBuffer();
      }).then(function (b) {
        var o = new Uint8Array(b), t = '';
        for (var i = 0; i < o.length; i += 8192) t += String.fromCharCode.apply(null, o.subarray(i, i + 8192));
        return btoa(t);
      });
    }));
    _policesPdf.catch(function () { _policesPdf = null; });      // réessayé au prochain clic
  }
  return _policesPdf;
}

function nouveauPdf() {
  return chargerPolicesPdf().then(function (p) {
    var doc = new window.jspdf.jsPDF();
    doc.addFileToVFS('Inter-Normal.ttf', p[0]); doc.addFont('Inter-Normal.ttf', 'Inter', 'normal');
    doc.addFileToVFS('Inter-Gras.ttf', p[1]); doc.addFont('Inter-Gras.ttf', 'Inter', 'bold');
    doc.setFont('Inter', 'normal');
    return doc;
  });
}

// Les émojis n'existent pas dans la police : ✅ et ❌ deviennent ✓ et ✗, les autres sont retirés
function textePdf(t) {
  return String(t === undefined || t === null ? '' : t).replace(/✅/g, '✓').replace(/❌/g, '✗')
    .replace(/[\u{1F000}-\u{1FAFF}\u{FE0F}]/gu, '').replace(/[\u00A0\u202F\u2009]/g, ' ').trim();
}

function ecrirePdf(doc, texte, x, y, o) {
  o = o || {};
  doc.setFont('Inter', o.gras ? 'bold' : 'normal');
  doc.setFontSize(o.taille || 9);
  doc.setTextColor.apply(doc, o.couleur || [26, 38, 52]);
  doc.text(texte, x, y, o.align ? { align: o.align } : undefined);
}

function logoPdf(doc, dataUrl, x, y, cote) {
  doc.setFillColor(255); doc.roundedRect(x, y, cote, cote, 2, 2, 'F');
  try {
    var img = dataUrl || document.getElementById('logo');
    if (!img) return;
    var p = doc.getImageProperties(img), k = (cote - 2) / Math.max(p.width, p.height), l = p.width * k, h = p.height * k;   // sans déformer le logo
    doc.addImage(img, p.fileType, x + (cote - l) / 2, y + (cote - h) / 2, l, h);
  } catch (e) { console.warn('Logo non ajouté au PDF :', e && e.message); }
}

// Bandeau du haut : logo, nom, titre du document, numéro et date
function bandeauPdf(doc, o) {
  doc.setFillColor.apply(doc, o.couleur || PDF_COULEURS.fonce); doc.rect(0, 0, 210, 34, 'F');
  doc.setFillColor.apply(doc, PDF_COULEURS.vert); doc.rect(0, 34, 210, 1.6, 'F');
  logoPdf(doc, o.logo, 15, 6, 22);
  doc.setFont('Inter', 'bold'); doc.setFontSize(15);
  var nom = doc.splitTextToSize(o.nom, 100)[0];
  ecrirePdf(doc, nom, 43, 16, { taille: 15, gras: true, couleur: [255, 255, 255] });
  ecrirePdf(doc, o.titre, 43, 23, { taille: 10, couleur: [200, 215, 232] });
  ecrirePdf(doc, 'N° ' + o.numero, 195, 16, { taille: 10, gras: true, couleur: [255, 255, 255], align: 'right' });
  ecrirePdf(doc, o.date, 195, 23, { taille: 9, couleur: [200, 215, 232], align: 'right' });
}

function piedsPdf(doc, texte) {
  var n = doc.internal.getNumberOfPages();
  for (var p = 1; p <= n; p++) {
    doc.setPage(p);
    doc.setDrawColor.apply(doc, PDF_COULEURS.trait); doc.setLineWidth(0.2); doc.line(15, 285, 195, 285);
    ecrirePdf(doc, texte, 15, 290, { taille: 7.5, couleur: PDF_COULEURS.gris });
    ecrirePdf(doc, 'Page ' + p + '/' + n, 195, 290, { taille: 7.5, couleur: PDF_COULEURS.gris, align: 'right' });
  }
}

function filigranePdf(doc, texte) {
  for (var p = 1; p <= doc.internal.getNumberOfPages(); p++) {
    doc.setPage(p); doc.saveGraphicsState(); doc.setGState(new doc.GState({ opacity: 0.09 }));
    doc.setFont('Inter', 'bold'); doc.setFontSize(34); doc.setTextColor(13, 34, 68);
    doc.text(texte, 32, 238, { angle: 50 });
    doc.restoreGraphicsState();
  }
}

// Cadres de résumé en tête de rapport
function chiffresClesPdf(doc, r, y) {
  var cases = [
    ['Panneaux', ((r.NP * r.panneau.puissance) / 1000).toFixed(2) + ' kWc', r.NP + ' × ' + r.panneau.puissance + ' W'],
    ['Onduleur', r.Pconv.normalise + ' W', r.onduleur ? r.onduleur.modele : '—'],
    ['Batteries', (r.Cb_Wh_total / 1000).toFixed(2) + ' kWh', r.Nb + ' × ' + r.batterie.capacite + ' Ah'],
    ['Taux de couverture', r.comparaison.tauxCouverture + ' %', (r.comparaison.E_besoin_Wh / 1000).toFixed(2) + ' kWh/j']
  ];
  cases.forEach(function (c, i) {
    var x = 15 + i * 45.75;
    doc.setFillColor.apply(doc, PDF_COULEURS.clair); doc.roundedRect(x, y, 42.75, 23, 1.5, 1.5, 'F');
    ecrirePdf(doc, c[0], x + 4, y + 6.5, { taille: 7.5, couleur: PDF_COULEURS.gris });
    ecrirePdf(doc, c[1], x + 4, y + 13.5, { taille: 13, gras: true, couleur: PDF_COULEURS.fonce });
    doc.setFontSize(7.5);
    ecrirePdf(doc, doc.splitTextToSize(textePdf(c[2]), 36)[0], x + 4, y + 19, { taille: 7.5, couleur: PDF_COULEURS.gris });
  });
  return y + 31;
}

function genererPDFDepuisSections(sections, contexte, r) {
  return nouveauPdf().then(function (doc) {
    var marque = contexte.marque || {}, o = contexte.options || {}, C = couleursPdf(o.couleur), BAS = 280;
    var numero = contexte.reference || ((contexte.prefixeRef || 'PEG') + '-' + Date.now());   // référence unique du projet
    var y = 45, partie = '', nbParties = 0;
    var place = function (h) { if (y + h > BAS) { doc.addPage(); y = 20; } };

    bandeauPdf(doc, { nom: marque.nom || 'PULSAR-ECO-GROUP-AI', logo: marque.logoDataUrl, titre: 'Rapport de dimensionnement solaire', numero: numero, date: new Date().toLocaleDateString('fr-FR'), couleur: C.fonce });
    ecrirePdf(doc, contexte.nomModule || '', 15, y, { taille: 13, gras: true, couleur: C.fonce });
    if (contexte.ville && contexte.ville.nom) ecrirePdf(doc, contexte.ville.nom, 195, y, { taille: 10, couleur: C.gris, align: 'right' });
    if (o.client) { y += 6; ecrirePdf(doc, doc.splitTextToSize(textePdf('Client : ' + o.client + (o.clientContact ? ' · ' + o.clientContact : '')), 190)[0], 15, y, { taille: 9.5 }); }
    y += 6;
    y = r ? chiffresClesPdf(doc, r, y) : y + 4;

    var titrePartie = function (t) {
      doc.setFillColor.apply(doc, C.fonce); doc.rect(15, y, 180, 8, 'F');
      doc.setFillColor.apply(doc, C.vert); doc.rect(15, y, 1.6, 8, 'F');
      ecrirePdf(doc, t, 20, y + 5.5, { taille: 10.5, gras: true, couleur: [255, 255, 255] });
      y += 14;
    };

    sections.forEach(function (s) {
      if (s.lignes && !s.lignes.length) return;                         // pas de tableau vide
      var morceaux = s.titre.split(' — '), racine = morceaux[0];
      var nouvelle = racine !== partie && /^[IVX]+\./.test(racine);
      doc.setFontSize(9);
      var texte = s.texte ? doc.splitTextToSize(textePdf(s.texte), 168) : null;
      // Un titre n'est jamais laissé seul en bas de page ; un tableau court n'est pas coupé
      var hauteur = texte ? texte.length * 4.6 + 8 : Math.min(s.lignes.length, 10) * 7.6 + (s.entetes ? 8 : 0);
      if (s.note) hauteur += 8;
      place((nouvelle ? 14 : 0) + 6 + hauteur);
      if (nouvelle) { titrePartie(racine); partie = racine; nbParties++; }

      ecrirePdf(doc, textePdf(morceaux[1] || s.titre), 15, y, { taille: 10, gras: true, couleur: C.bleu });
      y += 3;
      if (texte) {
        doc.setFillColor(232, 245, 233); doc.roundedRect(15, y, 180, texte.length * 4.6 + 6, 1.5, 1.5, 'F');
        doc.setLineHeightFactor(1.45);
        ecrirePdf(doc, texte, 21, y + 6.2, { taille: 9 });
        doc.setLineHeightFactor(1.15);
        y += texte.length * 4.6 + 9;
      } else {
        doc.autoTable({
          startY: y,
          head: s.entetes ? [s.entetes] : undefined,
          body: s.lignes.map(function (l) { return l.map(textePdf); }),
          theme: 'plain',
          rowPageBreak: 'avoid',
          styles: { font: 'Inter', fontSize: 8.5, cellPadding: { top: 1.9, bottom: 1.9, left: 2.5, right: 2.5 }, textColor: [26, 38, 52], lineColor: C.trait, lineWidth: { bottom: 0.15 } },
          headStyles: { fillColor: [226, 234, 243], textColor: C.fonce, fontStyle: 'bold' },
          alternateRowStyles: s.entetes ? { fillColor: C.clair } : {},
          columnStyles: s.entetes ? {} : { 0: { cellWidth: 88, textColor: C.gris }, 1: { fontStyle: 'bold' } },
          margin: { left: 15, right: 15, top: 20, bottom: 297 - BAS },
          didParseCell: function (d) {
            if (d.section !== 'body') return;
            var t = d.cell.text.join(' ');
            if (/^✓/.test(t)) d.cell.styles.textColor = C.vert;
            if (/^✗/.test(t)) d.cell.styles.textColor = C.rouge;
          }
        });
        y = doc.lastAutoTable.finalY + 4;
      }
      if (s.note) {
        doc.setFontSize(7.5);
        var note = doc.splitTextToSize(textePdf(s.note), 180);
        ecrirePdf(doc, note, 15, y + 0.5, { taille: 7.5, couleur: C.gris });
        y += note.length * 3.4 + 1;
      }
      y += 5;
    });

    var img = capturerScene3D('rapport-3d'), canvas = document.querySelector('#rapport-3d-3d canvas');
    if (img && canvas && !contexte.sans3D) {
      var h = Math.min(180 * canvas.height / canvas.width, 120), l = h * canvas.width / canvas.height;
      place(14 + h);
      titrePartie(['', 'I', 'II', 'III', 'IV', 'V', 'VI'][nbParties + 1] + '. Synoptique et implantation 3D');
      doc.addImage(img, 'PNG', 15 + (180 - l) / 2, y - 3, l, h);
    }

    if (contexte.etudiant) filigranePdf(doc, 'PACK ÉTUDIANT · USAGE PÉDAGOGIQUE');
    piedsPdf(doc, o.telephone || o.email ? piedEntreprise(marque.nom || '', o) : marque.nom ? marque.nom + ' · rapport généré via PULSAR-ECO-GROUP-AI' : 'PULSAR-ECO-GROUP-AI · ' + PDF_CONTACT);
    doc.save('Rapport_Solaire_' + numero + '.pdf');
  });
}

// ----------------------------------------------------------------
//  REÇU DE PAIEMENT
//  p : { montant, mode, fedapay_id, date_validation, plan_id, pulsar_plans: { libelle, pack }, email }
// ----------------------------------------------------------------
function numeroRecu(p) { return 'REC-' + new Date(p.date_validation).getFullYear() + '-' + p.fedapay_id; }

function genererRecuPDF(p, nomClient) {
  return nouveauPdf().then(function (doc) {
    var C = PDF_COULEURS, plan = p.pulsar_plans || {}, numero = numeroRecu(p), date = new Date(p.date_validation);
    var montant = Number(p.montant).toLocaleString('fr-FR').replace(/\s/g, ' ') + ' FCFA';
    bandeauPdf(doc, { nom: 'PULSAR-ECO-GROUP-AI', titre: 'Reçu de paiement', numero: numero, date: date.toLocaleDateString('fr-FR') });

    ecrirePdf(doc, 'Émis par', 15, 48, { taille: 8, couleur: C.gris });
    ecrirePdf(doc, 'PULSAR-ECO-GROUP-AI', 15, 54, { taille: 11, gras: true });
    ecrirePdf(doc, ['Lomé, Togo', '+228 92 19 67 27', 'pulsarecogroup@gmail.com'], 15, 60, { taille: 9 });
    ecrirePdf(doc, 'Client', 110, 48, { taille: 8, couleur: C.gris });
    doc.setFont('Inter', 'bold'); doc.setFontSize(11);
    var client = doc.splitTextToSize(nomClient || p.email || '', 85).slice(0, 2);
    ecrirePdf(doc, client, 110, 54, { taille: 11, gras: true });
    if (nomClient) ecrirePdf(doc, p.email || '', 110, 55 + client.length * 5, { taille: 9 });

    doc.autoTable({
      startY: 80,
      head: [['Désignation', 'Montant']],
      body: [['Abonnement PULSAR-ECO-GROUP-AI — ' + (plan.pack === 'etudiant' ? 'Pack Étudiant' : 'Pack Professionnel') + ' — ' + (plan.libelle || p.plan_id), montant]],
      foot: [['Total payé', montant]],
      theme: 'plain',
      styles: { font: 'Inter', fontSize: 9.5, cellPadding: 3.5, textColor: [26, 38, 52] },
      headStyles: { fillColor: C.fonce, textColor: 255, fontStyle: 'bold' },
      footStyles: { fillColor: [232, 245, 233], textColor: C.fonce, fontStyle: 'bold', fontSize: 11 },
      columnStyles: { 1: { halign: 'right', cellWidth: 45 } },
      didParseCell: function (d) { if (d.column.index === 1) d.cell.styles.halign = 'right'; },
      margin: { left: 15, right: 15 }
    });
    doc.autoTable({
      startY: doc.lastAutoTable.finalY + 10,
      body: [
        ['Date du paiement', date.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })],
        ['Moyen de paiement', 'FedaPay'],
        ['Transaction FedaPay', String(p.fedapay_id)]
      ],
      theme: 'plain',
      styles: { font: 'Inter', fontSize: 9, cellPadding: 1.8, textColor: [26, 38, 52] },
      columnStyles: { 0: { cellWidth: 55, textColor: C.gris }, 1: { fontStyle: 'bold' } },
      margin: { left: 15, right: 15 }
    });
    var y = doc.lastAutoTable.finalY + 12;
    if (p.mode === 'reel') ecrirePdf(doc, 'Merci pour votre confiance.', 15, y, { taille: 9.5 });
    else {
      // Paiement d'essai : le document ne doit pas pouvoir passer pour un vrai reçu
      doc.setFillColor(255, 235, 238); doc.roundedRect(15, y - 6, 180, 12, 1.5, 1.5, 'F');
      ecrirePdf(doc, 'PAIEMENT DE TEST : aucun argent reçu. Ce document n\'a aucune valeur.', 105, y + 1.5, { taille: 10, gras: true, couleur: C.rouge, align: 'center' });
    }
    piedsPdf(doc, 'PULSAR-ECO-GROUP-AI · ' + PDF_CONTACT);
    doc.save('Recu_' + numero + '.pdf');
  });
}
