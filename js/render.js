'use strict';
// Disegno: mappa prerenderizzata, macchie persistenti, sprite generati da codice, buio e torce, HUD.

const R = { cam: { x: 0, y: 0, zoom: 1.6 }, t: 0, sprites: {} };
const FONT = '"DejaVu Sans Mono", "Liberation Mono", Menlo, Consolas, monospace';

function makeSprite(rows, pal) {
  const c = document.createElement('canvas');
  c.width = Math.max(...rows.map(r => r.length));
  c.height = rows.length;
  const g = c.getContext('2d');
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = pal[row[x]] || pal['*'];
      if (col && row[x] !== '.') { g.fillStyle = col; g.fillRect(x, y, 1, 1); }
    }
  });
  return c;
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = s => Math.max(0, Math.min(255, Math.round(((n >> s) & 255) * f)));
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

const SPR_PLAYER = [
  '............',
  '....ssss....',
  '...sddddss..',
  '..sdhhhhds.g',
  '..sdhhvvdggg',
  '..sdhhvvdggg',
  '..sdhhhhds.g',
  '...sddddss..',
  '....ssss....',
  '............',
];
const SPR_CRAWLER_BODY = [
  '..bbbbbbb.....',
  '.bbbbbbbbbb.m.',
  'bbbdbbbbbbeem.',
  'bbbbbdbbbbbb..',
  'bbbdbbbbbbeem.',
  '.bbbbbbbbbb.m.',
  '..bbbbbbb.....',
];
const SPR_LARVA = [
  '..pppppppp...',
  '.pppppppppph.',
  'pppgppgpppphh',
  '.pppppppppph.',
  '..pppppppp...',
];
const SPR_CRAWLER = [
  ['..l....l......', '...l..l...l...', ...SPR_CRAWLER_BODY, '...l..l...l...', '..l....l......'],
  ['....l....l....', '...l..l..l....', ...SPR_CRAWLER_BODY, '...l..l..l....', '....l....l....'],
];

function initRender(canvas) {
  R.canvas = canvas;
  R.ctx = canvas.getContext('2d');
  R.dark = document.createElement('canvas');
  R.darkCtx = R.dark.getContext('2d');
  const palC = { b: '#6d2e46', d: '#4a1c2f', e: '#d4ff3a', m: '#e8d8c0', l: '#3b1a28' };
  const palL = { p: '#d9b8a0', g: '#c6e04a', h: '#4a2c2c' };
  // Per ogni tipo: fotogrammi, sagome bianche per il lampo da colpo, sequenza e velocità dell'animazione.
  R.sprites.enemies = {
    crawler: { frames: SPR_CRAWLER.map(f => makeSprite(f, palC)), hit: SPR_CRAWLER.map(f => makeSprite(f, { '*': '#ffffff' })), seq: [0, 1], fps: 7 },
    larva: { frames: [makeSprite(SPR_LARVA, palL)], hit: [makeSprite(SPR_LARVA, { '*': '#ffffff' })], seq: [0], fps: 1 },
  };
  R.sprites.players = PLAYER_COLORS.map(c =>
    makeSprite(SPR_PLAYER, { s: c, d: shade(c, 0.6), h: '#263238', v: '#b3e5fc', g: '#b0bec5' }));
  // Sprite illustrati: sostituiscono quelli generati da codice appena finiscono di caricarsi.
  // Se un file manca, resta lo sprite di riserva.
  loadFrames('crawler', 3, 38, [1, 0, 2, 0], 11);   // passo: fase 1, neutra, fase 2, neutra
  loadFrames('larva', 2, 42, [0, 1], 1);
  loadFrames('mantis', 3, 50, [0, 1], 7);
  loadFrames('polpo', 3, 46, [0, 1], 2.5);
  loadFrames('ameba', 2, 24, [0, 1], 3);             // due forme; l'ameba madre è la stessa, ingrandita
  loadFrames('eyes', 2, 96, [0, 0, 0, 1], 1.5);      // ogni tanto sbatte le palpebre          // tentacoli aperti, raccolti; il terzo fotogramma è lo sputo           // due fasi del passo; il terzo fotogramma è l'attacco             // distesa, contratta (il ritmo lo dà la pulsazione)
  PLAYER_COLORS.forEach((_, i) => loadSprite(`assets/sprites/player_${i}.png`, 30, c => { R.sprites.players[i] = c; }));
}

// Carica n fotogrammi illustrati di un tipo di alieno; li attiva solo quando ci sono tutti.
function loadFrames(kind, n, worldW, seq, fps) {
  const frames = [], hit = [];
  let got = 0;
  for (let i = 0; i < n; i++) loadSprite(`assets/sprites/${kind}_${i}.png`, worldW, c => {
    frames[i] = c; hit[i] = whiteCopy(c);
    if (++got === n) R.sprites.enemies[kind] = { frames, hit, seq, fps };
  });
}

// worldW = larghezza dello sprite in unità di mondo.
function loadSprite(src, worldW, done) {
  const im = new Image();
  im.onload = () => {
    const c = document.createElement('canvas');
    c.width = im.width; c.height = im.height;
    c.getContext('2d').drawImage(im, 0, 0);
    c.sc = worldW / im.width; c.smooth = true;
    done(c);
  };
  im.src = src;
}

// Sagoma bianca per il lampo da colpo (senza leggere i pixel: funziona anche aprendo il file dal disco).
function whiteCopy(c) {
  const w = document.createElement('canvas');
  w.width = c.width; w.height = c.height;
  const g = w.getContext('2d');
  g.drawImage(c, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#fff'; g.fillRect(0, 0, w.width, w.height);
  w.sc = c.sc; w.smooth = c.smooth;
  return w;
}

function rnd2(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function prepareLevel(w) {
  const map = w.map;
  const mc = R.mapCanvas = document.createElement('canvas');
  mc.width = map.pw; mc.height = map.ph;
  const g = mc.getContext('2d');
  g.fillStyle = '#05070a';
  g.fillRect(0, 0, mc.width, mc.height);
  for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
    const t = map.tiles[ty * map.w + tx], x = tx * TILE, y = ty * TILE, r = rnd2(tx, ty);
    const lit = w.def.hull ? 16 : w.def.lit ? 9 : 0;     // a luci accese pavimento e pareti sono più chiari; la capsula è quasi bianca
    if (t === T_FLOOR || t === T_DOOR) {
      g.fillStyle = `hsl(214, 16%, ${15 + lit + r * 4}%)`;
      g.fillRect(x, y, TILE, TILE);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(x, y, TILE, 1); g.fillRect(x, y, 1, TILE);
      g.fillStyle = 'rgba(255,255,255,0.05)';
      g.fillRect(x + 1, y + 1, TILE - 1, 1);
      g.fillStyle = 'rgba(0,0,0,0.5)';
      g.fillRect(x + 3, y + 3, 2, 2); g.fillRect(x + TILE - 5, y + TILE - 5, 2, 2);
      if (r > 0.93) {            // grata
        g.fillStyle = 'rgba(0,0,0,0.45)';
        for (let i = 8; i < 26; i += 4) g.fillRect(x + 7, y + i, 18, 2);
      } else if (r < 0.05) {     // strisce di pericolo
        g.fillStyle = 'rgba(214,170,40,0.35)';
        for (let i = 0; i < 4; i++) g.fillRect(x + 4 + i * 7, y + 26, 4, 3);
      }
    } else if (t === T_WALL || t === T_GRATE) {
      g.fillStyle = `hsl(214, 20%, ${24 + lit + r * 4}%)`;
      g.fillRect(x, y, TILE, TILE);
      g.fillStyle = 'rgba(255,255,255,0.10)';
      g.fillRect(x, y, TILE, 2);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      g.fillRect(x + TILE - 1, y, 1, TILE);
      if (!solid(map, tx, ty + 1)) {   // faccia frontale: finto spessore
        g.fillStyle = '#141a22';
        g.fillRect(x, y + TILE - 11, TILE, 11);
        g.fillStyle = 'rgba(255,255,255,0.08)';
        g.fillRect(x, y + TILE - 11, TILE, 1);
        if (r > 0.6) { g.fillStyle = 'rgba(120,200,255,0.18)'; g.fillRect(x + 6, y + TILE - 7, 8, 2); }
      }
      if (t === T_GRATE) {             // presa d'aria: cornice, buio e lamelle
        g.fillStyle = '#39424e'; g.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
        g.fillStyle = '#020304'; g.fillRect(x + 5, y + 5, TILE - 10, TILE - 10);
        g.fillStyle = '#4a5562';
        const horiz = !blocked(map, tx, ty - 1) || !blocked(map, tx, ty + 1);   // lamelle di traverso al passaggio
        for (let i = 8; i < 26; i += 5) horiz ? g.fillRect(x + 5, y + i, TILE - 10, 2) : g.fillRect(x + i, y + 5, 2, TILE - 10);
        g.fillStyle = 'rgba(214,170,40,0.7)'; g.fillRect(x + 2, y + 2, 3, 3); g.fillRect(x + TILE - 5, y + TILE - 5, 3, 3);
      }
    }
  }
  if (w.def.infect) {                // materiale alieno sulle pareti, a chiazze, che cola sul pavimento
    const PAL = ['#3a1430', '#4f1b3d', '#2a0f24', '#5e2548', '#33401a'];
    for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
      if (map.tiles[ty * map.w + tx] !== T_WALL) continue;
      if (rnd2(tx >> 2, (ty >> 2) + 99) > w.def.infect || rnd2(tx, ty + 7) > 0.8) continue;
      const cx = tx * TILE + 16, cy = ty * TILE + 16;
      for (let i = 0; i < 9; i++) {
        g.fillStyle = PAL[Math.floor(rnd2(tx * 9 + i, ty) * PAL.length)];
        g.beginPath(); g.arc(cx + (rnd2(tx + i, ty * 3) - 0.5) * 40, cy + (rnd2(tx * 3, ty + i) - 0.5) * 40, 5 + rnd2(i, tx + ty) * 9, 0, 6.29); g.fill();
      }
      g.strokeStyle = 'rgba(138,154,46,0.7)'; g.lineWidth = 1.5;   // vene
      for (let i = 0; i < 3; i++) {
        const a = rnd2(tx + i * 5, ty + 31) * 6.28;
        g.beginPath(); g.moveTo(cx, cy);
        g.quadraticCurveTo(cx + Math.cos(a + 0.6) * 14, cy + Math.sin(a + 0.6) * 14, cx + Math.cos(a) * 24, cy + Math.sin(a) * 24); g.stroke();
      }
      for (let i = 0; i < 2; i++) {                               // pustole
        const px = cx + (rnd2(tx + i, ty + 51) - 0.5) * 22, py = cy + (rnd2(tx + 51, ty + i) - 0.5) * 22;
        g.fillStyle = '#c9b458'; g.beginPath(); g.arc(px, py, 3.2, 0, 6.29); g.fill();
        g.fillStyle = '#d4ff3a'; g.beginPath(); g.arc(px - 0.8, py - 0.8, 1.3, 0, 6.29); g.fill();
      }
      for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {   // tentacoli sul pavimento accanto
        if (solid(map, tx + dx, ty + dy) || rnd2(tx + dx * 13, ty + dy * 17) > 0.7) continue;
        for (let i = 1; i <= 5; i++) {
          g.fillStyle = `rgba(58,20,48,${0.85 - i * 0.13})`;
          g.beginPath(); g.arc(cx + dx * (12 + i * 7) + (rnd2(tx + i, ty) - 0.5) * 8, cy + dy * (12 + i * 7) + (rnd2(tx, ty + i) - 0.5) * 8, 6 - i * 0.8, 0, 6.29); g.fill();
        }
      }
    }
  }
  if (w.def.asteroid) {              // la roccia conficcata nello scafo, con lo squarcio bruciato intorno
    const [ax, ay, aw, ah] = w.def.asteroid;
    const cx = (ax + aw / 2) * TILE, cy = (ay + ah / 2) * TILE, rx = aw * TILE / 2, ry = ah * TILE / 2;
    for (let i = 0; i < 40; i++) {
      const a = rnd2(i, 7) * 6.28, d = 0.9 + rnd2(i, 9) * 0.8;
      g.fillStyle = `rgba(0,0,0,${0.15 + rnd2(i, 3) * 0.25})`;
      g.beginPath(); g.arc(cx + Math.cos(a) * rx * d * 1.2, cy + Math.sin(a) * ry * d, 8 + rnd2(i, 5) * 22, 0, 6.29); g.fill();
    }
    g.fillStyle = '#1c1613'; g.beginPath(); g.ellipse(cx, cy, rx * 1.3, ry * 1.12, 0, 0, 6.29); g.fill();
    for (let i = 0; i < 26; i++) {
      const a = rnd2(i, 11) * 6.28, d = rnd2(i, 13) * 0.95;
      g.fillStyle = ['#3b2f2a', '#4a3a30', '#2c2320', '#5a4636'][i % 4];
      g.beginPath(); g.arc(cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, 14 + rnd2(i, 17) * 22, 0, 6.29); g.fill();
    }
    for (let i = 0; i < 14; i++) {     // vene verdi
      const a = rnd2(i, 21) * 6.28, d = rnd2(i, 23) * 0.9;
      g.fillStyle = i % 3 ? '#5a8f29' : '#c6ff00';
      g.beginPath(); g.arc(cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d, 2 + rnd2(i, 27) * 4, 0, 6.29); g.fill();
    }
    for (let i = 0; i < 30; i++) {     // melma che cola sul pavimento
      const a = 1.57 + rnd2(i, 31) * 3.14, d = 1.1 + rnd2(i, 33) * 1.6;
      g.fillStyle = 'rgba(90,143,41,0.5)';
      g.beginPath(); g.arc(cx + Math.cos(a) * rx * d, cy + Math.sin(a) * ry * d * 0.9, 2 + rnd2(i, 37) * 5, 0, 6.29); g.fill();
    }
  }
  if (w.def.hull) {                  // oblò sulle pareti della capsula: fuori ci sono le stelle
    for (let ty = 0; ty < map.h; ty++) for (let tx = 0; tx < map.w; tx++) {
      if (map.tiles[ty * map.w + tx] !== T_WALL || (tx + ty) % 4) continue;
      if (solid(map, tx, ty + 1) && solid(map, tx, ty - 1) && solid(map, tx + 1, ty) && solid(map, tx - 1, ty)) continue;
      const cx = tx * TILE + 16, cy = ty * TILE + 12;
      g.fillStyle = '#cfd8dc'; g.beginPath(); g.arc(cx, cy, 10, 0, 6.29); g.fill();
      g.fillStyle = '#03060f'; g.beginPath(); g.arc(cx, cy, 7.5, 0, 6.29); g.fill();
      g.fillStyle = '#fff';
      for (let i = 0; i < 4; i++) g.fillRect(cx - 6 + rnd2(tx + i, ty) * 12, cy - 6 + rnd2(tx, ty + i) * 12, 1, 1);
    }
  }
  if (w.def.pod) {                   // il portello della capsula
    const x = tileC(w.def.pod[0]), y = tileC(w.def.pod[1]);
    g.fillStyle = '#eceff1'; g.beginPath(); g.ellipse(x, y, 70, 44, 0, 0, 6.29); g.fill();
    g.fillStyle = '#b0bec5'; g.beginPath(); g.ellipse(x, y + 6, 70, 38, 0, 0, 3.15); g.fill();
    g.fillStyle = '#263238'; g.beginPath(); g.ellipse(x, y, 28, 22, 0, 0, 6.29); g.fill();
    g.fillStyle = '#ffd54f'; g.beginPath(); g.ellipse(x, y, 22, 17, 0, 0, 6.29); g.fill();
    g.fillStyle = '#c62828'; g.fillRect(x - 64, y - 3, 22, 6); g.fillRect(x + 42, y - 3, 22, 6);
    g.fillStyle = '#263238'; g.font = `bold 9px ${FONT}`; g.textAlign = 'center'; g.fillText('CAPSULA 1', x, y + 3);
  }
  if (w.def.reactor) {               // il nocciolo: un blocco d'acciaio con il cuore acceso, mezzo coperto di carne
    const [qx, qy, qw, qh] = w.def.reactor, x = qx * TILE, y = qy * TILE, pw = qw * TILE, ph = qh * TILE;
    const cx = x + pw / 2, cy = y + ph / 2;
    g.fillStyle = 'rgba(128,216,255,0.10)'; g.beginPath(); g.arc(cx, cy, pw * 0.95, 0, 6.29); g.fill();
    g.fillStyle = '#10161d'; g.fillRect(x, y, pw, ph);
    g.fillStyle = '#37474f'; g.fillRect(x + 4, y + 4, pw - 8, ph - 8);
    g.fillStyle = '#10161d'; g.beginPath(); g.arc(cx, cy, ph * 0.42, 0, 6.29); g.fill();
    for (let i = 5; i > 0; i--) {
      g.fillStyle = ['#e1f5fe', '#80d8ff', '#29b6f6', '#0277bd', '#01365a'][i - 1];
      g.beginPath(); g.arc(cx, cy, ph * 0.07 * i, 0, 6.29); g.fill();
    }
    g.fillStyle = '#ffd54f';
    for (let i = 0; i < 6; i++) { g.fillRect(x + 10 + i * (pw - 26) / 5, y + 8, 6, 3); g.fillRect(x + 10 + i * (pw - 26) / 5, y + ph - 11, 6, 3); }
    const PAL = ['#3a1430', '#4f1b3d', '#2a0f24', '#5e2548', '#33401a'];
    for (let i = 0; i < 46; i++) {   // la carne che lo avvolge, più fitta in basso a destra
      const a = rnd2(i, 81) * 2.6 - 0.5, d = 0.45 + rnd2(i, 83) * 0.75;
      g.fillStyle = PAL[i % PAL.length];
      g.beginPath(); g.arc(cx + Math.cos(a) * pw * 0.5 * d, cy + Math.sin(a) * ph * 0.6 * d, 6 + rnd2(i, 87) * 12, 0, 6.29); g.fill();
    }
    for (let i = 0; i < 10; i++) {
      const a = rnd2(i, 91) * 2.4 - 0.4, d = 0.5 + rnd2(i, 93) * 0.6;
      g.fillStyle = '#c9b458'; g.beginPath(); g.arc(cx + Math.cos(a) * pw * 0.5 * d, cy + Math.sin(a) * ph * 0.6 * d, 3.5, 0, 6.29); g.fill();
    }
  }
  if (w.def.computer) {              // il computer principale: una parete di schermi
    const [qx, qy, qw, qh] = w.def.computer, x = qx * TILE, y = qy * TILE, pw = qw * TILE, ph = qh * TILE;
    g.fillStyle = '#0d1218'; g.fillRect(x, y, pw, ph);
    g.fillStyle = '#37474f'; g.fillRect(x, y, pw, 3); g.fillRect(x, y + ph - 3, pw, 3); g.fillRect(x, y, 3, ph);
    for (let i = 0; i < qh; i++) {
      const sy0 = y + i * TILE + 5, red = rnd2(i, 91) > 0.45;
      g.fillStyle = red ? '#3d0b0b' : '#0b3d2e'; g.fillRect(x + 8, sy0, pw - 16, TILE - 10);
      g.fillStyle = red ? '#ff5252' : '#69f0ae';
      for (let k = 0; k < 4; k++) g.fillRect(x + 12, sy0 + 3 + k * 5, 8 + rnd2(i, k) * (pw - 34), 2);
    }
    g.fillStyle = 'rgba(105,240,174,0.10)'; g.fillRect(x - 40, y, 40, ph);
    g.fillStyle = '#263238'; g.fillRect(x - 14, y + ph / 2 - 22, 12, 44);
    g.fillStyle = '#ffd54f'; g.fillRect(x - 11, y + ph / 2 - 16, 3, 3); g.fillRect(x - 11, y + ph / 2 + 2, 3, 3);
    g.fillStyle = '#69f0ae'; g.fillRect(x - 11, y + ph / 2 - 7, 6, 2);
  }
  if (w.def.feast) {
    const [fx, fy, , , decor] = w.def.feast, x = tileC(fx), y = tileC(fy);
    if (decor === 'corpse') {        // quel che resta del tecnico
      for (let i = 0; i < 34; i++) {
        const a = rnd2(i, 41) * 6.28, d = rnd2(i, 43) * 44;
        g.fillStyle = ['#5c0d0d', '#7a1010', '#8e1b1b', '#4a0808'][i % 4];
        g.globalAlpha = 0.85;
        g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, 4 + rnd2(i, 47) * 11, 0, 6.29); g.fill();
      }
      for (let i = 0; i < 7; i++) {  // strisciata: l'hanno trascinato fin qui
        g.globalAlpha = 0.5 - i * 0.05;
        g.fillStyle = '#7a1010'; g.beginPath(); g.arc(x + 30 + i * 16, y + 4 + rnd2(i, 53) * 8, 7 - i * 0.6, 0, 6.29); g.fill();
      }
      g.globalAlpha = 1;
      g.save(); g.translate(x, y); g.rotate(0.5);
      g.fillStyle = '#263238'; g.fillRect(-19, -6, 11, 5); g.fillRect(-17, 3, 9, 5);          // gambe (una è corta)
      g.fillStyle = '#c4621a'; g.fillRect(-9, -8, 17, 16);                                    // tuta
      g.fillStyle = '#7a1010'; g.fillRect(-4, -5, 9, 10);                                     // squarcio
      g.fillStyle = '#e8d8c0'; g.fillRect(-2, -2, 2, 6); g.fillRect(2, -3, 2, 5);             // costole
      g.fillStyle = '#c4621a'; g.fillRect(-2, -15, 5, 8); g.fillRect(4, 8, 9, 5);             // braccia
      g.fillStyle = '#eceff1'; g.fillRect(8, -6, 11, 12);                                     // casco
      g.fillStyle = '#4a0808'; g.fillRect(13, -4, 6, 8);                                      // visiera sfondata
      g.restore();
      g.fillStyle = '#883932'; g.fillRect(x + 34, y - 30, 12, 9);                             // cassetta degli attrezzi
      g.fillStyle = '#9f9f9f'; g.fillRect(x + 37, y - 32, 6, 2);
    } else {                         // nido: melma, uova
      for (let i = 0; i < 40; i++) {
        const a = rnd2(i, 61) * 6.28, d = rnd2(i, 63) * 50;
        g.fillStyle = ['#5a8f29', '#3f6b1f', '#8a9a2e', '#2e4d16'][i % 4];
        g.globalAlpha = 0.7;
        g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.85, 5 + rnd2(i, 67) * 12, 0, 6.29); g.fill();
      }
      g.globalAlpha = 1;
      for (let i = 0; i < 9; i++) {
        const a = rnd2(i, 71) * 6.28, d = rnd2(i, 73) * 14;
        const ex = x + Math.cos(a) * d, ey = y + Math.sin(a) * d;
        g.fillStyle = '#d8c9a0'; g.beginPath(); g.ellipse(ex, ey, 5, 6.5, a, 0, 6.29); g.fill();
        g.fillStyle = '#a8b83a'; g.beginPath(); g.arc(ex + 1, ey + 1, 2.2, 0, 6.29); g.fill();
      }
    }
  }
  for (const v of map.vents) {       // condotti da cui escono
    g.fillStyle = '#07090c';
    g.beginPath(); g.arc(v.x, v.y, 13, 0, 6.29); g.fill();
    g.strokeStyle = '#3d5a22'; g.lineWidth = 2;
    g.beginPath(); g.arc(v.x, v.y, 13, 0, 6.29); g.stroke();
    g.fillStyle = '#2a3340';
    for (let i = -8; i <= 8; i += 4) g.fillRect(v.x - 10, v.y + i - 1, 20, 1);
    g.fillStyle = 'rgba(90,143,41,0.55)';
    for (let i = 0; i < 7; i++) {
      const a = rnd2(v.x + i, v.y) * 6.28, d = 12 + rnd2(v.y, v.x + i) * 10;
      g.beginPath(); g.arc(v.x + Math.cos(a) * d, v.y + Math.sin(a) * d, 2 + rnd2(i, v.x) * 3, 0, 6.29); g.fill();
    }
  }
  for (const t of map.terminals) {   // terminali di bordo
    g.fillStyle = '#0d1218'; g.fillRect(t.x - 12, t.y - 12, 24, 24);
    g.fillStyle = '#37474f'; g.fillRect(t.x - 12, t.y - 12, 24, 2); g.fillRect(t.x - 12, t.y + 10, 24, 2);
    g.fillStyle = '#0b3d2e'; g.fillRect(t.x - 8, t.y - 7, 16, 11);
    g.fillStyle = '#69f0ae';
    g.fillRect(t.x - 6, t.y - 5, 8, 1); g.fillRect(t.x - 6, t.y - 2, 11, 1); g.fillRect(t.x - 6, t.y + 1, 5, 1);
    g.fillStyle = '#ffd54f'; g.fillRect(t.x + 4, t.y + 6, 3, 2);
  }
  const dc = R.decalCanvas = document.createElement('canvas');
  dc.width = map.pw; dc.height = map.ph;
  R.decalCtx = dc.getContext('2d');
  const s = w.def.starts[0];
  R.cam.x = tileC(s[0] + 1); R.cam.y = tileC(s[1] + 1); R.cam.zoom = 1.6;
}

// Sposta le macchie dalla coda della simulazione al pavimento.
function flushDecals(w) {
  const g = R.decalCtx;
  for (const d of w.decals) {
    g.globalAlpha = d.a;
    g.fillStyle = d.color;
    g.beginPath(); g.arc(d.x, d.y, d.r, 0, 6.29); g.fill();
  }
  g.globalAlpha = 1;
  w.decals.length = 0;
}

function updateCamera(w, W, H, dt) {
  const cam = R.cam, C = CFG.camera;
  if (!w.players.length) return;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of w.players) {
    x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
  }
  let z = Math.min(W / (x1 - x0 + 2 * C.margin), H / (y1 - y0 + 2 * C.margin));
  z = Math.max(C.minZoom, Math.min(C.maxZoom, z));
  const k = 1 - Math.exp(-dt * 5);
  cam.x += ((x0 + x1) / 2 - cam.x) * k;
  cam.y += ((y0 + y1) / 2 - cam.y) * k;
  cam.zoom += (z - cam.zoom) * (1 - Math.exp(-dt * 3));
}

function drawSprite(g, spr, x, y, angle, kx, ky) {
  const scale = spr.sc || 2;
  g.save();
  g.imageSmoothingEnabled = !!spr.smooth;
  g.translate(x, y);
  g.rotate(angle);
  if (kx) g.scale(kx, ky);
  g.drawImage(spr, -spr.width * scale / 2, -spr.height * scale / 2, spr.width * scale, spr.height * scale);
  g.restore();
}

// Posizioni dei droni di un giocatore (stessa formula della simulazione).
function dronesOf(p) {
  const out = [];
  for (const wp of p.weapons) {
    const def = WEAPONS[wp.id];
    if (def.kind !== 'orbit') continue;
    const L = def.levels[wp.level - 1];
    for (let i = 0; i < L.n; i++) {
      const a = (wp.a || 0) + i * 2 * Math.PI / L.n;
      out.push({ x: p.x + Math.cos(a) * L.orbit, y: p.y + Math.sin(a) * L.orbit, a });
    }
  }
  return out;
}

function light(dg, x, y, r, a) {
  const gr = dg.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(0,0,0,${a})`);
  gr.addColorStop(0.55, `rgba(0,0,0,${a * 0.8})`);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  dg.fillStyle = gr;
  dg.fillRect(x - r, y - r, 2 * r, 2 * r);
}

function fmtTime(t) {
  const s = Math.floor(t);
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

function render(w, ui) {
  const c = R.canvas, g = R.ctx, W = c.width, H = c.height, cam = R.cam;
  R.t += ui.dt;
  updateCamera(w, W, H, ui.dt);
  const z = cam.zoom, ox = W / 2 - cam.x * z, oy = H / 2 - cam.y * z;
  const sx = x => x * z + ox, sy = y => y * z + oy;
  const worldT = () => g.setTransform(z, 0, 0, z, ox, oy);
  const screenT = () => g.setTransform(1, 0, 0, 1, 0, 0);
  const vx0 = cam.x - W / 2 / z - 40, vx1 = cam.x + W / 2 / z + 40;
  const vy0 = cam.y - H / 2 / z - 40, vy1 = cam.y + H / 2 / z + 40;
  const vis = e => e.x > vx0 && e.x < vx1 && e.y > vy0 && e.y < vy1;

  screenT();
  g.fillStyle = '#05070a';
  g.fillRect(0, 0, W, H);
  g.imageSmoothingEnabled = false;
  worldT();
  g.drawImage(R.mapCanvas, 0, 0);
  g.drawImage(R.decalCanvas, 0, 0);

  // porte chiuse, del colore della loro chiave
  for (const door of w.map.doors) {
    if (door.open) continue;
    const K = KEY_COLORS[door.color];
    const x = door.tx * TILE, y = door.ty * TILE, dw = door.tw * TILE, dh = door.th * TILE, hz = dw > dh;
    g.fillStyle = K.dark; g.fillRect(x, y, dw, dh);
    g.fillStyle = K.mid; g.fillRect(x + (hz ? 2 : 4), y + (hz ? 4 : 2), dw - (hz ? 4 : 8), dh - (hz ? 8 : 4));
    g.fillStyle = K.dark;
    if (hz) for (let i = 10; i < dw - 6; i += 12) g.fillRect(x + i, y + 4, 3, dh - 8);
    else for (let i = 10; i < dh - 6; i += 12) g.fillRect(x + 4, y + i, dw - 8, 3);
    g.fillStyle = '#eceff1'; g.fillRect(x + dw / 2 - 5, y + dh / 2 - 7, 10, 14);
    g.fillStyle = K.dark; g.fillRect(x + dw / 2 - 2, y + dh / 2 - 3, 4, 6);
    g.fillStyle = Math.floor(R.t * 2) % 2 ? K.c : K.dark; g.fillRect(x + dw / 2 - 2, y + dh / 2 - 12, 4, 3);
  }

  // chiavi
  for (const k of w.pickups) {
    if (!vis(k)) continue;
    const K = KEY_COLORS[k.color], b = Math.sin(k.t * 4) * 2;
    g.globalAlpha = 0.2 + 0.1 * Math.sin(k.t * 6);
    g.fillStyle = K.c; g.beginPath(); g.arc(k.x, k.y, 20, 0, 6.29); g.fill();
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(k.x - 9, k.y + 8, 18, 3);
    g.fillStyle = K.dark; g.fillRect(k.x - 11, k.y - 7 + b, 22, 14);
    g.fillStyle = K.c; g.fillRect(k.x - 10, k.y - 6 + b, 20, 12);
    g.fillStyle = K.dark; g.fillRect(k.x - 7, k.y - 3 + b, 6, 6); g.fillRect(k.x + 2, k.y - 1 + b, 6, 2); g.fillRect(k.x + 5, k.y + 1 + b, 2, 2);
    g.fillStyle = '#ffffff'; g.fillRect(k.x - 10, k.y - 6 + b, 20, 1);
  }

  // monete
  for (const m of w.coins) {
    if (!vis(m)) continue;
    if (m.dna) {                       // punto DNA: due perline che si avvitano
      const k = Math.sin(m.t * 6) * 4;
      g.fillStyle = 'rgba(234,128,252,0.25)'; g.beginPath(); g.arc(m.x, m.y, 9, 0, 6.29); g.fill();
      g.fillStyle = '#ea80fc'; g.fillRect(m.x + k - 2, m.y - 5, 4, 4); g.fillRect(m.x - k - 2, m.y + 1, 4, 4);
      g.fillStyle = '#80d8ff'; g.fillRect(m.x - k - 2, m.y - 5, 4, 4); g.fillRect(m.x + k - 2, m.y + 1, 4, 4);
      continue;
    }
    const s = m.v > 1 ? 4 : 2.5, wob = Math.abs(Math.cos(m.t * 5));
    g.fillStyle = m.v > 1 ? '#ffe57f' : '#ffc107';
    g.fillRect(m.x - s * wob, m.y - s, 2 * s * wob + 1, 2 * s);
    g.fillStyle = '#fff8e1';
    g.fillRect(m.x - 0.5, m.y - s, 1, 2 * s);
  }

  // prese d'aria attive: melma che ribolle
  for (const v of w.map.vents) {
    if (v.sealed && vis(v)) {          // condotto sigillato: una saracinesca d'acciaio
      g.fillStyle = '#263238'; g.beginPath(); g.arc(v.x, v.y, 15, 0, 6.29); g.fill();
      g.fillStyle = '#78909c'; g.beginPath(); g.arc(v.x, v.y, 13, 0, 6.29); g.fill();
      g.fillStyle = '#263238'; g.fillRect(v.x - 13, v.y - 1.5, 26, 3); g.fillRect(v.x - 1.5, v.y - 13, 3, 26);
      g.fillStyle = '#69f0ae'; g.fillRect(v.x - 2, v.y - 2, 4, 4);
    }
    if (v.flash <= 0 || !vis(v)) continue;
    g.fillStyle = `rgba(140,220,60,${v.flash * 0.9})`;
    g.beginPath(); g.arc(v.x, v.y, 11 + (0.5 - v.flash) * 10, 0, 6.29); g.fill();
  }

  // millepiedi: le giunture fra un segmento e l'altro
  if (w.boss) {
    g.strokeStyle = '#2a0f1c'; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath();
    w.boss.segs.forEach((s, i) => { if (i) g.lineTo(s.x, s.y); else g.moveTo(s.x, s.y); });
    g.stroke();
  }

  // alieni
  for (const e of w.enemies) {
    if (!vis(e)) continue;
    const S = R.sprites.enemies[e.kind] || R.sprites.enemies.crawler;
    let f = S.seq[Math.floor(e.animT * S.fps) % S.seq.length], kx = 0, ky = 0;
    if (e.kind === 'larva') {          // pulsa sempre, anche da ferma: si allunga e si gonfia
      const k = Math.sin(w.time * 4 + e.id);
      f = S.seq[k > 0 ? 0 : S.seq.length - 1];
      kx = 1 + k * 0.18; ky = 1 - k * 0.16;
    }
    if (e.kind === 'mantis' && (e.tellT > 0 || e.rushT > 0) && S.frames.length > 2) {   // falci alzate
      f = 2;
      if (e.tellT > 0) { const k = 1 + 0.1 * Math.abs(Math.sin(w.time * 30)); kx = k; ky = k; }
    }
    if (e.kind === 'ameba') {          // si deforma di continuo
      const k = Math.sin(w.time * 6 + e.id * 1.7);
      kx = 1 + k * 0.12; ky = 1 - k * 0.12;
    }
    if (e.kind === 'polpo') {          // respira; quando carica lo sputo si gonfia
      const k = Math.sin(w.time * 5 + e.id);
      kx = 1 + k * 0.06; ky = 1 - k * 0.06;
      if (e.spitT > 0 && S.frames.length > 2) { f = 2; kx = ky = 1.15; }
    }
    if (e.spawnT > 0) {                // sta uscendo dalla presa d'aria: cresce da piccolo
      const s = 0.25 + 0.75 * Math.max(0, 1 - e.spawnT / CFG.enemy.emerge);
      kx = (kx || 1) * s; ky = (ky || 1) * s;
    }
    if (e.head) { kx = (kx || 1) * 1.45; ky = (ky || 1) * 1.45; }   // la testa del millepiedi è più grossa
    if (e.giant) {                     // larva madre: enorme, e si gonfia prima di caricare
      const sw = e.big * (e.tellT > 0 ? 1 + 0.18 * Math.abs(Math.sin(w.time * 22)) : 1);
      kx = (kx || 1) * sw; ky = (ky || 1) * sw;
      if (e.tellT > 0) { g.strokeStyle = 'rgba(255,82,82,0.8)'; g.lineWidth = 3; g.beginPath(); g.arc(e.x, e.y, e.r + 14, 0, 6.29); g.stroke(); }
    }
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath(); g.ellipse(e.x, e.y + 3, e.r * 1.2, e.r * 0.8, 0, 0, 6.29); g.fill();
    drawSprite(g, (e.flash > 0 ? S.hit : S.frames)[f], e.x, e.y, e.angle, kx, ky);
  }

  // giocatori
  for (const p of w.players) {
    g.fillStyle = 'rgba(0,0,0,0.4)';
    g.beginPath(); g.ellipse(p.x, p.y + 3, 11, 8, 0, 0, 6.29); g.fill();
    if (p.downed) g.globalAlpha = 0.55;
    else if (p.invuln > 0 && Math.floor(R.t * 16) % 2) g.globalAlpha = 0.45;
    const bob = p.moving && !p.downed ? Math.sin(p.animT * 16) * 0.8 : 0;
    drawSprite(g, R.sprites.players[p.id % PLAYER_COLORS.length], p.x, p.y + bob, p.downed ? p.facing + 1.57 : p.aim, 2);
    g.globalAlpha = 1;
    if (p.hurt > 0) {
      g.fillStyle = `rgba(255,40,40,${p.hurt * 2})`;
      g.beginPath(); g.arc(p.x, p.y, 13, 0, 6.29); g.fill();
    }
  }

  // particelle
  for (const q of w.parts) {
    if (q.fire) continue;              // il fuoco si disegna sopra il buio
    g.globalAlpha = Math.max(0, q.life / q.max);
    g.fillStyle = q.color;
    g.fillRect(q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
  }
  g.globalAlpha = 1;

  // buio e torce
  screenT();
  const d = R.dark, dg = R.darkCtx;
  if (d.width !== W || d.height !== H) { d.width = W; d.height = H; }
  dg.globalCompositeOperation = 'source-over';
  dg.clearRect(0, 0, W, H);
  dg.fillStyle = w.def.lit ? 'rgba(2,4,10,0)' : 'rgba(2,4,10,0.92)';
  dg.fillRect(0, 0, W, H);
  dg.globalCompositeOperation = 'destination-out';
  for (const p of w.players) {
    const flick = 1 + Math.sin(R.t * 13 + p.id * 2) * 0.015;
    light(dg, sx(p.x), sy(p.y), (p.downed ? 80 : CFG.player.light) * z * flick, p.downed ? 0.7 : 1);
  }
  for (const k of w.pickups) if (vis(k)) light(dg, sx(k.x), sy(k.y), 46 * z, 0.75);
  for (const t of w.map.terminals) if (vis(t)) light(dg, sx(t.x), sy(t.y), 58 * z, 0.7);
  for (const p of w.players) {
    if (p.downed) continue;
    if (p.flameT > 0) light(dg, sx(p.x + Math.cos(p.aim) * p.flameR * 0.55), sy(p.y + Math.sin(p.aim) * p.flameR * 0.55), p.flameR * 1.1 * z, 0.9);
    for (const d of dronesOf(p)) light(dg, sx(d.x), sy(d.y), 30 * z, 0.8);
  }
  for (const v of w.map.vents) if (v.flash > 0 && vis(v)) light(dg, sx(v.x), sy(v.y), 70 * z, v.flash * 1.6);
  for (const a of w.arcs) light(dg, sx(a.x), sy(a.y), (a.r + 50) * z, 0.8 * a.life / a.max);
  if (!w.def.lit) {                  // luci d'ambiente dei livelli al buio
    if (w.def.reactor) { const [qx, qy, qw, qh] = w.def.reactor; light(dg, sx((qx + qw / 2) * TILE), sy((qy + qh / 2) * TILE), 230 * z, 0.85 + 0.1 * Math.sin(R.t * 3)); }
    if (w.def.pod) light(dg, sx(tileC(w.def.pod[0])), sy(tileC(w.def.pod[1])), 190 * z, 0.9);
    for (const b of w.shots) if (vis(b)) light(dg, sx(b.x), sy(b.y), 26 * z, 0.7);
    if (w.boss && !w.boss.done && w.boss.kind === 'eyes') light(dg, sx(w.boss.segs[0].x), sy(w.boss.segs[0].y), 120 * z, 0.75);
    for (const d2 of w.map.doors) if (!d2.open && vis(d2)) light(dg, sx(d2.x), sy(d2.y), 60 * z, 0.6);
  }
  for (const a of w.booms) light(dg, sx(a.x), sy(a.y), (a.r + 90) * z, a.life / a.max);
  if (!w.players.length) light(dg, sx(cam.x), sy(cam.y), 260 * z, 0.9);
  g.drawImage(d, 0, 0);
  if (w.def.alarm && w.state === 'play') {   // sirene: la luce rossa che gira
    g.fillStyle = `rgba(255,20,20,${0.05 + 0.11 * Math.max(0, Math.sin(R.t * 3.2))})`;
    g.fillRect(0, 0, W, H);
  }

  // sopra il buio: occhi, proiettili, segnali
  worldT();
  g.fillStyle = '#d4ff3a';
  for (const e of w.enemies) {
    if (!vis(e)) continue;
    const ca = Math.cos(e.angle), sa = Math.sin(e.angle);
    if (e.kind === 'ameba') continue;
    if (e.kind === 'eyes') {           // nel buio: una costellazione di occhi
      for (let i = 0; i < 14; i++) {
        if (Math.floor(w.time * 2 + i * 0.7) % 7 === 0) continue;
        const a = rnd2(i, 5) * 6.28, d = rnd2(i, 9) * e.r * 0.85;
        g.fillRect(e.x + Math.cos(a) * d - 1.5, e.y + Math.sin(a) * d - 1.5, 3, 3);
      }
      continue;
    }
    if (e.kind === 'larva') {          // nel buio si vedono le pustole che pulsano
      g.globalAlpha = 0.45 + 0.4 * Math.sin(w.time * 4 + e.id);
      const bg = e.big || 1;
      for (const o of [-6, 0, 6]) g.fillRect(e.x + ca * o * bg - 1.5 * bg, e.y + sa * o * bg - 1.5 * bg, 3 * bg, 3 * bg);
      g.globalAlpha = 1;
      continue;
    }
    g.fillRect(e.x + ca * 10 - sa * 2.5 - 1, e.y + sa * 10 + ca * 2.5 - 1, 2, 2);
    g.fillRect(e.x + ca * 10 + sa * 2.5 - 1, e.y + sa * 10 - ca * 2.5 - 1, 2, 2);
  }
  // fuoco: dal bianco-giallo al rosso scuro mentre si allarga
  g.globalCompositeOperation = 'lighter';
  for (const q of w.parts) {
    if (!q.fire) continue;
    const k = Math.max(0, q.life / q.max), s = q.size * (1 + (1 - k) * 2.4);
    g.globalAlpha = Math.min(1, k * 2.2) * 0.8;
    g.fillStyle = k > 0.7 ? (q.sup ? '#bfe9ff' : '#fff3b0') : k > 0.45 ? '#ffb300' : k > 0.2 ? '#ff5a1f' : '#7a1f0a';
    g.beginPath(); g.arc(q.x, q.y, s, 0, 6.29); g.fill();
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  // sputi dei polipi: una goccia acida con la coda
  for (const b of w.shots) {
    g.fillStyle = 'rgba(198,255,0,0.3)'; g.beginPath(); g.arc(b.x - b.vx * 0.05, b.y - b.vy * 0.05, 4, 0, 6.29); g.fill();
    g.fillStyle = 'rgba(198,255,0,0.3)'; g.beginPath(); g.arc(b.x, b.y, 8, 0, 6.29); g.fill();
    g.fillStyle = '#c6ff00'; g.beginPath(); g.arc(b.x, b.y, 5, 0, 6.29); g.fill();
    g.fillStyle = '#f4ffb0'; g.beginPath(); g.arc(b.x - 1, b.y - 1, 2, 0, 6.29); g.fill();
  }
  // esplosioni: lampo pieno, poi l'anello che si allarga
  for (const a of w.booms) {
    const k = a.life / a.max, r = a.r * (1 - k * k * 0.6);
    g.fillStyle = a.sup ? `rgba(190,233,255,${0.55 * k})` : `rgba(255,224,130,${0.55 * k})`;
    g.beginPath(); g.arc(a.x, a.y, r, 0, 6.29); g.fill();
    g.strokeStyle = `rgba(255,112,67,${k})`; g.lineWidth = 3;
    g.beginPath(); g.arc(a.x, a.y, r, 0, 6.29); g.stroke();
  }
  // granate in volo: l'ombra a terra e la granata che fa la parabola
  for (const n of w.nades) {
    if (n.t < 0) continue;
    const k = n.t / n.dur, h = Math.sin(k * Math.PI) * 26;
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.beginPath(); g.ellipse(n.x, n.y, 4, 2.5, 0, 0, 6.29); g.fill();
    g.fillStyle = '#1b2a12'; g.beginPath(); g.arc(n.x, n.y - h, 4.5, 0, 6.29); g.fill();
    g.fillStyle = '#9ccc65'; g.beginPath(); g.arc(n.x, n.y - h, 3.3, 0, 6.29); g.fill();
    g.fillStyle = Math.floor(n.t * 14) % 2 ? '#ff5252' : '#fff'; g.fillRect(n.x - 1, n.y - h - 1, 2, 2);
  }
  // droni
  for (const p of w.players) {
    if (p.downed) continue;
    for (const d of dronesOf(p)) {
      g.fillStyle = '#11161c'; g.beginPath(); g.arc(d.x, d.y, 5.5, 0, 6.29); g.fill();
      g.fillStyle = '#90a4ae'; g.beginPath(); g.arc(d.x, d.y, 4, 0, 6.29); g.fill();
      g.fillStyle = p.color; g.fillRect(d.x - 1.5, d.y - 1.5, 3, 3);
      g.strokeStyle = 'rgba(200,230,255,0.5)'; g.lineWidth = 1;
      g.beginPath(); g.arc(d.x, d.y, 7, d.a + 1.2, d.a + 2.6); g.stroke();
    }
  }
  for (const a of w.arcs) {          // ventagli di plasma e colpi di chiave inglese
    const k = a.life / a.max;
    if (a.melee) {
      // la chiave spazza da un lato all'altro seguendo chi la impugna; dietro lascia la scia
      const x = a.p.x, y = a.p.y, full = a.half >= Math.PI;
      const a0 = a.a - a.half, a1 = a0 + 2 * a.half * (1 - k), ang = full ? a0 + 6.283 * (1 - k) : a1;
      g.strokeStyle = `rgba(236,239,241,${0.5 * k + 0.15})`; g.lineWidth = a.r * 0.42; g.lineCap = 'butt';
      g.beginPath(); g.arc(x, y, a.r * 0.74, Math.max(a0, ang - 1.3), ang); g.stroke();
      g.strokeStyle = `rgba(255,255,255,${0.9 * k})`; g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, a.r, Math.max(a0, ang - 1.0), ang); g.stroke();
      g.save(); g.translate(x, y); g.rotate(ang);
      g.fillStyle = '#263238'; g.fillRect(9, -3, a.r - 14, 6);
      g.fillStyle = '#cfd8dc'; g.fillRect(10, -2, a.r - 16, 4);
      g.fillStyle = '#263238'; g.fillRect(a.r - 11, -7, 12, 14);
      g.fillStyle = '#eceff1'; g.fillRect(a.r - 10, -6, 10, 12);
      g.fillStyle = '#263238'; g.fillRect(a.r - 5, -2.5, 6, 5);
      g.restore();
      continue;
    }
    const gr = g.createRadialGradient(a.x, a.y, 6, a.x, a.y, a.r);
    gr.addColorStop(0, `rgba(180,255,255,${0.05 * k})`);
    gr.addColorStop(0.8, `rgba(77,208,225,${0.55 * k})`);
    gr.addColorStop(1, `rgba(255,255,255,${0.9 * k})`);
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(a.x, a.y); g.arc(a.x, a.y, a.r * (1.15 - 0.15 * k), a.a - a.half, a.a + a.half); g.closePath(); g.fill();
  }
  g.lineCap = 'round';
  for (const b of w.bullets) {
    if (b.bolt) {                      // dardo della balestra: lungo, con la scia
      g.strokeStyle = 'rgba(179,157,219,0.35)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - b.vx * 0.07, b.y - b.vy * 0.07); g.stroke();
      g.strokeStyle = b.sup ? '#ffffff' : '#ede7f6'; g.lineWidth = 2.5;
      g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - b.vx * 0.026, b.y - b.vy * 0.026); g.stroke();
      continue;
    }
    g.strokeStyle = b.sup ? '#9ff3ff' : '#ffe9a8';
    g.lineWidth = b.sup ? 2.5 : 2;
    g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(b.x - b.vx * 0.018, b.y - b.vy * 0.018); g.stroke();
  }
  for (const p of w.players) {
    if (!p.downed) continue;
    g.strokeStyle = 'rgba(255,82,82,0.5)'; g.lineWidth = 2;
    g.beginPath(); g.arc(p.x, p.y, CFG.player.reviveRadius, 0, 6.29); g.stroke();
    g.strokeStyle = '#b9f6ca'; g.lineWidth = 4;
    g.beginPath(); g.arc(p.x, p.y, 18, -1.57, -1.57 + 6.283 * p.revive / CFG.player.reviveTime); g.stroke();
  }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold 9px ${FONT}`;
  for (const p of w.players) {
    if (!p.nearTerm || p.shop || p.downed) continue;
    g.fillStyle = '#000'; g.fillText('TERMINALE: A / SPAZIO / INVIO', p.x + 1, p.y - 23);
    g.fillStyle = '#69f0ae'; g.fillText('TERMINALE: A / SPAZIO / INVIO', p.x, p.y - 24);
  }
  for (const p of w.players) {
    if (!p.locked || p.downed) continue;
    const K = KEY_COLORS[p.lockColor || 'green'], msg = 'SERVE LA CHIAVE ' + K.name.toUpperCase();
    g.fillStyle = '#000'; g.fillText(msg, p.x + 1, p.y - 23);
    g.fillStyle = K.c; g.fillText(msg, p.x, p.y - 24);
  }
  for (const t of w.texts) {
    g.globalAlpha = Math.min(1, t.life * 2);
    g.fillStyle = '#000'; g.fillText(t.text, t.x + 1, t.y + 1);
    g.fillStyle = t.color; g.fillText(t.text, t.x, t.y);
  }
  g.globalAlpha = 1;

  screenT();
  drawHud(g, w, ui, W, H);
}

function drawHud(g, w, ui, W, H) {
  g.textBaseline = 'alphabetic';
  // pannelli giocatore
  w.players.forEach((p, i) => {
    const x = 14 + i * 226, y = 14, pw = 214, ph = 62;
    g.fillStyle = 'rgba(6,10,16,0.78)'; g.fillRect(x, y, pw, ph);
    g.fillStyle = p.color; g.fillRect(x, y, 4, ph);
    g.textAlign = 'left';
    g.font = `bold 14px ${FONT}`;
    g.fillStyle = p.color; g.fillText('G' + (i + 1), x + 12, y + 19);
    g.fillStyle = '#ffd54f'; g.textAlign = 'right'; g.fillText('$ ' + p.wallet, x + pw - 10, y + 19);
    g.fillStyle = '#1c2530'; g.fillRect(x + 12, y + 27, pw - 22, 9);
    g.fillStyle = p.downed ? '#b71c1c' : (p.hp < 35 ? '#ff7043' : '#66bb6a');
    g.fillRect(x + 12, y + 27, (pw - 22) * (p.downed ? p.revive / CFG.player.reviveTime : p.hp / p.maxHp), 9);
    g.textAlign = 'left'; g.font = `12px ${FONT}`;
    if (p.downed) { g.fillStyle = '#ff8a80'; g.fillText('A TERRA — serve aiuto', x + 12, y + 54); }
    else {
      let tx = x + 12;
      for (const wp of p.weapons) {
        const def = WEAPONS[wp.id], sup = wp.level === def.levels.length;
        const label = def.tag + (sup ? '★' : wp.level);
        g.fillStyle = sup ? '#ffd740' : def.color;
        g.fillText(label, tx, y + 54);
        tx += g.measureText(label).width + 12;
      }
    }
    if (p.shop) {
      const sy0 = y + ph + 6, rows = SHOP.length, rh = 19;
      g.fillStyle = 'rgba(4,16,12,0.92)'; g.fillRect(x, sy0, pw, rows * rh + 56);
      g.strokeStyle = '#69f0ae'; g.lineWidth = 1; g.strokeRect(x + 0.5, sy0 + 0.5, pw - 1, rows * rh + 55);
      const cur = SHOP[p.shop.cur];
      g.textAlign = 'left'; g.font = `11px ${FONT}`; g.fillStyle = '#80cbc4';
      g.fillText(cur.exit ? 'torna a muoverti' : cur.medkit ? 'cura ' + CFG.medkit.heal + ' punti vita' : WEAPONS[cur.weapon].desc, x + 10, sy0 + rows * rh + 46);
      g.fillStyle = '#69f0ae'; g.font = `bold 12px ${FONT}`;
      g.fillText('TERMINALE DI BORDO', x + 10, sy0 + 17);
      for (let k = 0; k < rows; k++) {
        const ry = sy0 + 28 + k * rh, it = SHOP[k], sel = k === p.shop.cur;
        if (sel) { g.fillStyle = 'rgba(105,240,174,0.18)'; g.fillRect(x + 4, ry - 2, pw - 8, rh - 2); }
        g.font = `12px ${FONT}`; g.textAlign = 'left';
        if (it.exit) { g.fillStyle = sel ? '#fff' : '#90a4ae'; g.fillText((sel ? '▶ ' : '  ') + 'Esci', x + 8, ry + 12); continue; }
        let name = 'Kit medico', price = CFG.medkit.price, col = '#b9f6ca';
        if (it.weapon) {
          const def = WEAPONS[it.weapon], lv = weaponLevel(p, it.weapon);
          name = def.name + (lv ? ' ' + (lv === def.levels.length ? '★' : lv) : '');
          price = weaponPrice(p, it.weapon); col = def.color;
          if (!lv && p.weapons.length >= MAX_WEAPON_SLOTS) price = -2;
        }
        const ok = price >= 0 && p.wallet >= price;
        g.fillStyle = ok ? (sel ? '#fff' : col || '#cfd8dc') : '#607d8b';
        g.fillText((sel ? '▶ ' : '  ') + name, x + 8, ry + 12);
        g.textAlign = 'right';
        g.fillStyle = ok ? '#ffd54f' : '#607d8b';
        g.fillText(price === -2 ? 'PIENO' : price < 0 ? 'MAX' : '$' + price, x + pw - 8, ry + 12);
      }
    }
  });

  // stato partita
  g.textAlign = 'right'; g.font = `bold 15px ${FONT}`;
  g.fillStyle = '#cfd8dc';
  g.fillText((w.def.noWaves ? '' : `ONDATA ${w.wave}   `) + `${fmtTime(w.time)}   ☠ ${w.kills}`, W - 16, 32);
  g.fillStyle = '#ea80fc';
  g.fillText('DNA ' + (ui.dna || 0), W - 16, 54);
  if (w.def.goal && w.players.length && w.state === 'play') {   // obiettivo del momento
    const next = w.map.doors.find(d => !d.open);
    let goal = w.def.goal, kc = null;
    if (w.seal) goal = w.def.sealText ? w.def.sealText.goal : 'Resistete: i condotti si stanno chiudendo';
    else if (w.boss && !w.boss.done) goal = w.def.bossGoal;
    else if (next) { kc = KEY_COLORS[next.color]; goal = (w.keys[next.color] ? 'Apri la porta ' : 'Trova la chiave ') + kc.name; }
    g.font = `13px ${FONT}`; g.fillStyle = kc ? kc.c : '#69f0ae';
    g.fillText('▸ ' + goal, W - 16, 76);
    if (kc && w.keys[next.color]) {    // la chiave in mano
      const kx = W - 16 - g.measureText('▸ ' + goal).width - 26;
      g.fillRect(kx, 66, 18, 11); g.fillStyle = kc.dark; g.fillRect(kx + 3, 69, 5, 5);
    }
  }
  if (w.def.timer && w.players.length && w.state === 'play') {   // conto alla rovescia dell'autodistruzione
    const low = w.timer < 60;
    g.textAlign = 'center'; g.font = `bold ${low ? 44 : 34}px ${FONT}`;
    g.fillStyle = '#000'; g.fillText(fmtTime(Math.ceil(w.timer)), W / 2 + 2, 44);
    g.fillStyle = low && Math.floor(R.t * 4) % 2 ? '#fff' : '#ff5252'; g.fillText(fmtTime(Math.ceil(w.timer)), W / 2, 42);
    g.font = `bold 11px ${FONT}`; g.fillStyle = '#ff8a80'; g.fillText('AUTODISTRUZIONE', W / 2, 58);
    g.textAlign = 'right';
  }
  if (w.seal && w.state === 'play') {  // avanzamento della sigillatura
    const bw = Math.min(520, W * 0.5), bx = (W - bw) / 2, by = H - 44, k = 1 - Math.max(0, w.seal.t) / w.seal.total;
    g.fillStyle = 'rgba(6,10,16,0.8)'; g.fillRect(bx - 3, by - 3, bw + 6, 18);
    g.fillStyle = '#12352a'; g.fillRect(bx, by, bw, 12);
    g.fillStyle = '#69f0ae'; g.fillRect(bx, by, bw * k, 12);
    g.textAlign = 'center'; g.font = `bold 12px ${FONT}`; g.fillStyle = '#b9f6ca';
    g.fillText((w.def.sealText ? w.def.sealText.bar : 'SIGILLATURA CONDOTTI') + '  ' + Math.ceil(Math.max(0, w.seal.t)) + ' s', W / 2, by - 8);
    g.textAlign = 'right';
  }
  if (w.boss && !w.boss.done && w.state === 'play') {  // vita del boss
    const bw = Math.min(520, W * 0.5), bx = (W - bw) / 2, by = H - 44, k = bossHp(w) / w.boss.maxHp;
    g.fillStyle = 'rgba(6,10,16,0.8)'; g.fillRect(bx - 3, by - 3, bw + 6, 18);
    g.fillStyle = '#4a1c2f'; g.fillRect(bx, by, bw, 12);
    g.fillStyle = '#d81b60'; g.fillRect(bx, by, bw * k, 12);
    g.textAlign = 'center'; g.font = `bold 12px ${FONT}`; g.fillStyle = '#f8bbd0';
    g.fillText(w.def.bossName, W / 2, by - 8);
  }

  g.textAlign = 'center';
  if (w.banner) {
    g.globalAlpha = Math.min(1, w.banner.t);
    g.font = `bold 44px ${FONT}`;
    g.fillStyle = '#000'; g.fillText(w.banner.text, W / 2 + 3, H * 0.28 + 3);
    g.fillStyle = '#c6ff00'; g.fillText(w.banner.text, W / 2, H * 0.28);
    g.globalAlpha = 1;
  }

  const hint = 'SPAZIO = entra con WASD   ·   INVIO = entra con le frecce   ·   A = entra col controller';
  const padHint = ui.pads ? `Controller collegati: ${ui.pads}` : 'Nessun controller rilevato: premi un tasto sul pad per farlo vedere al browser';

  if (!w.players.length) {
    g.fillStyle = 'rgba(2,4,8,0.6)'; g.fillRect(0, 0, W, H);
    g.font = `bold 64px ${FONT}`; g.fillStyle = '#c6ff00';
    g.fillText('CARICO VIVO', W / 2, H * 0.4);
    g.font = `16px ${FONT}`; g.fillStyle = '#90a4ae';
    g.fillText(w.def.name, W / 2, H * 0.4 + 34);
    g.font = `bold 16px ${FONT}`; g.fillStyle = '#eceff1';
    g.fillText(hint, W / 2, H * 0.62);
    g.font = `14px ${FONT}`; g.fillStyle = '#90a4ae';
    g.fillText(padHint, W / 2, H * 0.62 + 28);
    g.fillText('Ti muovi e basta: le armi colpiscono da sole. Le armi si comprano ai terminali, il resto con il DNA. P / Start = pausa.', W / 2, H * 0.62 + 56);
  } else if (w.state === 'over') {
    g.fillStyle = 'rgba(40,0,0,0.6)'; g.fillRect(0, 0, W, H);
    g.font = `bold 56px ${FONT}`; g.fillStyle = '#ff5252';
    g.fillText(w.blown ? w.def.overText : 'TUTTI A TERRA', W / 2, H * 0.42);
    g.font = `18px ${FONT}`; g.fillStyle = '#eceff1';
    g.fillText(`Ondata ${w.wave} · ${fmtTime(w.time)} · ${w.kills} abomini eliminati`, W / 2, H * 0.42 + 40);
    g.fillText('SPAZIO / INVIO / A per riprovare il livello', W / 2, H * 0.42 + 76);
  } else if (w.state === 'won') {
    g.fillStyle = 'rgba(0,24,12,0.72)'; g.fillRect(0, 0, W, H);
    g.font = `bold 56px ${FONT}`; g.fillStyle = '#69f0ae';
    g.fillText(w.def.win.title, W / 2, H * 0.34);
    g.font = `18px ${FONT}`; g.fillStyle = '#eceff1';
    g.fillText(w.def.win.text, W / 2, H * 0.34 + 44);
    g.fillStyle = '#90a4ae';
    g.fillText(`${fmtTime(w.time)} · ${w.kills} abomini eliminati`, W / 2, H * 0.34 + 84);
    g.fillStyle = '#ea80fc';
    g.fillText(`DNA raccolto: ${w.dna}   ·   DNA totale: ${ui.dna || 0}`, W / 2, H * 0.34 + 112);
    g.fillStyle = '#eceff1';
    g.fillText(ui.next ? 'SPAZIO / INVIO / A per il ' + ui.next : 'SPAZIO / INVIO / A', W / 2, H * 0.34 + 160);
  } else if (ui.paused) {
    g.fillStyle = 'rgba(2,4,8,0.55)'; g.fillRect(0, 0, W, H);
    g.font = `bold 48px ${FONT}`; g.fillStyle = '#eceff1';
    g.fillText('PAUSA', W / 2, H / 2);
  } else if (w.players.length < MAX_PLAYERS && w.time < 12 && !w.boss) {
    g.font = `13px ${FONT}`; g.fillStyle = 'rgba(207,216,220,0.7)';
    g.fillText(hint, W / 2, H - 18);
  }
}
