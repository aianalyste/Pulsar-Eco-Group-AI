// ================================================================
//  PULSAR ECO GROUP — ASSISTANT IA INTÉGRÉ (panneau de discussion)
//  Connecté au projet ouvert : le serveur relit le projet enregistré
//  (avec les droits de l'utilisateur) et cherche dans la base
//  documentaire (RAG). Chaque réponse affiche ses sources.
//  L'assistant ne modifie jamais le projet.
// ================================================================

var ASSISTANT = { historique: [], ouvert: false, enCours: false };

function creerAssistant() {
  if (document.getElementById('assistant-bouton')) return;
  var b = document.createElement('button');
  b.id = 'assistant-bouton'; b.type = 'button'; b.className = 'assistant-bouton';
  b.setAttribute('aria-label', 'Ouvrir l\'assistant IA');
  b.innerHTML = '🤖 Assistant IA';
  b.onclick = basculerAssistant;
  document.body.appendChild(b);

  var p = document.createElement('section');
  p.id = 'assistant-panneau'; p.className = 'assistant-panneau'; p.setAttribute('aria-label', 'Assistant IA'); p.hidden = true;
  p.innerHTML =
    '<header><strong>🤖 Assistant IA Pulsar</strong><span id="assistant-contexte" class="assistant-contexte"></span>' +
    '<button type="button" class="assistant-fermer" aria-label="Fermer" onclick="basculerAssistant()">✕</button></header>' +
    '<div id="assistant-messages" class="assistant-messages" aria-live="polite"></div>' +
    '<div class="assistant-suggestions">' +
      '<button type="button" onclick="poserQuestion(\'Explique-moi le résultat de mon projet.\')">Expliquer mon résultat</button>' +
      '<button type="button" onclick="poserQuestion(\'Mon onduleur est-il bien adapté ? Vérifie Voc max, MPPT et puissance.\')">Vérifier mon onduleur</button>' +
      '<button type="button" onclick="poserQuestion(\'Quels appareils pourrais-je déplacer vers les heures de soleil pour réduire les batteries ?\')">Économiser</button>' +
    '</div>' +
    '<form id="assistant-formulaire" class="assistant-formulaire" onsubmit="event.preventDefault(); poserQuestion();">' +
      '<textarea id="assistant-question" rows="2" maxlength="2000" placeholder="Posez votre question (dimensionnement, équipements, fiches techniques…)"></textarea>' +
      '<button type="submit" class="valider-btn">Envoyer</button>' +
    '</form>' +
    '<p class="assistant-avertissement">Réponses fondées sur votre projet et les documents indexés ; à faire valider par un professionnel.</p>';
  document.body.appendChild(p);
  document.getElementById('assistant-question').addEventListener('keydown', function (e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); poserQuestion(); }
  });
}

function basculerAssistant() {
  var p = document.getElementById('assistant-panneau');
  ASSISTANT.ouvert = p.hidden;
  p.hidden = !p.hidden;
  if (ASSISTANT.ouvert) {
    majContexteAssistant();
    if (!document.getElementById('assistant-messages').children.length) {
      ajouterMessage('assistant', 'Bonjour ! Je réponds à partir de votre projet ' + (ETAT.projetId ? '(' + (ETAT.projetReference || ETAT.projetNom) + ')' : '(ouvrez un projet pour que je puisse l\'analyser)') + ' et de la documentation technique indexée, en citant mes sources.', null);
    }
    document.getElementById('assistant-question').focus();
  }
}

function majContexteAssistant() {
  var c = document.getElementById('assistant-contexte');
  if (c) c.textContent = ETAT.projetId ? 'Projet : ' + (ETAT.projetReference || '') + ' ' + (ETAT.projetNom || '') : 'Aucun projet ouvert';
}

function formaterReponse(texte) {
  return esc(texte)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\[(\d{1,2})\]/g, '<sup class="assistant-ref">[$1]</sup>')
    .replace(/\n/g, '<br>');
}

function ajouterMessage(role, texte, sources) {
  var zone = document.getElementById('assistant-messages');
  var d = document.createElement('div');
  d.className = 'assistant-msg assistant-' + role;
  var html = role === 'utilisateur' ? esc(texte).replace(/\n/g, '<br>') : formaterReponse(texte);
  if (sources && sources.length) {
    html += '<div class="assistant-sources"><strong>Sources :</strong><ol>' + sources.map(function (s) {
      var lien = s.source && /^https?:\/\//.test(s.source) ? ' — <a href="' + esc(s.source) + '" target="_blank" rel="noopener">lien</a>' : (s.source ? ' — ' + esc(s.source) : '');
      return '<li value="' + esc(s.n) + '">' + esc(s.titre) + (s.page ? ', p. ' + esc(s.page) : '') + (s.section ? ', « ' + esc(s.section) + ' »' : '') + lien + '</li>';
    }).join('') + '</ol></div>';
  } else if (role === 'assistant' && sources) {
    html += '<div class="assistant-sources w-hint">Aucun document de la base n\'a été utilisé pour cette réponse.</div>';
  }
  d.innerHTML = html;
  zone.appendChild(d);
  zone.scrollTop = zone.scrollHeight;
  return d;
}

function poserQuestion(texteImpose) {
  if (ASSISTANT.enCours) return;
  var champ = document.getElementById('assistant-question');
  var question = (texteImpose || champ.value || '').trim();
  if (!question) return;
  champ.value = '';
  ajouterMessage('utilisateur', question);
  if (!backendEstConfigure()) {
    ajouterMessage('assistant', 'L\'assistant IA a besoin du serveur Supabase et d\'une clé d\'IA configurés (voir CONFIGURATION.md). Le dimensionnement reste utilisable sans lui.', null);
    return;
  }
  ASSISTANT.enCours = true;
  var attente = ajouterMessage('assistant', '⏳ Recherche dans votre projet et la documentation…', null);
  // Le serveur lit le projet ENREGISTRÉ : on enregistre d'abord les dernières saisies
  (ETAT.projetId ? sauvegardeAuto('assistant') : Promise.resolve())
    .then(function () { return jetonSession(); })
    .then(function (jeton) {
      if (!jeton) throw new Error('Session expirée : reconnectez-vous.');
      return fetch(SUPABASE_URL + '/functions/v1/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + jeton, 'apikey': SUPABASE_ANON_KEY },
        body: JSON.stringify({ question: question, projetId: ETAT.projetId || null, historique: ASSISTANT.historique.slice(-6) })
      });
    })
    .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.erreur || ('Erreur ' + r.status)); return j; }); })
    .then(function (j) {
      attente.remove();
      ajouterMessage('assistant', j.reponse || '(réponse vide)', j.sources || []);
      ASSISTANT.historique.push({ role: 'user', texte: question }, { role: 'assistant', texte: j.reponse || '' });
    })
    .catch(function (e) {
      attente.remove();
      ajouterMessage('assistant', '⚠️ ' + e.message, null);
    })
    .finally(function () { ASSISTANT.enCours = false; });
}

document.addEventListener('DOMContentLoaded', creerAssistant);
if (document.readyState !== 'loading') creerAssistant();
