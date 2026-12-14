'use strict';
// Schermate a 8 bit fuori dalla partita: banca del DNA e god mode. Stessa tela 320×180 dell'introduzione.

const Screens = (function () {
  const BW = 320, BH = 180, C = Intro.C, T = Intro.pixText;
  const buf = document.createElement('canvas');
  buf.width = BW; buf.height = BH;
  const b = buf.getContext('2d');
  const R = (x, y, w, h, c) => { b.fillStyle = c; b.fillRect(Math.round(x), Math.round(y), w, h); };
  const right = (str, x, y, sc, c) => T(b, str, x - str.length * 6 * sc + sc, y, sc, c);

  function blit(g, W, H) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const sc = Math.min(W / BW, H / BH);
    g.imageSmoothingEnabled = false;
    g.drawImage(buf, Math.round((W - BW * sc) / 2), Math.round((H - BH * sc) / 2), Math.round(BW * sc), Math.round(BH * sc));
  }

  // doppia elica che gira: prima il filamento dietro, poi i pioli, poi quello davanti
  function helix(cx, t) {
    const A = 24, PAIR = [[C.red, C.lgreen], [C.yellow, C.lblue], [C.lgreen, C.red], [C.cyan, C.pink]];
    const pt = y => { const ph = y * 0.085 + t * 1.6; return [Math.sin(ph) * A, Math.cos(ph)]; };
    for (let pass = 0; pass < 3; pass++) for (let y = 2; y < BH - 2; y += 2) {
      const [dx, depth] = pt(y);
      if (pass === 1) {
        if (y % 8) continue;
        const pr = PAIR[(y / 8) % 4 | 0], x1 = cx + dx, x2 = cx - dx, m = (x1 + x2) / 2;
        R(Math.min(x1, m), y, Math.abs(x1 - m) + 1, 1, pr[0]); R(Math.min(x2, m), y, Math.abs(x2 - m) + 1, 1, pr[1]);
        continue;
      }
      for (const s of [1, -1]) {
        const front = depth * s > 0;
        if (front !== (pass === 2)) continue;
        const col = s > 0 ? (front ? C.pink : C.red) : (front ? C.cyan : C.blue);
        if (front) { R(cx + dx * s - 2, y - 1, 4, 3, col); R(cx + dx * s - 1, y - 1, 1, 1, C.white); }
        else R(cx + dx * s - 1, y, 2, 2, col);
      }
    }
  }

  // st = { bank, lv, cur, t, go }  — cur da 0 a META.length (l'ultima voce è "go")
  function dna(g, W, H, st) {
    R(0, 0, BW, BH, C.black);
    for (let i = 0; i < 40; i++) {     // pulviscolo
      const v = Math.sin(i * 91.7) * 43758.5; const fx = (v - Math.floor(v)) * BW, fy = ((i * 37 + st.t * (4 + i % 5)) % BH);
      R(fx, BH - fy, 1, 1, i % 3 ? C.dgrey : C.blue);
    }
    helix(40, st.t);
    T(b, 'BANCA DEL DNA', 84, 6, 2, C.lgreen);
    right(String(st.bank), 314, 4, 3, C.white);
    T(b, 'PUNTI DNA', 84, 25, 1, C.grey);
    right('DISPONIBILI', 314, 28, 1, C.grey);
    R(84, 35, 230, 1, C.dgrey);
    META.forEach((a, i) => {
      const y = 41 + i * 18, lv = st.lv[a.id], cost = metaCost(a, lv), sel = st.cur === i;
      if (sel) { R(80, y - 3, 236, 18, C.blue); T(b, '>', 74, y, 1, C.white); }
      T(b, a.name, 84, y, 1, sel ? C.white : C.lgrey);
      const pw = a.max > 10 ? 3 : 6;
      for (let k = 0; k < a.max; k++) R(166 + k * (pw + 1), y, pw, 7, k < lv ? C.lgreen : C.dgrey);
      if (cost < 0) right('MAX', 314, y, 1, C.yellow);
      else right(cost + ' DNA', 314, y, 1, cost <= st.bank ? C.white : C.red);
      const tot = metaTotal(a, lv);
      T(b, lv ? 'ORA ' + (a.neg ? '-' : '+') + tot + a.unit : 'NESSUN BONUS', 84, y + 8, 1, sel ? C.cyan : C.grey);
      right(lv + '/' + a.max, 314, y + 8, 1, sel ? C.cyan : C.grey);
    });
    const gy = 41 + META.length * 18, gsel = st.cur === META.length;
    R(80, gy - 2, 236, 12, gsel ? C.green : C.dgrey);
    T(b, (gsel ? '> ' : '  ') + st.go, 84, gy + 1, 1, gsel ? C.white : C.lgrey);
    T(b, gsel ? 'SI TORNA A BORDO' : META[st.cur].desc + ' - VALE PER TUTTI', 84, 163, 1, C.yellow);
    T(b, 'SU/GIU SCEGLI - A/SPAZIO/INVIO COMPRA', 84, 172, 1, C.dgrey);
    blit(g, W, H);
  }

  // rows = [{ label, value, head }]; le righe con head sono titoli e non si selezionano
  function god(g, W, H, rows, cur, t) {
    R(0, 0, BW, BH, C.black);
    R(0, 0, BW, 16, C.red);
    T(b, 'GOD MODE', 6, 1, 2, C.yellow);
    right('G CHIUDE', 314, 5, 1, C.white);
    let x = 8, y = 22;
    rows.forEach((r, i) => {
      if (r.col) { x = 168; y = 22; }
      if (r.head) { T(b, r.head, x, y + 2, 1, C.lgreen); R(x, y + 10, 144, 1, C.green); y += 13; return; }
      const sel = i === cur;
      if (sel) R(x - 4, y - 2, 152, 11, C.blue);
      T(b, (sel ? '>' : ' ') + r.label, x - 2, y, 1, sel ? C.white : C.lgrey);
      if (r.value !== undefined) right((sel ? '< ' : '') + r.value + (sel ? ' >' : ''), x + 144, y, 1, sel ? C.yellow : C.cyan);
      y += 11;
    });
    T(b, 'SU/GIU SCEGLI - SINISTRA/DESTRA CAMBIA - PER TUTTI', 8, 172, 1, C.dgrey);
    blit(g, W, H);
  }

  return { dna, god };
})();
