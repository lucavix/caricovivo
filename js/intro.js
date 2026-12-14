'use strict';
// Introduzione: quattro schermate a 8 bit (nave, tecnico, radio, chiusa) disegnate su una tela 320×180 e ingrandite a tutto schermo.
// Tenendo premuto un tasto si salta. I testi e i tempi stanno in SCREENS, in fondo.

const Intro = (function () {
  const BW = 320, BH = 180;
  // tavolozza da home computer anni '80
  const C = {
    black: '#000000', white: '#ffffff', red: '#883932', cyan: '#67b6bd', purple: '#8b3f96', green: '#55a049',
    blue: '#40318d', yellow: '#bfce72', orange: '#8b5429', brown: '#574200', pink: '#b86962', dgrey: '#505050',
    grey: '#787878', lgreen: '#94e089', lblue: '#7869c4', lgrey: '#9f9f9f',
  };

  // carattere 5×7: ogni lettera è 7 righe da 5 punti
  const GLYPHS = {
    A: '01110100011000111111100011000110001', B: '11110100011000111110100011000111110', C: '01110100011000010000100001000101110',
    D: '11110100011000110001100011000111110', E: '11111100001000011110100001000011111', F: '11111100001000011110100001000010000',
    G: '01110100011000010111100011000101111', H: '10001100011000111111100011000110001', I: '01110001000010000100001000010001110',
    J: '00111000100001000010000101001001100', K: '10001100101010011000101001001010001', L: '10000100001000010000100001000011111',
    M: '10001110111010110101100011000110001', N: '10001110011010110011100011000110001', O: '01110100011000110001100011000101110',
    P: '11110100011000111110100001000010000', Q: '01110100011000110001101011001001101', R: '11110100011000111110101001001010001',
    S: '01111100001000001110000010000111110', T: '11111001000010000100001000010000100', U: '10001100011000110001100011000101110',
    V: '10001100011000110001100010101000100', W: '10001100011000110101101011101110001', X: '10001100010101000100010101000110001',
    Y: '10001100010101000100001000010000100', Z: '11111000010001000100010001000011111', 0: '01110100011001110101110011000101110',
    1: '00100011000010000100001000010001110', 2: '01110100010000100010001000100011111', 3: '11110000010000101110000010000111110',
    4: '00010001100101010010111110001000010', 5: '11111100001111000001000011000101110', 6: '00110010001000011110100011000101110',
    7: '11111000010001000100010000100001000', 8: '01110100011000101110100011000101110', 9: '01110100011000101111000010001001100',
    '.': '00000000000000000000000000110001100', ',': '00000000000000000000011000010001000', ':': '00000011000110000000011000110000000',
    '!': '00100001000010000100001000000000100', '?': '01110100010000100010001000000000100', '-': '00000000000000011111000000000000000',
    "'": '00100001000100000000000000000000000', '"': '01010010100101000000000000000000000', '/': '00001000010001000100010001000010000',
  };

  Object.assign(GLYPHS, {
    '+': '0000000100001001111100100001000000', '%': '11001110100001000100010000101110011',
    '>': '01000001000001000001000100010001000', '<': '00010001000100010000010000010000010',
    '=': '00000000001111100000111110000000000', '(': '00010001000100001000010000010000010',
    ')': '01000001000001000010000100010001000',
  });
  GLYPHS['+'] = '00000001000010011111001000010000000';

  function pixText(g, str, x, y, sc, color) {
    g.fillStyle = color;
    let cx = x;
    for (const ch of str) {
      const gl = GLYPHS[ch];
      if (gl) for (let i = 0; i < 35; i++)
        if (gl[i] === '1') g.fillRect(cx + (i % 5) * sc, y + Math.floor(i / 5) * sc, sc, sc);
      cx += 6 * sc;
    }
  }

  function wrap(str, cols) {
    const lines = [];
    let line = '';
    for (const word of str.split(' ')) {
      if (line && (line + ' ' + word).length > cols) { lines.push(line); line = word; }
      else line = line ? line + ' ' + word : word;
    }
    if (line) lines.push(line);
    return lines;
  }

  const R = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
  const rnd = i => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };

  function stars(g, t, h) {
    for (let i = 0; i < 70; i++) {
      const sp = 4 + rnd(i) * 14;
      const x = ((rnd(i + 100) * BW - t * sp) % BW + BW) % BW, y = rnd(i + 200) * h;
      R(g, x, y, 1, 1, rnd(i + 300) > 0.7 ? C.white : rnd(i + 300) > 0.35 ? C.lgrey : C.dgrey);
    }
  }

  // ----- 1: la Riomare e l'asteroide -----
  const HIT = 5.6, HX = 151, HY = 52;
  function drawShip(g, t) {
    const hit = t > HIT;
    let shx = 0, shy = 0;
    if (hit && t < HIT + 0.5) { shx = Math.round(Math.sin(t * 90) * 2); shy = Math.round(Math.cos(t * 70) * 2); }
    stars(g, t, 122);
    // pianeta sullo sfondo
    g.fillStyle = C.blue; g.beginPath(); g.arc(26, 150, 80, 0, 6.29); g.fill();
    g.fillStyle = C.lblue; g.beginPath(); g.arc(18, 158, 76, 0, 6.29); g.fill();
    R(g, 0, 104, 70, 2, C.blue); R(g, 0, 112, 84, 1, C.blue);
    g.save(); g.translate(shx, shy);
    // motori
    const fl = Math.floor(t * 14) % 2;
    R(g, 36 - fl * 4, 60, 14 + fl * 4, 4, C.yellow); R(g, 42, 61, 8, 2, C.white);
    R(g, 38 - fl * 3, 70, 12 + fl * 3, 4, C.yellow); R(g, 44, 71, 6, 2, C.white);
    R(g, 50, 56, 6, 22, C.dgrey);
    R(g, 56, 52, 16, 30, C.grey); R(g, 56, 52, 16, 2, C.lgrey); R(g, 56, 80, 16, 2, C.dgrey);
    // trave centrale e container
    R(g, 72, 63, 154, 9, C.grey); R(g, 72, 63, 154, 1, C.lgrey);
    const cols = [C.red, C.blue, C.orange, C.cyan, C.green, C.lgrey, C.purple, C.yellow, C.red];
    for (let i = 0; i < 9; i++) {
      const x = 75 + i * 17;
      for (const [y, k] of [[37, 3], [50, 0], [73, 5], [86, 2]]) {
        let c = cols[(i + k) % cols.length];
        if (hit && i === 4 && y === 50) c = C.black;
        if (hit && i === 4 && y === 37) c = C.dgrey;
        R(g, x, y, 15, 12, c);
        R(g, x, y, 15, 1, 'rgba(255,255,255,0.35)'); R(g, x, y + 11, 15, 1, 'rgba(0,0,0,0.4)');
        R(g, x + 5, y + 2, 1, 8, 'rgba(0,0,0,0.25)'); R(g, x + 10, y + 2, 1, 8, 'rgba(0,0,0,0.25)');
      }
    }
    // prua con il ponte di comando
    R(g, 228, 50, 20, 35, C.lgrey); R(g, 248, 54, 12, 26, C.lgrey); R(g, 260, 59, 8, 16, C.grey); R(g, 268, 63, 4, 8, C.dgrey);
    R(g, 228, 50, 20, 2, C.white); R(g, 228, 83, 20, 2, C.grey);
    R(g, 250, 58, 8, 3, C.cyan); R(g, 250, 63, 8, 3, C.cyan); R(g, 262, 62, 4, 2, C.cyan);
    R(g, 236, 42, 1, 8, C.lgrey); R(g, 234, 42, 5, 1, C.lgrey);
    if (Math.floor(t * 2) % 2) R(g, 236, 40, 1, 1, C.red);
    pixText(g, 'RIOMARE', 128, 64, 1, C.black);
    if (hit) {                         // lo squarcio, e qualcosa che ci brilla dentro
      R(g, HX - 4, HY + 2, 8, 6, C.black); R(g, HX - 6, HY + 4, 3, 2, C.black); R(g, HX + 3, HY, 3, 3, C.black);
      if (t > HIT + 1.2 && Math.floor(t * 3) % 2) { R(g, HX - 1, HY + 4, 2, 2, C.lgreen); R(g, HX + 2, HY + 6, 1, 1, C.green); }
    }
    g.restore();
    // l'asteroide arriva dall'alto a destra
    if (t > HIT - 1.6 && !hit) {
      const k = (t - (HIT - 1.6)) / 1.6, x = HX + (1 - k) * 150, y = HY + 4 - (1 - k) * 62;
      R(g, x + 6, y - 3, 6, 1, C.brown); R(g, x + 2, y - 1, 6, 1, C.orange);
      R(g, x, y, 2, 2, C.pink); R(g, x, y, 1, 1, C.white);
    }
    if (hit && t < HIT + 0.45) {       // lampo e schegge
      const k = (t - HIT) / 0.45, r = 3 + k * 16;
      R(g, HX - r, HY + 4 - r / 2, 2 * r, r, k < 0.3 ? C.white : C.yellow);
      R(g, HX - r / 2, HY + 4 - r, r, 2 * r, k < 0.3 ? C.white : C.yellow);
    }
    if (hit && t < HIT + 1.5) for (let i = 0; i < 8; i++) {
      const k = t - HIT, a = rnd(i + 7) * 3.2 + 3.3;
      R(g, HX + Math.cos(a) * k * (20 + rnd(i) * 30), HY + 4 + Math.sin(a) * k * (20 + rnd(i + 3) * 30), 1, 1, i % 2 ? C.lgrey : C.orange);
    }
  }

  // ----- 2: il tecnico nel corridoio -----
  let corridorBg = null, corridorDark = null;
  function buildCorridor() {
    corridorBg = document.createElement('canvas'); corridorBg.width = BW; corridorBg.height = 122;
    let g = corridorBg.getContext('2d');
    R(g, 0, 0, BW, 122, C.black);
    R(g, 0, 22, BW, 84, C.dgrey);
    R(g, 0, 16, BW, 6, C.grey); R(g, 0, 21, BW, 1, C.black);
    R(g, 0, 106, BW, 6, C.lgrey); R(g, 0, 112, BW, 2, C.grey);
    for (let x = 0; x < BW; x += 40) {
      R(g, x, 22, 1, 84, C.black); R(g, x + 1, 22, 1, 84, C.grey);
      R(g, x + 8, 40, 24, 30, C.grey); R(g, x + 9, 41, 22, 28, C.dgrey);
      R(g, x + 12, 96, 16, 4, C.black);
      for (let i = 0; i < 4; i++) R(g, x + 13 + i * 4, 97, 2, 2, C.grey);
    }
    R(g, 0, 30, BW, 2, C.brown); R(g, 0, 34, BW, 1, C.orange);
    for (let x = 16; x < BW; x += 64) { R(g, x, 22, 14, 3, x < 170 ? C.white : C.grey); if (x < 170) R(g, x + 1, 25, 12, 1, C.yellow); }
    pixText(g, 'C-12', 48, 78, 1, C.yellow);
    R(g, 8, 44, 14, 3, C.yellow);
    for (let i = 0; i < 4; i++) R(g, 9 + i * 4, 44, 2, 3, C.black);
    // buio a retino verso destra
    corridorDark = document.createElement('canvas'); corridorDark.width = BW; corridorDark.height = 122;
    g = corridorDark.getContext('2d');
    g.fillStyle = C.black;
    const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    for (let x = 150; x < BW; x++) {
      const dens = Math.min(1, (x - 150) / 75);
      for (let y = 0; y < 122; y++) if ((bayer[(y % 4) * 4 + (x % 4)] + 0.5) / 16 < dens) g.fillRect(x, y, 1, 1);
    }
  }
  function drawTech(g, x, y, step) {   // y = piedi
    R(g, x + 2, y - 26, 8, 8, C.white); R(g, x + 6, y - 24, 4, 3, C.cyan);        // casco e visiera
    R(g, x + 1, y - 18, 10, 10, C.orange); R(g, x + 1, y - 13, 10, 1, C.brown);   // tuta
    R(g, x - 1, y - 17, 3, 8, C.orange);                                          // zaino
    R(g, x + 9, y - 16, 5, 3, C.orange); R(g, x + 14, y - 16, 3, 3, C.lgrey);     // braccio con la torcia
    R(g, x + 2, y - 9, 5, 6, C.red); R(g, x + 3, y - 10, 3, 1, C.lgrey);          // cassetta degli attrezzi
    if (step) { R(g, x + 1, y - 8, 4, 8, C.blue); R(g, x + 8, y - 8, 4, 6, C.blue); R(g, x + 8, y - 2, 5, 2, C.black); R(g, x + 1, y, 5, 2, C.black); }
    else { R(g, x + 3, y - 8, 4, 6, C.blue); R(g, x + 6, y - 8, 4, 8, C.blue); R(g, x + 2, y - 2, 5, 2, C.black); R(g, x + 6, y, 5, 2, C.black); }
  }
  function drawCorridor(g, t) {
    if (!corridorBg) buildCorridor();
    g.drawImage(corridorBg, 0, 0);
    const walkEnd = 6.2;
    if (t < walkEnd) {
      const x = 20 + Math.max(0, t - 0.4) * 34, bob = Math.floor(t * 6) % 2;
      // fascio della torcia
      if (x > 110) { g.fillStyle = 'rgba(191,206,114,0.28)'; g.beginPath(); g.moveTo(x + 17, 106 - 15 - bob); g.lineTo(x + 80, 106 - 40); g.lineTo(x + 80, 106); g.fill(); }
      drawTech(g, Math.round(x), 106 - bob, bob);
    }
    g.drawImage(corridorDark, 0, 0);
    if (t > walkEnd && t < walkEnd + 0.7 && Math.floor(t * 12) % 2) R(g, 232, 86, 6, 2, C.yellow);   // la torcia che si spegne
    if (t > walkEnd + 0.6) R(g, 226, 104, 7, 2, C.red);                                               // cade la cassetta
    const eyes = [[262, 70], [286, 88], [300, 60], [248, 94], [274, 52], [308, 80]];
    eyes.forEach(([ex, ey], i) => {
      const t0 = walkEnd + 1.2 + i * 0.35;
      if (t < t0 || Math.floor((t + i * 0.37) * 2.5) % 9 === 0) return;
      R(g, ex, ey, 2, 2, C.lgreen); R(g, ex + 5, ey, 2, 2, C.lgreen);
    });
  }

  // ----- 3: la radio, poi la chiave inglese -----
  function drawRadio(g, t) {
    R(g, 30, 10, 260, 104, C.grey); R(g, 32, 12, 256, 100, C.dgrey);
    R(g, 32, 12, 256, 1, C.lgrey);
    // altoparlante
    R(g, 44, 24, 64, 64, C.black);
    for (let y = 0; y < 15; y++) for (let x = 0; x < 15; x++) if ((x + y) % 2 === 0) R(g, 47 + x * 4, 27 + y * 4, 2, 2, C.grey);
    // oscilloscopio
    R(g, 120, 24, 156, 54, C.green); R(g, 122, 26, 152, 50, C.black);
    for (let x = 0; x < 152; x += 19) R(g, 122 + x, 26, 1, 50, '#0c2a10');
    R(g, 122, 51, 152, 1, '#0c2a10');
    const voice = t > 1.2 && t < 7.4, noise = t >= 7.4 && t < 8.3;
    let py = 51;
    for (let x = 0; x < 150; x++) {
      let amp = 0;
      if (voice) amp = 18 * Math.abs(Math.sin(t * 7.3)) * Math.abs(Math.sin(t * 2.1 + 1)) * Math.sin(x * 0.45 + t * 30) * (0.5 + rnd(x + Math.floor(t * 20)) * 0.5);
      else if (noise) amp = (rnd(x * 3 + Math.floor(t * 40)) - 0.5) * 46;
      const y = Math.round(51 + amp);
      R(g, 123 + x, Math.min(y, py), 1, Math.abs(y - py) + 1, C.lgreen);
      py = y;
    }
    if (t >= 8.3 && Math.floor(t * 3) % 2) pixText(g, 'SEGNALE PERSO', 159, 32, 1, C.red);
    // manopole, spie, etichette
    pixText(g, 'CANALE 4 - TECNICO', 120, 81, 1, C.lgrey);
    R(g, 120, 94, 6, 6, (voice || noise) && Math.floor(t * 6) % 2 ? C.pink : C.red);
    pixText(g, 'RX', 130, 94, 1, C.lgrey);
    for (let i = 0; i < 4; i++) { R(g, 160 + i * 28, 92, 10, 10, C.black); R(g, 163 + i * 28 + (i % 2) * 2, 93, 2, 4, C.lgrey); }
    R(g, 44, 94, 64, 8, C.black);
    const lv = voice ? Math.floor(Math.abs(Math.sin(t * 7.3)) * 14) : noise ? 15 : 0;
    for (let i = 0; i < lv; i++) R(g, 46 + i * 4, 96, 3, 4, i > 11 ? C.red : i > 8 ? C.yellow : C.green);
  }
  function drawWrench(g, t) {
    const lift = Math.max(0, 1 - t * 2.5) * 30;
    g.save(); g.translate(160, 62 + lift); g.rotate(-0.38);
    R(g, -50, -6, 96, 12, C.lgrey); R(g, -50, -6, 96, 2, C.white); R(g, -50, 4, 96, 2, C.grey);
    // anello
    R(g, -78, -13, 30, 26, C.lgrey); R(g, -80, -9, 2, 18, C.lgrey); R(g, -78, -13, 30, 2, C.white); R(g, -78, 11, 30, 2, C.grey);
    R(g, -70, -6, 14, 12, C.black);
    // ganasce
    R(g, 44, -16, 30, 32, C.lgrey); R(g, 74, -16, 6, 9, C.lgrey); R(g, 74, 7, 6, 9, C.lgrey);
    R(g, 44, -16, 36, 2, C.white); R(g, 44, 14, 36, 2, C.grey);
    R(g, 62, -7, 20, 14, C.black);
    g.restore();
    if (t > 0.5 && t < 0.9) { R(g, 222, 24, 1, 11, C.white); R(g, 217, 29, 11, 1, C.white); R(g, 221, 28, 3, 3, C.white); }   // luccichio
  }

  // ----- finale 1: la capsula si sgancia, la Riomare esplode -----
  const BLAST = 4.2;
  function drawEscape(g, t) {
    const boom = t > BLAST;
    let sh = 0;
    if (boom && t < BLAST + 1.2) sh = Math.round(Math.sin(t * 80) * 2);
    stars(g, t * 0.4, 122);
    g.save(); g.translate(sh, -sh);
    if (t < BLAST + 0.25) {            // la nave, piccola, sulla sinistra
      R(g, 22, 56, 8, 12, C.dgrey); R(g, 30, 52, 8, 20, C.grey);
      R(g, 38, 60, 78, 4, C.grey);
      const cols = [C.red, C.blue, C.orange, C.cyan, C.green, C.lgrey, C.purple, C.yellow];
      for (let i = 0; i < 9; i++) for (const [y, k] of [[53, 0], [65, 3]]) R(g, 40 + i * 8, y, 7, 6, cols[(i + k) % 8]);
      R(g, 116, 52, 12, 20, C.lgrey); R(g, 128, 56, 6, 12, C.grey); R(g, 120, 55, 4, 2, C.cyan);
      if (Math.floor(t * 6) % 2) for (let i = 0; i < 5; i++) R(g, 44 + i * 16, 59, 3, 3, C.red);   // allarme
    }
    if (boom) {                        // l'esplosione: anelli che si allargano
      const k = t - BLAST;
      const rings = [[C.red, 150], [C.orange, 120], [C.yellow, 90], [C.white, 60]];
      for (const [c, sp] of rings) {
        const r = Math.min(170, k * sp);
        if (k * sp > 260) continue;
        g.fillStyle = c; g.beginPath(); g.arc(78, 62, r, 0, 6.29); g.fill();
      }
      for (let i = 0; i < 24; i++) {   // rottami
        const a = rnd(i + 40) * 6.28, d = k * (30 + rnd(i) * 70);
        R(g, 78 + Math.cos(a) * d, 62 + Math.sin(a) * d, 2, 2, i % 3 ? C.lgrey : C.orange);
      }
    }
    g.restore();
    // la capsula che scappa verso destra
    const x = 120 + Math.max(0, t - 0.8) * 22, y = 78 + Math.max(0, t - 0.8) * 2.4;
    const fl = Math.floor(t * 14) % 2;
    R(g, x - 8 - fl * 3, y + 2, 8 + fl * 3, 3, C.yellow); R(g, x - 4, y + 3, 4, 1, C.white);
    R(g, x, y, 14, 7, C.white); R(g, x + 14, y + 1, 3, 5, C.lgrey); R(g, x + 17, y + 2, 2, 3, C.grey);
    R(g, x + 9, y + 2, 4, 3, C.cyan); R(g, x, y + 6, 14, 1, C.lgrey);
  }

  // ----- finale 2: la capsula alla deriva, e una cosa che non doveva esserci -----
  function drawDrift(g, t) {
    stars(g, t * 0.25, 122);
    const y = 50 + Math.round(Math.sin(t * 0.8) * 2), x = 112;
    R(g, x - 16, y + 12, 18, 8, C.dgrey);
    if (Math.floor(t * 10) % 2) R(g, x - 24, y + 14, 8, 4, C.yellow);
    R(g, x, y, 80, 32, C.white); R(g, x, y, 80, 3, C.lgrey); R(g, x, y + 28, 80, 4, C.lgrey);
    R(g, x + 80, y + 4, 10, 24, C.lgrey); R(g, x + 90, y + 9, 6, 14, C.grey);
    R(g, x + 6, y + 14, 30, 4, C.red);
    pixText(g, 'RIOMARE 1', x + 6, y + 20, 1, C.dgrey);
    for (let i = 0; i < 3; i++) { R(g, x + 42 + i * 13, y + 8, 9, 9, C.dgrey); R(g, x + 43 + i * 13, y + 9, 7, 7, C.black); }
    R(g, x + 82, y + 10, 6, 6, C.cyan);
    if (t > 7.5 && Math.floor(t * 3) % 3) { R(g, x + 45, y + 12, 1, 1, C.lgreen); R(g, x + 48, y + 12, 1, 1, C.lgreen); }   // nell'oblò
  }

  // t = secondo in cui comincia a scriversi il pezzo di testo
  const SCREENS = [
    { dur: 11.5, draw: drawShip, text: [
      [0.4, 'LA RIOMARE, NAVE DA TRASPORTO, IN VIAGGIO TRA I PIANETI ESTERNI.'],
      [HIT + 0.6, 'UN MICRO ASTEROIDE COLPISCE LO SCAFO. NIENTE DI GRAVE.'] ] },
    { dur: 11, draw: drawCorridor, text: [
      [0.6, 'UN TECNICO SCENDE A CONTROLLARE I DANNI.'],
      [7.6, 'NON TORNA.'] ] },
    { dur: 10, draw: drawRadio, text: [
      [0.4, 'ALLA RADIO, LA SUA VOCE:'],
      [1.6, '"...CI SONO DELLE CREATURE QUI SOTTO... SONO DAPPERTUTTO..."'] ] },
    { dur: 6.5, draw: drawWrench, big: true, text: [
      [0.5, 'MEGLIO ANDARE A VEDERE.'],
      [2.4, 'MA ARMATI.'] ] },
    // --- finale (schermate 4 e 5): parte dopo l'ultimo livello ---
    { dur: 11, draw: drawEscape, text: [
      [0.6, 'LA CAPSULA SI SGANCIA.'],
      [BLAST + 1, "DIETRO DI VOI LA RIOMARE DIVENTA UN PICCOLO SOLE. E CON LEI TUTTO QUELLO CHE C'ERA DENTRO."] ] },
    { dur: 14, draw: drawDrift, big: true, text: [
      [0.8, "E' FINITA."],
      [8.6, 'FORSE.'] ] },
  ];
  const INTRO_LAST = 3, ENDING_FIRST = 4;
  const CPS = 24, HOLD = 0.9;

  const buf = document.createElement('canvas');
  buf.width = BW; buf.height = BH;
  const bg = buf.getContext('2d');
  let cur = 0, last = INTRO_LAST, t = 0, hold = 0, active = false, typed = 0, booms = 0;

  function start(screen, at) {
    cur = screen || 0; t = at || 0; hold = 0; active = true; typed = 0; booms = 0;
    last = cur >= ENDING_FIRST ? SCREENS.length - 1 : INTRO_LAST;
  }
  function ending() { start(ENDING_FIRST, 0); }

  // Ritorna true quando l'introduzione è finita (o saltata).
  function update(dt, held, sfx) {
    if (!active) return true;
    t += dt;
    hold = held ? hold + dt : 0;
    if (hold >= HOLD) { active = false; return true; }
    const S = SCREENS[cur];
    let n = 0;
    for (const [t0, str] of S.text) n += Math.max(0, Math.min(str.length, Math.floor((t - t0) * CPS)));
    if (n > typed) { typed = n; if (sfx) sfx('type'); }
    if (cur === 0 && t > HIT && !booms) { booms = 1; if (sfx) sfx('boom'); }
    if (cur === 2 && t > 7.4 && !booms) { booms = 1; if (sfx) sfx('static'); }
    if (cur === ENDING_FIRST && t > BLAST && !booms) { booms = 1; if (sfx) sfx('boom'); }
    if (t >= S.dur) {
      cur++; t = 0; typed = 0; booms = 0;
      if (cur > last) { active = false; return true; }
    }
    return false;
  }

  function draw(g, W, H) {
    const S = SCREENS[cur];
    bg.setTransform(1, 0, 0, 1, 0, 0);
    bg.fillStyle = C.black; bg.fillRect(0, 0, BW, BH);
    bg.save(); bg.beginPath(); bg.rect(0, 0, BW, 122); bg.clip();
    S.draw(bg, t);
    bg.restore();
    R(bg, 0, 122, BW, 1, C.dgrey);
    // testo a macchina da scrivere, 2 righe per pezzo al massimo
    const ts = S.big ? 2 : 1;
    let y = 129;
    S.text.forEach(([t0, str], i) => {
      const lines = wrap(str, S.big ? 25 : 50);
      let left = Math.floor((t - t0) * CPS);
      for (const line of lines) {
        if (left > 0) pixText(bg, line.slice(0, left), 10, y, ts, S.big && i ? C.lgreen : C.white);
        if (left > 0 && left < line.length && Math.floor(t * 8) % 2) R(bg, 10 + left * 6 * ts, y, 5 * ts, 7 * ts, C.lgrey);
        left -= line.length;
        y += 10 * ts;
      }
    });
    // salto
    pixText(bg, 'TIENI PREMUTO PER SALTARE', 166, 171, 1, C.dgrey);
    if (hold > 0) R(bg, 166, 168, Math.round(149 * Math.min(1, hold / HOLD)), 1, C.lgreen);
    // dissolvenza fra le schermate
    const fade = Math.max(0, 1 - t / 0.35, 1 - (S.dur - t) / 0.35);
    if (fade > 0) { bg.globalAlpha = Math.min(1, Math.round(fade * 4) / 4); R(bg, 0, 0, BW, BH, C.black); bg.globalAlpha = 1; }

    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const sc = Math.min(W / BW, H / BH);
    g.imageSmoothingEnabled = false;
    g.drawImage(buf, Math.round((W - BW * sc) / 2), Math.round((H - BH * sc) / 2), Math.round(BW * sc), Math.round(BH * sc));
  }

  return { start, ending, update, draw, pixText, C, get active() { return active; } };
})();
