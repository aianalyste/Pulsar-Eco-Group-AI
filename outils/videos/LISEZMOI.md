# Refaire les vidéos

À faire quand une formule, une irradiation ou un écran de Pulsar change.

1. Textes et images des 5 cours : `scenes-cours.js`. Écrans de la plateforme : `images-plateforme.js` (ils sont filmés sur le site lui-même).
2. `pip install piper-tts pillow`, puis téléchargez la voix `fr_FR-siwis-medium` (SIWIS, Université d'Édimbourg, CC BY 4.0). Il faut aussi `ffmpeg` et `pdftoppm`.
3. Depuis ce dossier, après `npm install` dans `tests` :

```bash
mkdir -p /tmp/videos
node images-cours.js /tmp/videos && node images-plateforme.js /tmp/videos
PIPER_VOIX=/chemin/fr_FR-siwis-medium.onnx python3 monter.py /tmp/videos ../../videos plateforme cours-1-energie cours-2-panneaux cours-3-onduleur cours-4-batteries cours-5-cables
```

`npm test` vérifie que les nombres des cours sont toujours ceux du moteur de calcul.
