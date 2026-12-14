'use strict';
// Mappa a tile, collisioni, campo di flusso per gli alieni. Nessun accesso al DOM.

const T_VOID = 0, T_FLOOR = 1, T_WALL = 2, T_DOOR = 3;   // la porta chiusa blocca come un muro
const T_GRATE = 4;   // presa d'aria nella parete: per giocatori, colpi e vista è un muro, gli alieni piccoli ci strisciano dentro

// Livelli definiti a rettangoli [x, y, larghezza, altezza] in tile. Verranno sostituiti dalle mappe di Tiled.
//   lit       luci accese (niente buio)
//   kinds     tipi di alieno ammessi (se manca: tutti)
//   director  ritocchi alle ondate rispetto a CFG.director
//   keys      [[x, y, colore]];  doors [[x, y, w, h, colore]] nell'ordine in cui vanno aperte
//   boss      [x, y] dove esce il boss, quando si apre la porta bossDoor
//   infect    quota di pareti coperte di materiale alieno (0..1)
//   seal      secondi di assedio dopo aver raggiunto final: i condotti si chiudono uno alla volta
//             (con sealText { start, bar, goal } cambia nome e i condotti restano aperti)
//   grates    [x, y, w, h] prese d'aria nelle pareti interne: cunicoli larghi un tile dove passano solo gli alieni
//   reactor   [x, y, w, h] blocco solido disegnato come nocciolo del reattore
//   timer     secondi a disposizione: a zero la nave esplode;  alarm  sirene e luci rosse
//   pod       [x, y] portello della capsula (disegno);  hull  interno della capsula: pareti chiare e oblò
//   noWaves   niente ondate dai condotti;  startWave  forza degli alieni;  bossStart  secondi dopo cui esce il boss
//   asteroid  [x, y, w, h] blocco solido disegnato come roccia

//   feast     [x, y, quanti, tipo, 'corpse'|'nest'] alieni fermi a mangiare finché non vi avvicinate
//   bossKind  'chain' (millepiedi) o 'giant' (larva gigante)
//   computer  [x, y, w, h] blocco solido disegnato come computer;  final [x, y] punto da raggiungere dopo il boss
//   win       titolo e testo della schermata di fine livello

// Livello 1: luci accese, solo formiche. Lungo e dritto: si parte al centro, la chiave è tutta a sinistra
// (accanto a quel che resta del tecnico), la porta verde tutta a destra.
const LEVEL_1 = {
  name: 'Livello 1 - Ponte C, scafo esterno',
  goal: "Verifica il danno dell'asteroide",
  lit: true,
  kinds: ['crawler'],
  director: { firstWave: 6, waveEvery: 30, burst: [4, 2, 0.15], trickle: { start: 2.4, decay: 0.93, min: 0.25 }, hpGrowth: 1.07 },
  w: 112, h: 33,
  floors: [
    [46, 10, 12, 10],  // A: spogliatoio tecnici, partenza (al centro)
    [36, 13, 10, 3],   // corridoio A-W1
    [22, 7, 14, 14],   // W1: deposito ovest
    [14, 13, 8, 3],    // corridoio W1-W2
    [2, 6, 12, 16],    // W2: fondo ovest, il tecnico e la chiave
    [28, 21, 3, 4],    // discesa da W1
    [24, 25, 11, 6],   // magazzino sud-ovest
    [58, 13, 10, 3],   // corridoio A-E1
    [68, 7, 14, 14],   // E1: deposito est
    [74, 21, 3, 4],    // discesa da E1
    [70, 25, 11, 6],   // magazzino sud-est
    [82, 13, 7, 3],    // corridoio E1-E2, chiuso dalla porta verde
    [89, 3, 20, 22],   // E2: scafo esterno, punto d'impatto
  ],
  blocks: [
    [26, 11, 2, 2], [30, 15, 2, 2], [72, 11, 2, 2], [76, 15, 2, 2],
    [7, 9, 2, 2], [7, 17, 2, 2],
    [94, 7, 2, 2], [94, 19, 2, 2],
    [105, 10, 4, 7],   // l'asteroide conficcato nello scafo
  ],
  asteroid: [105, 10, 4, 7],
  starts: [[50, 14], [52, 14], [50, 16], [52, 16]],
  vents: [[12, 7], [12, 20], [34, 8], [25, 29], [33, 29], [80, 8], [69, 19], [71, 29], [79, 29]],
  terminals: [[47, 11], [25, 26], [69, 8]],
  feast: [4, 14, 8, 'crawler', 'corpse'],
  keys: [[6, 14, 'green']],
  doors: [[88, 13, 1, 3, 'green']], bossDoor: 'green',
  boss: [100, 14], bossKind: 'chain', bossName: 'MILLEPIEDI', bossGoal: 'Abbatti il millepiedi',
  win: { title: 'DANNO VERIFICATO', text: "Lo scafo è squarciato. E l'asteroide non è solo roccia: dentro, qualcosa cresce." },
};

// Livello 2: formiche e larve. Chiave nel laboratorio a ovest (c'è un nido), sala di controllo a est.
const LEVEL_2 = {
  name: 'Livello 2 - Ponte B, sala di controllo',
  goal: "Raggiungi il computer principale",
  lit: true,
  kinds: ['crawler', 'larva'],
  director: { firstWave: 5, waveEvery: 28, burst: [5, 3, 0.3], trickle: { start: 2.0, decay: 0.91, min: 0.18 }, hpGrowth: 1.09 },
  w: 70, h: 48,
  floors: [
    [2, 38, 10, 8],    // S: montacarichi, partenza
    [12, 41, 10, 3],   // corridoio S-M
    [22, 36, 16, 11],  // M: mensa
    [29, 28, 3, 8],    // corridoio M-H
    [22, 16, 16, 12],  // H: snodo
    [10, 21, 12, 3],   // corridoio H-L
    [2, 16, 8, 12],    // L: laboratorio (nido e chiave)
    [29, 10, 3, 6],    // corridoio H-N
    [20, 2, 22, 8],    // N: alloggi ufficiali
    [38, 40, 14, 3],   // corridoio M-R
    [52, 34, 12, 12],  // R: dispensa (vicolo cieco)
    [38, 21, 10, 3],   // corridoio H-C, chiuso dalla porta verde
    [48, 12, 20, 20],  // C: sala di controllo
  ],
  blocks: [
    [26, 19, 2, 2], [32, 19, 2, 2], [26, 23, 2, 2], [32, 23, 2, 2],
    [25, 39, 3, 1], [25, 43, 3, 1], [32, 39, 3, 1], [32, 43, 3, 1],
    [24, 5, 2, 2], [36, 5, 2, 2],
    [53, 16, 2, 2], [53, 26, 2, 2],
    [66, 18, 2, 8],    // il computer principale
  ],
  computer: [66, 18, 2, 8],
  starts: [[5, 41], [7, 41], [5, 43], [7, 43]],
  vents: [[21, 3], [40, 3], [3, 17], [23, 45], [36, 45], [62, 44], [36, 17], [23, 26]],
  terminals: [[3, 39], [31, 3], [53, 35]],
  feast: [5, 24, 5, 'larva', 'nest'],
  keys: [[3, 25, 'green']],
  doors: [[47, 21, 1, 3, 'green']], bossDoor: 'green',
  boss: [60, 22], bossKind: 'giant', bossName: 'LARVA MADRE', bossGoal: 'Abbatti la larva madre',
  final: [64, 22],
  win: { title: 'CONTAGIO: 64% DELLA NAVE', text: "Il computer non lascia dubbi: l'organismo è nei condotti di ogni ponte. E si allarga." },
};

// Livello 3: il contagio si vede sulle pareti. Formiche, larve e mantidi. Avanti e indietro:
// chiave verde in fondo a est -> porta verde a ovest -> chiave rossa nell'ala nord -> porta rossa a est.
// Niente boss: ai controlli ambientali parte la sigillatura dei condotti e bisogna resistere.
const LEVEL_3 = {
  name: 'Livello 3 - Ponte A, controlli ambientali',
  goal: 'Raggiungi i controlli ambientali',
  lit: true, infect: 0.38,
  kinds: ['crawler', 'larva', 'mantis'],
  director: { firstWave: 5, waveEvery: 26, burst: [6, 3, 0.35], trickle: { start: 1.8, decay: 0.9, min: 0.15 }, hpGrowth: 1.1 },
  w: 104, h: 40,
  floors: [
    [2, 15, 10, 9],    // S: partenza
    [12, 18, 10, 3],   // corridoio S-R1
    [22, 13, 14, 14],  // R1: serre ovest
    [28, 8, 3, 5],     // salita all'ala nord, chiusa dalla porta verde
    [16, 2, 26, 6],    // N: ala nord (chiave rossa)
    [36, 18, 10, 3],   // corridoio R1-R2
    [46, 13, 14, 14],  // R2: serre centrali
    [52, 27, 3, 4],    // discesa da R2
    [46, 31, 14, 7],   // deposito (terminale)
    [60, 18, 10, 3],   // corridoio R2-R3
    [70, 13, 14, 14],  // R3: serre est
    [76, 27, 3, 4],    // discesa da R3
    [70, 31, 14, 7],   // filtri (chiave verde)
    [84, 18, 6, 3],    // corridoio R3-E, chiuso dalla porta rossa
    [90, 11, 12, 17],  // E: controlli ambientali
  ],
  blocks: [
    [26, 17, 2, 2], [30, 21, 2, 2], [50, 21, 2, 2], [54, 16, 2, 2], [74, 17, 2, 2], [78, 21, 2, 2],
    [74, 33, 2, 2], [24, 4, 2, 2], [34, 4, 2, 2],
    [100, 15, 2, 9],   // la consolle dei controlli ambientali
  ],
  computer: [100, 15, 2, 9],
  starts: [[5, 18], [7, 18], [5, 20], [7, 20]],
  vents: [[23, 25], [58, 14], [47, 25], [71, 14], [71, 36], [40, 3], [47, 36], [58, 36], [91, 12], [91, 26]],
  terminals: [[3, 16], [48, 32], [82, 14]],
  feast: [20, 4, 3, 'mantis', 'corpse'],
  keys: [[82, 35, 'green'], [17, 6, 'red']],
  doors: [[28, 12, 3, 1, 'green'], [85, 18, 1, 3, 'red']],
  final: [98, 19], seal: 40,
  win: { title: 'CONDOTTI SIGILLATI', text: 'Da lì non passano più. Ma quelli già dentro bastano e avanzano.' },
};

// Livello 4: il reattore. Solo larve e polipi. Una spirale di stanze in senso orario verso il centro:
// anello esterno -> porta verde -> anello di mezzo -> anello interno -> porta rossa -> sala del reattore.
// Chiave verde in fondo al ramo cieco a nord-ovest (si torna indietro); chiave rossa in fondo all'anello
// interno, mentre la porta rossa è all'inizio (si torna indietro di nuovo).
const LEVEL_4 = {
  name: 'Livello 4 - Reattore principale',
  goal: 'Raggiungi il nocciolo del reattore',
  lit: false, infect: 0.5,
  kinds: ['larva', 'polpo'],
  director: { firstWave: 5, waveEvery: 26, burst: [5, 3, 0.3], trickle: { start: 1.8, decay: 0.9, min: 0.16 }, hpGrowth: 1.1 },
  w: 78, h: 62,
  floors: [
    [2, 2, 74, 7],     // anello esterno: lato nord (partenza a est, chiave verde in fondo a ovest)
    [69, 9, 7, 51],    //   lato est
    [2, 53, 67, 7],    //   lato sud
    [2, 11, 7, 42],    //   lato ovest
    [9, 11, 58, 7],    // anello di mezzo: lato nord (porta verde all'ingresso)
    [60, 18, 7, 33],   //   lato est
    [11, 44, 49, 7],   //   lato sud
    [11, 20, 7, 24],   //   lato ovest
    [18, 20, 40, 7],   // anello interno: lato nord (porta rossa verso il reattore)
    [51, 27, 7, 15],   //   lato est (chiave rossa in fondo)
    [24, 27, 3, 2],    // passaggio della porta rossa
    [21, 29, 28, 13],  // sala del reattore
  ],
  blocks: [
    // tramezzi: ogni lato è diviso in stanze con un varco di tre tile
    [20, 2, 1, 2], [20, 7, 1, 2], [38, 2, 1, 2], [38, 7, 1, 2], [56, 2, 1, 2], [56, 7, 1, 2],
    [69, 24, 2, 1], [74, 24, 2, 1], [69, 42, 2, 1], [74, 42, 2, 1],
    [50, 53, 1, 2], [50, 58, 1, 2], [30, 53, 1, 2], [30, 58, 1, 2], [14, 53, 1, 2], [14, 58, 1, 2],
    [2, 38, 2, 1], [7, 38, 2, 1], [2, 24, 2, 1], [7, 24, 2, 1],
    [9, 11, 1, 2], [9, 16, 1, 2],                                   // stipiti della porta verde
    [28, 11, 1, 2], [28, 16, 1, 2], [46, 11, 1, 2], [46, 16, 1, 2],
    [60, 34, 2, 1], [65, 34, 2, 1],
    [42, 44, 1, 2], [42, 49, 1, 2], [26, 44, 1, 2], [26, 49, 1, 2],
    [11, 32, 2, 1], [16, 32, 2, 1],
    [38, 20, 1, 2], [38, 25, 1, 2],
    [25, 31, 2, 2], [43, 31, 2, 2], [25, 38, 2, 2], [43, 38, 2, 2],
    [32, 33, 6, 5],    // il nocciolo
  ],
  reactor: [32, 33, 6, 5],
  starts: [[71, 4], [73, 4], [71, 6], [73, 6]],
  vents: [[29, 3], [47, 7], [74, 16], [70, 33], [74, 50], [60, 58], [40, 54], [22, 58], [3, 45], [7, 30],
          [36, 12], [55, 16], [65, 26], [61, 42], [50, 49], [34, 45], [12, 37],
          [30, 21], [47, 25], [56, 35], [22, 30], [47, 40]],
  terminals: [[70, 3], [3, 57], [12, 12], [19, 21]],
  feast: [6, 5, 4, 'larva', 'nest'],
  keys: [[3, 5, 'green'], [54, 39, 'red']],
  doors: [[9, 13, 1, 3, 'green'], [24, 27, 3, 2, 'red']],
  grates: [
    [15, 9, 1, 2], [33, 9, 1, 2], [52, 9, 1, 2],        // anello esterno <-> di mezzo: nord
    [67, 14, 2, 1], [67, 30, 2, 1], [67, 46, 2, 1],     //   est
    [20, 51, 1, 2], [36, 51, 1, 2], [55, 51, 1, 2],     //   sud
    [9, 28, 2, 1], [9, 41, 2, 1],                       //   ovest
    [24, 18, 1, 2], [44, 18, 1, 2],                     // anello di mezzo <-> interno: nord
    [58, 24, 2, 1], [58, 38, 2, 1],                     //   est
    [30, 42, 1, 2], [45, 42, 1, 2], [54, 42, 1, 2],     //   sud
    [18, 35, 3, 1],                                     //   ovest, dritto nella sala del reattore
    [36, 27, 1, 2], [45, 27, 1, 2], [49, 35, 2, 1],     // anello interno <-> sala del reattore
  ],
  final: [30, 35], seal: 45,
  sealText: { start: 'SPURGO AVVIATO: RESISTETE', bar: 'SPURGO DEL REATTORE', goal: 'Resistete: spurgo del reattore in corso' },
  win: { title: 'SPURGO FALLITO', text: 'Il nocciolo è coperto di carne viva e lo spurgo non la stacca. Resta una cosa sola da fare.' },
};

// Livello 5: autodistruzione avviata, cinque minuti per arrivare alla capsula. Buio, sirene, tutti i mostri.
// Chiave verde a nord del primo snodo, chiave rossa a nord del secondo; in fondo a est l'agglomerato di occhi
// sbarra la strada per la capsula.
const LEVEL_5 = {
  name: 'Livello 5 - Corsa alla capsula',
  goal: 'Raggiungi la capsula di salvataggio',
  lit: false, infect: 0.45, alarm: true, timer: 300,
  kinds: ['crawler', 'larva', 'mantis', 'polpo'],
  director: { firstWave: 4, waveEvery: 24, burst: [6, 3, 0.3], trickle: { start: 1.6, decay: 0.9, min: 0.15 }, hpGrowth: 1.1 },
  w: 96, h: 46,
  floors: [
    [2, 35, 10, 9],    // S: partenza
    [12, 38, 14, 3],   // corridoio S-H1
    [26, 32, 14, 13],  // H1: primo snodo
    [31, 22, 3, 10],   // salita ad A
    [24, 10, 16, 12],  // A: chiave verde
    [40, 38, 12, 3],   // corridoio H1-H2, porta verde
    [52, 31, 14, 14],  // H2: secondo snodo
    [58, 18, 3, 13],   // salita a B
    [50, 5, 18, 13],   // B: chiave rossa
    [66, 37, 8, 3],    // corridoio H2-boss, porta rossa
    [74, 26, 20, 18],  // sala dell'agglomerato
    [83, 20, 3, 6],    // passaggio alla capsula
    [78, 11, 13, 9],   // hangar della capsula
  ],
  blocks: [
    [30, 36, 2, 2], [35, 40, 2, 2], [56, 35, 2, 2], [61, 39, 2, 2],
    [34, 15, 2, 2], [57, 9, 2, 2], [62, 13, 2, 2],
  ],
  starts: [[5, 38], [7, 38], [5, 40], [7, 40]],
  vents: [[27, 43], [38, 33], [38, 11], [25, 20], [53, 43], [64, 32], [51, 6], [51, 16], [75, 27], [75, 42]],
  terminals: [[3, 36], [53, 32]],
  feast: [27, 13, 3, 'mantis', 'corpse'],
  keys: [[25, 16, 'green'], [66, 6, 'red']],
  // la porta gialla chiude la capsula: la chiave la lascia cadere l'agglomerato quando muore (bossDrop)
  doors: [[40, 38, 1, 3, 'green'], [66, 37, 1, 3, 'red'], [83, 22, 3, 1, 'yellow']], bossDoor: 'red', bossDrop: 'yellow',
  boss: [88, 35], bossKind: 'eyes', bossName: 'AGGLOMERATO', bossGoal: "Distruggi l'agglomerato di occhi",
  final: [84, 14], pod: [84, 13],
  win: { title: 'IN CAPSULA', text: 'Il portello si chiude. Ma non siete saliti da soli.' },
  overText: 'LA RIOMARE ESPLODE',
};

// Livello 6: dentro la capsula, luci accese. Niente condotti: tutto quello che arriva lo sforna l'ameba madre.
const LEVEL_6 = {
  name: 'Livello 6 - Capsula di salvataggio',
  goal: 'Sopravvivi',
  lit: true, hull: true, noWaves: true, startWave: 8,
  kinds: ['ameba'],
  w: 54, h: 34,
  floors: [
    [4, 2, 46, 30],    // la stiva della capsula
    [2, 8, 2, 18],     // rientranza di poppa
  ],
  blocks: [
    [50, 10, 2, 14],   // plancia di comando
  ],
  computer: [50, 10, 2, 14],
  starts: [[7, 15], [9, 15], [7, 18], [9, 18]],
  vents: [],
  terminals: [[5, 3], [5, 30]],
  keys: [], doors: [],
  boss: [38, 16], bossKind: 'mother', bossStart: 4, bossName: 'AMEBA MADRE', bossGoal: "Distruggi l'ameba madre",
  win: { title: 'SILENZIO', text: "Dell'ameba resta solo una pozza. La capsula si sgancia." },
};

const LEVELS = [LEVEL_1, LEVEL_2, LEVEL_3, LEVEL_4, LEVEL_5, LEVEL_6];

const LEVEL_PROTO = {
  name: 'Ponte alloggi (prototipo)',
  w: 56, h: 36,
  floors: [
    [2, 2, 12, 9],     // A: alloggi, partenza
    [14, 5, 10, 3],    // corridoio A-B
    [24, 2, 14, 12],   // B: atrio centrale
    [29, 14, 3, 8],    // corridoio B-C
    [20, 22, 22, 11],  // C: stiva
    [6, 11, 3, 14],    // corridoio A-C (verticale)
    [6, 25, 14, 3],    // corridoio A-C (orizzontale)
    [38, 7, 6, 3],     // corridoio B-D
    [44, 4, 10, 10],   // D: officina
    [48, 14, 3, 12],   // corridoio D-C (verticale)
    [42, 26, 9, 3],    // corridoio D-C (orizzontale)
  ],
  blocks: [
    [28, 5, 2, 2], [33, 5, 2, 2], [28, 10, 2, 2], [33, 10, 2, 2],
    [24, 25, 2, 2], [30, 25, 2, 2], [36, 25, 2, 2],
    [24, 29, 2, 2], [30, 29, 2, 2], [36, 29, 2, 2],
    [47, 7, 1, 1], [50, 10, 1, 1],
  ],
  starts: [[6, 6], [8, 6], [6, 8], [8, 8]],
  vents: [[49, 8], [40, 31], [21, 31], [36, 3], [7, 20]],
  terminals: [[12, 3], [45, 12]],
};

function tileC(t) { return t * TILE + TILE / 2; }

function buildMap(def) {
  const w = def.w, h = def.h;
  const tiles = new Uint8Array(w * h);
  const fill = (rects, v) => {
    for (const [rx, ry, rw, rh] of rects)
      for (let y = ry; y < ry + rh; y++)
        for (let x = rx; x < rx + rw; x++)
          if (x >= 0 && y >= 0 && x < w && y < h) tiles[y * w + x] = v;
  };
  fill(def.floors, T_FLOOR);
  fill(def.blocks, T_WALL);
  // Il vuoto che tocca un pavimento diventa muro.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (tiles[y * w + x] !== T_VOID) continue;
    let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h && tiles[ny * w + nx] === T_FLOOR) { near = true; break; }
    }
    if (near) tiles[y * w + x] = T_WALL;
  }
  const doors = (def.doors || []).map(([dx, dy, dw, dh, color]) =>
    ({ tx: dx, ty: dy, tw: dw, th: dh, x: (dx + dw / 2) * TILE, y: (dy + dh / 2) * TILE, color, open: false }));
  fill(def.doors || [], T_DOOR);
  fill(def.grates || [], T_GRATE);
  return {
    w, h, tiles, pw: w * TILE, ph: h * TILE, doors,
    flow: new Int16Array(w * h).fill(-1),
    queue: new Int32Array(w * h),
    // presa d'aria: [x, y] oppure [x, y, ondata da cui si attiva]
    vents: def.vents.map(([x, y, from]) => ({ x: tileC(x), y: tileC(y), from: from || 0, flash: 0, sealed: false })),
    terminals: (def.terminals || []).map(([x, y]) => ({ x: tileC(x), y: tileC(y) })),
  };
}

function openDoor(map, d) {
  if (d.open) return;
  d.open = true;
  for (let y = d.ty; y < d.ty + d.th; y++) for (let x = d.tx; x < d.tx + d.tw; x++) map.tiles[y * map.w + x] = T_FLOOR;
}

function solid(map, tx, ty) {
  return tx < 0 || ty < 0 || tx >= map.w || ty >= map.h || map.tiles[ty * map.w + tx] !== T_FLOOR;
}

// Come solid, ma per chi striscia nelle prese d'aria.
function blocked(map, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return true;
  const t = map.tiles[ty * map.w + tx];
  return t !== T_FLOOR && t !== T_GRATE;
}

function solidAt(map, x, y) {
  return solid(map, Math.floor(x / TILE), Math.floor(y / TILE));
}

function circleHits(map, x, y, r, crawl) {
  const x0 = Math.floor((x - r) / TILE), x1 = Math.floor((x + r) / TILE);
  const y0 = Math.floor((y - r) / TILE), y1 = Math.floor((y + r) / TILE);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    if (!(crawl ? blocked : solid)(map, tx, ty)) continue;
    const cx = Math.max(tx * TILE, Math.min(x, tx * TILE + TILE));
    const cy = Math.max(ty * TILE, Math.min(y, ty * TILE + TILE));
    const dx = x - cx, dy = y - cy;
    if (dx * dx + dy * dy < r * r) return true;
  }
  return false;
}

// Movimento per assi separati: si scivola lungo i muri.
function moveCircle(map, e, dx, dy, crawl) {
  if (dx && !circleHits(map, e.x + dx, e.y, e.r, crawl)) e.x += dx;
  if (dy && !circleHits(map, e.x, e.y + dy, e.r, crawl)) e.y += dy;
}

function lineClear(map, x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.ceil(d / 10);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (solidAt(map, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
  }
  return true;
}

// Distanza in tile dal giocatore più vicino (BFS da più sorgenti).
// walkOnly: solo dove cammina un giocatore (niente prese d'aria); serve alle prove.
function computeFlow(map, sources, walkOnly) {
  const G = walkOnly ? T_FLOOR : T_GRATE;
  const { w, h, flow, queue } = map;
  flow.fill(-1);
  let head = 0, tail = 0;
  for (const s of sources) {
    const tx = Math.floor(s.x / TILE), ty = Math.floor(s.y / TILE);
    if (solid(map, tx, ty)) continue;
    const i = ty * w + tx;
    if (flow[i] === 0) continue;
    flow[i] = 0; queue[tail++] = i;
  }
  while (head < tail) {
    const i = queue[head++], d = flow[i] + 1;
    const x = i % w, y = (i - x) / w;
    if (x > 0 && flow[i - 1] < 0 && (map.tiles[i - 1] === T_FLOOR || map.tiles[i - 1] === G)) { flow[i - 1] = d; queue[tail++] = i - 1; }
    if (x < w - 1 && flow[i + 1] < 0 && (map.tiles[i + 1] === T_FLOOR || map.tiles[i + 1] === G)) { flow[i + 1] = d; queue[tail++] = i + 1; }
    if (y > 0 && flow[i - w] < 0 && (map.tiles[i - w] === T_FLOOR || map.tiles[i - w] === G)) { flow[i - w] = d; queue[tail++] = i - w; }
    if (y < h - 1 && flow[i + w] < 0 && (map.tiles[i + w] === T_FLOOR || map.tiles[i + w] === G)) { flow[i + w] = d; queue[tail++] = i + w; }
  }
}

// Centro del tile vicino che avvicina di più a un giocatore, o null.
function flowTarget(map, x, y) {
  const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
  if (blocked(map, tx, ty)) return null;
  let best = map.flow[ty * map.w + tx];
  if (best < 0) return null;
  let bx = -1, by = -1;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    const nx = tx + dx, ny = ty + dy;
    if (blocked(map, nx, ny)) continue;
    if (dx && dy && (blocked(map, tx + dx, ty) || blocked(map, tx, ty + dy))) continue; // niente tagli d'angolo
    const d = map.flow[ny * map.w + nx];
    if (d >= 0 && d < best) { best = d; bx = nx; by = ny; }
  }
  return bx < 0 ? null : { x: tileC(bx), y: tileC(by) };
}
