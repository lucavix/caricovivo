// Sonda: nel livello 4 i mostri arrivano ai giocatori o si incastrano nelle prese d'aria?
// uso: node .memory/grate_probe.js [nogrates]
const fs = require('fs'), vm = require('vm'), path = require('path');
const ctx = vm.createContext({ console, Math, Date });
let src = ['config', 'map', 'entities'].map(f => fs.readFileSync(path.join(__dirname, '..', 'js', f + '.js'), 'utf8')).join('\n');
src += `
;(function () {
  const def = Object.assign({}, LEVEL_4); if (${process.argv[2] === 'nogrates'}) def.grates = [];
  const w = createWorld(def); w.god = true;
  const p = addPlayer(w, 't', () => ({ x: 0, y: 0 }));
  p.weapons.forEach(q => q.cd = 1e9);                    // non spara: contiamo solo chi arriva
  p.x = tileC(40); p.y = tileC(14);                      // anello di mezzo, lato nord
  let last = new Map(), out = [];
  for (let k = 1; k <= 90 * 60; k++) {
    p.weapons.forEach(q => q.cd = 1e9);
    updateWorld(w, 1 / 60);
    if (k % (15 * 60) === 0) {
      let inGrate = 0, near = 0, still = 0;
      for (const e of w.enemies) {
        if (w.map.tiles[Math.floor(e.y / TILE) * w.map.w + Math.floor(e.x / TILE)] === T_GRATE) inGrate++;
        if (Math.hypot(e.x - p.x, e.y - p.y) < 120) near++;
        const o = last.get(e.id); if (o && Math.hypot(e.x - o[0], e.y - o[1]) < 20 && Math.hypot(e.x - p.x, e.y - p.y) > 120) still++;
        last.set(e.id, [e.x, e.y]);
      }
      out.push('t=' + k / 60 + ' alieni=' + w.enemies.length + ' vicini=' + near + ' in presa=' + inGrate + ' fermi lontani=' + still);
    }
  }
  console.log(out.join('\\n'));
})();`;
vm.runInContext(src, ctx);
