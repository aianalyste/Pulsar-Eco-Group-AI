// ================================================================
//  PULSAR ECO GROUP — LECTURE DE FICHE TECHNIQUE PAR PHOTO
//  Bouton « Prendre photo » -> lecture IA côté serveur (fonction
//  Supabase « lire-fiche ») -> remplissage automatique des champs.
//  La clé de l'IA reste sur le serveur, jamais dans le navigateur.
// ================================================================

function lireFicheParPhoto(fichierInput, categorie, callbackRemplissage, callbackErreur) {
  var fichier = fichierInput.files[0];
  if (!fichier) return;
  if (fichier.size > 6 * 1024 * 1024) { callbackErreur('Photo trop lourde (6 Mo maximum).'); return; }

  if (!backendEstConfigure()) {
    callbackErreur('La lecture automatique par photo nécessite Supabase (voir CONFIGURATION.md). Remplissez les champs manuellement en attendant.');
    return;
  }

  var reader = new FileReader();
  reader.onload = function (e) {
    var base64 = e.target.result.split(',')[1];
    var type = (fichier.type === 'image/png') ? 'image/png' : 'image/jpeg';
    jetonSession().then(function (jeton) {
      if (!jeton) throw new Error('Connectez-vous d\'abord');
      return fetch(SUPABASE_URL + '/functions/v1/lire-fiche', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + jeton, 'apikey': SUPABASE_ANON_KEY },
        body: JSON.stringify({ imageBase64: base64, mediaType: type, categorie: categorie })
      });
    })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.erreur || ('HTTP ' + r.status)); return j; }); })
      .then(function (j) { callbackRemplissage(j.donnees || {}); })
      .catch(function (err) { callbackErreur('Lecture impossible : ' + err.message + '. Remplissez les champs manuellement.'); });
  };
  reader.readAsDataURL(fichier);
}
