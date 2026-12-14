'use strict';
// Tutti i numeri di bilanciamento stanno qui.

const TILE = 32;
const MAX_PLAYERS = 4;
const MAX_WEAPON_SLOTS = 4;
const PLAYER_COLORS = ['#4fc3f7', '#ffb74d', '#aed581', '#f06292'];
const KEY_COLORS = {
  green: { name: 'verde', c: '#69f0ae', mid: '#2e9d4f', dark: '#0b3d1e' },
  red:   { name: 'rossa', c: '#ff8a80', mid: '#c62828', dark: '#3d0b0b' },
  yellow: { name: 'gialla', c: '#ffe57f', mid: '#f9a825', dark: '#4a3500' },
};

const CFG = {
  player: {
    r: 10, speed: 150, maxHp: 100,
    magnet: 80,            // raggio di raccolta monete e DNA
    invuln: 0.5,           // secondi di grazia dopo un colpo
    reviveTime: 3, reviveRadius: 40, reviveHp: 0.4,
    light: 240,            // raggio della torcia
  },
  camera: { minZoom: 0.8, maxZoom: 2, margin: 220, leash: 460 },
  enemy: { cap: 450, sep: 20, emerge: 0.4 },   // emerge = secondi per uscire dalla presa d'aria
  // Ondata n (per un giocatore; in più giocatori vampata e stillicidio si moltiplicano):
  //   vampata     = burst[0] + burst[1]·n + burst[2]·n²   alieni, che escono in fila dalle prese
  //   stillicidio = uno ogni trickle.start · trickle.decay^n secondi (minimo trickle.min)
  //   vita        = vita base · hpGrowth^n
  director: {
    firstWave: 3, waveEvery: 25,
    burst: [6, 4, 0.6],
    trickle: { start: 1.5, decay: 0.87, min: 0.08 },
    hpGrowth: 1.14,
    shareGrowth: 0.02, shareMax: 0.4,          // i tipi speciali aumentano di quota a ogni ondata
  },
  drops: { coin: 0.7, bigCoin: 0.05, dna: 0.03 },   // dna = probabilità che un alieno lasci un punto DNA
  // Prezzo di un'arma al terminale: price · (1 + weaponStep · grado attuale); grado 0 = comprarla nuova.
  weaponStep: 0.5,
  medkit: { price: 15, heal: 50 },       // kit medico al terminale: cura subito, si può ricomprare
  startWeapon: 'wrench',
  // Millepiedi: n segmenti in catena, il primo è la testa. Vita e segmenti crescono con i giocatori.
  boss: {
    n: 14, gap: 17, headHp: 140, segHp: 55, headDmg: 25, segDmg: 12,
    speed: 92, speedPerLost: 3,          // accelera a ogni segmento perso
    turn: 2.3,                           // radianti al secondo: gira largo, come uno Snake
    swoop: 100,                          // se manca il bersaglio si allontana di tanto prima di tornare
    wiggle: 0.45, dna: 10,
  },
  // Larva gigante: lenta, ma ogni tanto si gonfia (tell) e carica dritta (rush); intanto partorisce larve.
  // Quando muore scoppia e ne escono formiche.
  giant: {
    hp: 1300, r: 28, scale: 3, dmg: 30, speed: 34, coins: 30,
    rushEvery: 6, tell: 0.8, rushTime: 0.9, rushSpeed: 240,
    spawnEvery: 5, spawnN: 2, burst: 10, dna: 15,
  },
  seal: { rate: 2 },                     // durante la sigillatura dei condotti gli alieni escono il doppio più in fretta
  // Agglomerato di occhi: fermo. Spara raffiche mirate (fire), ogni tanto un anello (ring), e sforna polipi (spawn).
  eyes: {
    hp: 24000, r: 38, dmg: 30, coins: 40, dna: 20,
    armor: 10, armorMin: 0.25,           // corazza: ogni colpo perde 10 danni, ma ne passa sempre almeno un quarto
    fire: 1.1, fan: 3, fanSpread: 0.22, shotSpeed: 190, shotDmg: 14,
    ring: 6, ringN: 16, spawn: 2.2,
  },
  // Ameba madre: lenta ed enorme. Sforna amebe senza sosta (più in fretta man mano che perde vita) e ogni
  // pulseEvery secondi si gonfia e ne scaglia un anello intero. Quando muore, muoiono tutte.
  mother: {
    hp: 100000, r: 50, scale: 5, dmg: 35, speed: 24, coins: 0, dna: 40,
    armor: 6, armorMin: 0.25,
    dpsCap: 900,                         // non può perdere più di tanta vita al secondo, qualunque arma abbiate
    spawnEvery: 0.4, spawnN: 5, pulseEvery: 6, tell: 1, pulseN: 40,
  },
  feastWake: 170,                        // distanza a cui gli alieni che stanno mangiando si accorgono di voi
};

// Tipi di alieno. La vita cresce con l'ondata (director.hpGrowth), la velocità di speedWave a ondata.
// share = quota fra quelli che escono, a partire dall'ondata fromWave.
const ENEMIES = {
  crawler: { r: 10, hp: 18, speed: 62, speedVar: 30, speedWave: 2, dmg: 10, coins: 1, gore: 1 },
  larva:   { r: 13, hp: 60, speed: 38, speedVar: 10, speedWave: 1, dmg: 20, coins: 3, gore: 2.5,
             fromWave: 2, share: 0.18 },
  // Mantide: si avvicina, si ferma un attimo con le falci alzate (tell) e scatta in linea retta.
  mantis:  { r: 12, hp: 45, speed: 70, speedVar: 15, speedWave: 2, dmg: 22, coins: 3, gore: 1.8,
             fromWave: 1, share: 0.16,
             leap: { range: 130, tell: 0.45, time: 0.32, speed: 340, every: 2.4 } },
  // Polipo: lento, si tiene a distanza (keep) e sputa verso i giocatori. Lo sputo è lento: si schiva.
  polpo:   { r: 13, hp: 55, speed: 48, speedVar: 12, speedWave: 1, dmg: 14, coins: 3, gore: 2,
             fromWave: 0, share: 0.32,
             spit: { range: 270, keep: 150, every: 2.6, tell: 0.5, speed: 170, dmg: 16 } },
  // Ameba: piccola, debole, veloce. Viene solo dall'ameba madre, a centinaia.
  ameba:   { r: 8, hp: 14, speed: 72, speedVar: 26, speedWave: 1, dmg: 8, coins: 1, gore: 0.7 },
  // Agglomerato di occhi (boss, vedi CFG.eyes): qui solo quel che serve quando muore.
  eyes:    { r: 38, hp: 100, speed: 0, speedVar: 0, speedWave: 0, dmg: 30, coins: 40, gore: 6 },
};

// Attributi permanenti, comprati con i punti DNA fra una partita e l'altra. Valgono per tutti i giocatori.
// Il livello n+1 costa cost · (n+1) punti DNA. Gli effetti sono applicati in entities.js (cerca "meta.").
const META = [
  { id: 'str', name: 'FORZA',        max: 8,  cost: 3, step: 5,  unit: '% DANNO',           desc: '+5% DANNO CON OGNI ARMA' },
  { id: 'spd', name: "VELOCITA'",    max: 10, cost: 2, step: 5,  unit: "% VELOCITA'",       desc: '+5% VELOCITA\' DI MOVIMENTO' },
  { id: 'con', name: 'COSTITUZIONE', max: 10, cost: 2, step: 20, unit: ' PUNTI FERITA',     desc: '+20 PUNTI FERITA' },
  { id: 'res', name: 'RESISTENZA',   max: 5,  cost: 4, step: 8,  unit: '% DANNI SUBITI', neg: true, desc: '-8% DANNI SUBITI' },
  { id: 'ref', name: 'RIFLESSI',     max: 20, cost: 1, step: 5,  unit: '% RICARICA', neg: true, mul: true, desc: '-5% TEMPO DI RICARICA DELLE ARMI' },
  { id: 'vis', name: 'VISTA',        max: 20, cost: 1, step: 5,  unit: '% RACCOLTA',        desc: '+5% RAGGIO DI RACCOLTA' },
];
function metaZero() { const m = {}; for (const a of META) m[a.id] = 0; return m; }
function metaCost(a, lv) { return lv >= a.max ? -1 : a.cost * (lv + 1); }
// Effetto complessivo al livello lv, in percentuale o punti (per i riflessi i -5% si compongono: 0,95^lv).
function metaTotal(a, lv) { return a.mul ? Math.round((1 - Math.pow(1 - a.step / 100, lv)) * 100) : a.step * lv; }

// Armi: attrezzi da lavoro di una nave cargo. L'ultimo livello è la versione "super".
const WEAPONS = {
  // Chiave inglese: l'arma di partenza. Colpo ravvicinato a ventaglio, spinge via gli alieni.
  wrench: {
    kind: 'arc', melee: true, sfx: 'swing',
    name: 'Chiave inglese', tag: 'CI', color: '#b0bec5', price: 20,
    desc: 'colpo vicino, spinge via',
    superName: 'Spaccatutto',
    levels: [
      { cd: 0.6,  dmg: 22, range: 46, half: 1.0,  push: 10 },
      { cd: 0.55, dmg: 28, range: 50, half: 1.1,  push: 11 },
      { cd: 0.5,  dmg: 35, range: 54, half: 1.25, push: 12 },
      { cd: 0.45, dmg: 44, range: 58, half: 1.4,  push: 13 },
      { cd: 0.35, dmg: 58, range: 68, half: Math.PI, push: 16 },
    ],
  },
  // Saldatore: ventaglio di plasma a corto raggio, colpisce tutti quelli che ha davanti.
  welder: {
    kind: 'arc',
    name: 'Saldatore', tag: 'PL', color: '#4dd0e1', price: 35,
    desc: 'ventaglio di plasma',
    superName: 'Corona al plasma',
    levels: [
      { cd: 0.8,  dmg: 14, range: 70,  half: 0.6 },
      { cd: 0.7,  dmg: 18, range: 78,  half: 0.7 },
      { cd: 0.6,  dmg: 22, range: 88,  half: 0.85 },
      { cd: 0.5,  dmg: 26, range: 98,  half: 1.0 },
      { cd: 0.35, dmg: 30, range: 120, half: Math.PI },
    ],
  },
  // Balestra pneumatica: un dardo solo, nella direzione in cui cammini, che trapassa tutti.
  crossbow: {
    kind: 'bullet', aim: 'facing', sfx: 'bolt',
    name: 'Balestra pneumatica', tag: 'BA', color: '#b39ddb', price: 35,
    desc: 'dardo dove cammini, trapassa',
    superName: 'Arpione a rotaia',
    range: 420,            // spara solo se c'è almeno un alieno in vista entro questa distanza
    speed: 700,
    levels: [
      { cd: 1.1,  dmg: 26, n: 1, spread: 0,    pierce: 99, bounce: 0 },
      { cd: 1.0,  dmg: 34, n: 1, spread: 0,    pierce: 99, bounce: 0 },
      { cd: 0.9,  dmg: 42, n: 1, spread: 0,    pierce: 99, bounce: 1 },
      { cd: 0.8,  dmg: 52, n: 1, spread: 0,    pierce: 99, bounce: 1 },
      { cd: 0.55, dmg: 70, n: 3, spread: 0.16, pierce: 99, bounce: 2 },
    ],
  },
  // Droni protettivi: girano intorno al personaggio e fanno danno a contatto. Uno per grado.
  drones: {
    kind: 'orbit',
    name: 'Droni protettivi', tag: 'DR', color: '#e0e0e0', price: 45,
    desc: 'ti girano intorno, 1 per grado',
    superName: 'Sciame di guardia',
    levels: [
      { n: 1, dmg: 14, spin: 3.2, orbit: 44 },
      { n: 2, dmg: 15, spin: 3.2, orbit: 44 },
      { n: 3, dmg: 16, spin: 3.4, orbit: 46 },
      { n: 4, dmg: 18, spin: 3.6, orbit: 48 },
      { n: 5, dmg: 24, spin: 5.0, orbit: 54 },
    ],
  },
  // Lanciafiamme: cono di fuoco continuo verso l'alieno più vicino; chi viene toccato continua a bruciare.
  // dmg = danno ogni decimo di secondo a tutti quelli nel cono; burnDps = danno al secondo mentre bruciano.
  flamer: {
    kind: 'flame',
    name: 'Lanciafiamme', tag: 'FI', color: '#ff7043', price: 50,
    desc: 'cono di fuoco, brucia',
    superName: 'Fornace',
    levels: [
      { range: 95,  half: 0.26, dmg: 4,   burn: 1.5, burnDps: 6,  puffs: 3 },
      { range: 105, half: 0.28, dmg: 5.5, burn: 1.8, burnDps: 8,  puffs: 3 },
      { range: 118, half: 0.32, dmg: 7,   burn: 2.0, burnDps: 11, puffs: 4 },
      { range: 132, half: 0.36, dmg: 9,   burn: 2.2, burnDps: 14, puffs: 4 },
      { range: 165, half: 0.5,  dmg: 13,  burn: 3.0, burnDps: 22, puffs: 6 },
    ],
  },
  // Granata: lanciata verso l'alieno più vicino, esplode e colpisce tutti gli alieni nel raggio (mai i giocatori).
  grenade: {
    kind: 'grenade',
    name: 'Granata', tag: 'GR', color: '#9ccc65', price: 45,
    desc: 'esplode, danno ad area',
    superName: 'Grappolo',
    range: 260, fly: 0.55,          // gittata, secondi di volo
    levels: [
      { cd: 2.4, dmg: 40, radius: 55, n: 1 },
      { cd: 2.2, dmg: 52, radius: 60, n: 1 },
      { cd: 2.0, dmg: 64, radius: 68, n: 1 },
      { cd: 1.8, dmg: 78, radius: 76, n: 2 },
      { cd: 1.4, dmg: 95, radius: 88, n: 3 },
    ],
  },
  nailgun: {
    kind: 'bullet',
    name: 'Sparachiodi', tag: 'CH', color: '#c79a2b', price: 30,
    desc: 'mira da solo, lontano',
    superName: 'Chiodatrice Gatling',
    range: 330,
    speed: 520,
    levels: [
      { cd: 0.45, dmg: 10, n: 1, spread: 0,    pierce: 0, bounce: 0 },
      { cd: 0.36, dmg: 12, n: 1, spread: 0,    pierce: 0, bounce: 0 },
      { cd: 0.34, dmg: 13, n: 2, spread: 0.12, pierce: 1, bounce: 0 },
      { cd: 0.28, dmg: 15, n: 3, spread: 0.14, pierce: 1, bounce: 0 },
      { cd: 0.12, dmg: 16, n: 5, spread: 0.11, pierce: 3, bounce: 1 },
    ],
  },
};
