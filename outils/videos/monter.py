"""Voix, montage et sous-titres : python3 monter.py <dossier de travail> <dossier videos> [nom…]
Lit <travail>/<nom>.json : [{image, fr, en, pause}] ; écrit <nom>.mp4, .jpg, .fr.vtt et .en.vtt.
Voix : piper-tts, fr_FR-siwis-medium (données SIWIS, Université d'Édimbourg, CC BY 4.0), dossier donné par PIPER_VOIX."""
import json, os, re, subprocess, sys, wave
from PIL import Image
from piper_tts import PiperVoice, SynthesisConfig

travail, sortie, noms = sys.argv[1], sys.argv[2], sys.argv[3:]
voix = PiperVoice.load(os.environ['PIPER_VOIX'])
config = SynthesisConfig(length_scale=1.08)
IPS, FONDU = 25, 8


def temps(s):
    return '%02d:%02d:%06.3f' % (s // 3600, s % 3600 // 60, s % 60)


def reperes(texte, debut, duree):
    """Une phrase longue est coupée en sous-titres de 90 caractères au plus."""
    morceaux = []
    for phrase in re.split(r'(?<=[.?!]) ', texte):
        ligne = ''
        for mot in phrase.split(' '):
            if len(ligne) + len(mot) > 88:
                morceaux.append(ligne.strip()); ligne = ''
            ligne += mot + ' '
        morceaux.append(ligne.strip())
    total, t, l = sum(map(len, morceaux)), debut, []
    for m in morceaux:
        fin = t + duree * len(m) / total
        l.append('%s --> %s\n%s\n' % (temps(t), temps(fin), m)); t = fin
    return l


for nom in noms:
    etapes = json.load(open(f'{travail}/{nom}.json'))
    base = f'{travail}/{nom}'
    liste, fr, en, t, avant = [], ['WEBVTT\n'], ['WEBVTT\n'], 0.0, None
    son = wave.open(base + '.wav', 'wb')
    for i, e in enumerate(etapes):
        with wave.open(base + '.tmp.wav', 'wb') as w:
            voix.synthesize_wav(e['fr'].replace('PULSAR-ECO-GROUP-AI', 'Pulsar éco groupe, a i'), w, syn_config=config)
        with wave.open(base + '.tmp.wav') as w:
            p, donnees = w.getparams(), w.readframes(w.getnframes())
        if i == 0:
            son.setparams(p)
        parle = len(donnees) / 2 / p.framerate
        images = round((0.35 + parle + 0.45 + e.get('pause', 0)) * IPS)
        octets = int(images / IPS * p.framerate) * 2
        blanc = b'\0' * (int(0.35 * p.framerate) * 2)
        son.writeframes((blanc + donnees).ljust(octets, b'\0')[:octets])
        fr += reperes(e['fr'], t + 0.35, parle); en += reperes(e['en'], t + 0.35, parle)
        image = Image.open(e['image']).convert('RGB')
        fondu = 0
        if avant is not None and e['image'] != nom_avant:
            fondu = FONDU
            for k in range(1, FONDU):
                f = f'{base}-f{i}-{k}.png'
                Image.blend(avant, image, k / FONDU).save(f, compress_level=1)   # même format que les images : ffmpeg ne mélange pas PNG et JPEG
                liste.append((f, 1 / IPS))
            fondu -= 1
        liste.append((e['image'], (images - fondu) / IPS))
        avant, nom_avant, t = image, e['image'], t + images / IPS
    son.close()
    with open(base + '.txt', 'w') as f:
        for img, d in liste:
            f.write(f"file '{os.path.abspath(img)}'\nduration {d:.4f}\n")
        f.write(f"file '{os.path.abspath(liste[-1][0])}'\n")
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', base + '.txt', '-i', base + '.wav',
                    '-vf', f'fps={IPS},format=yuv420p', '-c:v', 'libx264', '-preset', 'fast', '-tune', 'stillimage', '-crf', '25', '-g', '125',
                    '-c:a', 'aac', '-b:a', '80k', '-ar', '44100', '-af', 'loudnorm=I=-17:TP=-1.5', '-t', f'{t:.2f}', '-movflags', '+faststart', f'{sortie}/{nom}.mp4'], check=True)
    Image.open(etapes[0]['image']).convert('RGB').resize((960, 540), Image.LANCZOS).save(f'{sortie}/{nom}.jpg', quality=82)
    open(f'{sortie}/{nom}.fr.vtt', 'w').write('\n'.join(fr)); open(f'{sortie}/{nom}.en.vtt', 'w').write('\n'.join(en))
    print(nom, round(t), 's', os.path.getsize(f'{sortie}/{nom}.mp4') // 1024, 'Ko')
