// ================================================================
//  PULSAR ECO GROUP — LECTURE DE FICHE TECHNIQUE PAR PHOTO
//  Bouton « Prendre photo » -> lecture IA côté serveur (fonction
//  Supabase « lire-fiche ») -> remplissage automatique des champs.
//  IA : Google Gemini (vision). La clé GEMINI_API_KEY reste dans les
//  secrets Supabase, jamais dans le navigateur.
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
    var type = (fichier.type === 'image/png' || fichier.type === 'image/webp') ? fichier.type : 'image/jpeg';
    // appelFonction (assistant-ia.js) : session, en-têtes et messages d'erreur clairs
    appelFonction('lire-fiche', { imageBase64: base64, mediaType: type, categorie: categorie })
      .then(function (j) { callbackRemplissage(j.donnees || {}); })
      .catch(function (err) { callbackErreur('Lecture impossible : ' + err.message + '. Remplissez les champs manuellement.'); });
  };
  reader.readAsDataURL(fichier);
}
