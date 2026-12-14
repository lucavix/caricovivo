'use strict';
// Ciclo principale: ingressi dei giocatori, pausa, audio, parametri di debug.
//   ?bot=N   aggiunge N giocatori automatici
//   ?ff=S    simula S secondi prima del primo fotogramma
//   ?demo=1     dopo ff: lanciafiamme, droni e balestra a tutti e terminale aperto per il primo giocatore
//   ?demo=boss  dopo ff: giocatori davanti alla porta verde con la chiave in mano
//   ?at=x,y     sposta i giocatori su quel tile
//   ?level=2    parte dal livello 2 (personaggi nuovi)
//   ?dna=N      prova con N punti DNA senza toccare quelli salvati
//   ?meta=1     apre la banca del DNA;  ?god=1 apre il god mode (in gioco: tasto G)
//   ?level=proto  il vecchio livello di prova al buio
//   ?wave=N  ondata di partenza;  ?arm=N  immortali con quattro armi di grado N (per le foto)
//   ?intro=N&t=S  mostra la schermata N (da 1) dell'introduzione al secondo S (5 e 6 sono il finale)

(function () {
  const canvas = document.getElementById('game');
  initRender(canvas);

  function resize() { canvas.width = innerWidth; canvas.height = innerHeight; }
  addEventListener('resize', resize);
  resize();

  // ----- audio: bip sintetizzati, nessun file -----
  const SFX = {
    shoot:  { type: 'square',   f0: 900,  f1: 420,  d: 0.04, v: 0.025, gap: 0.05 },
    hit:    { type: 'triangle', f0: 300,  f1: 180,  d: 0.04, v: 0.03,  gap: 0.05 },
    kill:   { type: 'sawtooth', f0: 170,  f1: 50,   d: 0.14, v: 0.06,  gap: 0.04 },
    coin:   { type: 'sine',     f0: 1300, f1: 1900, d: 0.06, v: 0.04,  gap: 0.04 },
    hurt:   { type: 'sawtooth', f0: 240,  f1: 80,   d: 0.2,  v: 0.09,  gap: 0.1 },
    down:   { type: 'sawtooth', f0: 300,  f1: 40,   d: 0.7,  v: 0.1,   gap: 0.3 },
    revive: { type: 'sine',     f0: 400,  f1: 1000, d: 0.4,  v: 0.08,  gap: 0.3 },
    pickup: { type: 'square',   f0: 500,  f1: 1100, d: 0.2,  v: 0.05,  gap: 0.1 },
    zap:    { type: 'sawtooth', f0: 1400, f1: 200,  d: 0.09, v: 0.035, gap: 0.08 },
    bolt:   { type: 'square',   f0: 320,  f1: 90,   d: 0.13, v: 0.05,  gap: 0.08 },
    flame:  { type: 'sawtooth', f0: 95,   f1: 55,   d: 0.13, v: 0.03,  gap: 0.09 },
    buy:    { type: 'sine',     f0: 700,  f1: 1400, d: 0.18, v: 0.07,  gap: 0.05 },
    deny:   { type: 'square',   f0: 140,  f1: 110,  d: 0.15, v: 0.05,  gap: 0.1 },
    super:  { type: 'square',   f0: 300,  f1: 1800, d: 0.7,  v: 0.07,  gap: 0.3 },
    wave:   { type: 'sawtooth', f0: 70,   f1: 150,  d: 0.8,  v: 0.08,  gap: 0.5 },
    over:   { type: 'sawtooth', f0: 200,  f1: 30,   d: 1.4,  v: 0.1,   gap: 1 },
    screech:{ type: 'sawtooth', f0: 1800, f1: 500,  d: 0.35, v: 0.07,  gap: 0.3 },
    siren:  { type: 'sine',     f0: 420,  f1: 880,  d: 0.9,  v: 0.035, gap: 1 },
    spit:   { type: 'sawtooth', f0: 500,  f1: 150,  d: 0.12, v: 0.04,  gap: 0.08 },
    throw:  { type: 'triangle', f0: 300,  f1: 700,  d: 0.12, v: 0.04,  gap: 0.1 },
    bang:   { type: 'sawtooth', f0: 160,  f1: 30,   d: 0.35, v: 0.11,  gap: 0.08 },
    swing:  { type: 'triangle', f0: 520,  f1: 140,  d: 0.09, v: 0.06,  gap: 0.08 },
    dna:    { type: 'sine',     f0: 600,  f1: 2400, d: 0.3,  v: 0.06,  gap: 0.05 },
    door:   { type: 'square',   f0: 90,   f1: 260,  d: 0.6,  v: 0.07,  gap: 0.5 },
    boss:   { type: 'sawtooth', f0: 50,   f1: 110,  d: 1.6,  v: 0.12,  gap: 1 },
    type:   { type: 'square',   f0: 1100, f1: 900,  d: 0.02, v: 0.015, gap: 0.05 },
    boom:   { type: 'sawtooth', f0: 140,  f1: 25,   d: 0.9,  v: 0.14,  gap: 1 },
    static: { type: 'sawtooth', f0: 3000, f1: 60,   d: 0.8,  v: 0.05,  gap: 1 },
  };
  let ac = null;
  const lastPlayed = {};
  function wakeAudio() {
    try {
      if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
      if (ac.state === 'suspended') ac.resume();
    } catch (e) { ac = null; }
  }
  addEventListener('keydown', wakeAudio);
  addEventListener('pointerdown', wakeAudio);
  function playSfx(name) {
    const s = SFX[name];
    if (!ac || !s || ac.state !== 'running') return;
    const now = ac.currentTime;
    if (lastPlayed[name] && now - lastPlayed[name] < s.gap) return;
    lastPlayed[name] = now;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = s.type;
    o.frequency.setValueAtTime(s.f0, now);
    o.frequency.exponentialRampToValueAtTime(s.f1, now + s.d);
    g.gain.setValueAtTime(s.v, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + s.d);
    o.connect(g).connect(ac.destination);
    o.start(now); o.stop(now + s.d + 0.02);
  }

  // ----- partita -----
  const q = new URLSearchParams(location.search);
  let levelIdx = Math.max(0, Math.min(LEVELS.length - 1, (+q.get('level') || 1) - 1));
  const levelDef = () => q.get('level') === 'proto' ? LEVEL_PROTO : LEVELS[levelIdx];
  let world = null, paused = false, introSeen = false, firstDna = false, ending = false, sirenT = 0;
  let mode = 'game';   // 'game' | 'dna' (banca del DNA prima di ripartire) | 'god' (tasto G)
  // { device, input, save } — sopravvive ai riavvii; save = armi e monete con cui si è entrati nel livello
  const roster = [];
  const humans = () => roster.some(r => !r.device.startsWith('bot'));

  // Punti DNA e attributi comprati: restano nel browser fra una partita e l'altra.
  // Con ?dna=N si prova con N punti senza toccare quelli salvati.
  const DNA_KEY = 'caricovivo.dna', META_KEY = 'caricovivo.meta', persist = !q.get('dna');
  let dnaBank = 0, dnaSeen = 0;
  const meta = metaZero();
  try {
    dnaBank = +localStorage.getItem(DNA_KEY) || 0;
    const saved = JSON.parse(localStorage.getItem(META_KEY) || '{}');
    for (const a of META) meta[a.id] = Math.max(0, Math.min(a.max, +saved[a.id] || 0));
  } catch (e) { /* senza memoria locale si gioca lo stesso */ }
  if (!persist) dnaBank = +q.get('dna');
  function saveDna() {
    if (!persist) return;
    try { localStorage.setItem(DNA_KEY, String(dnaBank)); localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) { /* idem */ }
  }
  function bankDna() {
    if (world.dna === dnaSeen) return;
    dnaBank += world.dna - dnaSeen; dnaSeen = world.dna;
    saveDna();
  }

  let godOn = false;
  let runWave = 0;     // ondata con cui si entra nel livello: le ondate non ripartono da zero fra un livello e l'altro
  function newGame() {
    world = createWorld(levelDef(), meta, runWave);
    world.onSfx = playSfx;
    world.god = godOn;
    prepareLevel(world);
    for (const r of roster) { const p = addPlayer(world, r.device, r.input, r.save); if (!r.save) applyKit(p); }
    paused = false; dnaSeen = 0;
  }

  // Ogni ripartenza passa dalla banca del DNA (se c'è almeno un giocatore vero).
  const dnaSt = { bank: 0, lv: meta, cur: 0, t: 0, go: '' };
  function restart() {
    if (!humans()) { newGame(); return; }
    mode = 'dna'; dnaSt.cur = 0;
    dnaSt.go = 'SCENDI AL ' + levelDef().name.split(' - ')[0].toUpperCase();
  }
  function dnaInput(nav, ok) {
    const n = META.length + 1;
    if (nav.dy) dnaSt.cur = (dnaSt.cur + nav.dy + n) % n;
    if (!ok) return;
    if (dnaSt.cur === META.length) { mode = 'game'; newGame(); playSfx('pickup'); return; }
    const a = META[dnaSt.cur], cost = metaCost(a, meta[a.id]);
    if (cost < 0 || cost > dnaBank) { playSfx('deny'); return; }
    dnaBank -= cost; meta[a.id]++;
    saveDna(); playSfx('buy');
  }

  // ----- god mode (tasto G): livello, immortalità, monete, DNA, armi e attributi di tutti -----
  let godCur = 1, godLevel = 0;
  // Quel che si sceglie nel god mode prima che qualcuno entri in partita: lo riceve chi entra.
  const godKit = { weapons: { [CFG.startWeapon]: 1 }, wallet: 0, used: false };
  function applyKit(p) {
    if (!godKit.used) return;
    p.wallet = godKit.wallet;
    p.weapons = Object.keys(godKit.weapons).filter(id => godKit.weapons[id] > 0).map(id => ({ id, level: godKit.weapons[id], cd: 0 }));
  }
  const allPlayers = fn => world.players.forEach(fn);
  function godRows() {
    const p0 = world.players[0];
    const rows = [
      { head: 'PARTITA' },
      { label: 'LIVELLO', value: String(godLevel + 1), set: d => { godLevel = (godLevel + d + LEVELS.length) % LEVELS.length; } },
      { label: 'IMMORTALI', value: godOn ? 'SI' : 'NO', set: () => { godOn = !godOn; world.god = godOn; } },
      { label: 'MONETE', value: String(p0 ? p0.wallet : godKit.wallet), set: d => { if (!p0) { godKit.used = true; godKit.wallet = Math.max(0, godKit.wallet + d * 50); } allPlayers(p => { p.wallet = Math.max(0, p.wallet + d * 50); }); } },
      { label: 'PUNTI DNA', value: String(dnaBank), set: d => { dnaBank = Math.max(0, dnaBank + d * 10); saveDna(); } },
      { head: 'ARMI (0 = NON CE L\'HA)' },
    ];
    for (const id in WEAPONS) {
      const def = WEAPONS[id];
      const cur = p0 ? weaponLevel(p0, id) : (godKit.weapons[id] || 0);
      rows.push({ label: def.name.toUpperCase(), value: String(cur), set: d => {
        const lv = Math.max(0, Math.min(def.levels.length, cur + d));
        if (!p0) { godKit.used = true; godKit.weapons[id] = lv; }
        allPlayers(p => {
          const wp = p.weapons.find(o => o.id === id);
          if (!lv) p.weapons = p.weapons.filter(o => o.id !== id);
          else if (wp) wp.level = lv;
          else p.weapons.push({ id, level: lv, cd: 0 });
        });
      } });
    }
    rows.push({ head: 'ATTRIBUTI', col: true });
    for (const a of META) rows.push({ label: a.name, value: meta[a.id] + '/' + a.max, set: d => {
      meta[a.id] = Math.max(0, Math.min(a.max, meta[a.id] + d)); saveDna();
      allPlayers(p => { const mh = playerMaxHp(world); p.hp = Math.min(mh, p.hp + Math.max(0, mh - p.maxHp)); p.maxHp = mh; });
    } });
    rows.push({ head: 'ALIENI' }, { label: 'ONDATA', value: String(world.wave), set: d => { world.wave = Math.max(0, world.wave + d); } });
    rows.push({ head: ' ' }, { label: 'CHIUDI', close: true });
    return rows;
  }
  function closeGod() {
    mode = 'game';
    if (godLevel === levelIdx || q.get('level') === 'proto') return;
    for (const r of roster) {          // si cambia livello con quello che si ha addosso
      const p = world.players.find(o => o.device === r.device);
      r.save = p ? savePlayer(p) : null;
    }
    levelIdx = godLevel; runWave = world.wave;
    newGame();
  }
  function godInput(nav, ok) {
    const rows = godRows();
    if (nav.dy) do { godCur = (godCur + nav.dy + rows.length) % rows.length; } while (rows[godCur].head);
    const r = rows[godCur];
    if (r.close) { if (ok) closeGod(); return; }
    if (nav.dx || ok) { r.set(nav.dx || 1); playSfx('coin'); }
  }

  function join(device, input) {
    if (ending) return;                // durante il finale i tasti servono solo a saltarlo
    const known = roster.some(r => r.device === device);
    if (!known) {
      if (roster.length >= MAX_PLAYERS) return;
      roster.push({ device, input: input || Input.reader(device) });
    }
    if (world.state === 'won') {       // livello dopo, con quello che si ha addosso; finiti i livelli si riparte da capo
      const last = levelIdx >= LEVELS.length - 1 || q.get('level') === 'proto';
      for (const r of roster) {
        const p = world.players.find(o => o.device === r.device);
        r.save = last || !p ? null : savePlayer(p);
      }
      runWave = last ? 0 : world.wave;
      levelIdx = last ? 0 : levelIdx + 1;
      if (last && q.get('level') !== 'proto') { ending = true; Intro.ending(); }   // finito l'ultimo livello: il finale, poi si ricomincia
      else restart();
    } else if (world.state === 'over') restart();   // si riprova il livello com'era all'ingresso
    else if (!known) {
      applyKit(addPlayer(world, device, roster[roster.length - 1].input));
      if (!introSeen && !device.startsWith('bot')) { introSeen = true; firstDna = dnaBank > 0; Intro.start(); }   // il primo che entra fa partire la storia
    }
    else {   // per chi è già in partita il tasto di ingresso è il tasto azione
      const p = world.players.find(o => o.device === device);
      if (p && !paused) p.act = true;
    }
  }

  // Giocatore automatico per le prove: scappa dagli alieni vicini, altrimenti vaga.
  function botInput() {
    let tx = 0, ty = 0, timer = 0;
    return (w, p) => {
      let fx = 0, fy = 0;
      for (const e of w.enemies) {
        const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy);
        if (d < 110 && d > 0.1) { fx += dx / d / d; fy += dy / d / d; }
      }
      if (fx || fy) { const m = Math.hypot(fx, fy); return { x: fx / m - fy / m * 0.5, y: fy / m + fx / m * 0.5 }; }
      timer -= 1 / 60;
      if (timer <= 0) { timer = 3; const a = Math.random() * 6.28; tx = Math.cos(a); ty = Math.sin(a); }
      return { x: tx, y: ty };
    };
  }

  newGame();
  for (let i = 0; i < Math.min(+q.get('bot') || 0, MAX_PLAYERS); i++) join('bot' + i, botInput());
  if (q.get('wave')) world.wave = +q.get('wave');          // ?wave=N  parte da quell'ondata
  if (q.get('arm')) {                // ?arm=N  per le foto: immortali, con quattro armi di grado N
    const lv = Math.max(1, Math.min(5, +q.get('arm')));
    for (const p of world.players) p.weapons = ['nailgun', 'flamer', 'drones', 'grenade'].map(id => ({ id, level: lv, cd: 0 }));
    world.god = true;
  }
  for (let i = 0, n = (+q.get('ff') || 0) * 60; i < n; i++) { updateWorld(world, 1 / 60); flushDecals(world); }

  if (q.get('demo') === 'boss') {
    const doors = world.map.doors, door = doors.find(d => d.color === world.def.bossDoor) || doors[doors.length - 1];
    for (const c in KEY_COLORS) world.keys[c] = true;
    world.pickups.length = 0;
    world.players.forEach((p, i) => { p.x = door.x - 110; p.y = door.y - 10 + i * 20; p.downed = false; p.hp = p.maxHp; p.invuln = 99; });
    world.state = 'play';
    for (let i = 0, n = (+q.get('t') || 0) * 60; i < n; i++) { updateWorld(world, 1 / 60); flushDecals(world); }
  } else if (q.get('demo')) {   // per le foto: tre armi a tutti e terminale aperto per il primo
    for (const p of world.players) { for (const id of ['flamer', 'drones', 'grenade']) if (!p.weapons.some(o => o.id === id)) p.weapons.push({ id, level: 3, cd: 0 }); p.wallet += 60; p.downed = false; p.hp = p.maxHp; }
    world.state = 'play';
    if (world.players[0] && q.get('demo') === '1') world.players[0].shop = { cur: 1, prev: 0 };
    world.god = true;
    for (let i = 0, n = (+q.get('t') || 0) * 60; i < n; i++) { updateWorld(world, 1 / 60); flushDecals(world); }
  }
  if (q.get('at')) {                 // ?at=x,y  sposta i giocatori su quel tile (per fotografare un punto della mappa)
    const [ax, ay] = q.get('at').split(',').map(Number);
    world.players.forEach((p, i) => { p.x = tileC(ax) + i * 24; p.y = tileC(ay); p.invuln = 99; });
  }
  if ((q.get('demo') || q.get('at') || q.get('arm')) && world.players.length) {   // la telecamera parte già sui giocatori
    R.cam.x = world.players.reduce((a, p) => a + p.x, 0) / world.players.length;
    R.cam.y = world.players.reduce((a, p) => a + p.y, 0) / world.players.length;
  }
  if (q.get('intro')) { introSeen = true; Intro.start(+q.get('intro') - 1, +q.get('t') || 0); }
  if (q.get('meta')) { mode = 'dna'; dnaSt.cur = +q.get('meta') - 1; dnaSt.go = 'SCENDI AL LIVELLO 1'; dnaSt.t = 3; }
  if (q.get('god')) { mode = 'god'; godLevel = levelIdx; }

  let last = 0;
  function frame(ts) {
    const dt = Math.min(1 / 30, (ts - last) / 1000 || 0);
    last = ts;
    const { joins, pauses, nav } = Input.poll();
    if (mode !== 'game') {             // banca del DNA o god mode: la partita aspetta
      if (joins.length) wakeAudio();
      if (mode === 'god') {
        if (nav.god || pauses.length) closeGod(); else godInput(nav, joins.length > 0);
        if (mode === 'god') Screens.god(R.ctx, canvas.width, canvas.height, godRows(), godCur, ts / 1000);
      } else {
        dnaSt.t += dt; dnaInput(nav, joins.length > 0); dnaSt.bank = dnaBank;
        if (mode === 'dna') Screens.dna(R.ctx, canvas.width, canvas.height, dnaSt);
      }
      if (mode !== 'game') { requestAnimationFrame(frame); return; }
    } else if (nav.god && !Intro.active) { mode = 'god'; godLevel = levelIdx; requestAnimationFrame(frame); return; }
    for (const id of pauses) {
      if (id !== 'kb' && !roster.some(r => r.device === id)) joins.push(id);   // Start su un pad nuovo = entra
      else if (roster.length && world.state === 'play') paused = !paused;
    }
    for (const id of new Set(joins)) { wakeAudio(); join(id); }
    if (Intro.active) {                // la storia: il gioco aspetta, ma chi vuole può già entrare
      for (const p of world.players) p.act = false;
      paused = false;
      if (!Intro.update(q.get('intro') ? 0 : dt, Input.anyHeld(), playSfx)) { Intro.draw(R.ctx, canvas.width, canvas.height); requestAnimationFrame(frame); return; }
    }
    if (ending) { ending = false; restart(); requestAnimationFrame(frame); return; }
    if (firstDna) { firstDna = false; restart(); requestAnimationFrame(frame); return; }   // finita la storia: chi ha DNA da parte lo spende
    if (!paused) updateWorld(world, dt);
    if (world.def.alarm && !paused && world.state === 'play' && world.players.length) {   // sirena
      sirenT -= dt;
      if (sirenT <= 0) { sirenT = 1.96; playSfx('siren'); }
    }
    flushDecals(world);
    bankDna();
    const nextDef = q.get('level') === 'proto' ? null : LEVELS[levelIdx + 1];
    render(world, { dt, paused, pads: Input.padCount(), dna: dnaBank, next: nextDef ? nextDef.name.split(' - ')[0].toLowerCase() : '' });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
