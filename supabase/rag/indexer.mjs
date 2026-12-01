#!/usr/bin/env node
// ================================================================
//  PULSAR ECO GROUP — INDEXATION DE LA BASE DOCUMENTAIRE (RAG)
//  Lit supabase/rag/documents/ (.md, .txt, .pdf, .docx) + le catalogue
//  du site, découpe en passages (avec page / section), calcule les
//  vecteurs Gemini (si GEMINI_API_KEY est fourni) et enregistre dans Supabase.
//
//  Utilisation (sur votre ordinateur, jamais dans le site) :
//    cd supabase/rag && npm install
//    SUPABASE_URL=https://xxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=... GEMINI_API_KEY=... node indexer.mjs
//    node indexer.mjs --essai          (affiche le découpage sans rien envoyer)
//  ⚠️ La clé service_role est SECRÈTE : ne la mettez jamais dans un fichier du dépôt.
//  Ajoutez vos guides, normes et catalogues fabricants (PDF) dans documents/
//  puis relancez : les documents déjà indexés (même contenu) sont ignorés.
// ================================================================
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const RACINE = path.resolve(ICI, '..', '..');
const DOSSIER = path.join(ICI, 'documents');
const ESSAI = process.argv.includes('--essai');
const TAILLE = 1100, CHEVAUCHEMENT = 150;

// ---------------------------------------------------------------- Lecture
function enTete(texte) {
  const m = texte.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { meta: {}, corps: texte };
  const meta = {};
  m[1].split('\n').forEach((l) => { const i = l.indexOf(':'); if (i > 0) meta[l.slice(0, i).trim()] = l.slice(i + 1).trim(); });
  return { meta, corps: texte.slice(m[0].length) };
}

// Découpe en sections (titres #) et pages (<!-- page N -->), puis en passages de ~1 100 caractères
export function decouper(corps) {
  const passages = [];
  let page = null, section = null, tampon = '';
  const vider = () => {
    const t = tampon.replace(/\n{3,}/g, '\n\n').trim();
    tampon = '';
    if (!t) return;
    for (let i = 0; i < t.length; i += TAILLE - CHEVAUCHEMENT) {
      passages.push({ page, section, contenu: t.slice(i, i + TAILLE) });
      if (i + TAILLE >= t.length) break;
    }
  };
  corps.split('\n').forEach((ligne) => {
    const p = ligne.match(/<!--\s*page\s+(\d+)\s*-->/i);
    if (p) { vider(); page = parseInt(p[1], 10); return; }
    const h = ligne.match(/^#{1,4}\s+(.+)/);
    if (h) { vider(); section = h[1].trim(); }
    tampon += ligne + '\n';
  });
  vider();
  return passages.map((p, i) => ({ ...p, ordre: i }));
}

export async function lireDocument(fichier) {
  const ext = path.extname(fichier).toLowerCase();
  const nom = path.basename(fichier);
  if (ext === '.md' || ext === '.txt') {
    const { meta, corps } = enTete(fs.readFileSync(fichier, 'utf8'));
    return { meta: { titre: nom, source: nom, ...meta }, corps };
  }
  if (ext === '.pdf') {
    const pdf = (await import('pdf-parse')).default;
    const pages = [];
    await pdf(fs.readFileSync(fichier), { pagerender: (p) => p.getTextContent().then((t) => { pages.push(t.items.map((x) => x.str).join(' ')); return ''; }) });
    return { meta: { titre: nom.replace(/\.pdf$/i, ''), source: nom, categorie: 'document' }, corps: pages.map((t, i) => `<!-- page ${i + 1} -->\n${t}`).join('\n') };
  }
  if (ext === '.docx') {
    const mammoth = (await import('mammoth')).default;
    const r = await mammoth.extractRawText({ path: fichier });
    return { meta: { titre: nom.replace(/\.docx$/i, ''), source: nom, categorie: 'document' }, corps: r.value };
  }
  return null;
}

// Document généré à partir du catalogue du site (sources incluses)
export function documentCatalogue() {
  const ctx = {}; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(RACINE, 'catalogues.js'), 'utf8'), ctx);
  const ligne = (o) => Object.entries(o).filter(([k, v]) => v !== undefined && v !== null && k !== 'id').map(([k, v]) => `${k} : ${v}`).join(' ; ');
  let t = '# Onduleurs avec batterie (hors réseau / hybrides)\n';
  ctx.ONDULEURS_CATALOGUE.forEach((o) => { t += `\n## ${o.fabricant} ${o.modele}\n${ligne(o)}\n`; });
  t += '\n# Onduleurs réseau (on-grid) sans batterie\n';
  (ctx.ONDULEURS_RESEAU_CATALOGUE || []).forEach((o) => { t += `\n## ${o.fabricant} ${o.modele}\n${ligne(o)}\n`; });
  t += '\n# Panneaux solaires\n';
  ctx.PANNEAUX_CATALOGUE.forEach((p) => { t += `\n## ${p.fabricant} ${p.modele}\n${ligne(p)}\n`; });
  t += '\n# Batteries\n';
  ctx.BATTERIES_CATALOGUE.forEach((b) => { t += `\n## ${b.fabricant} ${b.modele}\n${ligne(b)}\n`; });
  return { meta: { titre: 'Catalogue des équipements Pulsar (catalogues.js)', source: 'catalogues.js — plateforme Pulsar', categorie: 'catalogue' }, corps: t };
}

// ---------------------------------------------------------------- Embeddings (Google Gemini)
// Même clé que l'assistant : GEMINI_API_KEY. Modèle gemini-embedding-001,
// 1024 dimensions (= colonne vector(1024) de la base), vecteurs normalisés.
async function embeddings(textes) {
  const cle = process.env.GEMINI_API_KEY;
  if (!cle) return textes.map(() => null);
  const res = [];
  for (const texte of textes) {
    let essai = 0;
    for (;;) {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent', {
        method: 'POST', headers: { 'x-goog-api-key': cle, 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: { parts: [{ text: texte.slice(0, 8000) }] }, taskType: 'RETRIEVAL_DOCUMENT', outputDimensionality: 1024 }),
      });
      if (r.status === 429 && essai++ < 5) { await new Promise((ok) => setTimeout(ok, 15000)); continue; }   // quota gratuit : on patiente
      if (!r.ok) throw new Error('Gemini : ' + r.status + ' ' + (await r.text()));
      const j = await r.json();
      const v = (j.embedding && j.embedding.values) || (j.embeddings && j.embeddings[0].values);
      const n = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
      res.push(v.map((x) => x / n));
      break;
    }
  }
  return res;
}

// ---------------------------------------------------------------- Principal
async function principal() {
  const fichiers = fs.existsSync(DOSSIER) ? fs.readdirSync(DOSSIER).filter((f) => /\.(md|txt|pdf|docx)$/i.test(f)).map((f) => path.join(DOSSIER, f)) : [];
  const docs = [];
  for (const f of fichiers) { const d = await lireDocument(f); if (d) docs.push(d); }
  docs.push(documentCatalogue());

  let sb = null;
  if (!ESSAI) {
    if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) throw new Error('SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requis (ou --essai).');
    const { createClient } = await import('@supabase/supabase-js');
    sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  }
  let total = 0;
  for (const d of docs) {
    const passages = decouper(d.corps);
    const empreinte = crypto.createHash('sha256').update(d.meta.titre + '\n' + d.corps).digest('hex');
    total += passages.length;
    console.log(`${ESSAI ? '[essai] ' : ''}${d.meta.titre} — ${passages.length} passage(s)`);
    if (ESSAI) continue;
    const { data: existe } = await sb.from('rag_documents').select('id').eq('empreinte', empreinte).maybeSingle();
    if (existe) { console.log('   déjà indexé, ignoré'); continue; }
    // Remplace l'ancienne version d'un document de même titre
    await sb.from('rag_documents').delete().eq('titre', d.meta.titre).is('uid', null);
    const { data: doc, error } = await sb.from('rag_documents').insert({
      titre: d.meta.titre, source: d.meta.source || null, fabricant: d.meta.fabricant || null, categorie: d.meta.categorie || null, empreinte,
    }).select('id').single();
    if (error) throw error;
    const vecteurs = await embeddings(passages.map((p) => d.meta.titre + '\n' + (p.section ? p.section + '\n' : '') + p.contenu));
    const lignes = passages.map((p, i) => ({ document_id: doc.id, ordre: p.ordre, page: p.page, section: p.section, titre_doc: d.meta.titre, contenu: p.contenu, embedding: vecteurs[i] }));
    for (let i = 0; i < lignes.length; i += 200) {
      const { error: e2 } = await sb.from('rag_passages').insert(lignes.slice(i, i + 200));
      if (e2) throw e2;
    }
  }
  console.log(`Terminé : ${docs.length} document(s), ${total} passage(s)${process.env.GEMINI_API_KEY ? ' avec vecteurs Gemini' : ' (sans embeddings : recherche plein texte uniquement)'}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  principal().catch((e) => { console.error('Erreur :', e.message || e); process.exit(1); });
}
