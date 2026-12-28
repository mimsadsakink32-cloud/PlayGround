(() => {
  'use strict';
  const canvas = document.querySelector('#game');
  const ctx = canvas.getContext('2d', { alpha: false });
  const $ = (id) => document.getElementById(id);
  const ui = {
    title: $('titleOverlay'), pause: $('pauseOverlay'), end: $('endOverlay'), hud: $('hud'),
    hp: $('healthFill'), energy: $('energyFill'), score: $('score'), stage: $('stageName'), stageNo: $('stageNumber'),
    bossHud: $('bossHud'), bossFill: $('bossFill'), bossName: $('bossName'), combo: $('comboReadout'), callout: $('powerCallout'),
    toast: $('toast'), mobile: $('mobileControls'), modal: $('controlsModal')
  };
  const W = 960, H = 540, TAU = Math.PI * 2;
  const stages = [
    { name: 'DHAKA AFTER DARK', sky: ['#142c32','#635143'], far: '#233a3b', near: '#142723', ground: '#30302a', accent: '#f5ae56', boss: 'THE ENFORCER' },
    { name: 'RIVERFRONT RIOT', sky: ['#152734','#80614b'], far: '#283d43', near: '#1b2926', ground: '#30342c', accent: '#62d1bd', boss: 'IRON JACKAL' },
    { name: 'CITADEL OF ASH', sky: ['#291d29','#9a5245'], far: '#3a2932', near: '#292227', ground: '#332a28', accent: '#ff795c', boss: 'THE WARLORD' }
  ];
  const powers = [
    { name: 'KAMEHAMEHA', color: '#58d8ff', kind: 'beam' },
    { name: 'AMATERASU', color: '#ff4b3e', kind: 'flame' },
    { name: 'SIX EYES', color: '#76a6ff', kind: 'pulse' },
    { name: 'SHARINGAN', color: '#ff395d', kind: 'slash' },
    { name: 'EMERALD STORM', color: '#4dffae', kind: 'storm' }
  ];
  const game = {
    mode: 'title', time: 0, camera: 0, stageIndex: 0, worldLength: 1970,
    player: null, enemies: [], particles: [], projectiles: [], floating: [], keys: Object.create(null),
    score: 0, combo: 0, comboTimer: 0, spawnSet: new Set(), bossSpawned: false,
    shake: 0, flash: 0, backgroundSeed: 0, powerIndex: 0, touch: Object.create(null),
    lastUi: 0, toastTimer: 0, reducedMotion: false
  };
  let dpr = 1, lastFrame = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  }
  window.addEventListener('resize', resize, { passive: true });
  resize();

  function newPlayer() {
    return { x: 100, lane: .55, vx: 0, vy: 0, z: 0, vz: 0, hp: 100, energy: 15, facing: 1,
      state: 'idle', stateTime: 0, attack: null, attackTimer: 0, hitOnce: false, invuln: 0,
      guarding: false, transform: 0, hurt: 0, walk: 0, damageFlash: 0 };
  }
  function beginGame() {
    audio.init(); audio.resume(); game.mode = 'playing'; game.stageIndex = 0; game.score = 0;
    startStage(); ui.title.hidden = true; ui.pause.hidden = true; ui.end.hidden = true; ui.hud.hidden = false;
    if (isTouchDevice()) ui.mobile.hidden = false;
    announce('STAGE 01 — DHAKA AFTER DARK');
  }
  function startStage() {
    game.camera = 0; game.player = newPlayer(); game.enemies = []; game.particles = []; game.projectiles = []; game.floating = [];
    game.spawnSet = new Set(); game.bossSpawned = false; game.shake = 0; game.flash = 0;
    game.worldLength = 1970; game.backgroundSeed = game.stageIndex * 131;
    ui.stage.textContent = stages[game.stageIndex].name; ui.stageNo.textContent = `STAGE 0${game.stageIndex + 1}`;
    ui.bossHud.hidden = true;
  }
  function isTouchDevice() { return matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0; }
  function announce(text, duration = 1.8) {
    ui.toast.textContent = text; ui.toast.classList.add('show'); game.toastTimer = duration;
  }
  function showCallout(text) {
    ui.callout.textContent = text; ui.callout.classList.add('show');
    clearTimeout(showCallout.timer); showCallout.timer = setTimeout(() => ui.callout.classList.remove('show'), 1250);
  }
  function enemy(kind, x, lane) {
    const boss = kind === 'boss';
    const hp = boss ? 470 + game.stageIndex * 115 : kind === 'brute' ? 125 : 78;
    return { kind, x, lane, hp, maxHp: hp, facing: -1, state: 'approach', stateTime: Math.random() * .6,
      attackTimer: .5 + Math.random(), attack: 0, hit: 0, invuln: 0, walk: Math.random() * 6,
      speed: boss ? 48 + game.stageIndex * 4 : kind === 'brute' ? 37 : 54,
      damage: boss ? 15 : kind === 'brute' ? 11 : 8, dead: false, knock: 0, flash: 0 };
  }
  function spawnAtProgress() {
    const p = game.player;
    [380, 780, 1190, 1530].forEach((at, index) => {
      if (p.x > at && !game.spawnSet.has(index)) {
        game.spawnSet.add(index);
        const count = index === 3 ? 2 : 2;
        for (let n = 0; n < count; n++) {
          const lane = .28 + Math.random() * .55;
          game.enemies.push(enemy((index + n + game.stageIndex) % 4 === 2 ? 'brute' : 'thug', p.x + 260 + n * 82, lane));
        }
      }
    });
    if (p.x > game.worldLength && !game.bossSpawned) {
      game.bossSpawned = true;
      game.enemies = game.enemies.filter(e => e.kind === 'boss' || e.hp > 0);
      game.enemies.push(enemy('boss', game.worldLength + 150, .48));
      ui.bossName.textContent = stages[game.stageIndex].boss; ui.bossHud.hidden = false;
      announce(`${stages[game.stageIndex].boss} ENTERS THE FIGHT`, 2.4); audio.sting();
    }
  }
  function held(name) { return !!game.keys[name] || !!game.touch[name]; }
  function pressAction(name) {
    if (game.mode !== 'playing') return;
    if (name === 'punch' || name === 'kick') startAttack(name);
    else if (name === 'jump') jump();
    else if (name === 'special') special();
    else if (name === 'transform') transform();
  }
  function startAttack(type) {
    const p = game.player;
    if (!p || p.attackTimer > 0 || p.hurt > 0 || p.guarding) return;
    p.attack = type; p.attackTimer = type === 'punch' ? .34 : .53; p.stateTime = 0; p.hitOnce = false;
    p.state = type; p.walk = 0; audio.hitSwing(type);
  }
  function jump() {
    const p = game.player;
    if (!p || p.z > 0 || p.vz !== 0 || p.hurt > 0) return;
    p.vz = 365; p.state = 'jump'; audio.jump();
  }
  function transform() {
    const p = game.player;
    if (p.transform > 0 && p.energy >= 60) {
      p.energy -= 60; p.invuln = .8; game.shake = .6; game.flash = .25;
      areaStrike(260, 145, 95, true); showCallout('ONE PUNCH'); audio.ultimate();
      p.transform = Math.max(p.transform, 2.2); return;
    }
    if (p.transform <= 0 && p.energy >= 65) {
      p.energy -= 65; p.transform = 9; p.invuln = .95; game.shake = .35; game.flash = .17;
      burst(p.x, laneY(p.lane) - p.z, '#b8ff6a', 38, 190); showCallout('AWAKENING — EMERALD ASCENDANT'); audio.transform();
    } else announce(p.transform > 0 ? 'BUILD 60 ENERGY FOR ONE PUNCH' : 'NEED 65 ENERGY TO AWAKEN', 1.3);
  }
  function special() {
    const p = game.player;
    if (!p || p.energy < 25 || p.attackTimer > .18 || p.hurt > 0) { if (p && p.energy < 25) announce('ENERGY LOW — LAND MORE HITS', 1.2); return; }
    p.energy -= 25; p.attackTimer = .55; p.attack = 'special'; p.state = 'special'; p.stateTime = 0; p.hitOnce = false;
    const power = powers[game.powerIndex++ % powers.length];
    showCallout(power.name); audio.power(power.kind);
    game.projectiles.push({ x: p.x + p.facing * 38, lane: p.lane, dir: p.facing, speed: 500, life: 1.2, color: power.color, kind: power.kind, damage: p.transform > 0 ? 105 : 72, hit: new Set() });
    burst(p.x + p.facing * 36, laneY(p.lane) - p.z - 40, power.color, 15, 110);
  }
  function areaStrike(range, damage, radius, ultimate = false) {
    const p = game.player;
    for (const e of game.enemies) {
      if (e.hp <= 0 || Math.abs(e.lane - p.lane) * 90 > radius) continue;
      const dx = (e.x - p.x) * p.facing;
      if (dx > -35 && dx < range) damageEnemy(e, damage, ultimate ? 190 : 95);
    }
  }
  function laneY(lane) { return 331 + lane * 115; }
  function damageEnemy(e, amount, knock = 55) {
    if (e.hp <= 0) return;
    const p = game.player, boosted = p.transform > 0 ? 1.55 : 1;
    e.hp -= amount * boosted; e.hit = .25; e.flash = .16; e.knock = p.facing * knock; e.state = e.hp <= 0 ? 'down' : 'hit';
    if (e.hp <= 0) e.stateTime = 0;
    e.facing = -p.facing; game.combo++; game.comboTimer = 1.35; game.score += Math.round(amount * 10 * (1 + Math.min(game.combo, 12) * .08));
    p.energy = Math.min(100, p.energy + (e.kind === 'boss' ? 3.5 : 6));
    burst(e.x, laneY(e.lane) - 30, e.kind === 'boss' ? '#ff8b67' : '#f5cf77', 7, 100);
    game.shake = Math.max(game.shake, e.kind === 'boss' ? .17 : .08); audio.enemyHit(e.kind === 'boss');
    floatingText(e.x, laneY(e.lane) - 48, `${Math.round(amount * boosted)}`, e.kind === 'boss' ? '#ffb68f' : '#f4e3a8');
    if (e.hp <= 0) {
      e.hp = 0; e.dead = true; game.score += e.kind === 'boss' ? 5000 : 450;
      if (e.kind === 'boss') setTimeout(() => { if (game.mode === 'playing') stageWon(); }, 950);
    }
  }
  function damagePlayer(amount) {
    const p = game.player;
    if (p.invuln > 0 || p.z > 20 || p.hp <= 0) return;
    const reduced = p.guarding ? amount * .2 : amount;
    p.hp = Math.max(0, p.hp - reduced); p.hurt = .32; p.invuln = .72; p.state = p.guarding ? 'guard' : 'hurt';
    p.energy = Math.min(100, p.energy + (p.guarding ? 2 : 1)); game.shake = .23; audio.playerHit();
    if (p.hp <= 0) finishGame(false);
  }
  function stageWon() {
    if (game.mode !== 'playing') return;
    if (game.stageIndex < stages.length - 1) {
      game.stageIndex++; game.score += 2500; startStage();
      game.player.hp = 100; game.player.energy = 35; announce(`STAGE 0${game.stageIndex + 1} — ${stages[game.stageIndex].name}`, 2.4); audio.sting();
    } else finishGame(true);
  }
  function finishGame(won) {
    game.mode = 'end'; ui.mobile.hidden = true; ui.end.hidden = false; ui.hud.hidden = true;
    $('endEyebrow').textContent = won ? 'THE CITY REMEMBERS' : 'EVERY LEGEND HAS A LAST STAND';
    $('endTitle').textContent = won ? 'LEGENDARY!' : 'FIGHT AGAIN';
    $('endMessage').textContent = won ? 'Dhaka is safe—for now. You are a true legend.' : 'The streets are still waiting for their warrior.';
    $('finalScore').textContent = String(game.score).padStart(6, '0');
  }

  function update(dt) {
    game.time += dt;
    game.shake = Math.max(0, game.shake - dt * .7); game.flash = Math.max(0, game.flash - dt);
    if (game.toastTimer > 0 && (game.toastTimer -= dt) <= 0) ui.toast.classList.remove('show');
    updateParticles(dt);
    if (game.mode !== 'playing') return;
    const p = game.player;
    p.stateTime += dt; p.walk += dt * (Math.abs(p.vx) > 5 ? 9 : 2);
    p.invuln = Math.max(0, p.invuln - dt); p.hurt = Math.max(0, p.hurt - dt); p.transform = Math.max(0, p.transform - dt);
    p.damageFlash = Math.max(0, p.damageFlash - dt);
    p.guarding = held('guard') && p.z < 1 && p.hurt <= 0;
    const left = held('left'), right = held('right'), up = held('up'), down = held('down');
    const speed = p.transform > 0 ? 205 : 172;
    let dx = (right ? 1 : 0) - (left ? 1 : 0), dy = (down ? 1 : 0) - (up ? 1 : 0);
    if (p.hurt > 0 || p.guarding || p.attackTimer > .23 && p.attack !== 'special') { dx *= .25; dy *= .25; }
    if (dx) p.facing = dx > 0 ? 1 : -1;
    p.vx = dx * speed; p.x += p.vx * dt;
    p.lane = clamp(p.lane + dy * 1.15 * dt, .12, .91);
    p.x = clamp(p.x, 70, game.worldLength + (game.bossSpawned ? 225 : 70));
    if (p.z > 0 || p.vz > 0) {
      p.z += p.vz * dt; p.vz -= 900 * dt;
      if (p.z <= 0) { p.z = 0; p.vz = 0; if (p.state === 'jump') p.state = 'idle'; }
    }
    if (p.attackTimer > 0) {
      const previous = p.attackTimer; p.attackTimer = Math.max(0, p.attackTimer - dt);
      if (!p.hitOnce && previous > (p.attack === 'kick' ? .31 : .19) && p.attackTimer <= (p.attack === 'kick' ? .31 : .19)) strikeNearby();
      if (p.attackTimer === 0) { p.attack = null; if (p.state === 'punch' || p.state === 'kick' || p.state === 'special') p.state = 'idle'; }
    }
    if (p.hurt <= 0 && !p.attack && !p.guarding && p.z === 0) p.state = Math.abs(p.vx) > 5 || Math.abs(dy) > 0 ? 'walk' : 'idle';
    spawnAtProgress();
    updateEnemies(dt); updateProjectiles(dt);
    const targetCam = clamp(p.x - 300, 0, game.worldLength - 500);
    game.camera += (targetCam - game.camera) * Math.min(1, dt * 5.2);
    if (game.comboTimer > 0) game.comboTimer -= dt; else game.combo = 0;
    if (game.time - game.lastUi > .08) updateHud();
  }
  function strikeNearby() {
    const p = game.player; p.hitOnce = true;
    let connected = false;
    for (const e of game.enemies) {
      if (e.hp <= 0) continue;
      const dx = (e.x - p.x) * p.facing, laneGap = Math.abs(e.lane - p.lane);
      const reach = p.attack === 'kick' ? 120 : 83;
      if (dx > -35 && dx < reach && laneGap < (p.attack === 'kick' ? .22 : .19) && Math.abs(e.x - p.x) < 135) {
        damageEnemy(e, p.attack === 'kick' ? 31 : 21, p.attack === 'kick' ? 120 : 65); connected = true;
      }
    }
    if (!connected) { game.combo = Math.max(0, game.combo - 1); }
  }
  function updateEnemies(dt) {
    const p = game.player;
    for (const e of game.enemies) {
      if (e.hp <= 0) { e.stateTime += dt; continue; }
      e.walk += dt * (e.state === 'approach' ? 7 : 2); e.hit = Math.max(0, e.hit - dt); e.invuln = Math.max(0, e.invuln - dt); e.flash = Math.max(0, e.flash - dt);
      if (e.knock) { e.x += e.knock * dt; e.knock *= Math.max(0, 1 - dt * 6); if (Math.abs(e.knock) < 5) e.knock = 0; }
      const dx = p.x - e.x, laneGap = p.lane - e.lane;
      e.facing = dx > 0 ? 1 : -1;
      if (e.state === 'hit' && e.hit > 0) continue;
      if (Math.abs(dx) > (e.kind === 'boss' ? 93 : 59) || Math.abs(laneGap) > .14) {
        e.state = 'approach'; e.x += Math.sign(dx) * e.speed * dt;
        e.lane = clamp(e.lane + Math.sign(laneGap) * Math.min(Math.abs(laneGap), dt * .48), .12, .91);
      } else {
        e.state = 'idle'; e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.state = 'attack'; e.attack = e.kind === 'boss' ? .55 : .4; e.attackTimer = e.kind === 'boss' ? 1.5 : 1.15 + Math.random() * .5;
          if (e.kind === 'boss') { audio.bossVoice(); game.shake = Math.max(game.shake, .12); }
        }
        if (e.state === 'attack') {
          e.attack -= dt;
          if (e.attack <= 0) {
            e.state = 'idle';
            if (Math.abs(p.x - e.x) < (e.kind === 'boss' ? 135 : 90) && Math.abs(p.lane - e.lane) < .24) damagePlayer(e.damage);
          }
        }
      }
    }
    game.enemies = game.enemies.filter(e => !e.dead || e.stateTime < .8);
  }
  function updateProjectiles(dt) {
    const p = game.player;
    for (const shot of game.projectiles) {
      shot.x += shot.dir * shot.speed * dt; shot.life -= dt;
      for (const e of game.enemies) {
        if (e.hp <= 0 || shot.hit.has(e) || Math.abs(e.lane - shot.lane) > (shot.kind === 'storm' ? .55 : .22)) continue;
        if ((e.x - shot.x) * shot.dir > -18 && (e.x - shot.x) * shot.dir < 55) {
          shot.hit.add(e); damageEnemy(e, shot.damage, shot.kind === 'beam' ? 115 : 80);
          if (shot.kind === 'beam' || shot.kind === 'storm') shot.damage *= .76;
          else shot.life = Math.min(shot.life, .16);
        }
      }
      if (Math.random() < dt * 40) burst(shot.x, laneY(shot.lane) - 24, shot.color, 1, 25);
    }
    game.projectiles = game.projectiles.filter(s => s.life > 0 && s.x > game.camera - 100 && s.x < game.camera + W + 140);
  }
  function updateParticles(dt) {
    for (const part of game.particles) {
      part.life -= dt; part.x += part.vx * dt; part.y += part.vy * dt; part.vy += (part.gravity || 0) * dt;
      part.vx *= Math.max(0, 1 - dt * 1.4); part.radius *= part.shrink || 1;
    }
    game.particles = game.particles.filter(p => p.life > 0 && p.radius > .25);
    for (const f of game.floating) { f.life -= dt; f.y -= 32 * dt; }
    game.floating = game.floating.filter(f => f.life > 0);
  }
  function burst(x, y, color, count = 10, force = 100) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * TAU, speed = force * (.3 + Math.random() * .75);
      game.particles.push({ x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 20,
        radius: 1.5 + Math.random() * 3, life: .22 + Math.random() * .48, color, gravity: 110, shrink: .985 });
    }
  }
  function floatingText(x, y, text, color) { game.floating.push({ x, y, text, color, life: .72 }); }
  function updateHud() {
    game.lastUi = game.time;
    const p = game.player; if (!p) return;
    ui.hp.style.width = `${p.hp}%`; ui.energy.style.width = `${p.energy}%`;
    ui.score.textContent = String(game.score).padStart(6, '0');
    const boss = game.enemies.find(e => e.kind === 'boss' && e.hp > 0);
    ui.bossHud.hidden = !boss;
    if (boss) ui.bossFill.style.width = `${Math.max(0, boss.hp / boss.maxHp * 100)}%`;
    ui.combo.textContent = game.combo > 1 && game.comboTimer > 0 ? `${game.combo} HIT COMBO` : (p.transform > 0 ? 'AWAKENED' : '');
    ui.hp.style.background = p.hp < 28 ? 'linear-gradient(90deg,#d43d45,#ff7771)' : '';
  }

  function draw() {
    ctx.save();
    if (game.shake > 0 && game.mode === 'playing') ctx.translate((Math.random() - .5) * game.shake * 18, (Math.random() - .5) * game.shake * 13);
    drawStreet();
    if (game.mode === 'title') {
      const sample = { x: 345, lane: .55, z: 0, facing: 1, state: 'idle', walk: game.time * 2.4, attack: null, attackTimer: 0, transform: 0, hurt: 0, guarding: false, invuln: 0 };
      drawFighter(sample, true);
      drawNeonSign(692, 286, 'DHAKA  •  199X', '#f4b76b');
    } else {
      for (const e of game.enemies) drawFighter(e, false);
      drawFighter(game.player, true);
      drawShots();
    }
    drawParticles();
    if (game.flash > 0) { ctx.fillStyle = `rgba(222,255,202,${game.flash * 1.4})`; ctx.fillRect(0, 0, W, H); }
    ctx.restore();
  }
  function drawStreet() {
    const stage = stages[game.stageIndex] || stages[0], camera = game.mode === 'title' ? game.time * 7 : game.camera;
    const sky = ctx.createLinearGradient(0, 0, 0, 340); sky.addColorStop(0, stage.sky[0]); sky.addColorStop(1, stage.sky[1]);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    const haze = ctx.createLinearGradient(0, 180, 0, 350); haze.addColorStop(0, '#db9a6420'); haze.addColorStop(1, '#e58d3b00');
    ctx.fillStyle = haze; ctx.fillRect(0, 160, W, 190);
    // Distant rooftops
    const farOffset = (camera * .18) % 360;
    for (let i = -1; i < 5; i++) {
      const x = i * 360 - farOffset, h = 88 + ((i + game.backgroundSeed + 10) % 4) * 23;
      ctx.fillStyle = stage.far; ctx.fillRect(x, 245 - h, 300, h + 18);
      ctx.fillStyle = '#b7ab8533';
      for (let wx = 0; wx < 6; wx++) for (let wy = 0; wy < 3; wy++) {
        if ((wx * 3 + wy + i) % 3 !== 0) ctx.fillRect(x + 18 + wx * 42, 260 - h + wy * 23, 16, 9);
      }
      ctx.fillStyle = '#b6824b'; ctx.fillRect(x + 25, 242 - h, 52, 4);
    }
    // Moon and distant birds
    ctx.fillStyle = '#ffe4ae'; ctx.globalAlpha = .68; ctx.beginPath(); ctx.arc(760, 91, 24, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff2c4'; ctx.globalAlpha = .55;
    for (let i = 0; i < 25; i++) { const sx = (i * 197 + 51) % W, sy = 32 + (i * 41) % 175; ctx.fillRect(sx, sy, 1.5, 1.5); }
    ctx.globalAlpha = 1;
    // Foreground shop fronts, shutters and signboards
    const nearOffset = (camera * .42) % 440;
    for (let i = -1; i < 4; i++) {
      const x = i * 440 - nearOffset, height = 87 + ((i + game.backgroundSeed + 20) % 3) * 15;
      ctx.fillStyle = stage.near; ctx.fillRect(x, 240 - height, 420, height + 40);
      ctx.fillStyle = '#080f0e'; ctx.fillRect(x + 16, 250 - height, 162, height - 5);
      ctx.fillStyle = '#101b18'; ctx.fillRect(x + 24, 258 - height, 146, height - 20);
      ctx.fillStyle = '#0c1412'; ctx.fillRect(x + 212, 258 - height, 122, height - 18);
      ctx.fillStyle = '#263e31'; ctx.fillRect(x + 9, 241 - height, 345, 8);
      ctx.fillStyle = i % 2 ? '#eea34d' : '#40c892'; ctx.fillRect(x + 45, 205 - height, 135, 23);
      ctx.fillStyle = '#07100d'; ctx.font = 'bold 12px Rajdhani'; ctx.textAlign = 'center'; ctx.fillText(i % 2 ? 'CHA BARI' : 'NIGHT MARKET', x + 112, 221 - height);
      ctx.fillStyle = '#e9b55b'; ctx.globalAlpha = .8; ctx.beginPath(); ctx.arc(x + 307, 218 - height, 7, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      ctx.fillStyle = '#e0ad5b22'; ctx.fillRect(x + 198, 250 - height, 3, height - 8);
      // dangling wires and awning
      ctx.strokeStyle = '#0c1511'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + 6, 185 - height); ctx.quadraticCurveTo(x + 120, 214 - height, x + 265, 184 - height); ctx.stroke();
    }
    // Street, curb and wet reflections
    const streetTop = 323;
    ctx.fillStyle = '#202721'; ctx.fillRect(0, streetTop, W, H - streetTop);
    ctx.fillStyle = '#77705a'; ctx.fillRect(0, streetTop, W, 5);
    ctx.fillStyle = '#393b31'; ctx.fillRect(0, streetTop + 7, W, 11);
    ctx.fillStyle = '#242720'; ctx.fillRect(0, streetTop + 18, W, 4);
    for (let i = -1; i < 15; i++) {
      const x = i * 92 - (camera * .9) % 92;
      ctx.fillStyle = i % 3 === 0 ? '#c1a06a14' : '#d8d1a009';
      ctx.beginPath(); ctx.ellipse(x + 34, 385 + (i % 4) * 27, 24 + (i % 3) * 9, 2 + i % 3, 0, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = '#d9c58f13'; ctx.lineWidth = 1;
    for (let i = 0; i < 7; i++) { const y = 357 + i * 30; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y + 3); ctx.stroke(); }
    // View edge vignette
    const vignette = ctx.createLinearGradient(0, 0, 0, H); vignette.addColorStop(0, '#02060422'); vignette.addColorStop(.6, '#02060400'); vignette.addColorStop(1, '#03060470');
    ctx.fillStyle = vignette; ctx.fillRect(0, 0, W, H);
  }
  function drawNeonSign(x, y, text, color) {
    ctx.save(); ctx.shadowColor = color; ctx.shadowBlur = 12; ctx.fillStyle = color; ctx.font = 'bold 13px Rajdhani'; ctx.textAlign = 'center'; ctx.fillText(text, x, y); ctx.restore();
  }
  function drawFighter(a, hero) {
    if (!a) return;
    const screenX = a.x - (game.mode === 'title' ? 0 : game.camera), baseY = laneY(a.lane) - (a.z || 0);
    if (screenX < -100 || screenX > W + 100) return;
    const boss = a.kind === 'boss', scale = boss ? 1.32 : hero ? 1 : a.kind === 'brute' ? 1.06 : .96;
    const bob = a.state === 'walk' || a.state === 'approach' ? Math.abs(Math.sin(a.walk)) * 2.4 : 0;
    const pose = a.state === 'attack' || a.state === 'punch' || a.state === 'kick' || a.state === 'special';
    const swing = pose ? Math.sin(Math.min(1, (a.stateTime || 0) * 7)) : 0;
    const dir = a.facing || 1;
    ctx.save(); ctx.translate(screenX, baseY - bob); ctx.scale(scale * dir, scale);
    // Grounding shadow stays on the pavement, even for jumps.
    if (!boss || true) {
      ctx.save(); ctx.scale(1, .34); ctx.fillStyle = '#0204037a'; ctx.beginPath(); ctx.ellipse(0, 7 + (a.z ? a.z * .05 : 0), 26 + Math.max(0, 20 - (a.z || 0)) * .2, 9, 0, 0, TAU); ctx.fill(); ctx.restore();
    }
    if (hero && a.transform > 0) {
      ctx.save(); ctx.globalAlpha = .68 + Math.sin(game.time * 17) * .22; ctx.strokeStyle = '#a8ff63'; ctx.lineWidth = 3; ctx.shadowColor = '#a8ff63'; ctx.shadowBlur = 20;
      ctx.beginPath(); ctx.ellipse(0, -39, 29 + Math.sin(game.time * 12) * 4, 57, 0, 0, TAU); ctx.stroke(); ctx.restore();
      for (let i = 0; i < 3; i++) { ctx.fillStyle = i % 2 ? '#f5e96c' : '#b5ff68'; ctx.globalAlpha = .6; ctx.beginPath(); ctx.ellipse(Math.sin(game.time * 7 + i * 2) * 27, -32 + Math.cos(game.time * 9 + i) * 24, 2, 6, Math.sin(game.time * 5 + i), 0, TAU); ctx.fill(); } ctx.globalAlpha = 1;
    }
    const skin = hero ? '#c88d68' : boss ? '#9a624c' : '#b37b5e';
    const shirt = hero ? (a.transform > 0 ? '#158c55' : '#08704c') : boss ? '#30252a' : a.kind === 'brute' ? '#7a382e' : '#8a513b';
    const trim = hero ? '#f4c65f' : boss ? '#a74634' : '#d1a353';
    const pants = hero ? '#121d18' : boss ? '#211e21' : '#34342c';
    const hurt = a.hurt > 0 || a.hit > 0;
    if (hurt && Math.floor(game.time * 30) % 2 === 0) ctx.globalAlpha = .7;
    // Cape/scarf flick
    if (hero) {
      ctx.fillStyle = '#b58a3d'; ctx.beginPath(); ctx.moveTo(-8, -79); ctx.lineTo(-29 - Math.sin(game.time * 8) * 3, -73); ctx.lineTo(-25, -43); ctx.lineTo(-6, -55); ctx.closePath(); ctx.fill();
    }
    // Legs and boots
    const stride = a.state === 'walk' || a.state === 'approach' ? Math.sin(a.walk) * 7 : 0;
    ctx.strokeStyle = pants; ctx.lineWidth = 11; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-6, -30); ctx.lineTo(-8 + stride, -12); ctx.lineTo(-12 + stride, -2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, -30); ctx.lineTo(8 - stride, -12); ctx.lineTo(12 - stride, -2); ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillStyle = hero ? '#0a1712' : '#1a1b19'; ctx.beginPath(); ctx.roundRect(-20 + stride, -7, 17, 7, 2); ctx.fill(); ctx.beginPath(); ctx.roundRect(3 - stride, -7, 18, 7, 2); ctx.fill();
    if (hero) { ctx.fillStyle = trim; ctx.fillRect(-18 + stride, -4, 12, 2); ctx.fillRect(6 - stride, -4, 12, 2); }
    // Belt
    ctx.fillStyle = pants; ctx.beginPath(); ctx.moveTo(-13, -47); ctx.lineTo(13, -47); ctx.lineTo(11, -27); ctx.lineTo(-11, -27); ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim; ctx.fillRect(-13, -49, 26, 4); ctx.fillStyle = '#ffe18a'; ctx.fillRect(-2, -49, 5, 5);
    // Torso silhouette
    ctx.fillStyle = shirt; ctx.beginPath(); ctx.moveTo(-11, -82); ctx.lineTo(10, -82); ctx.lineTo(16, -75); ctx.lineTo(13, -48); ctx.lineTo(-13, -48); ctx.lineTo(-16, -75); ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim; ctx.beginPath(); ctx.moveTo(-12, -79); ctx.lineTo(-7, -82); ctx.lineTo(0, -76); ctx.lineTo(7, -82); ctx.lineTo(12, -79); ctx.lineTo(7, -73); ctx.lineTo(0, -69); ctx.lineTo(-7, -73); ctx.closePath(); ctx.fill();
    if (hero) {
      ctx.fillStyle = '#f5d875'; ctx.font = '900 10px Barlow Condensed'; ctx.textAlign = 'center'; ctx.fillText('M', 0, -57);
      ctx.strokeStyle = '#41d29a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-12, -53); ctx.lineTo(-7, -50); ctx.moveTo(12, -53); ctx.lineTo(7, -50); ctx.stroke();
    } else if (boss) {
      ctx.fillStyle = trim; ctx.fillRect(-12, -64, 24, 3); ctx.fillStyle = '#ffd8a4'; ctx.font = '900 8px Barlow Condensed'; ctx.textAlign = 'center'; ctx.fillText('X', 0, -54);
    } else { ctx.fillStyle = '#25231e'; ctx.fillRect(-3, -64, 6, 8); }
    // Arms in a ready stance, one arm reaches on each move
    const armWidth = boss ? 10 : 8;
    ctx.lineCap = 'round'; ctx.lineWidth = armWidth; ctx.strokeStyle = shirt;
    ctx.beginPath(); ctx.moveTo(-11, -76); ctx.lineTo(-17, -63); ctx.lineTo(-13, -54 + (pose ? -4 : 0)); ctx.stroke();
    const reach = pose ? (a.state === 'kick' ? 7 : 14 + Math.max(0, swing) * 5) : 0;
    ctx.beginPath(); ctx.moveTo(11, -76); ctx.lineTo(18 + reach, -69 + (pose ? -6 : 0)); ctx.lineTo(19 + reach, -60 + (pose ? -7 : 0)); ctx.stroke();
    ctx.lineWidth = 1; ctx.fillStyle = hero ? '#d9a780' : '#b57b5c';
    ctx.beginPath(); ctx.arc(-13, -53, 5, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.arc(19 + reach, -60 + (pose ? -7 : 0), 5, 0, TAU); ctx.fill();
    if (hero) { ctx.strokeStyle = trim; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-13, -53, 5, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(19 + reach, -60 + (pose ? -7 : 0), 5, 0, TAU); ctx.stroke(); }
    // Head, hair and face
    ctx.fillStyle = skin; ctx.beginPath(); ctx.ellipse(0, -91, boss ? 13 : 11, boss ? 14 : 13, 0, 0, TAU); ctx.fill();
    if (hero) {
      ctx.fillStyle = '#101613'; ctx.beginPath(); ctx.moveTo(-11, -95); ctx.lineTo(-13, -106); ctx.lineTo(-5, -101); ctx.lineTo(-3, -111); ctx.lineTo(2, -103); ctx.lineTo(8, -108); ctx.lineTo(10, -100); ctx.lineTo(12, -96); ctx.lineTo(8, -94); ctx.lineTo(-9, -94); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#171a15'; ctx.fillRect(3, -92, 4, 1.7); ctx.fillRect(-7, -92, 4, 1.7);
      ctx.strokeStyle = '#593927'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-1, -82); ctx.lineTo(3, -81); ctx.stroke();
    } else {
      ctx.fillStyle = boss ? '#1b171b' : '#211b19'; ctx.beginPath(); ctx.ellipse(0, -98, 12, 8, 0, Math.PI, TAU); ctx.fill();
      if (boss) { ctx.fillStyle = '#ad4434'; ctx.fillRect(-8, -92, 16, 3); }
      ctx.fillStyle = '#261a17'; ctx.fillRect(3, -92, 4, 2); ctx.fillRect(-7, -92, 4, 2);
    }
    if (!hero && boss) { ctx.fillStyle = '#181a19'; ctx.fillRect(-4, -82, 8, 3); }
    if (a.guarding) { ctx.strokeStyle = '#89e9c2'; ctx.lineWidth = 2; ctx.globalAlpha = .75; ctx.beginPath(); ctx.arc(4, -60, 33, -1.1, 1.1); ctx.stroke(); ctx.globalAlpha = 1; }
    if (hero && a.transform > 0) { ctx.fillStyle = '#f5f26d'; ctx.beginPath(); ctx.moveTo(-8, -100); ctx.lineTo(-11, -116); ctx.lineTo(-3, -108); ctx.lineTo(2, -122); ctx.lineTo(4, -108); ctx.lineTo(12, -114); ctx.lineTo(8, -98); ctx.closePath(); ctx.fill(); }
    if (a.kind === 'boss' && a.hp > 0) { ctx.fillStyle = '#ffd4ad'; ctx.font = '900 10px Rajdhani'; ctx.textAlign = 'center'; ctx.fillText('✦', 0, -117); }
    ctx.restore();
  }
  function drawShots() {
    for (const s of game.projectiles) {
      const x = s.x - game.camera, y = laneY(s.lane) - 25;
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.shadowColor = s.color; ctx.shadowBlur = 18;
      if (s.kind === 'beam') {
        ctx.strokeStyle = s.color; ctx.lineWidth = 17; ctx.globalAlpha = .2; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + s.dir * 83, y); ctx.stroke();
        ctx.globalAlpha = .85; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + s.dir * 58, y); ctx.stroke();
      } else {
        ctx.fillStyle = s.color; ctx.globalAlpha = .85; ctx.beginPath(); ctx.ellipse(x, y, s.kind === 'storm' ? 22 : 14, s.kind === 'storm' ? 24 : 12, 0, 0, TAU); ctx.fill();
        ctx.globalAlpha = .95; ctx.fillStyle = '#efffff'; ctx.beginPath(); ctx.arc(x, y, 4, 0, TAU); ctx.fill();
        ctx.strokeStyle = s.color; ctx.lineWidth = 3; ctx.globalAlpha = .55; ctx.beginPath(); ctx.moveTo(x - s.dir * 25, y); ctx.lineTo(x - s.dir * 8, y); ctx.stroke();
      }
      ctx.restore();
    }
  }
  function drawParticles() {
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const p of game.particles) {
      const x = p.x - (game.mode === 'title' ? 0 : game.camera);
      ctx.globalAlpha = Math.min(1, p.life * 3); ctx.fillStyle = p.color; ctx.shadowColor = p.color; ctx.shadowBlur = 7;
      ctx.beginPath(); ctx.arc(x, p.y, p.radius, 0, TAU); ctx.fill();
    }
    ctx.restore();
    for (const f of game.floating) {
      ctx.globalAlpha = Math.min(1, f.life * 2); ctx.fillStyle = f.color; ctx.font = '900 14px Barlow Condensed'; ctx.textAlign = 'center'; ctx.shadowColor = '#060807'; ctx.shadowBlur = 4;
      ctx.fillText(f.text, f.x - game.camera, f.y); ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    }
  }

  class ArcadeAudio {
    constructor() { this.context = null; this.master = null; this.volume = .48; this.enabled = true; this.musicTimer = null; this.note = 0; this.noise = null; }
    init() {
      if (this.context) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { $('soundToggle').classList.add('muted'); $('soundLabel').textContent = 'NO AUDIO'; return; }
      this.context = new AC(); this.master = this.context.createGain(); this.master.gain.value = this.volume; this.master.connect(this.context.destination);
      const buffer = this.context.createBuffer(1, Math.floor(this.context.sampleRate * .5), this.context.sampleRate), data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      this.noise = buffer; this.startMusic();
    }
    resume() { if (this.context?.state === 'suspended') this.context.resume(); }
    setVolume(value) { this.volume = value; this.applyVolume(); }
    toggle() { this.enabled = !this.enabled; this.applyVolume(); return this.enabled; }
    applyVolume() { if (this.master && this.context) this.master.gain.setTargetAtTime(this.enabled ? this.volume : 0, this.context.currentTime, .04); }
    tone(freq, duration = .12, type = 'square', amount = .1, slide = 0) {
      if (!this.context || !this.enabled) return;
      const t = this.context.currentTime, osc = this.context.createOscillator(), gain = this.context.createGain();
      osc.type = type; osc.frequency.setValueAtTime(freq, t);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + duration);
      gain.gain.setValueAtTime(.0001, t); gain.gain.exponentialRampToValueAtTime(Math.max(.001, amount), t + .012); gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
      osc.connect(gain); gain.connect(this.master); osc.start(t); osc.stop(t + duration + .02);
    }
    noiseHit(duration = .13, amount = .1, filterFreq = 950) {
      if (!this.context || !this.enabled) return;
      const t = this.context.currentTime, src = this.context.createBufferSource(), filter = this.context.createBiquadFilter(), gain = this.context.createGain();
      src.buffer = this.noise; filter.type = 'lowpass'; filter.frequency.value = filterFreq;
      gain.gain.setValueAtTime(amount, t); gain.gain.exponentialRampToValueAtTime(.0001, t + duration);
      src.connect(filter); filter.connect(gain); gain.connect(this.master); src.start(t); src.stop(t + duration);
    }
    startMusic() {
      if (this.musicTimer) return;
      const bass = [55, 55, 65.4, 73.4, 55, 82.4, 73.4, 65.4], lead = [220, 0, 261.6, 293.7, 329.6, 293.7, 261.6, 196];
      this.musicTimer = setInterval(() => {
        if (!this.context || !this.enabled || this.context.state !== 'running') return;
        const i = this.note++ % bass.length;
        this.tone(bass[i], .19, 'triangle', .12, -3);
        if (lead[i]) this.tone(lead[i], .11, 'square', .028, 12);
        if (i % 4 === 0) { this.noiseHit(.07, .047, 140); this.tone(48, .1, 'sine', .09, -20); }
        else if (i % 2 === 0) this.noiseHit(.035, .018, 3600);
      }, 245);
    }
    hitSwing(type) { this.tone(type === 'kick' ? 170 : 280, .08, 'triangle', .045, type === 'kick' ? -100 : -160); }
    jump() { this.tone(280, .16, 'sine', .045, 260); }
    enemyHit(boss) { this.noiseHit(boss ? .2 : .105, boss ? .18 : .12, boss ? 520 : 1200); this.tone(boss ? 82 : 115, .14, 'triangle', .12, -40); }
    playerHit() { this.noiseHit(.21, .16, 600); this.tone(95, .18, 'sawtooth', .09, -30); }
    power(kind) { this.tone(kind === 'beam' ? 180 : 390, .5, 'sawtooth', .1, kind === 'flame' ? -120 : 720); this.noiseHit(.2, .08, 2100); }
    transform() { this.tone(110, .8, 'sawtooth', .12, 700); this.tone(220, .75, 'triangle', .09, 950); }
    ultimate() { this.tone(65, .9, 'sawtooth', .18, -30); this.noiseHit(.42, .22, 400); this.tone(700, .4, 'sine', .11, -500); }
    bossVoice() { this.tone(75, .18, 'sawtooth', .07, -18); }
    sting() { this.tone(440, .22, 'square', .07, 110); this.tone(660, .34, 'triangle', .06, 170); }
  }
  const audio = new ArcadeAudio();

  function pauseGame() {
    if (game.mode === 'playing') { game.mode = 'paused'; ui.pause.hidden = false; ui.mobile.hidden = true; game.keys = Object.create(null); game.touch = Object.create(null); }
  }
  function resumeGame() {
    if (game.mode === 'paused') { game.mode = 'playing'; ui.pause.hidden = true; if (isTouchDevice()) ui.mobile.hidden = false; audio.resume(); }
  }
  function openControls() { ui.modal.hidden = false; }
  function closeControls() { ui.modal.hidden = true; }
  function setSoundUi() {
    $('soundIcon').textContent = audio.enabled ? '♪' : '×';
    $('soundLabel').textContent = audio.enabled ? 'SOUND ON' : 'SOUND OFF';
    $('soundToggle').classList.toggle('active', audio.enabled);
  }
  const keyNames = {
    ArrowLeft: 'left', a: 'left', ArrowRight: 'right', d: 'right', ArrowUp: 'up', w: 'up', ArrowDown: 'down', s: 'down',
    Shift: 'guard', ' ': 'jump', j: 'punch', k: 'kick', l: 'special', q: 'transform'
  };
  window.addEventListener('keydown', (event) => {
    const key = event.key, lower = key.length === 1 ? key.toLowerCase() : key;
    if (['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' ','Shift'].includes(key)) event.preventDefault();
    if (key === 'Escape' || lower === 'p') {
      if (!ui.modal.hidden) closeControls(); else if (game.mode === 'playing') pauseGame(); else if (game.mode === 'paused') resumeGame();
      return;
    }
    if (game.mode === 'title' && (key === 'Enter' || key === ' ')) { beginGame(); return; }
    if (game.mode === 'end' && key === 'Enter') { beginGame(); return; }
    const mapped = keyNames[key] || keyNames[lower];
    if (!mapped) return;
    if (!event.repeat && ['punch','kick','jump','special','transform'].includes(mapped)) pressAction(mapped);
    if (mapped === 'guard') game.keys.guard = true;
    else if (['left','right','up','down'].includes(mapped)) game.keys[mapped] = true;
  }, { passive: false });
  window.addEventListener('keyup', (event) => {
    const key = event.key, lower = key.length === 1 ? key.toLowerCase() : key, mapped = keyNames[key] || keyNames[lower];
    if (mapped) game.keys[mapped] = false;
  });
  window.addEventListener('blur', () => { game.keys = Object.create(null); game.touch = Object.create(null); });

  $('startButton').addEventListener('click', beginGame);
  $('restartButton').addEventListener('click', beginGame);
  $('resumeButton').addEventListener('click', resumeGame);
  $('pauseButton').addEventListener('click', pauseGame);
  $('helpButton').addEventListener('click', openControls);
  $('titleControls').addEventListener('click', openControls);
  $('pauseControls').addEventListener('click', openControls);
  $('closeControls').addEventListener('click', closeControls);
  $('gotItButton').addEventListener('click', closeControls);
  ui.modal.addEventListener('click', (event) => { if (event.target === ui.modal) closeControls(); });
  $('soundToggle').addEventListener('click', () => { audio.init(); audio.resume(); audio.toggle(); setSoundUi(); });
  $('volume').addEventListener('input', (event) => { audio.init(); audio.setVolume(Number(event.target.value) / 100); });
  document.querySelectorAll('.dpad [data-dir]').forEach((button) => {
    const dir = button.dataset.dir;
    button.addEventListener('pointerdown', (event) => { event.preventDefault(); button.setPointerCapture(event.pointerId); game.touch[dir] = true; });
    const release = (event) => { event.preventDefault(); game.touch[dir] = false; };
    button.addEventListener('pointerup', release); button.addEventListener('pointercancel', release); button.addEventListener('lostpointercapture', () => { game.touch[dir] = false; });
  });
  document.querySelectorAll('.mobile-actions [data-action]').forEach((button) => {
    const action = button.dataset.action;
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault(); button.setPointerCapture(event.pointerId); button.classList.add('pressed');
      if (action === 'block') game.touch.guard = true; else pressAction(action);
    });
    const release = (event) => { event.preventDefault(); button.classList.remove('pressed'); if (action === 'block') game.touch.guard = false; };
    button.addEventListener('pointerup', release); button.addEventListener('pointercancel', release); button.addEventListener('lostpointercapture', () => { button.classList.remove('pressed'); if (action === 'block') game.touch.guard = false; });
  });
  function frame(now) {
    const dt = lastFrame ? Math.min(.04, (now - lastFrame) / 1000) : .016;
    lastFrame = now; update(dt); draw(); requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
