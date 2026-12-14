'use strict';
// Dispositivi di ingresso: un giocatore = un dispositivo.
//   kb1  = WASD        (entra con SPAZIO)
//   kb2  = frecce      (entra con INVIO)
//   padN = controller  (entra con A o Start; Start poi mette in pausa)

const Input = (function () {
  const keys = new Set();
  let pressed = new Set();
  const padPrev = {};
  const BLOCK = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  const padNav = {};

  addEventListener('keydown', e => {
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
    if (BLOCK.has(e.code)) e.preventDefault();
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  function axis(neg, pos) { return (keys.has(pos) ? 1 : 0) - (keys.has(neg) ? 1 : 0); }

  function pads() {
    return navigator.getGamepads ? Array.from(navigator.getGamepads()).filter(g => g && g.connected) : [];
  }

  const down = (gp, i) => !!(gp.buttons[i] && gp.buttons[i].pressed);

  function padReader(index) {
    return () => {
      const gp = navigator.getGamepads()[index];
      if (!gp || !gp.connected) return { x: 0, y: 0 };
      let x = gp.axes[0] || 0, y = gp.axes[1] || 0;
      if (Math.hypot(x, y) < 0.22) { x = 0; y = 0; }
      if (down(gp, 14)) x = -1;
      if (down(gp, 15)) x = 1;
      if (down(gp, 12)) y = -1;
      if (down(gp, 13)) y = 1;
      return { x, y };
    };
  }

  const readers = {
    kb1: () => ({ x: axis('KeyA', 'KeyD'), y: axis('KeyW', 'KeyS') }),
    kb2: () => ({ x: axis('ArrowLeft', 'ArrowRight'), y: axis('ArrowUp', 'ArrowDown') }),
  };

  // Da chiamare una volta per frame: chi ha premuto "entra" e chi "pausa".
  function poll() {
    const joins = [], pauses = [];
    // per i menu: uno scatto per pressione, da tastiera o da qualunque controller
    const nav = { dx: 0, dy: 0, god: pressed.has('KeyG') };
    if (pressed.has('ArrowUp') || pressed.has('KeyW')) nav.dy = -1;
    if (pressed.has('ArrowDown') || pressed.has('KeyS')) nav.dy = 1;
    if (pressed.has('ArrowLeft') || pressed.has('KeyA')) nav.dx = -1;
    if (pressed.has('ArrowRight') || pressed.has('KeyD')) nav.dx = 1;
    for (const gp of pads()) {
      const r = padReader(gp.index)(), prev = padNav[gp.index] || { x: 0, y: 0 };
      const x = r.x > 0.5 ? 1 : r.x < -0.5 ? -1 : 0, y = r.y > 0.5 ? 1 : r.y < -0.5 ? -1 : 0;
      if (x && x !== prev.x) nav.dx = x;
      if (y && y !== prev.y) nav.dy = y;
      padNav[gp.index] = { x, y };
    }
    if (pressed.has('Space')) joins.push('kb1');
    if (pressed.has('Enter') || pressed.has('NumpadEnter')) joins.push('kb2');
    if (pressed.has('KeyP') || pressed.has('Escape')) pauses.push('kb');
    for (const gp of pads()) {
      const id = 'pad' + gp.index, prev = padPrev[id] || {};
      const a = down(gp, 0), s = down(gp, 9);
      if (a && !prev.a) joins.push(id);
      if (s && !prev.s) pauses.push(id);
      padPrev[id] = { a, s };
    }
    pressed = new Set();
    return { joins, pauses, nav };
  }

  // Un tasto di ingresso tenuto giù da chiunque (serve a saltare l'introduzione).
  function anyHeld() {
    if (keys.has('Space') || keys.has('Enter') || keys.has('NumpadEnter') || keys.has('Escape')) return true;
    return pads().some(gp => down(gp, 0) || down(gp, 1) || down(gp, 9));
  }

  return {
    poll, anyHeld,
    reader: id => readers[id] || padReader(+id.slice(3)),
    padCount: () => pads().length,
  };
})();
