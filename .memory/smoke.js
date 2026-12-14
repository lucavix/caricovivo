// Prova della simulazione senza browser. Uso: node .memory/smoke.js [secondi] [giocatori] [god|super|-] [livello]
// (god = immortali, super = immortali con armi al massimo, livello = 1 o 2)
// Carica config/map/entities in un contesto isolato, fa giocare dei bot e controlla che nulla si rompa.
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..', 'js');
const ctx = vm.createContext({ console, Math });
for (const f of ['config.js', 'map.js', 'entities.js'])
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });

const secs = +process.argv[2] || 90, nPlayers = +process.argv[3] || 2, god = (process.argv[4] || '').replace('-', ''), lvl = (+process.argv[5] || 1) - 1;
const out = vm.runInContext(`(function (secs, nPlayers, god, lvl) {
  const rows = [];
  // mappe in ASCII e controlli di forma, per tutti i livelli
  for (const def of LEVELS) {
    const w = createWorld(def);
    rows.push(def.name);
    const r0 = rows.length;
    for (let y = 0; y < w.map.h; y++) {
      let s = '';
      for (let x = 0; x < w.map.w; x++) s += ' .#D'[w.map.tiles[y * w.map.w + x]];
      rows.push(s);
    }
    const mark = (list, ch) => { for (const [x, y] of list) {
      if (solid(w.map, x, y)) throw new Error(def.name + ': marcatore ' + ch + ' dentro un muro: ' + x + ',' + y);
      rows[r0 + y] = rows[r0 + y].slice(0, x) + ch + rows[r0 + y].slice(x + 1); } };
    mark(def.starts, 'P'); mark(def.vents, 'V'); mark(def.terminals, 'T'); mark(def.keys, 'K'); if (def.boss) mark([def.boss], 'B');
    if (def.feast) mark([def.feast], 'F'); if (def.final) mark([def.final], 'X');
    if (def.keys.length !== def.doors.filter(d => d[4] !== def.bossDrop).length) throw new Error(def.name + ': chiavi e porte non corrispondono');
    for (const e of w.enemies) if (circleHits(w.map, e.x, e.y, e.r)) throw new Error(def.name + ': banchetto dentro un muro');
    // Si aprono le porte nell'ordine: prima di aprirne una si devono raggiungere la sua chiave e il suo davanti,
    // ma non la chiave dopo né la stanza finale.
    const src = def.starts.map(([x, y]) => ({ x: tileC(x), y: tileC(y) }));
    const reach = (x, y) => w.map.flow[y * w.map.w + x] >= 0;
    const goalTile = def.final || def.boss;
    def.doors.forEach((d, i) => {
      computeFlow(w.map, src, true);
      if (!solid(w.map, d[0], d[1])) throw new Error(def.name + ': la porta ' + d[4] + ' non chiude');
      const key = d[4] === def.bossDrop ? def.boss : def.keys.find(k => k[2] === d[4]);   // la chiave del boss cade dov'è lui
      if (!key || !reach(key[0], key[1])) throw new Error(def.name + ': chiave ' + d[4] + ' irraggiungibile');
      const md = w.map.doors[i];
      if (!alongside(md)) throw new Error(def.name + ': non si arriva davanti alla porta ' + d[4]);
      if (def.keys[i + 1] && reach(def.keys[i + 1][0], def.keys[i + 1][1])) throw new Error(def.name + ': la chiave dopo si prende senza aprire');
      if (reach(goalTile[0], goalTile[1])) throw new Error(def.name + ': la stanza finale si raggiunge senza chiave ' + d[4]);
      openDoor(w.map, md);
    });
    function alongside(md) {
      for (let y = md.ty - 1; y <= md.ty + md.th; y++) for (let x = md.tx - 1; x <= md.tx + md.tw; x++)
        if (x >= 0 && y >= 0 && reach(x, y)) return true;
      return false;
    }
    computeFlow(w.map, src, true);
    for (const [x, y] of [...def.vents, ...def.terminals, goalTile])
      if (!reach(x, y)) throw new Error(def.name + ': punto irraggiungibile ' + x + ',' + y);
  }
  const w = createWorld(LEVELS[lvl]);
  // terminale: apri, compra corazza e sparachiodi, sali di grado, rifiuta senza soldi, esci
  { const s = createWorld(LEVEL_1); let iy = 0;
    const p = addPlayer(s, 't', () => ({ x: 0, y: iy }));
    if (p.weapons.length !== 1 || p.weapons[0].id !== 'wrench') throw new Error('arma di partenza errata');
    const step = act => { p.act = !!act; updateWorld(s, 1 / 60); };
    const at = f => { p.shop.cur = SHOP.findIndex(f); };
    p.x = s.map.terminals[0].x; p.y = s.map.terminals[0].y + 20; p.wallet = 30;
    step(true); if (!p.shop) throw new Error('il terminale non si apre');
    if (SHOP.some(i => !i.weapon && !i.exit && !i.medkit)) throw new Error('al terminale solo armi e kit medico');
    p.wallet = 20; p.hp = 30; at(i => i.medkit);
    step(true); if (p.hp !== 80 || p.wallet !== 5) throw new Error('kit medico errato');
    p.wallet = 10; at(i => i.weapon === 'nailgun');
    step(true); if (weaponLevel(p, 'nailgun') || p.wallet !== 10) throw new Error('ha comprato senza soldi');
    p.wallet = 75; at(i => i.weapon === 'nailgun');
    step(true); if (weaponLevel(p, 'nailgun') !== 1 || p.wallet !== 45) throw new Error('acquisto arma errato');
    step(true); if (weaponLevel(p, 'nailgun') !== 2 || p.wallet !== 0) throw new Error('grado arma errato');
    p.wallet = 999; p.weapons.push({ id: 'welder', level: 1, cd: 9 }, { id: 'drones', level: 1, cd: 9 });
    at(i => i.weapon === 'flamer'); step(true); if (weaponLevel(p, 'flamer') || p.wallet !== 999) throw new Error('ha superato i 4 slot');
    at(i => i.exit); step(true); if (p.shop) throw new Error('il terminale non si chiude'); }

  // chiave inglese: colpisce e spinge un alieno vicino, non uno lontano
  { const s = createWorld(LEVEL_PROTO);
    const p = addPlayer(s, 't', () => ({ x: 0, y: 0 }));
    s.waveTimer = 999; s.spawnTimer = 999; s.wave = 1; p.weapons[0].cd = 0;
    const mk = (id, dx) => ({ id, kind: 'crawler', x: p.x + dx, y: p.y, r: 10, hp: 100, speed: 0, dmg: 0, atkCd: 9, angle: 0, animT: 0, flash: 0, dead: false });
    s.enemies.push(mk(9001, 40), mk(9002, 90));
    for (let k = 0; k < 5; k++) updateWorld(s, 1 / 60);
    if (s.enemies[0].hp !== 78 || !(s.enemies[0].x > p.x + 45) || s.enemies[1].hp !== 100) throw new Error('chiave inglese errata');
    if (!s.arcs.length || !s.arcs[0].melee) throw new Error('manca il colpo da disegnare'); }

  // banchetto: fermi finché il giocatore è lontano, svegli quando si avvicina
  for (const def of LEVELS.filter(d => d.feast)) {
    const s = createWorld(def);
    const p = addPlayer(s, 't', () => ({ x: 0, y: 0 }));
    s.waveTimer = 9999; s.spawnTimer = 9999; p.invuln = 999;
    const n = s.enemies.length, x0 = s.enemies[0].x;
    for (let k = 0; k < 120; k++) updateWorld(s, 1 / 60);
    if (n !== def.feast[2] || s.enemies.some(e => !e.feed) || s.enemies[0].x !== x0) throw new Error('il banchetto non sta fermo');
    p.x = s.enemies[0].x + 120; p.y = s.enemies[0].y;
    for (let k = 0; k < 60; k++) { p.invuln = 9; updateWorld(s, 1 / 60); }
    if (s.enemies.some(e => e.feed) || s.enemies[0].x === x0) throw new Error('il banchetto non si sveglia'); }

  // ogni livello: senza chiave ogni porta resta chiusa; con la chiave si apre; boss o sigillatura; vittoria
  for (const def of LEVELS) {
    const s = createWorld(def);
    const p = addPlayer(s, 't', () => ({ x: 0, y: 0 }));
    s.waveTimer = 9999; s.spawnTimer = 9999; s.enemies.length = 0;
    p.invuln = 999; p.weapons = [];
    const tryDoor = d => {
      const side = d.tw > d.th ? [0, 50] : [-50, 0];
      p.x = d.x + side[0]; p.y = d.y + side[1];
      if (circleHits(s.map, p.x, p.y, p.r)) { p.x = d.x - side[0]; p.y = d.y - side[1]; }
      for (let k = 0; k < 10; k++) updateWorld(s, 1 / 60);
      if (d.open || (s.boss && !s.boss.done) || !p.locked || p.lockColor !== d.color) throw new Error(def.name + ': porta ' + d.color + ' aperta senza chiave');
      const k = s.pickups.find(o => o.color === d.color), px = p.x, py = p.y;
      p.x = k.x; p.y = k.y; updateWorld(s, 1 / 60);
      if (!s.keys[d.color] || s.pickups.indexOf(k) >= 0) throw new Error('chiave non raccolta');
      p.x = px; p.y = py; updateWorld(s, 1 / 60);
      if (!d.open) throw new Error(def.name + ': la porta ' + d.color + ' non si apre');
    };
    for (const d of s.map.doors) if (d.color !== def.bossDrop) tryDoor(d);
    if (def.timer && Math.abs(s.timer - def.timer) > 2) throw new Error('timer errato');
    if (def.bossStart) for (let k = 0; k < def.bossStart * 60 + 5; k++) updateWorld(s, 1 / 60);
    if (def.boss) {
      if (!s.boss) throw new Error(def.name + ': niente boss');
      if (s.boss.kind === 'eyes' || s.boss.kind === 'mother') { p.x = s.boss.segs[0].x - 150; p.y = s.boss.segs[0].y; }
      const n = s.boss.segs.length, hx0 = s.boss.segs[0].x;
      let bites = 0; s.onSfx = n => { if (n === 'hurt') bites++; };
      for (let k = 0; k < 1500; k++) { p.invuln = 0; p.hp = 100; updateWorld(s, 1 / 60); }
      s.onSfx = null;
      const h = s.boss.segs[0];
      if (!bites) throw new Error(def.name + ': il boss non colpisce mai un giocatore fermo');
      if (s.boss.kind !== 'eyes' && Math.abs(h.x - hx0) < 40) throw new Error('il boss non si muove');
      if (s.boss.kind === 'eyes' && (h.x !== hx0 || !s.enemies.some(e => e.kind === 'polpo'))) throw new Error('agglomerato errato');
      if (s.boss.kind === 'mother' && s.enemies.length < 100) throw new Error('poche amebe: ' + s.enemies.length);
      rows.push(def.bossName + ': vita ' + s.boss.maxHp + ', colpi a un giocatore fermo in 25 s: ' + bites + ', alieni in campo ' + s.enemies.length);
      if (s.boss.kind === 'chain') {
        for (let i = 1; i < n; i++) { const a = s.boss.segs[i - 1], b = s.boss.segs[i];
          if (Math.hypot(a.x - b.x, a.y - b.y) > CFG.boss.gap + 0.5) throw new Error('catena spezzata'); }
        damageEnemy(s, s.boss.segs[3], 9999, 0, 0); damageEnemy(s, s.boss.segs[0], 9999, 0, 0);
        updateWorld(s, 1 / 60);
        if (s.boss.segs.length !== n - 2 || !s.boss.segs[0].head) throw new Error('la catena non si accorcia');
      } else if (s.enemies.length < 3) throw new Error('la larva madre non partorisce');
      const before = s.enemies.length;
      if (s.boss.kind === 'eyes') { const e = s.boss.segs[0], h0 = e.hp;      // corazza: 16 -> 6, 100 -> 90, 4 -> 1
        damageEnemy(s, e, 16, 0, 0); damageEnemy(s, e, 100, 0, 0); damageEnemy(s, e, 4, 0, 0);
        if (Math.abs(h0 - e.hp - 97) > 1e-6) throw new Error('corazza errata: ' + (h0 - e.hp)); }
      if (s.boss.kind === 'mother') { const e = s.boss.segs[0], h0 = e.hp;    // tetto: in 2 secondi non più di 3 volte il tetto
        for (let k = 0; k < 120; k++) { p.invuln = 9; damageEnemy(s, e, 5000, 0, 0); updateWorld(s, 1 / 60); }
        if (h0 - e.hp > e.dpsCap * 3 || h0 - e.hp < e.dpsCap) throw new Error('tetto di danno errato: ' + (h0 - e.hp)); }
      for (const e of s.boss.segs.slice()) { e.armor = 0; e.dpsCap = 0; damageEnemy(s, e, 9999999, 0, 0); }
      for (let k = 0; k < 200 && s.state === 'play'; k++) { p.invuln = 9; updateWorld(s, 1 / 60); }
      if (s.boss.kind === 'giant' && s.enemies.length < before - 1 + CFG.giant.burst) throw new Error('la larva madre non scoppia');
    }
    if (def.bossDrop) { p.invuln = 999; tryDoor(s.map.doors.find(d => d.color === def.bossDrop)); }
    if (def.final) {
      if (s.state !== 'play') throw new Error('vittoria prima del punto finale');
      p.x = tileC(def.final[0]); p.y = tileC(def.final[1]); updateWorld(s, 1 / 60);
      if (def.seal) {
        if (!s.seal || s.state !== 'play') throw new Error('la sigillatura non parte');
        s.spawnTimer = 0; let peak = 0;
        for (let k = 0; k < def.seal * 60 + 30 && s.state === 'play'; k++) { p.invuln = 9; updateWorld(s, 1 / 60); peak = Math.max(peak, s.enemies.length); }
        if (!def.sealText && s.map.vents.some(v => !v.sealed)) throw new Error('condotti rimasti aperti');
        rows.push(def.name + ': sigillatura ' + def.seal + ' s, picco di ' + peak + ' alieni con un giocatore');
      }
    }
    if (s.boss && s.boss.kind === 'mother' && s.enemies.some(e => !e.dead && e.kind === 'ameba')) throw new Error('amebe sopravvissute alla madre');
    if (s.state !== 'won') throw new Error(def.name + ': niente vittoria: ' + s.state); }

  // le ondate continuano da un livello all'altro
  { const s = createWorld(LEVEL_2, null, 3);
    addPlayer(s, 't', () => ({ x: 0, y: 0 })).invuln = 999;
    if (s.wave !== 3) throw new Error('ondata non portata avanti');
    for (let k = 0; k < (s.D.firstWave + 0.5) * 60; k++) updateWorld(s, 1 / 60);
    if (s.wave !== 4) throw new Error('la prima ondata del livello dovrebbe essere la 4, è la ' + s.wave);
    if (createWorld(LEVEL_6, null, 3).wave !== 8 || createWorld(LEVEL_6, null, 11).wave !== 11) throw new Error('ondata minima del livello 6 errata'); }

  // prese d'aria nelle pareti: ogni cunicolo collega due pavimenti, ci passano gli alieni e non i giocatori
  for (const def of LEVELS.filter(d => d.grates)) {
    const m = buildMap(def);
    for (const [gx, gy, gw, gh] of def.grates) {
      const ends = gw > gh ? [[gx - 1, gy], [gx + gw, gy]] : [[gx, gy - 1], [gx, gy + gh]];
      if (Math.min(gw, gh) !== 1 || ends.some(([x, y]) => solid(m, x, y))) throw new Error(def.name + ': presa aria cieca in ' + gx + ',' + gy);
      for (let y = gy; y < gy + gh; y++) for (let x = gx; x < gx + gw; x++) if (m.tiles[y * m.w + x] !== T_GRATE) throw new Error('presa aria coperta');
    }
  }
  { const s = createWorld(LEVEL_4);
    let iy = -1;
    const p = addPlayer(s, 't', () => ({ x: 0, y: iy }));
    s.waveTimer = 9999; s.spawnTimer = 9999; s.enemies.length = 0;
    p.x = tileC(33); p.y = tileC(13);                      // anello di mezzo, sotto la presa d'aria 33,9
    for (let k = 0; k < 120; k++) { p.invuln = 9; updateWorld(s, 1 / 60); }
    if (p.y < 11 * TILE) throw new Error('il giocatore entra nella presa aria');
    iy = 0; p.y = tileC(14);
    const e = makeEnemy(s, 'larva', tileC(33), tileC(6)); e.spawnT = 0;   // anello esterno, dall'altra parte del muro
    let through = false;
    for (let k = 0; k < 600 && !through; k++) { p.invuln = 9; p.weapons.forEach(q => q.cd = 9); updateWorld(s, 1 / 60); through = e.y > 11 * TILE; }
    if (!through) throw new Error('la larva non passa dalla presa aria: ' + (e.y / TILE).toFixed(1));
    if (lineClear(s.map, tileC(33), tileC(6), tileC(33), tileC(13))) throw new Error('si vede attraverso la presa aria'); }

  // autodistruzione: scaduto il tempo è finita
  { const s = createWorld(LEVEL_5);
    const p = addPlayer(s, 't', () => ({ x: 0, y: 0 }));
    s.timer = 0.5; for (let k = 0; k < 40; k++) { p.invuln = 9; updateWorld(s, 1 / 60); }
    if (s.state !== 'over' || !s.blown) throw new Error('il timer non fa esplodere la nave'); }

  // mantide: a tiro si ferma, poi scatta e arriva addosso
  { const s = createWorld(LEVEL_PROTO);
    const p = addPlayer(s, 't', () => ({ x: 0, y: 0 }));
    s.waveTimer = 999; s.spawnTimer = 999; p.weapons = []; p.invuln = 0;
    const e = makeEnemy(s, 'mantis', p.x + 110, p.y); e.spawnT = 0;
    let told = false, rushed = false;
    for (let k = 0; k < 120; k++) { updateWorld(s, 1 / 60); told = told || e.tellT > 0; rushed = rushed || e.rushT > 0; }
    if (!told || !rushed || p.hp >= p.maxHp) throw new Error('la mantide non salta: ' + told + ' ' + rushed + ' ' + p.hp); }

  // polipo: sputa verso il giocatore fermo e lo colpisce; lo sputo non passa i muri
  { const s = createWorld(LEVEL_PROTO);
    const p = addPlayer(s, 't', () => ({ x: 0, y: 0 }));
    s.waveTimer = 999; s.spawnTimer = 999; p.weapons = []; p.invuln = 0;
    const e = makeEnemy(s, 'polpo', p.x + 140, p.y); e.spawnT = 0; e.spitCd = 0;
    let shots = 0;
    for (let k = 0; k < 150; k++) { updateWorld(s, 1 / 60); shots = Math.max(shots, s.shots.length); }
    if (!shots || p.hp !== p.maxHp - 16 || Math.abs(e.x - (p.x + 140)) > 1) throw new Error('polipo errato: ' + shots + ' ' + p.hp + ' ' + e.x);
    s.shots.push({ x: 5, y: 5, vx: 100, vy: 0, dmg: 1, life: 3 }); updateWorld(s, 1 / 60);
    if (s.shots.some(b => b.x < 40)) throw new Error('lo sputo attraversa i muri'); }

  // granata: colpisce gli alieni nel raggio, non quelli fuori, mai il giocatore
  { const s = createWorld(LEVEL_PROTO);
    const p = addPlayer(s, 't', () => ({ x: 0, y: 0 }));
    s.waveTimer = 999; s.spawnTimer = 999; p.weapons = [{ id: 'grenade', level: 1, cd: 0 }]; p.invuln = 0;
    const mk = (id, dx, dy) => ({ id, kind: 'crawler', x: p.x + dx, y: p.y + dy, r: 10, hp: 1000, speed: 0, dmg: 0, atkCd: 9, angle: 0, animT: 0, flash: 0, dead: false });
    s.enemies.push(mk(9001, 30, 0), mk(9002, 60, 0), mk(9003, 30, 110));
    for (let k = 0; k < 50; k++) updateWorld(s, 1 / 60);
    if (s.enemies[0].hp !== 960 || s.enemies[1].hp !== 960 || s.enemies[2].hp !== 1000 || p.hp !== p.maxHp || !s.booms.length) throw new Error('granata errata: ' + s.enemies.map(e => e.hp)); }

  // attributi del DNA
  { const m = metaZero(); m.str = 8; m.spd = 10; m.con = 10; m.res = 5; m.ref = 20; m.vis = 20;
    const s = createWorld(LEVEL_PROTO, m);
    let ix = 1;
    const p = addPlayer(s, 't', () => ({ x: ix, y: 0 }));
    s.waveTimer = 999; s.spawnTimer = 999;
    if (p.maxHp !== 300 || p.hp !== 300) throw new Error('costituzione errata');
    p.invuln = 0; damagePlayer(s, p, 100); if (Math.abs(p.hp - 240) > 1e-6) throw new Error('resistenza errata: ' + p.hp);
    const x0 = p.x; p.weapons = []; updateWorld(s, 1 / 60);
    if (Math.abs((p.x - x0) - 150 * 1.5 / 60) > 1e-6) throw new Error('velocità errata');
    ix = 0; p.weapons = [{ id: 'wrench', level: 1, cd: 0 }];
    s.enemies.push({ id: 9001, kind: 'crawler', x: p.x + 40, y: p.y, r: 10, hp: 1000, speed: 0, dmg: 0, atkCd: 9, angle: 0, animT: 0, flash: 0, dead: false });
    updateWorld(s, 1 / 60);
    if (Math.abs(s.enemies[0].hp - (1000 - 22 * 1.4)) > 1e-6) throw new Error('forza errata: ' + s.enemies[0].hp);
    if (Math.abs(p.weapons[0].cd - 0.6 * Math.pow(0.95, 20)) > 1e-6) throw new Error('riflessi errati');
    if (metaCost(META[0], 0) !== 3 || metaCost(META[0], 8) !== -1 || metaTotal(META[4], 20) !== 64) throw new Error('costi errati'); }

  // il personaggio passa da un livello all'altro con armi, potenziamenti e monete
  { const a = createWorld(LEVEL_1), p = addPlayer(a, 't', () => ({ x: 0, y: 0 }));
    p.weapons.push({ id: 'flamer', level: 3, cd: 0 }); p.wallet = 77;
    const q = addPlayer(createWorld(LEVEL_2), 't', () => ({ x: 0, y: 0 }), savePlayer(p));
    if (q.weapons.length !== 2 || q.weapons[1].level !== 3 || q.wallet !== 77) throw new Error('salvataggio errato'); }

  // saldatore: un alieno davanti deve prendere danno
  { const s = createWorld(LEVEL_PROTO);
    const p = addPlayer(s, 't', () => ({ x: 0, y: 0 }));
    p.weapons = [{ id: 'welder', level: 1, cd: 0 }];
    s.wave = 1; s.waveTimer = 999; s.spawnTimer = 999;
    s.enemies.push({ id: 9999, x: p.x + 50, y: p.y, r: 10, hp: 100, speed: 0, dmg: 0, atkCd: 9, angle: 0, animT: 0, flash: 0, dead: false });
    for (let k = 0; k < 5; k++) updateWorld(s, 1 / 60);   // il ventaglio dura 0,16 s
    if (s.enemies[0].hp !== 86 || !s.arcs.length) throw new Error('il saldatore non colpisce'); }

  // balestra, droni, lanciafiamme: un alieno fermo a destra deve prendere danno da ciascuna
  for (const id of ['crossbow', 'drones', 'flamer']) {
    const s = createWorld(LEVEL_PROTO);
    const p = addPlayer(s, 't', () => ({ x: 0, y: 0 }));
    p.weapons = [{ id, level: 1, cd: 0 }];
    s.wave = 1; s.waveTimer = 999; s.spawnTimer = 999;
    s.enemies.push({ id: 9999, x: p.x + 44, y: p.y, r: 10, hp: 1000, speed: 0, dmg: 0, atkCd: 9, angle: 0, animT: 0, flash: 0, dead: false });
    for (let k = 0; k < 30; k++) updateWorld(s, 1 / 60);
    if (!(s.enemies[0].hp < 1000)) throw new Error('arma senza effetto: ' + id);
    rows.push(id + ': 1000 -> ' + s.enemies[0].hp.toFixed(1) + ' in mezzo secondo'); }

  const bot = () => { let tx = 0, ty = 0, timer = 0; return (w, p) => {
    let fx = 0, fy = 0;
    for (const e of w.enemies) { const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy);
      if (d < 110 && d > 0.1) { fx += dx / d / d; fy += dy / d / d; } }
    if (fx || fy) { const m = Math.hypot(fx, fy); return { x: fx / m - fy / m * 0.5, y: fy / m + fx / m * 0.5 }; }
    timer -= 1 / 60; if (timer <= 0) { timer = 3; const a = Math.random() * 6.28; tx = Math.cos(a); ty = Math.sin(a); }
    return { x: tx, y: ty }; }; };
  for (let i = 0; i < nPlayers; i++) addPlayer(w, 'bot' + i, bot());

  // tutti i condotti devono poter raggiungere i giocatori
  computeFlow(w.map, w.players);

  let maxEnemies = 0, steps = 0, downs = 0, revives = 0, t0 = Date.now();
  w.onSfx = n => { if (n === 'down') downs++; if (n === 'revive') revives++; };
  for (let i = 0; i < secs * 60 && w.state === 'play'; i++) {
    if (god) for (const p of w.players) { p.invuln = 9; if (god === 'super') { p.weapons[0].level = 5; if (p.weapons.length < 2) p.weapons.push({ id: 'nailgun', level: 5, cd: 0 }); } }
    updateWorld(w, 1 / 60); steps++;
    maxEnemies = Math.max(maxEnemies, w.enemies.length);
    for (const o of [...w.players, ...w.enemies, ...w.bullets, ...w.coins])
      if (!Number.isFinite(o.x) || !Number.isFinite(o.y)) throw new Error('coordinata non finita');
    for (const o of [...w.players, ...w.enemies.filter(e => !e.chain || e.head)])
      if (circleHits(w.map, o.x, o.y, o.r - 0.5, w.enemies.includes(o) && !o.giant)) throw new Error('entità dentro un muro');   // gli alieni piccoli possono stare nelle prese d'aria, i giocatori no
  }
  return { map: rows.join('\\n'), state: w.state, time: w.time.toFixed(1), wave: w.wave, kills: w.kills,
    maxEnemies, downs, revives, dna: w.dna, msPerStep: ((Date.now() - t0) / steps).toFixed(3),
    players: w.players.map(p => ({ hp: p.hp, wallet: p.wallet, downed: p.downed, lv: p.weapons[0].level })) };
})`, ctx)(secs, nPlayers, god, lvl);

console.log(out.map);
delete out.map;
console.log(JSON.stringify(out, null, 1));
