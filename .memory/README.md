# .memory — strumenti di lavoro

- `smoke.js` — prova la simulazione senza browser. Stampa la mappa in ASCII (P partenze, V condotti, C casse),
  fa giocare dei bot e fallisce se trova coordinate non finite, entità nei muri o condotti isolati.
  Uso: `node .memory/smoke.js [secondi] [giocatori] [god|super]` (predefinito 90 secondi, 2 giocatori).
  `god` rende i bot immortali, `super` anche con lo sparachiodi al massimo: serve a misurare le ondate avanzate.
- `shot.sh` — fotografa il gioco con Chrome headless.
  Uso: `.memory/shot.sh [bot] [secondi] [file.png]` (predefinito 2 bot, 40 secondi, `.memory/shot.png`)
  oppure `.memory/shot.sh '?intro=2&t=8' file.png` con qualunque combinazione dei parametri di debug.
- `gen_image.py` — genera un'immagine con il modello Gemini su Vertex (progetto e modello in testa al file,
  modificabili con variabili d'ambiente). Uso: `.memory/gen_image.py "prompt" .memory/gen/nome.jpg [--ref altra.jpg]`.
  Ogni chiamata costa. I prompt che hanno funzionato: vista esattamente dall'alto, rivolto a DESTRA, pixel art
  16 bit, sfondo magenta piatto #FF00FF, niente ombra né testo. Per un secondo fotogramma si passa il primo con `--ref`.
- `make_sprites.py` — trasforma gli originali in `.memory/gen/` negli sprite del gioco in `assets/sprites/`
  (scontorna il magenta, ritaglia, rimpicciolisce, ricolora il personaggio nei quattro colori). Per aggiungere
  uno sprite: una riga in fondo al file.
- `gen/` — immagini originali generate (1024×1024, sfondo magenta).

Parametri di debug della pagina (elenco completo in testa a `js/main.js`): `?bot=2` giocatori automatici,
`&ff=40` simula 40 secondi prima del primo fotogramma, `&demo=1` tre armi a tutti e terminale aperto,
`&demo=boss&t=9` giocatori davanti alla porta verde con la chiave e 9 secondi di millepiedi, `&at=54,20` sposta i
giocatori su quel tile, `?intro=N&t=S` schermata N dell'introduzione ferma al secondo S, `?level=2` parte dal livello 2, `?level=proto` il vecchio
livello al buio. Con i bot l'introduzione non parte.

`smoke.js [secondi] [giocatori] [god|super|-] [livello]` stampa le mappe di tutti i livelli (F banchetto, X computer),
controlla che chiave, condotti e terminali si raggiungano e che il boss NON si raggiunga senza chiave, e prova anche: acquisti al terminale (armi, gradi, limite di 4 slot), chiave
inglese, chiave verde → porta → boss → vittoria su ogni livello, banchetto che dorme e si sveglia, passaggio di livello. Nella mappa ASCII: K chiave, D porta, B millepiedi.

Aggiunte del 2026-12-12 sera: `smoke.js` prova anche mantide (salto), granata (solo alieni nel raggio), attributi
del DNA (forza, velocità, costituzione, resistenza, riflessi), porte e chiavi in ordine su ogni livello (K chiavi)
e la sigillatura dei condotti del livello 3. Altri parametri di debug: `?dna=37&meta=3` banca del DNA con 37 punti
finti (non salva), `?god=1` god mode (in gioco: tasto G), `?level=3`, `&demo=2&t=10` armi di prova senza terminale
aperto e 10 secondi di gioco da immortali. `make_sprites.py` ora produce anche `mantis_0..2.png` (passo, passo, attacco).

Livello 4 (reattore a spirale) e polipo: `make_sprites.py` produce anche `polpo_0..2.png`; gli originali del polipo
hanno lo sfondo VERDE puro (#00FF00), non magenta, perché la creatura è viola: `frames(..., green=True)`.
`smoke.js` prova anche lo sputo del polipo e, su ogni livello, l'assedio finale (`sealText` = spurgo senza chiusura
dei condotti). `?level=4` parte dal reattore.

Livelli 5 e 6 e finale: `smoke.js` prova anche l'agglomerato di occhi (fermo, sforna polipi), l'ameba madre
(almeno 100 amebe in 25 s; morta lei muoiono tutte), il timer dell'autodistruzione e il boss a tempo (`bossStart`).
`make_sprites.py` produce anche `ameba_0..1.png` (magenta) ed `eyes_0..1.png` (sfondo verde).
Parametri: `?level=5`, `?level=6`, `?intro=5` e `?intro=6` sono le due schermate del finale.
Porta gialla del livello 5 (`bossDrop`): la chiave cade dal boss; `smoke.js` la prova dopo averlo ucciso.
Prese d'aria nelle pareti (`grates` nel livello, tile `T_GRATE`): `smoke.js` controlla che ogni cunicolo colleghi due
pavimenti, che una larva ci passi, che il giocatore no e che non ci si veda attraverso. `computeFlow(map, src, true)`
calcola la raggiungibilità per i soli giocatori (senza prese d'aria).

Pubblicazione: `.memory/publish.sh dist` prepara in `dist/` (non versionata) la copia (index.html, js, assets) con `?v=` sugli script.
`gen_image.py` legge il progetto Google Cloud da `GEN_PROJECT` o da `.memory/.gen_project` (non versionato).
