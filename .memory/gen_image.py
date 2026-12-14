#!/usr/bin/env python3
"""Genera un'immagine con un modello Gemini su Vertex AI e la salva su disco.

Uso: .memory/gen_image.py "prompt" uscita.png [--ref immagine.png ...]

Progetto, modello e regione si cambiano con le variabili d'ambiente GEN_PROJECT, GEN_MODEL, GEN_LOCATION.
Il token viene da `gcloud auth print-access-token` (serve `gcloud auth login` già fatto).
Ogni chiamata costa: non lanciarlo in ciclo senza motivo.
"""
import base64, json, os, subprocess, sys, urllib.request, urllib.error

# Il progetto Google Cloud non sta nel repository: variabile GEN_PROJECT oppure file .memory/.gen_project (ignorato da git).
_pf = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.gen_project')
PROJECT = os.environ.get('GEN_PROJECT') or (open(_pf).read().strip() if os.path.exists(_pf) else '')
if not PROJECT: sys.exit('Manca il progetto: imposta GEN_PROJECT o crea .memory/.gen_project')
MODEL = os.environ.get('GEN_MODEL', 'gemini-nano-banana-3')
LOCATION = os.environ.get('GEN_LOCATION', 'global')


def main():
    args = sys.argv[1:]
    refs = []
    while '--ref' in args:
        i = args.index('--ref')
        refs.append(args[i + 1])
        del args[i:i + 2]
    if len(args) != 2:
        sys.exit(__doc__)
    prompt, out = args
    token = subprocess.check_output(['gcloud', 'auth', 'print-access-token'], text=True).strip()
    host = 'aiplatform.googleapis.com' if LOCATION == 'global' else f'{LOCATION}-aiplatform.googleapis.com'
    url = (f'https://{host}/v1/projects/{PROJECT}/locations/{LOCATION}'
           f'/publishers/google/models/{MODEL}:generateContent')
    parts = []
    for r in refs:
        with open(r, 'rb') as f:
            parts.append({'inlineData': {'mimeType': 'image/png' if r.lower().endswith('.png') else 'image/jpeg', 'data': base64.b64encode(f.read()).decode()}})
    parts.append({'text': prompt})
    body = {'contents': [{'role': 'user', 'parts': parts}],
            'generationConfig': {'responseModalities': ['TEXT', 'IMAGE']}}
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method='POST', headers={
        'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=180) as resp:
            data = json.load(resp)
    except urllib.error.HTTPError as e:
        sys.exit(f'HTTP {e.code}: {e.read().decode()[:1500]}')
    n = 0
    for cand in data.get('candidates', []):
        for part in cand.get('content', {}).get('parts', []):
            if 'inlineData' in part:
                path = out if n == 0 else f'{os.path.splitext(out)[0]}_{n}{os.path.splitext(out)[1]}'
                with open(path, 'wb') as f:
                    f.write(base64.b64decode(part['inlineData']['data']))
                print('salvata', path, part['inlineData'].get('mimeType'))
                n += 1
            elif 'text' in part:
                print('testo:', part['text'][:300])
    if not n:
        sys.exit('nessuna immagine nella risposta: ' + json.dumps(data)[:1500])
    print('uso:', json.dumps(data.get('usageMetadata', {})))


if __name__ == '__main__':
    main()
