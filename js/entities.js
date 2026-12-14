'use strict';
// Simulazione: giocatori, alieni, proiettili, monete, casse. Nessun accesso al DOM.

let _nextId = 1;
const HCELL = 48;
const GORE = ['#3f6b1f', '#5a8f29', '#2e4d16', '#7a2038'];
const PUS = ['#c9b458', '#a8b83a', '#d8c9a0', '#7a2038', '#8a9a2e'];
const SLIME = ['#4dd0e1', '#26a69a', '#b2ebf2', '#00838f'];
const EYEGORE = ['#7a1010', '#8e1b1b', '#5a1f3f', '#e8d8c0', '#c9b458'];
const BIGR = 60;       // margine di ricerca per gli alieni enormi

// meta = livelli degli attributi permanenti comprati con il DNA (vedi META in config.js)
// wave = ondata a cui si era arrivati nel livello prima: si riparte da lì
function createWorld(def, meta, wave) {
  const w = {
    def, map: buildMap(def),
    meta: meta || metaZero(), god: false,
    players: [], enemies: [], bullets: [], shots: [], coins: [], pickups: [], parts: [], texts: [], arcs: [], nades: [], booms: [],
    decals: [],            // macchie da dipingere sul pavimento (le consuma il renderer)
    banner: null,
    time: 0, kills: 0, wave: 0,
    D: Object.assign({}, CFG.director, def.director),   // ondate di questo livello
    waveTimer: 0, spawnTimer: 2, flowTimer: 0, pending: 0, ventTimer: 0,
    keys: {}, boss: null, seal: null, dna: 0, endT: 0,
    state: 'play',         // 'play' | 'over' | 'won'
    hash: new Map(),
    onSfx: null,
  };
  w.waveTimer = w.D.firstWave;
  w.wave = Math.max(def.startWave || 0, wave || 0);
  w.timer = def.timer || 0;
  for (const [kx, ky, color] of def.keys || []) w.pickups.push({ kind: 'key', color, x: tileC(kx), y: tileC(ky), t: 0 });
  if (def.feast) {                     // alieni fermi a mangiare, in cerchio
    const [fx, fy, n, kind] = def.feast, x = tileC(fx), y = tileC(fy);
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + 0.3, e = makeEnemy(w, kind, x + Math.cos(a) * 37, y + Math.sin(a) * 32);
      e.spawnT = 0; e.feed = { x, y }; e.angle = a + Math.PI;
    }
  }
  return w;
}

function sfx(w, name) { if (w.onSfx) w.onSfx(name); }
function alivePlayers(w) { return w.players.filter(p => !p.downed); }
// Attributi permanenti: forza, riflessi, costituzione.
function dmgMul(w) { return 1 + 0.05 * w.meta.str; }
function cdMul(w) { return Math.pow(0.95, w.meta.ref); }
function playerMaxHp(w) { return CFG.player.maxHp + 20 * w.meta.con; }

function addDecal(w, x, y, r, color, a) {
  if (w.decals.length > 400) w.decals.shift();
  w.decals.push({ x, y, r, color, a });
}

function addText(w, x, y, text, color) {
  w.texts.push({ x, y, text, color, life: 1.4 });
}

// ---------- giocatori ----------

// save = { weapons, wallet } portati dal livello prima (se manca: personaggio nuovo)
function addPlayer(w, device, input, save) {
  const i = w.players.length;
  const r = CFG.player.r;
  let x, y;
  const mates = alivePlayers(w);
  if (mates.length) {
    x = mates[0].x; y = mates[0].y;
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4;
      const nx = mates[0].x + Math.cos(a) * 30, ny = mates[0].y + Math.sin(a) * 30;
      if (!circleHits(w.map, nx, ny, r)) { x = nx; y = ny; break; }
    }
  } else {
    const s = w.def.starts[i % w.def.starts.length];
    x = tileC(s[0]); y = tileC(s[1]);
  }
  const p = {
    id: i, device, input, color: PLAYER_COLORS[i % PLAYER_COLORS.length],
    x, y, r, hp: playerMaxHp(w), maxHp: playerMaxHp(w),
    wallet: 0, facing: 0, aim: 0, aimHold: 0, moving: false, animT: 0,
    downed: false, revive: 0, invuln: 1.5, hurt: 0,
    weapons: [{ id: CFG.startWeapon, level: 1, cd: 0.3 }],
    act: false, shop: null, nearTerm: false, flameT: 0, flameR: 0,
  };
  if (save) {
    p.weapons = save.weapons.map(o => ({ id: o.id, level: o.level, cd: 0.3 }));
    p.wallet = save.wallet;
  }
  w.players.push(p);
  return p;
}

function savePlayer(p) {
  return { weapons: p.weapons.map(o => ({ id: o.id, level: o.level })), wallet: p.wallet };
}

function damagePlayer(w, p, dmg) {
  if (p.downed || p.invuln > 0 || w.god) return;
  p.hp -= dmg * (1 - 0.08 * w.meta.res);
  p.invuln = CFG.player.invuln;
  p.hurt = 0.25;
  for (let i = 0; i < 3; i++)
    addDecal(w, p.x + (Math.random() - 0.5) * 22, p.y + (Math.random() - 0.5) * 22, 2 + Math.random() * 4, '#8e1b1b', 0.75);
  if (p.hp <= 0) {
    p.hp = 0; p.downed = true; p.revive = 0; p.shop = null;
    for (let i = 0; i < 10; i++)
      addDecal(w, p.x + (Math.random() - 0.5) * 34, p.y + (Math.random() - 0.5) * 34, 4 + Math.random() * 9, '#7a1010', 0.8);
    addText(w, p.x, p.y - 18, 'A TERRA!', '#ff5252');
    sfx(w, 'down');
  } else sfx(w, 'hurt');
}

function findTarget(w, p, range) {
  const cands = [];
  const r2 = range * range;
  forNear(w, p.x, p.y, range, e => {
    if (e.dead) return;
    const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
    if (d < r2) cands.push([d, e]);
  });
  cands.sort((a, b) => a[0] - b[0]);
  const n = Math.min(cands.length, 8);
  for (let i = 0; i < n; i++) {
    const e = cands[i][1];
    if (lineClear(w.map, p.x, p.y, e.x, e.y)) return e;
  }
  return null;
}

function fireArc(w, p, def, L, a) {
  forNear(w, p.x, p.y, L.range + BIGR, e => {
    if (e.dead) return;
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
    if (d > L.range + e.r) return;
    if (L.half < Math.PI) {
      let da = Math.atan2(dy, dx) - a;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      if (Math.abs(da) > L.half) return;
    }
    if (!lineClear(w.map, p.x, p.y, e.x, e.y)) return;
    if (L.push) pushEnemy(w, e, dx / d * L.push, dy / d * L.push);
    damageEnemy(w, e, L.dmg * dmgMul(w), dx / d * 300, dy / d * 300);
  });
  const life = def.melee ? 0.2 : 0.16;
  w.arcs.push({ x: p.x, y: p.y, a, half: L.half, r: L.range, life, max: life, melee: !!def.melee, p });
}

// Voci del terminale: armi (dalla meno cara), kit medico, uscita. Gli attributi fisici si comprano con il DNA.
const SHOP = [
  ...Object.keys(WEAPONS).sort((a, b) => WEAPONS[a].price - WEAPONS[b].price).map(id => ({ weapon: id })),
  { medkit: true },
  { exit: true },
];

function buyMedkit(w, p) {
  const M = CFG.medkit;
  if (p.wallet < M.price || p.hp >= p.maxHp) { sfx(w, 'deny'); return false; }
  p.wallet -= M.price;
  p.hp = Math.min(p.maxHp, p.hp + M.heal);
  addText(w, p.x, p.y - 22, '+' + M.heal + ' VITA', '#b9f6ca');
  sfx(w, 'buy');
  return true;
}

function weaponLevel(p, id) {
  const wp = p.weapons.find(o => o.id === id);
  return wp ? wp.level : 0;
}

// Prezzo per comprare l'arma o salire di un grado; -1 se è già al massimo.
function weaponPrice(p, id) {
  const def = WEAPONS[id], lv = weaponLevel(p, id);
  return lv >= def.levels.length ? -1 : Math.round(def.price * (1 + CFG.weaponStep * lv));
}

function buyWeapon(w, p, id) {
  const def = WEAPONS[id], price = weaponPrice(p, id);
  let wp = p.weapons.find(o => o.id === id);
  if (price < 0 || p.wallet < price) { sfx(w, 'deny'); return false; }
  if (!wp && p.weapons.length >= MAX_WEAPON_SLOTS) { addText(w, p.x, p.y - 22, 'SLOT PIENI', '#ff8a80'); sfx(w, 'deny'); return false; }
  p.wallet -= price;
  if (wp) wp.level++;
  else { wp = { id, level: 1, cd: 0 }; p.weapons.push(wp); }
  const sup = wp.level === def.levels.length;
  addText(w, p.x, p.y - 22, sup ? def.superName.toUpperCase() + '!' : def.name + ' Lv' + wp.level, sup ? '#ffd740' : '#e0f7fa');
  sfx(w, sup ? 'super' : 'buy');
  return true;
}

// Il terminale non ferma il gioco: mentre compri stai fermo, ma le armi continuano a sparare.
function updateShop(w, p, inp) {
  const s = p.shop, n = SHOP.length;
  const dir = inp.y > 0.5 ? 1 : inp.y < -0.5 ? -1 : 0;
  if (dir && dir !== s.prev) s.cur = (s.cur + dir + n) % n;
  s.prev = dir;
  if (p.act) {
    const it = SHOP[s.cur];
    if (it.exit) p.shop = null;
    else if (it.medkit) buyMedkit(w, p);
    else buyWeapon(w, p, it.weapon);
  }
}

// Droni: orbitano e colpiscono a contatto; ogni alieno può essere colpito al massimo ogni 0,3 secondi.
function updateDrones(w, p, wp, L, dt) {
  wp.a = (wp.a || 0) + L.spin * dt;
  for (let i = 0; i < L.n; i++) {
    const a = wp.a + i * 2 * Math.PI / L.n;
    const x = p.x + Math.cos(a) * L.orbit, y = p.y + Math.sin(a) * L.orbit;
    forNear(w, x, y, 12 + BIGR, e => {
      if (e.dead || e.orbT > w.time) return;
      const rr = e.r + 8;
      if ((e.x - x) ** 2 + (e.y - y) ** 2 > rr * rr) return;
      e.orbT = w.time + 0.3 * cdMul(w);
      const ox = e.x - p.x, oy = e.y - p.y, d = Math.hypot(ox, oy) || 1;
      pushEnemy(w, e, ox / d * 6, oy / d * 6);                 // lo spinge via
      damageEnemy(w, e, L.dmg * dmgMul(w), ox / d * 250, oy / d * 250);
    });
  }
}

function burnEnemy(w, e, dmg) {
  if (e.feed) wakeFeast(w);
  e.hp -= armored(e, dmg);
  if (e.hp <= 0) killEnemy(w, e, 0, 0);
}

function fireFlame(w, p, wp, L, target, isSuper) {
  const a = Math.atan2(target.y - p.y, target.x - p.x);
  wp.cd = 0.1 * cdMul(w);
  p.aim = a; p.aimHold = 0.5;
  p.flameT = 0.2; p.flameR = L.range;
  forNear(w, p.x, p.y, L.range + BIGR, e => {
    if (e.dead) return;
    const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
    if (d > L.range + e.r) return;
    let da = Math.atan2(dy, dx) - a;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    if (Math.abs(da) > L.half + 0.1) return;
    if (!lineClear(w.map, p.x, p.y, e.x, e.y)) return;
    e.burn = L.burn; e.burnDps = Math.max(e.burnDps || 0, L.burnDps * dmgMul(w));
    burnEnemy(w, e, L.dmg * dmgMul(w));
  });
  for (let i = 0; i < L.puffs; i++) {
    const fa = a + (Math.random() - 0.5) * 2 * L.half, sp = 240 + Math.random() * 120, life = L.range / sp;
    w.parts.push({ x: p.x + Math.cos(a) * 14, y: p.y + Math.sin(a) * 14, vx: Math.cos(fa) * sp, vy: Math.sin(fa) * sp,
      life, max: life, color: '#ffb300', size: 3, stain: false, fire: true, sup: isSuper });
  }
  sfx(w, 'flame');
}

function fireWeapon(w, p, wp, target) {
  const def = WEAPONS[wp.id], L = def.levels[wp.level - 1];
  const facing = def.aim === 'facing';
  const base = facing ? p.facing : Math.atan2(target.y - p.y, target.x - p.x);
  const isSuper = wp.level === def.levels.length;
  wp.cd = L.cd * cdMul(w);
  if (!facing) { p.aim = base; p.aimHold = 0.5; }
  if (def.kind === 'arc') { fireArc(w, p, def, L, base); sfx(w, def.sfx || 'zap'); return; }
  if (def.kind === 'grenade') {        // una sul bersaglio, le altre (ai gradi alti) lì intorno
    for (let i = 0; i < L.n; i++) {
      const oa = Math.random() * 6.283, od = i ? 30 + Math.random() * 30 : 0;
      w.nades.push({ x0: p.x, y0: p.y, x1: target.x + Math.cos(oa) * od, y1: target.y + Math.sin(oa) * od,
        x: p.x, y: p.y, t: -i * 0.08, dur: def.fly, dmg: L.dmg * dmgMul(w), radius: L.radius, sup: isSuper });
    }
    sfx(w, 'throw');
    return;
  }
  for (let i = 0; i < L.n; i++) {
    const a = base + (i - (L.n - 1) / 2) * L.spread + (Math.random() - 0.5) * 0.04;
    w.bullets.push({
      x: p.x + Math.cos(a) * 14, y: p.y + Math.sin(a) * 14,
      vx: Math.cos(a) * def.speed, vy: Math.sin(a) * def.speed,
      dmg: L.dmg * dmgMul(w), pierce: L.pierce, bounce: L.bounce, life: 1.1, hits: [], sup: isSuper, bolt: facing,
    });
  }
  sfx(w, def.sfx || 'shoot');
}

function updatePlayer(w, p, dt) {
  const C = CFG.player;
  p.invuln = Math.max(0, p.invuln - dt);
  p.hurt = Math.max(0, p.hurt - dt);
  p.locked = Math.max(0, (p.locked || 0) - dt);

  if (p.downed) {
    const helped = w.players.some(o => o !== p && !o.downed &&
      (o.x - p.x) ** 2 + (o.y - p.y) ** 2 < C.reviveRadius * C.reviveRadius);
    p.revive = helped ? p.revive + dt : Math.max(0, p.revive - dt * 0.5);
    if (p.revive >= C.reviveTime) {
      p.downed = false; p.revive = 0; p.hp = Math.round(p.maxHp * C.reviveHp); p.invuln = 2;
      addText(w, p.x, p.y - 18, 'IN PIEDI!', '#b9f6ca');
      sfx(w, 'revive');
    }
    return;
  }

  const inp = p.input(w, p);
  p.nearTerm = w.map.terminals.some(t => (t.x - p.x) ** 2 + (t.y - p.y) ** 2 < 40 * 40);
  let ix = inp.x, iy = inp.y;
  if (p.shop) { updateShop(w, p, inp); ix = iy = 0; }
  else if (p.act && p.nearTerm) { p.shop = { cur: 0, prev: 0 }; sfx(w, 'pickup'); }
  p.act = false;
  const m = Math.hypot(ix, iy);
  if (m > 1) { ix /= m; iy /= m; }
  p.moving = m > 0.15;
  if (p.moving) {
    const speed = C.speed * (1 + 0.05 * w.meta.spd);
    let dx = ix * speed * dt, dy = iy * speed * dt;
    // Guinzaglio: non ci si allontana troppo dal gruppo.
    if (w.players.length > 1) {
      let cx = 0, cy = 0, n = 0;
      for (const o of w.players) if (o !== p) { cx += o.x; cy += o.y; n++; }
      cx /= n; cy /= n;
      const d0 = Math.hypot(p.x - cx, p.y - cy), d1 = Math.hypot(p.x + dx - cx, p.y + dy - cy);
      if (d1 > CFG.camera.leash && d1 > d0) { dx = 0; dy = 0; }
    }
    moveCircle(w.map, p, dx, dy);
    p.facing = Math.atan2(iy, ix);
    p.animT += dt;
  }

  p.flameT = Math.max(0, p.flameT - dt);
  for (const wp of p.weapons) {
    const wdef = WEAPONS[wp.id], L = wdef.levels[wp.level - 1];
    if (wdef.kind === 'orbit') { updateDrones(w, p, wp, L, dt); continue; }
    wp.cd -= dt;
    if (wp.cd > 0) continue;
    const target = findTarget(w, p, wdef.range || L.range + (wdef.melee ? 8 : 0));
    if (!target) { wp.cd = 0.06; continue; }
    if (wdef.kind === 'flame') fireFlame(w, p, wp, L, target, wp.level === wdef.levels.length);
    else fireWeapon(w, p, wp, target);
  }
  p.aimHold -= dt;
  if (p.aimHold <= 0) p.aim = p.facing;
}

// ---------- alieni ----------

function hkey(cx, cy) { return cx * 4096 + cy; }

function rebuildHash(w) {
  const h = w.hash;
  h.clear();
  for (const e of w.enemies) {
    const k = hkey(Math.floor(e.x / HCELL), Math.floor(e.y / HCELL));
    let a = h.get(k);
    if (!a) { a = []; h.set(k, a); }
    a.push(e);
  }
}

function forNear(w, x, y, rad, fn) {
  const x0 = Math.floor((x - rad) / HCELL), x1 = Math.floor((x + rad) / HCELL);
  const y0 = Math.floor((y - rad) / HCELL), y1 = Math.floor((y + rad) / HCELL);
  for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
    const a = w.hash.get(hkey(cx, cy));
    if (a) for (let i = 0; i < a.length; i++) fn(a[i]);
  }
}

// I segmenti del millepiedi non si spostano a spinte: li muove la catena.
// Nemmeno la larva gigante: pesa troppo.
function pushEnemy(w, e, dx, dy) { if (!e.chain && !e.giant && !e.fixed) moveCircle(w.map, e, dx, dy, true); }

function makeEnemy(w, kind, x, y) {
  const K = ENEMIES[kind];
  const e = {
    id: _nextId++, kind, x, y, r: K.r,
    hp: Math.round(K.hp * Math.pow(w.D.hpGrowth, w.wave)),
    speed: K.speed + Math.random() * K.speedVar + Math.min(w.wave, 15) * K.speedWave,
    dmg: K.dmg, atkCd: 0, angle: Math.random() * 6.28, animT: Math.random(), flash: 0, dead: false,
    spawnT: CFG.enemy.emerge,
  };
  w.enemies.push(e);
  return e;
}

function wakeFeast(w) {
  let any = false;
  for (const e of w.enemies) if (e.feed) { e.feed = null; any = true; }
  if (any) sfx(w, 'screech');
}

function spawnEnemy(w) {
  if (w.enemies.length >= CFG.enemy.cap) return false;
  const alive = alivePlayers(w), D = w.D;
  const far = [];
  let best = null, bestD = -1;
  for (const v of w.map.vents) {
    if (w.wave < v.from || v.sealed) continue;
    if (w.map.flow[Math.floor(v.y / TILE) * w.map.w + Math.floor(v.x / TILE)] < 0) continue;   // dietro una porta chiusa: non serve
    let d = Infinity;
    for (const p of alive) d = Math.min(d, Math.hypot(p.x - v.x, p.y - v.y));
    if (d > 300) far.push(v);
    if (d > bestD) { bestD = d; best = v; }
  }
  const v = far.length ? far[Math.floor(Math.random() * far.length)] : best;
  if (!v) return false;
  v.flash = 0.5;
  let kind = w.def.kinds ? w.def.kinds[0] : 'crawler';
  for (const id in ENEMIES) {
    const k = ENEMIES[id];
    if (w.def.kinds && w.def.kinds.indexOf(id) < 0) continue;
    if (k.share && w.wave >= k.fromWave &&
        Math.random() < Math.min(D.shareMax, k.share + (w.wave - k.fromWave) * D.shareGrowth)) kind = id;
  }
  makeEnemy(w, kind, v.x + (Math.random() - 0.5) * 16, v.y + (Math.random() - 0.5) * 16);
  return true;
}

function director(w, dt) {
  if (w.def.noWaves) return;
  const D = w.D, n = w.wave;
  const scale = (0.6 + 0.4 * w.players.length) * (w.seal ? CFG.seal.rate : 1);
  if (!w.boss) w.waveTimer -= dt;      // con il millepiedi in campo le ondate non crescono più
  if (w.waveTimer <= 0) {
    w.wave++;
    w.waveTimer = D.waveEvery;
    const k = w.wave;
    w.pending += Math.round((D.burst[0] + D.burst[1] * k + D.burst[2] * k * k) * scale);
    w.banner = { text: 'ONDATA ' + w.wave, t: 2.5 };
    sfx(w, 'wave');
  }
  if (w.wave === 0) return;
  // La vampata non compare di colpo: esce in fila dalle prese d'aria.
  w.ventTimer -= dt;
  if (w.pending > 0 && w.ventTimer <= 0) {
    w.ventTimer = Math.max(0.03, 0.08 - n * 0.003);
    if (spawnEnemy(w)) w.pending--;
  }
  w.spawnTimer -= dt;
  if (w.spawnTimer <= 0) {
    w.spawnTimer = Math.max(D.trickle.min, D.trickle.start * Math.pow(D.trickle.decay, n)) / scale;
    spawnEnemy(w);
  }
}

// Corazza (toglie un tot a ogni colpo, lasciandone passare almeno una quota) e tetto di danno al secondo dei boss.
function armored(e, dmg) {
  if (e.armor) dmg = Math.max(dmg * e.armorMin, dmg - e.armor);
  if (e.dpsCap) { dmg = Math.min(dmg, Math.max(0, e.budget)); e.budget -= dmg; }
  return dmg;
}

function damageEnemy(w, e, dmg, vx, vy) {
  if (e.feed) wakeFeast(w);
  e.hp -= armored(e, dmg);
  e.flash = 0.08;
  const s = 0.25;
  w.parts.push({ x: e.x, y: e.y, vx: vx * s + (Math.random() - 0.5) * 80, vy: vy * s + (Math.random() - 0.5) * 80,
    life: 0.25, max: 0.25, color: '#9ccc65', size: 2, stain: false });
  if (e.hp <= 0) killEnemy(w, e, vx, vy);
  else sfx(w, 'hit');
}

function killEnemy(w, e, vx, vy) {
  e.dead = true;
  w.kills++;
  sfx(w, 'kill');
  const K = ENEMIES[e.kind] || ENEMIES.crawler;
  const pal = e.kind === 'larva' ? PUS : e.kind === 'ameba' ? SLIME : e.kind === 'eyes' ? EYEGORE : GORE;
  const big = e.giant ? 4 : 1;
  const n = Math.round((3 + Math.floor(Math.random() * 3)) * K.gore * big);
  for (let i = 0; i < n; i++)
    addDecal(w, e.x + (Math.random() - 0.5) * 20 * K.gore * big, e.y + (Math.random() - 0.5) * 20 * K.gore * big,
      (3 + Math.random() * 7) * (e.giant ? 2 : 1), pal[Math.floor(Math.random() * pal.length)], 0.7);
  const g = Math.round((5 + Math.floor(Math.random() * 4)) * K.gore * big);
  for (let i = 0; i < g; i++) {
    const a = Math.random() * 6.28, sp = 60 + Math.random() * 160;
    w.parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp + vx * 0.2, vy: Math.sin(a) * sp + vy * 0.2,
      life: 0.35 + Math.random() * 0.3, max: 0.65, color: pal[Math.floor(Math.random() * pal.length)],
      size: 2 + Math.random() * 2, stain: true });
  }
  const D = CFG.drops;
  for (let i = 0; i < (e.coins || K.coins); i++) {
    const roll = Math.random();
    if (roll < D.bigCoin) dropCoin(w, e.x, e.y, 5);
    else if (roll < D.coin) dropCoin(w, e.x, e.y, 1);
  }
  if (Math.random() < (e.chain ? 0.35 : D.dna)) dropCoin(w, e.x, e.y, 1, true);
}

function updateEnemies(w, dt) {
  const map = w.map, alive = alivePlayers(w), SEP = CFG.enemy.sep;
  for (const e of w.enemies) {
    if (e.dead) continue;
    e.atkCd -= dt;
    e.flash = Math.max(0, e.flash - dt);
    if (e.burn > 0) {                  // sta bruciando
      e.burn -= dt;
      e.hp -= armored(e, e.burnDps * dt);
      if (Math.random() < dt * 9)
        w.parts.push({ x: e.x + (Math.random() - 0.5) * e.r, y: e.y + (Math.random() - 0.5) * e.r,
          vx: (Math.random() - 0.5) * 30, vy: -20 - Math.random() * 30, life: 0.35, max: 0.35, color: '#ffb300', size: 2.5, stain: false, fire: true });
      if (e.hp <= 0) { killEnemy(w, e, 0, 0); continue; }
    }
    if (e.spawnT > 0) { e.spawnT -= dt; continue; }   // sta ancora uscendo dalla presa: fermo e innocuo
    if (e.feed) {                      // sta mangiando: muso sul pasto, finché qualcuno non si avvicina
      e.animT += dt * 0.5;
      e.angle = Math.atan2(e.feed.y - e.y, e.feed.x - e.x) + Math.sin(w.time * 9 + e.id) * 0.12;
      for (const p of alive) if ((p.x - e.x) ** 2 + (p.y - e.y) ** 2 < CFG.feastWake * CFG.feastWake) { wakeFeast(w); break; }
      continue;
    }
    if (e.chain || e.fixed) {          // millepiedi (lo muove updateBoss) e agglomerato (fermo): qui solo il morso
      if (e.atkCd <= 0) for (const p of alive) {
        const rr = e.r + p.r + 2;
        if ((p.x - e.x) ** 2 + (p.y - e.y) ** 2 < rr * rr) { e.atkCd = 0.6; damagePlayer(w, p, e.dmg); break; }
      }
      continue;
    }
    let tp = null, td = Infinity;
    for (const p of alive) {
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d < td) { td = d; tp = p; }
    }
    let dx = 0, dy = 0;
    if (tp) {
      const t = (td < 60 && lineClear(map, e.x, e.y, tp.x, tp.y)) ? tp : (flowTarget(map, e.x, e.y) || tp);
      dx = t.x - e.x; dy = t.y - e.y;
      const m = Math.hypot(dx, dy) || 1;
      dx /= m; dy /= m;
    }
    let sx = 0, sy = 0;
    forNear(w, e.x, e.y, SEP, o => {
      if (o === e || o.dead) return;
      const ox = e.x - o.x, oy = e.y - o.y, d = Math.hypot(ox, oy);
      if (d < SEP && d > 0.01) { const f = (SEP - d) / SEP; sx += ox / d * f; sy += oy / d * f; }
    });
    // la larva avanza a scatti, in fase con la pulsazione che si vede a schermo
    let sp = e.kind === 'larva' ? e.speed * (0.35 + 1.3 * Math.max(0, Math.sin(w.time * 4 + e.id))) : e.speed;
    const lp = (ENEMIES[e.kind] || ENEMIES.crawler).leap;
    if (lp && !e.giant) {              // mantide: a tiro si ferma con le falci alzate, poi scatta
      e.leapCd = (e.leapCd || 0) - dt;
      if (e.tellT > 0) {
        e.tellT -= dt;
        if (e.tellT <= 0 && tp) { e.rdx = (tp.x - e.x) / (td || 1); e.rdy = (tp.y - e.y) / (td || 1); e.rushT = lp.time; e.rushSp = lp.speed; }
      } else if (e.rushT > 0) e.rushT -= dt;
      else if (tp && td < lp.range && e.leapCd <= 0 && lineClear(map, e.x, e.y, tp.x, tp.y)) { e.tellT = lp.tell; e.leapCd = lp.every; }
    }
    const st = (ENEMIES[e.kind] || ENEMIES.crawler).spit;
    if (st) {                          // polipo: a tiro si ferma, si gonfia e sputa dove sta il giocatore
      e.spitCd = (e.spitCd === undefined ? 1 + Math.random() * st.every : e.spitCd) - dt;
      const inSight = tp && td < st.range && lineClear(map, e.x, e.y, tp.x, tp.y);
      if (e.spitT > 0) {
        e.spitT -= dt; sp = 0;
        if (e.spitT <= 0 && tp) {
          const ux = (tp.x - e.x) / (td || 1), uy = (tp.y - e.y) / (td || 1);
          w.shots.push({ x: e.x + ux * e.r, y: e.y + uy * e.r, vx: ux * st.speed, vy: uy * st.speed, dmg: st.dmg, life: 3.2 });
          sfx(w, 'spit');
        }
      } else if (inSight && e.spitCd <= 0) { e.spitT = st.tell; e.spitCd = st.every; sp = 0; }
      else if (inSight && td < st.keep) sp = 0;
      if (inSight && sp === 0) { dx = (tp.x - e.x) / (td || 1); dy = (tp.y - e.y) / (td || 1); }   // guarda il bersaglio
    }
    // chi si prepara sta fermo; chi carica va dritto (vale anche per la larva madre)
    if (e.tellT > 0) { sp = 0; sx = sy = 0; if (tp) { dx = (tp.x - e.x) / (td || 1); dy = (tp.y - e.y) / (td || 1); } }
    else if (e.rushT > 0) { dx = e.rdx; dy = e.rdy; sp = e.rushSp; sx = sy = 0; }
    else if (e.giant) sx = sy = 0;
    moveCircle(map, e, (dx * sp + sx * 70) * dt, (dy * sp + sy * 70) * dt, !e.giant);   // i piccoli strisciano nelle prese d'aria
    if (dx || dy) {
      let da = Math.atan2(dy, dx) - e.angle;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      e.angle += da * Math.min(1, dt * 10);
      e.animT += dt;
    }
    if (tp && td < e.r + tp.r + 3 && e.atkCd <= 0) { e.atkCd = 0.7; damagePlayer(w, tp, e.dmg); }
  }
}

// ---------- proiettili ----------

function updateBullets(w, dt) {
  const map = w.map;
  for (const b of w.bullets) {
    b.life -= dt;
    if (b.life <= 0) { b.dead = true; continue; }
    const nx = b.x + b.vx * dt;
    if (solidAt(map, nx, b.y)) {
      if (b.bounce > 0) { b.bounce--; b.vx = -b.vx; b.hits.length = 0; } else b.dead = true;
    } else b.x = nx;
    const ny = b.y + b.vy * dt;
    if (!b.dead && solidAt(map, b.x, ny)) {
      if (b.bounce > 0) { b.bounce--; b.vy = -b.vy; b.hits.length = 0; } else b.dead = true;
    } else if (!b.dead) b.y = ny;
    if (b.dead) {
      w.parts.push({ x: b.x, y: b.y, vx: -b.vx * 0.1, vy: -b.vy * 0.1, life: 0.12, max: 0.12, color: '#ffe082', size: 2, stain: false });
      continue;
    }
    forNear(w, b.x, b.y, BIGR, e => {
      if (b.dead || e.dead || b.hits.indexOf(e.id) >= 0) return;
      const rr = e.r + 3;
      if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 > rr * rr) return;
      damageEnemy(w, e, b.dmg, b.vx, b.vy);
      if (b.pierce > 0) { b.pierce--; b.hits.push(e.id); } else b.dead = true;
    });
  }
}

// Sputi dei polipi: colpiscono solo i giocatori, si fermano sui muri.
function updateShots(w, dt) {
  for (const b of w.shots) {
    b.life -= dt;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.life <= 0 || solidAt(w.map, b.x, b.y)) b.dead = true;
    else for (const p of w.players) {
      if (p.downed || (p.x - b.x) ** 2 + (p.y - b.y) ** 2 > (p.r + 5) * (p.r + 5)) continue;
      damagePlayer(w, p, b.dmg);
      b.dead = true;
      break;
    }
    if (b.dead) for (let i = 0; i < 5; i++)
      w.parts.push({ x: b.x, y: b.y, vx: (Math.random() - 0.5) * 120, vy: (Math.random() - 0.5) * 120,
        life: 0.3, max: 0.3, color: '#c6ff00', size: 2.5, stain: true });
  }
}

// ---------- monete e casse ----------

function dropCoin(w, x, y, v, dna) {
  if (dna) {
    const a = Math.random() * 6.28;
    w.coins.push({ x, y, r: 3, v, dna: true, vx: Math.cos(a) * 50, vy: Math.sin(a) * 50, t: Math.random() * 6 });
    return;
  }
  if (w.coins.length > 500) { w.coins[Math.floor(Math.random() * w.coins.length)].v += v; return; }
  const a = Math.random() * 6.28, sp = 30 + Math.random() * 60;
  w.coins.push({ x, y, r: 3, v, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: Math.random() * 6 });
}

function updateCoins(w, dt) {
  const alive = alivePlayers(w), mag = CFG.player.magnet;
  for (const c of w.coins) {
    c.t += dt;
    let tp = null, td = Infinity;
    for (const p of alive) {
      const d = Math.hypot(p.x - c.x, p.y - c.y);
      if (d < mag * (1 + 0.05 * w.meta.vis) && d < td) { td = d; tp = p; }
    }
    if (tp) {
      if (td < 16) {
        c.dead = true;
        if (c.dna) { w.dna += c.v; addText(w, c.x, c.y - 10, '+' + c.v + ' DNA', '#ea80fc'); sfx(w, 'dna'); continue; }
        for (const p of w.players) p.wallet += c.v;   // ogni moneta vale per tutti
        sfx(w, 'coin');
        continue;
      }
      c.x += (tp.x - c.x) / td * 420 * dt;
      c.y += (tp.y - c.y) / td * 420 * dt;
    } else if (c.vx || c.vy) {
      moveCircle(w.map, c, c.vx * dt, c.vy * dt, true);   // le monete cadute in una presa d'aria ne escono
      const f = Math.max(0, 1 - dt * 5);
      c.vx *= f; c.vy *= f;
      if (Math.abs(c.vx) + Math.abs(c.vy) < 2) c.vx = c.vy = 0;
    }
  }
}

// Chiavi: chi ne prende una la prende per tutti. Con la chiave giusta, la porta si apre avvicinandosi.
function updatePickups(w, dt) {
  for (const k of w.pickups) {
    k.t += dt;
    for (const p of w.players) {
      if (p.downed || k.dead) continue;
      if ((p.x - k.x) ** 2 + (p.y - k.y) ** 2 > 22 * 22) continue;
      k.dead = true;
      w.keys[k.color] = true;
      const name = 'CHIAVE ' + KEY_COLORS[k.color].name.toUpperCase();
      addText(w, p.x, p.y - 22, name, KEY_COLORS[k.color].c);
      w.banner = { text: name, t: 2.5 };
      sfx(w, 'pickup');
    }
  }
  for (const d of w.map.doors) {
    if (d.open) continue;
    for (const p of w.players) {
      if (p.downed || (p.x - d.x) ** 2 + (p.y - d.y) ** 2 > 70 * 70) continue;
      if (!w.keys[d.color]) { p.locked = 0.2; p.lockColor = d.color; continue; }   // il renderer mostra "serve la chiave"
      openDoor(w.map, d);
      w.flowTimer = 0;
      sfx(w, 'door');
      if (w.def.boss && w.def.bossDoor === d.color) spawnLevelBoss(w);
      break;
    }
  }
}

// Punto d'arrivo del livello (computer, consolle): vale dopo il boss, se c'è. Con def.seal non si vince subito:
// parte la sigillatura, i condotti si chiudono uno alla volta (i più lontani per primi) e bisogna resistere.
function updateGoal(w, dt) {
  const f = w.def.final;
  if (w.seal) {
    const S = w.seal, vents = S.order;
    S.t -= dt;
    const done = Math.min(vents.length, Math.floor((1 - S.t / S.total) * (vents.length + 0.001)));
    if (!w.def.sealText) for (let i = 0; i < done; i++) if (!vents[i].sealed) { vents[i].sealed = true; vents[i].flash = 0; sfx(w, 'door'); }
    if (S.t <= 0) { w.state = 'won'; sfx(w, 'super'); }
    return;
  }
  if (!f || (w.def.boss && !(w.boss && w.boss.done))) return;
  const x = tileC(f[0]), y = tileC(f[1]);
  for (const p of w.players) {
    if (p.downed || (p.x - x) ** 2 + (p.y - y) ** 2 > 46 * 46) continue;
    if (!w.def.seal) { w.state = 'won'; sfx(w, 'super'); return; }
    const order = w.map.vents.slice().sort((a, b) => Math.hypot(b.x - x, b.y - y) - Math.hypot(a.x - x, a.y - y));
    w.seal = { t: w.def.seal, total: w.def.seal, order };
    w.wave = Math.max(w.wave, 1);
    w.pending += Math.round(12 * (0.6 + 0.4 * w.players.length));
    w.banner = { text: w.def.sealText ? w.def.sealText.start : 'SIGILLATURA AVVIATA: RESISTETE', t: 3 };
    sfx(w, 'boss');
    return;
  }
}

// ---------- granate ----------

function updateNades(w, dt) {
  for (const n of w.nades) {
    n.t += dt;
    const k = Math.max(0, Math.min(1, n.t / n.dur));
    n.x = n.x0 + (n.x1 - n.x0) * k; n.y = n.y0 + (n.y1 - n.y0) * k;
    if (n.t < n.dur) continue;
    n.dead = true;
    forNear(w, n.x, n.y, n.radius + BIGR, e => {       // solo gli alieni: i giocatori non si fanno niente
      if (e.dead) return;
      const dx = e.x - n.x, dy = e.y - n.y, d = Math.hypot(dx, dy) || 1;
      if (d > n.radius + e.r) return;
      pushEnemy(w, e, dx / d * 10, dy / d * 10);
      damageEnemy(w, e, n.dmg, dx / d * 400, dy / d * 400);
    });
    w.booms.push({ x: n.x, y: n.y, r: n.radius, life: 0.35, max: 0.35, sup: n.sup });
    for (let i = 0; i < 6; i++)
      addDecal(w, n.x + (Math.random() - 0.5) * n.radius, n.y + (Math.random() - 0.5) * n.radius, 5 + Math.random() * 9, '#0c0c0c', 0.35);
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * 6.283, sp = 80 + Math.random() * 200, life = 0.2 + Math.random() * 0.25;
      w.parts.push({ x: n.x, y: n.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life, color: '#ffb300', size: 3.5, stain: false, fire: true, sup: n.sup });
    }
    sfx(w, 'bang');
  }
}

function bossDown(w, text, dna) {
  w.boss.done = true;
  w.dna += dna;
  w.banner = { text, t: 2.5 };
  sfx(w, 'super');
  if (w.def.bossDrop) {                // il boss lascia cadere una chiave
    const e = w.boss.segs[0];
    w.pickups.push({ kind: 'key', color: w.def.bossDrop, x: e ? e.x : tileC(w.def.boss[0]), y: e ? e.y : tileC(w.def.boss[1]), t: 0 });
  }
  if (!w.def.final) w.endT = 2.5;
}

function spawnLevelBoss(w) {
  ({ giant: spawnGiant, eyes: spawnEyes, mother: spawnMother }[w.def.bossKind] || spawnBoss)(w);
}

// ---------- agglomerato di occhi ----------

function spawnEyes(w) {
  const E = CFG.eyes, scale = 0.6 + 0.4 * w.players.length;
  const e = makeEnemy(w, 'eyes', tileC(w.def.boss[0]), tileC(w.def.boss[1]));
  Object.assign(e, { fixed: true, giant: true, r: E.r, hp: Math.round(E.hp * scale), speed: 0, dmg: E.dmg, coins: E.coins, spawnT: 1.2, angle: 0, armor: E.armor, armorMin: E.armorMin });
  w.boss = { kind: 'eyes', segs: [e], maxHp: e.hp, fireIn: 2, ringIn: E.ring, spawnIn: 1.5 };
  w.banner = { text: "L'AGGLOMERATO", t: 3 };
  sfx(w, 'boss');
}

function eyeShot(w, e, a) {
  const E = CFG.eyes;
  w.shots.push({ x: e.x + Math.cos(a) * e.r, y: e.y + Math.sin(a) * e.r, vx: Math.cos(a) * E.shotSpeed, vy: Math.sin(a) * E.shotSpeed, dmg: E.shotDmg, life: 4 });
}

function updateEyes(w, dt) {
  const b = w.boss, E = CFG.eyes, e = b.segs[0];
  if (e.dead) { bossDown(w, 'AGGLOMERATO DISTRUTTO', E.dna); return; }
  if (e.spawnT > 0) return;
  e.angle = 0; e.animT += dt;
  b.fireIn -= dt;
  if (b.fireIn <= 0) {                 // una raffica a ventaglio verso ogni giocatore in vista
    b.fireIn = E.fire;
    for (const p of alivePlayers(w)) {
      if (!lineClear(w.map, e.x, e.y, p.x, p.y)) continue;
      const a = Math.atan2(p.y - e.y, p.x - e.x);
      for (let i = 0; i < E.fan; i++) eyeShot(w, e, a + (i - (E.fan - 1) / 2) * E.fanSpread);
      sfx(w, 'spit');
    }
  }
  b.ringIn -= dt;
  if (b.ringIn <= 0) {                 // anello in tutte le direzioni
    b.ringIn = E.ring;
    const off = Math.random() * 6.283;
    for (let i = 0; i < E.ringN; i++) eyeShot(w, e, off + i / E.ringN * 6.283);
    sfx(w, 'screech');
  }
  b.spawnIn -= dt;
  if (b.spawnIn <= 0 && w.enemies.length < CFG.enemy.cap) {   // polipi a getto continuo
    b.spawnIn = E.spawn / (0.6 + 0.4 * w.players.length);
    const a = Math.random() * 6.283, c = makeEnemy(w, 'polpo', e.x, e.y);
    moveCircle(w.map, c, Math.cos(a) * (e.r + 10), Math.sin(a) * (e.r + 10));
  }
}

// ---------- ameba madre ----------

function spawnMother(w) {
  const A = CFG.mother, scale = 0.6 + 0.4 * w.players.length;
  const e = makeEnemy(w, 'ameba', tileC(w.def.boss[0]), tileC(w.def.boss[1]));
  Object.assign(e, { giant: true, big: A.scale, r: A.r, hp: Math.round(A.hp * scale), speed: A.speed, dmg: A.dmg, coins: 1, spawnT: 1.5, tellT: 0,
    armor: A.armor, armorMin: A.armorMin, dpsCap: A.dpsCap * scale, budget: A.dpsCap * scale });
  w.boss = { kind: 'mother', segs: [e], maxHp: e.hp, spawnIn: 2, pulseIn: A.pulseEvery, pulsing: false };
  w.banner = { text: "L'AMEBA MADRE", t: 3 };
  sfx(w, 'boss');
}

function shedAmeba(w, e, a, far) {
  if (w.enemies.length >= CFG.enemy.cap) return;
  const c = makeEnemy(w, 'ameba', e.x, e.y);
  c.spawnT = 0.25;
  for (let k = 0; k < (far ? 4 : 1); k++) moveCircle(w.map, c, Math.cos(a) * (e.r * 0.6 + 6), Math.sin(a) * (e.r * 0.6 + 6));
}

function updateMother(w, dt) {
  const b = w.boss, A = CFG.mother, e = b.segs[0];
  if (e.dead) {                        // morta lei, muoiono tutte
    for (const o of w.enemies) if (!o.dead && o.kind === 'ameba') killEnemy(w, o, 0, 0);
    bossDown(w, 'AMEBA MADRE DISTRUTTA', A.dna);
    return;
  }
  e.budget = Math.min(e.dpsCap, e.budget + e.dpsCap * dt);
  if (e.spawnT > 0) return;
  const frac = Math.max(0, e.hp / b.maxHp);
  b.spawnIn -= dt;
  if (b.spawnIn <= 0) {                // più è ferita, più ne sforna
    b.spawnIn = A.spawnEvery * (0.45 + 0.55 * frac);
    for (let i = 0; i < A.spawnN + w.players.length - 1; i++) shedAmeba(w, e, Math.random() * 6.283, false);
  }
  if (b.pulsing && e.tellT <= 0) {     // finito di gonfiarsi: l'anello
    b.pulsing = false;
    const off = Math.random() * 6.283;
    for (let i = 0; i < A.pulseN; i++) shedAmeba(w, e, off + i / A.pulseN * 6.283, true);
    sfx(w, 'bang');
  }
  if (e.tellT > 0) e.tellT -= dt;
  else {
    b.pulseIn -= dt;
    if (b.pulseIn <= 0) { b.pulseIn = A.pulseEvery; e.tellT = A.tell; b.pulsing = true; sfx(w, 'screech'); }
  }
}

// ---------- larva gigante ----------

function spawnGiant(w) {
  const G = CFG.giant, scale = 0.6 + 0.4 * w.players.length;
  const e = makeEnemy(w, 'larva', tileC(w.def.boss[0]), tileC(w.def.boss[1]));
  Object.assign(e, { giant: true, big: G.scale, r: G.r, hp: Math.round(G.hp * scale), speed: G.speed, dmg: G.dmg,
    coins: G.coins, spawnT: 1, tellT: 0, rushT: 0, rdx: 0, rdy: 0 });
  w.boss = { kind: 'giant', segs: [e], maxHp: e.hp, rushIn: G.rushEvery, spawnIn: G.spawnEvery };
  w.banner = { text: 'LA LARVA MADRE', t: 3 };
  sfx(w, 'boss');
}

function updateGiant(w, dt) {
  const b = w.boss, G = CFG.giant, e = b.segs[0];
  if (e.dead) {
    for (let i = 0; i < G.burst; i++) {            // scoppia: ne escono formiche
      const a = i / G.burst * 6.283, c = makeEnemy(w, 'crawler', e.x, e.y);
      c.spawnT = 0.3; moveCircle(w.map, c, Math.cos(a) * 30, Math.sin(a) * 30);
    }
    bossDown(w, 'LARVA MADRE ABBATTUTA', G.dna);
    return;
  }
  if (e.spawnT > 0) return;
  if (e.tellT > 0) {
    e.tellT -= dt;
    if (e.tellT <= 0) {                             // parte la carica verso il giocatore più vicino
      let tp = null, td = Infinity;
      for (const p of alivePlayers(w)) { const d = Math.hypot(p.x - e.x, p.y - e.y); if (d < td) { td = d; tp = p; } }
      if (tp) { e.rdx = (tp.x - e.x) / (td || 1); e.rdy = (tp.y - e.y) / (td || 1); e.rushT = G.rushTime; e.rushSp = G.rushSpeed; sfx(w, 'screech'); }
    }
  } else if (e.rushT > 0) e.rushT -= dt;
  else {
    b.rushIn -= dt;
    if (b.rushIn <= 0) { b.rushIn = G.rushEvery; e.tellT = G.tell; }
  }
  b.spawnIn -= dt;
  if (b.spawnIn <= 0 && w.enemies.length < CFG.enemy.cap) {
    b.spawnIn = G.spawnEvery;
    for (let i = 0; i < G.spawnN + w.players.length - 1; i++) {
      const a = Math.random() * 6.283, c = makeEnemy(w, 'larva', e.x, e.y);
      moveCircle(w.map, c, Math.cos(a) * (e.r + 8), Math.sin(a) * (e.r + 8));
    }
  }
}

// ---------- millepiedi ----------

function spawnBoss(w) {
  const B = CFG.boss, scale = 0.6 + 0.4 * w.players.length;
  const x = tileC(w.def.boss[0]), y = tileC(w.def.boss[1]);
  const n = B.n + 2 * (w.players.length - 1);
  const segs = [];
  for (let i = 0; i < n; i++) {
    const hp = Math.round((i ? B.segHp : B.headHp) * scale);
    segs.push({
      id: _nextId++, kind: 'crawler', chain: true, head: i === 0,
      x: x + i * 2, y, r: i ? 10 : 13, hp, maxHp: hp, speed: 0, dmg: i ? B.segDmg : B.headDmg,
      atkCd: 1, angle: Math.PI, animT: i * 0.13, flash: 0, dead: false, spawnT: 0.6 + i * 0.05,
    });
  }
  for (let i = n - 1; i >= 0; i--) w.enemies.push(segs[i]);   // la coda sotto, la testa sopra
  w.boss = { kind: 'chain', segs, n, heading: Math.PI, maxHp: segs.reduce((a, s) => a + s.hp, 0) };
  w.banner = { text: 'IL MILLEPIEDI', t: 3 };
  sfx(w, 'boss');
}

function bossHp(w) { return w.boss ? w.boss.segs.reduce((a, s) => a + (s.dead ? 0 : Math.max(0, s.hp)), 0) : 0; }

// La testa insegue girando largo, gli altri segmenti la seguono a distanza fissa.
// Quando muore un segmento la catena si accorcia; morta la testa, comanda il segmento dopo.
function updateBoss(w, dt) {
  const b = w.boss, B = CFG.boss;
  if (!b || b.done) return;
  if (b.kind === 'giant') { updateGiant(w, dt); return; }
  if (b.kind === 'eyes') { updateEyes(w, dt); return; }
  if (b.kind === 'mother') { updateMother(w, dt); return; }
  b.segs = b.segs.filter(s => !s.dead);
  if (!b.segs.length) { bossDown(w, 'MILLEPIEDI ABBATTUTO', B.dna); return; }
  const h = b.segs[0];
  if (!h.head) { h.head = true; h.r = 13; h.dmg = B.headDmg; }
  if (h.spawnT > 0) return;
  let tp = null, td = Infinity;
  for (const p of alivePlayers(w)) {
    const d = Math.hypot(p.x - h.x, p.y - h.y);
    if (d < td) { td = d; tp = p; }
  }
  if (tp) {
    const t = lineClear(w.map, h.x, h.y, tp.x, tp.y) ? tp : (flowTarget(w.map, h.x, h.y) || tp);
    let da = Math.atan2(t.y - h.y, t.x - h.x) - b.heading;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    // Se ha mancato il bersaglio e ce l'ha dietro a un passo, tira dritto e torna alla carica:
    // altrimenti gli girerebbe intorno per sempre senza toccarlo.
    const turn = (Math.abs(da) > 1.2 && td < B.swoop) ? 0 : B.turn * dt;
    b.heading += Math.max(-turn, Math.min(turn, da));
    const speed = B.speed + (b.n - b.segs.length) * B.speedPerLost;
    const a = b.heading + Math.sin(w.time * 6) * B.wiggle;
    const ox = h.x, oy = h.y;
    moveCircle(w.map, h, Math.cos(a) * speed * dt, Math.sin(a) * speed * dt);
    if (Math.hypot(h.x - ox, h.y - oy) < speed * dt * 0.5) b.heading += (da >= 0 ? 1 : -1) * B.turn * 2 * dt;   // contro un muro: sterza più forte
    h.angle = a;
    h.animT += dt;
  }
  for (let i = 1; i < b.segs.length; i++) {
    const s = b.segs[i], q = b.segs[i - 1];
    const dx = q.x - s.x, dy = q.y - s.y, d = Math.hypot(dx, dy);
    if (d > B.gap) { s.x = q.x - dx / d * B.gap; s.y = q.y - dy / d * B.gap; s.animT += dt; }
    if (d > 0.01) s.angle = Math.atan2(dy, dx);
  }
}

// ---------- effetti ----------

function updateFx(w, dt) {
  for (const q of w.parts) {
    q.life -= dt;
    q.x += q.vx * dt; q.y += q.vy * dt;
    if (q.fire) { if (solidAt(w.map, q.x, q.y)) q.life = 0; }   // il fuoco non rallenta e si ferma sui muri
    else { const f = Math.max(0, 1 - dt * 6); q.vx *= f; q.vy *= f; }
    if (q.life <= 0) {
      q.dead = true;
      if (q.stain && !solidAt(w.map, q.x, q.y)) addDecal(w, q.x, q.y, q.size * 1.3, q.color, 0.7);
    }
  }
  for (const v of w.map.vents) v.flash = Math.max(0, v.flash - dt);
  for (const a of w.arcs) { a.life -= dt; if (a.life <= 0) a.dead = true; }
  for (const a of w.booms) { a.life -= dt; if (a.life <= 0) a.dead = true; }
  for (const t of w.texts) { t.life -= dt; t.y -= 22 * dt; if (t.life <= 0) t.dead = true; }
  if (w.banner) { w.banner.t -= dt; if (w.banner.t <= 0) w.banner = null; }
}

function sweep(arr) {
  let n = 0;
  for (let i = 0; i < arr.length; i++) if (!arr[i].dead) arr[n++] = arr[i];
  arr.length = n;
}

// ---------- passo di simulazione ----------

function updateWorld(w, dt) {
  if (w.state !== 'play' || !w.players.length) return;
  w.time += dt;
  w.flowTimer -= dt;
  if (w.flowTimer <= 0) { w.flowTimer = 0.2; computeFlow(w.map, alivePlayers(w)); }
  rebuildHash(w);
  director(w, dt);
  for (const p of w.players) updatePlayer(w, p, dt);
  updateBoss(w, dt);
  updateEnemies(w, dt);
  updateBullets(w, dt);
  updateShots(w, dt);
  updateCoins(w, dt);
  updateNades(w, dt);
  updatePickups(w, dt);
  updateGoal(w, dt);
  if (w.state === 'won') return;
  updateFx(w, dt);
  sweep(w.enemies); sweep(w.bullets); sweep(w.shots); sweep(w.coins); sweep(w.pickups); sweep(w.parts); sweep(w.texts); sweep(w.arcs); sweep(w.nades); sweep(w.booms);
  if (w.endT > 0) { w.endT -= dt; if (w.endT <= 0) { w.state = 'won'; return; } }
  if (w.def.bossStart && !w.boss && w.time > w.def.bossStart) spawnLevelBoss(w);
  if (w.timer > 0) {                   // autodistruzione: a zero è finita per tutti
    w.timer -= dt;
    if (w.timer <= 0) { w.timer = 0; w.state = 'over'; w.blown = true; sfx(w, 'boom'); return; }
  }
  if (w.players.every(p => p.downed)) { w.state = 'over'; sfx(w, 'over'); }
}
