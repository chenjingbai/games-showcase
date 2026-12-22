// NEON RECON — Deep-City Terrain Scan: a flight game first.
// Bank, climb and thread 25 cyan scan gates (3+4+5+6+7) across five
// sectors, five climates: neon dusk, rain, snow, fog, polar night.
// Dead-centre gates pay 1250 and chain the combo; scanning raises
// EXPOSURE, so the fast line is the risky line. Weather is coupled:
// rain drags and slicks the strip, icing steals lift until you descend
// to de-ice, crosswind yaws you off line (XWIND / ICE / WEATHER FX).
// Chase + cockpit views (C), slim HUD (H hides it), and each sector
// ends in a precision landing on the lit exfil strip. Enemy fire —
// sparse flak, the odd SAM, searchlights — is garnish, not the meal.
import { buildIslandCityWorld, runwayApproachPoint, terrainHeightAt, RUNWAY } from './world.js';
import { newPlane, simulateAeroFlightPhysics, scorePrecisionRunwayTouchdown, clamp } from './flight.js';
import { drawScene } from './render.js';
import { drawFlightHud, drawTitle, drawPause, drawResults, drawLevelSelect, drawFail, drawWarning, levelCardRects, titleMenuRects, altToggleRect } from './hud.js';
import { LEVELS, buildSectorCourseAndDefenses, driftingScanGatePosition, crosswindGustAt, interceptorPatrolPosition, droneSwarmPosition } from './levels.js';
import { SynthJetAndWarningAudio } from './audio.js';
import { evaluateWeatherCoupling, applyWeatherCouplingToFlight } from './weather-coupling.js';
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
function fitCanvas() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();
const sound = new SynthJetAndWarningAudio();
const keys = new Set();
const mouse = { x: 0, y: 0, active: false };
const st = {
  world: buildIslandCityWorld(),
  plane: null,
  mode: 'title',
  camera: 'chase', showHud: true,
  objective: 0,
  scanned: 0,
  score: 0,
  elapsed: 0,
  time: 0,
  banner: null,
  warning: '',
  warnUntil: 0,
  pods: [],
  particles: [],
  centres: 0,
  starsGot: 0,
  cloudsGot: 0,
  result: null,
  landingTimer: 0,
  level: 0, levelDef: null, course: null, gateIdx: 0,
  fuel: 100, hull: 100, timeLeft: 0, windNow: null,
  unlocked: 0, levelStars: [0, 0, 0, 0, 0],
  levelCursor: 0, failReason: '', failSub: '', nearMisses: 0, hitCd: 0, icing: 0,
  exposure: 0, shield: 0, shieldFlash: 0, tracers: [], missiles: [], lockT: 0, empT: 0, spotted: false,
  best: loadBest(), menuCursor: 0, showOptions: false,
  sunScreen: null,
  still: false,
};
function loadProgress() {
  try {
    const v = JSON.parse(localStorage.getItem('neonrecon-progress') || 'null');
    if (v && Array.isArray(v.stars)) {
      return {
        unlocked: clamp(Math.round(v.unlocked) || 0, 0, 4),
        stars: [0, 1, 2, 3, 4].map((i) => clamp(Math.round(v.stars[i]) || 0, 0, 3)),
      };
    }
  } catch { /* private mode */ }
  return { unlocked: 0, stars: [0, 0, 0, 0, 0] };
}
{ const prog = loadProgress(); st.unlocked = prog.unlocked; st.levelStars = prog.stars; }
function saveProgress() {
  try {
    localStorage.setItem('neonrecon-progress',
      JSON.stringify({ unlocked: st.unlocked, stars: st.levelStars }));
  } catch { /* private mode */ }
}
function loadBest() {
  try {
    const v = JSON.parse(localStorage.getItem('neonrecon-best') || 'null');
    return v && Number.isFinite(v.score) && Number.isFinite(v.time) ? v : null;
  } catch { return null; }
}
function saveBest() {
  if (!st.best || st.score > st.best.score) {
    st.best = { score: st.score, time: Math.round(st.elapsed) };
    try { localStorage.setItem('neonrecon-best', JSON.stringify(st.best)); } catch { /* private mode */ }
  }
}
function banner(title, sub, dur = 3.6) {
  st.banner = { title, sub, t: 0, dur };
}
function warn(msg, secs = 2.4) {
  st.warning = msg;
  st.warnUntil = st.time + secs;
}
function startSectorRun(idx) {
  st.level = idx;
  st.levelDef = LEVELS[idx];
  st.world = buildIslandCityWorld();
  st.world.stops.forEach((isl, i) => { isl.lit = i < idx; });
  st.objective = st.levelDef.island;
  st.scanned = idx;
  st.course = buildSectorCourseAndDefenses(st.world, idx);
  st.gateIdx = 0;
  st.score = 0;
  st.elapsed = 0;
  st.timeLeft = st.levelDef.time;
  st.fuel = st.levelDef.fuel;
  st.hull = 100;
  st.centres = 0; st.starsGot = 0; st.cloudsGot = 0; st.nearMisses = 0; st.combo = 0;
  st.pods = []; st.particles = [];
  st.result = null; st.landingTimer = 0; st.pendingLanding = null;
  st.hitCd = 0; st.icing = 0; st.warning = ''; st.windNow = null;
  st.exposure = 0; st.shield = 20; st.tracers = []; st.missiles = [];
  st.lockT = 0; st.empT = 0; st.spotted = false;
  st.camera = 'chase';
  const isl = st.world.stops[st.objective];
  const prev = idx === 0 ? st.world.islands[0] : st.world.stops[idx - 1];
  const g0 = st.course.gates[0];
  const dx = g0.x - prev.x, dz = g0.z - prev.z, len = Math.hypot(dx, dz) || 1;
  st.plane = newPlane({
    x: g0.x - dx / len * 560, z: g0.z - dz / len * 560,
    alt: g0.alt + 18, heading: Math.atan2(dx, dz),
  });
  st.mode = 'fly';
  banner(`Level ${idx + 1} — ${st.levelDef.name}`,
    `${st.levelDef.gates} scan gates to ${isl.name}. ${st.levelDef.tag}`, 4.2);
}
function resetRun() { startSectorRun(st.level); }
function failSectorRun(reason, sub) {
  if (st.mode !== 'fly') return;
  st.mode = 'fail';
  st.failReason = reason;
  st.failSub = sub;
  sound.thump();
}
function completeSectorAndScore(landing) {
  const lv = st.levelDef;
  const timeBonus = Math.round(Math.max(0, st.timeLeft) * 12);
  const hullBonus = Math.round(st.hull * 6);
  const fuelBonus = Math.round(st.fuel * 4);
  st.score += timeBonus + hullBonus + fuelBonus + (landing ? landing.score * 10 : 0);
  const ratio = st.hull / 100 * 0.45 + st.fuel / 100 * 0.2
    + Math.max(0, st.timeLeft) / lv.time * 0.35;
  const stars = ratio > 0.62 ? 3 : ratio > 0.38 ? 2 : 1;
  st.levelStars[st.level] = Math.max(st.levelStars[st.level] || 0, stars);
  st.unlocked = Math.max(st.unlocked, Math.min(4, st.level + 1));
  saveProgress();
  st.result = {
    landing: landing || { score: Math.round(ratio * 100), stars, word: 'Sector scanned!' },
    centres: st.centres, stars: st.starsGot, clouds: st.cloudsGot,
    levelStars: stars, timeBonus, hullBonus, fuelBonus,
  };
  st.mode = 'results';
  saveBest();
  sound.fanfare();
}
function titleScene() {
  st.levelDef = null; st.course = null; st.banner = null; st.warning = '';
  st.world = buildIslandCityWorld();
  st.world.stops[0].lit = true;
  st.objective = 1;
  st.scanned = 1;
  st.plane = newPlane({ x: -260, z: -640, alt: 158, heading: 0.62 });
  st.plane.bank = -0.12;
  st.mode = 'title';
}
function burst(x, y, z, colours, n = 42, speed = 26) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.35) * 1.6;
    st.particles.push({
      x, y, z,
      vx: Math.cos(a) * Math.cos(e) * speed * (0.4 + Math.random()),
      vy: Math.sin(e) * speed * 0.8 + 7,
      vz: Math.sin(a) * Math.cos(e) * speed * (0.4 + Math.random()),
      life: 0, maxLife: 1.1 + Math.random() * 0.9,
      size: 2.2 + Math.random() * 2.6,
      colour: colours[i % colours.length],
      shape: Math.random() < 0.6 ? 'rect' : 'dot',
    });
  }
}
function updateFx(dt) {
  for (const pt of st.particles) {
    pt.life += dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    pt.vy -= 15 * dt;
    pt.vx *= 1 - dt * 0.7; pt.vz *= 1 - dt * 0.7;
  }
  st.particles = st.particles.filter((pt) => pt.life < pt.maxLife);
  for (const pod of st.pods) {
    const ground = terrainHeightAt(st.world.islands, pod.x, pod.z) + 4;
    if (pod.alt > ground) {
      pod.alt = Math.max(ground, pod.alt - 13 * dt);
      pod.x += Math.sin(st.time * 0.9 + pod.phase) * 3.5 * dt;
    } else pod.rest = (pod.rest || 0) + dt;
  }
  st.pods = st.pods.filter((c) => (c.rest || 0) < 14);
  for (const cloud of st.world.clouds) {
    cloud.x += cloud.drift * dt;
    if (cloud.x > 4300) cloud.x = -1600;
  }
  if (st.banner) {
    st.banner.t += dt;
    if (st.banner.t > st.banner.dur) st.banner = null;
  }
  if (st.warning && st.time > st.warnUntil) st.warning = '';
}
function evaluateScanGateObjective() {
  const p = st.plane;
  if (st.course && st.gateIdx < st.course.gates.length) {
    const gate = st.course.gates[st.gateIdx];
    const pos = driftingScanGatePosition(gate, st.time);
    const d = Math.hypot(p.x - pos.x, p.alt - pos.alt, p.z - pos.z);
    if (d < gate.r + 6) {
      gate.done = true;
      st.gateIdx++;
      const centre = d < gate.r * 0.45;
      if (centre) { st.centres++; st.combo = (st.combo || 0) + 1; } else st.combo = 0;
      const pts = 800 + (centre ? 450 + Math.min(4, st.combo - 1) * 150 : 0);
      st.score += pts;
      burst(pos.x, pos.alt, pos.z, ['#67e8f9', '#ffd873', '#9fe8a8', '#fff3da'], centre ? 72 : 48, centre ? 34 : 26);
      st.gateFlash = 1;
      sound.chime();
      st.exposure = Math.min(100, st.exposure + 9);
      banner(st.gateIdx < st.course.gates.length
        ? `Clean line · gate ${st.gateIdx}/${st.course.gates.length}  +${pts}${centre ? ` · dead centre${st.combo > 1 ? ` · combo ×${st.combo}` : '!'}` : ''}`
        : 'All scan gates clear — tower ring ahead!',
        st.gateIdx < st.course.gates.length ? 'Hold the racing line — bank early, climb through the next ring.'
          : `Thread the ring to mark ${st.world.stops[st.objective].name}.`, 2.4);
    }
  } else if (st.objective < st.world.stops.length) {
    const isl = st.world.stops[st.objective];
    const ring = isl.ringPos;
    const d = Math.hypot(p.x - ring.x, p.alt - ring.alt, p.z - ring.z);
    if (d < ring.r + 7) markSignalTowerScanned(isl, d);
  }
  if (st.course) for (const cell of st.course.cells) {
    if (cell.taken) continue;
    if (Math.hypot(p.x - cell.x, p.alt - cell.alt, p.z - cell.z) < 30) {
      cell.taken = true;
      st.hull = Math.min(100, st.hull + 34);
      st.fuel = Math.min(100, st.fuel + 18);
      st.score += 100;
      banner('Repair +34% hull', 'Patched up. Back on the line.', 1.8);
      sound.star();
    }
  }
  for (const star of st.world.stars) {
    if (star.taken) continue;
    if (Math.hypot(p.x - star.x, p.alt - star.alt, p.z - star.z) < 27) {
      star.taken = true;
      st.starsGot++;
      st.score += 150;
      st.shield = Math.min(60, st.shield + 14);
      burst(star.x, star.alt, star.z, ['#67e8f9', '#e0faff', '#ffb37a'], 18, 15);
      sound.star();
    }
  }
  for (const cloud of st.world.clouds) {
    if (cloud.scored) continue;
    if (Math.hypot(p.x - cloud.x, p.z - cloud.z) < cloud.s * 0.42
        && Math.abs(p.alt - cloud.alt) < 30) {
      cloud.scored = true;
      st.cloudsGot++;
      st.score += 100;
      st.exposure = Math.max(0, st.exposure - 16);
      burst(p.x, p.alt, p.z, ['#ffe2d2', '#f4aa9f', '#fff3da'], 22, 11);
    }
  }
}
function markSignalTowerScanned(isl, distToCentre) {
  isl.lit = true;
  st.scanned++;
  const centre = distToCentre < 14;
  if (centre) st.centres++;
  const points = 1000 + (centre ? 500 : 0);
  st.score += points;
  st.pods.push({
    x: st.plane.x, z: st.plane.z, alt: st.plane.alt - 6,
    phase: Math.random() * 6, colour: isl.signal.stripe, rest: 0,
  });
  burst(isl.ringPos.x, isl.ringPos.alt, isl.ringPos.z,
    ['#67e8f9', '#ffb37a', isl.signal.stripe, '#e0faff'], 64, 32);
  st.exposure = Math.min(100, st.exposure + 14);
  sound.chime();
  st.objective++;
  if (st.levelDef && st.levelDef.landing) {
    banner('All five sectors scanned — get out!',
      'Exfil: northbound precision landing on the lit strip.', 4.6);
  } else {
    completeSectorAndScore(null);
  }
}
function judgeExfilTouchdown(t) {
  if (t.headingErr > 1.05 || t.sink > 0.8) {
    st.plane.grounded = false;
    st.plane.alt = RUNWAY.alt + 58;
    st.plane.speed = Math.max(st.plane.speed, 58);
    st.plane.pitch = 0.14;
    warn(t.headingErr > 1.05 ? 'Wrong way round — land northbound up the lights!'
      : 'Still climbing — settle onto the strip.', 2.6);
    sound.thump();
    return;
  }
  if (!(st.levelDef && st.levelDef.landing && st.objective >= st.world.stops.length)) {
    st.plane.grounded = false;
    st.plane.alt = RUNWAY.alt + 58;
    st.plane.speed = Math.max(st.plane.speed, 58);
    st.plane.pitch = 0.14;
    banner('A touch-and-go!', 'The strip will keep — sectors still unscanned.', 2.8);
    sound.thump();
    return;
  }
  const landing = scorePrecisionRunwayTouchdown(t);
  st.landingTimer = 1.7;
  st.pendingLanding = landing;
  sound.thump();
  burst(st.plane.x, RUNWAY.alt + 8, st.plane.z, ['#ffd873', '#9fe8a8', '#ffb37a', '#fff3da'], 80, 30);
}
function handleFlightLandingEvents(events) {
  for (const ev of events) {
    if (ev.type === 'touchdown') judgeExfilTouchdown(ev);
    else if (ev.type === 'splash') {
      warn('You skimmed the sea! Hull scraped, still flying.');
      burst(st.plane.x, 4, st.plane.z, ['#bfe3f2', '#fff3da', '#8fd8ff'], 36, 18);
      sound.splash();
      st.score = Math.max(0, st.score - 100);
      applyHullAndShieldDamage(9, 'Sea impact tore at the hull!');
    } else if (ev.type === 'bump') {
      warn('You clipped the mountainside — hull rattled!');
      sound.thump();
      st.score = Math.max(0, st.score - 100);
      applyHullAndShieldDamage(11, 'The mountainside tore the hull!');
    } else if (ev.type === 'edge') {
      warn('Open ocean that way — turn back to the city.', 1.6);
    }
  }
}
function applyHullAndShieldDamage(amount, msg) {
  st.combo = 0;
  let dmg = amount * (st.levelDef ? st.levelDef.vuln : 1);
  const absorbed = Math.min(st.shield, dmg);
  st.shield -= absorbed; dmg -= absorbed; if (absorbed > 0) st.shieldFlash = 1;
  st.hull = Math.max(0, st.hull - dmg);
  if (msg) warn(msg, 2.2);
  if (st.hull <= 0) failSectorRun('Shot down', 'The city got you. Stay low, break locks hard, grab repair cells.');
}
function applyObstacleStrike(x, alt, z, label, dmg) {
  if (st.hitCd > 0) return;
  st.hitCd = 1.1;
  st.score = Math.max(0, st.score - 250);
  burst(st.plane.x, st.plane.alt, st.plane.z, ['#ffb37a', '#ff6a5a', '#fff3da'], 34, 20);
  sound.thump();
  const dx = st.plane.x - x, dz = st.plane.z - z, len = Math.hypot(dx, dz) || 1;
  st.plane.x += dx / len * 34; st.plane.z += dz / len * 34;
  if (alt - st.plane.alt < 18) st.plane.alt = alt + 10;
  applyHullAndShieldDamage(dmg, label);
}
function updateFuelIcingWindHazards(dt) {
  const lv = st.levelDef, p = st.plane;
  if (!lv || st.mode !== 'fly' || dt <= 0) return;
  if (st.landingTimer > 0) return;
  st.hitCd = Math.max(0, st.hitCd - dt);
  st.timeLeft -= dt;
  if (st.timeLeft <= 0) {
    failSectorRun('Window closed', 'Out of time — patrols seal the sector. Take the racing line.');
    return;
  }
  if (st.timeLeft < 25 && !st.warning) warn(`Only ${Math.ceil(st.timeLeft)}s before the window closes!`, 1.1);
  st.fuel = Math.max(0, st.fuel - dt * (0.55 + p.throttle * 1.15));
  if (st.fuel <= 0) {
    failSectorRun('Out of fuel', 'The tank ran dry over enemy ground. Ease the throttle, grab repair cells.');
    return;
  }
  if (st.fuel < 22 && !st.warning) warn('Fuel low — find a green repair cell!', 1.1);
  const strain = Math.max(0, Math.abs(p.bank) - 0.62) * 9
    + Math.max(0, Math.abs(p.pitch) - 0.30) * 12;
  if (strain > 0) {
    st.hull = Math.max(0, st.hull - strain * lv.vuln * dt);
    if (!st.warning) warn('Airframe stress — ease the stick!', 0.9);
    if (st.hull <= 0) { applyHullAndShieldDamage(0); return; }
  }
  if (lv.weather === 'snow') {
    st.icing = clamp(st.icing + dt * (p.alt > 120 ? 2.6 : -3.4), 0, 100);
    if (st.icing > 55 && !st.warning) warn(`Icing ${Math.round(st.icing)}% — descend to melt it!`, 1.1);
    if (st.icing >= 100) applyHullAndShieldDamage(6 * dt, 'Ice is tearing at the wings!');
  } else st.icing = Math.max(0, st.icing - dt * 8);
  st.windNow = crosswindGustAt(lv, st.course.courseDir, st.time);
  if (!p.grounded) {
    p.x += st.windNow.x * dt;
    p.z += st.windNow.z * dt;
    p.bank += Math.sin(st.time * 2.3) * lv.gust * 0.004;
  }
  applyWeatherCouplingToFlight(p, evaluateWeatherCoupling(lv, p, st.icing, st.windNow), dt);
  const c = st.course;
  for (const ob of c.obstacles) {
    if (Math.hypot(p.x - ob.x, p.z - ob.z) < ob.r + 7 && p.alt < ob.alt + 14)
      applyObstacleStrike(ob.x, ob.alt, ob.z, ob.kind === 'radar' ? 'Radar dish clipped you!' : 'Mountain strike!', 13);
  }
  for (const ridge of c.ridges) for (const sp of ridge.spires) {
    if (Math.hypot(p.x - sp.x, p.z - sp.z) < sp.r + 6 && p.alt < sp.h)
      applyObstacleStrike(sp.x, sp.h, sp.z, 'You scraped the mountain ridge!', 12);
  }
  for (const b of c.buildings) {
    if (Math.abs(p.x - b.x) < b.w / 2 + 7 && Math.abs(p.z - b.z) < b.d / 2 + 7 && p.alt < b.h)
      applyObstacleStrike(b.x, b.h, b.z, 'Tower strike! Mind the neon rooftops.', 15);
  }
  for (const fl of c.threats) {
    const pos = droneSwarmPosition(fl, st.time);
    const d = Math.hypot(p.x - pos.x, p.alt - pos.alt, p.z - pos.z);
    if (d < 30) applyObstacleStrike(pos.x, pos.alt, pos.z, 'Drone strike! Sparks everywhere.', 10);
    else if (d < 85 && !st.warning) warn('Drone swarm ahead — climb or turn!', 1.0);
  }
  for (const tp of c.interceptors) {
    const pos = interceptorPatrolPosition(tp, st.time);
    const d = Math.hypot(p.x - pos.x, p.alt - pos.alt, p.z - pos.z);
    if (d < 26) applyObstacleStrike(pos.x, pos.alt, pos.z, 'Mid-air collision with an interceptor!', 18);
    else if (d < 62 && !tp.nearMissed) {
      tp.nearMissed = true;
      st.nearMisses++;
      st.score += 150;
      banner('Near miss +150', 'Interceptor overshot — keep flying the line.', 1.6);
      sound.star();
    } else if (d > 220) tp.nearMissed = false;
    if (d < 170 && d >= 62 && !st.warning) warn('Interceptor crossing ahead!', 1.0);
  }
}
function updateAirDefenseCombat(dt) {
  const lv = st.levelDef, p = st.plane, c = st.course;
  if (!lv || !c || st.mode !== 'fly' || dt <= 0 || st.landingTimer > 0) return;
  st.spotted = false;
  for (const d of c.defenses) {
    d.flash = Math.max(0, d.flash - dt * 6);
    if (d.kind !== 'light') continue;
    const dist = Math.hypot(p.x - d.x, p.z - d.z);
    if (dist > 460 || p.alt > 300) continue;
    const sweep = st.time * 0.45 + d.phase;
    const toPlane = Math.atan2(p.x - d.x, p.z - d.z);
    let diff = Math.abs(((sweep - toPlane) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
    if (diff < 0.17) {
      st.spotted = true; st.icing = 38;
      st.exposure = Math.min(100, st.exposure + 30 * dt);
    }
  }
  if (st.spotted && !st.warning) warn('⚠ SPOTTED — searchlight on you, break away!', 1.0);
  const decay = p.alt < 75 ? 7.5 : p.alt < 130 ? 4.2 : 2.2;
  if (!st.spotted) st.exposure = Math.max(0, st.exposure - decay * dt);
  st.empT = Math.max(0, st.empT - dt);
  for (const z of c.empZones) {
    if (Math.hypot(p.x - z.x, p.alt - z.alt, p.z - z.z) < z.r) {
      st.empT = 0.4;
      st.fuel = Math.max(0, st.fuel - dt * 1.6);
      st.exposure = Math.min(100, st.exposure + 6 * dt);
      if (!st.warning) warn('⚡ EMP interference — controls scrambled!', 1.0);
    }
  }
  for (const d of c.defenses) {
    if (d.kind !== 'aa') continue;
    d.cd -= dt;
    const dist = Math.hypot(p.x - d.x, p.alt - d.h, p.z - d.z);
    if (dist > 680 || d.cd > 0) continue;
    d.cd = Math.max(0.9, 2.6 - st.exposure / 100 * 1.1) * (0.9 + Math.random() * 0.6);
    d.flash = 1;
    const tof = dist / 270;
    const spread = 64 - st.exposure * 0.34;
    const tx = p.x + Math.sin(p.heading) * p.speed * tof + (Math.random() - 0.5) * spread;
    const tz = p.z + Math.cos(p.heading) * p.speed * tof + (Math.random() - 0.5) * spread;
    const ty = p.alt + p.sink * tof * 0.6 + (Math.random() - 0.5) * spread * 0.6;
    const dx = tx - d.x, dy = ty - d.h, dz = tz - d.z, len = Math.hypot(dx, dy, dz) || 1;
    for (let i = 0; i < 2; i++) st.tracers.push({
      x: d.x, y: d.h, z: d.z,
      vx: dx / len * 270, vy: dy / len * 270, vz: dz / len * 270,
      life: -i * 0.07, maxLife: tof + 0.5,
    });
    if (dist < 520 && !st.warning && st.exposure > 45) warn('Flak! They have your range — jink!', 1.0);
  }
  for (const tr of st.tracers) {
    tr.life += dt;
    if (tr.life < 0) continue;
    tr.x += tr.vx * dt; tr.y += tr.vy * dt; tr.z += tr.vz * dt;
    if (!tr.hit && Math.hypot(p.x - tr.x, p.alt - tr.y, p.z - tr.z) < 15) {
      tr.hit = true; tr.life = tr.maxLife;
      burst(p.x, p.alt, p.z, ['#ffb37a', '#ff6a5a', '#fff3da'], 16, 14);
      sound.thump();
      applyHullAndShieldDamage(2.5, 'Flak grazed you — keep the line.');
    }
  }
  st.tracers = st.tracers.filter((t) => t.life < t.maxLife);
  const maxMissiles = st.level >= 3 ? 2 : 1;
  let locking = false;
  for (const d of c.defenses) {
    if (d.kind !== 'sam') continue;
    d.cd -= dt;
    const dist = Math.hypot(p.x - d.x, p.z - d.z);
    if (dist > 950 || d.cd > 0 || st.missiles.length >= maxMissiles) continue;
    locking = true;
    st.lockT += dt * (0.32 + st.exposure / 80) * (dist < 550 ? 1.2 : 0.7);
    if (st.lockT > 0.25 && !st.warning) warn('⚠ MISSILE LOCK — break hard when it fires!', 0.9);
    if (st.lockT >= 2.3) {
      st.lockT = 0; d.cd = 12; d.flash = 1;
      st.missiles.push({ x: d.x, y: d.h, z: d.z, vx: 0, vy: 38, vz: 0, life: 0, minD: 1e9, passed: false });
      banner('Missile away', 'One hard bank spoils it — then back to the gates.', 1.5);
      sound.thump();
    }
    break;
  }
  if (!locking) st.lockT = Math.max(0, st.lockT - dt * 1.4);
  for (const m of st.missiles) {
    m.life += dt;
    const dx = p.x - m.x, dy = p.alt - m.y, dz = p.z - m.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    m.minD = Math.min(m.minD, dist);
    const speed = Math.min(104, 50 + m.life * 36);
    const turn = 1.7 - Math.min(0.9, Math.abs(p.bank)) * 0.95;
    const k = 1 - Math.exp(-dt * turn);
    m.vx += (dx / dist * speed - m.vx) * k;
    m.vy += (dy / dist * speed - m.vy) * k;
    m.vz += (dz / dist * speed - m.vz) * k;
    m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
    if (Math.random() < 0.75) st.particles.push({
      x: m.x, y: m.y, z: m.z, vx: 0, vy: 2, vz: 0,
      life: 0, maxLife: 0.8, size: 2.6, colour: '#cfd8e6', shape: 'dot',
    });
    if (dist < 19) {
      m.life = 99;
      burst(p.x, p.alt, p.z, ['#ff6a5a', '#ffb37a', '#fff3da'], 46, 24);
      sound.thump();
      st.score = Math.max(0, st.score - 150);
      applyHullAndShieldDamage(10, 'Missile hit — shake it off, find a repair cell.');
    } else if (!m.passed && m.minD < 58 && dist > m.minD + 46) {
      m.passed = true;
      st.nearMisses++; st.score += 150;
      banner('Missile evaded +150', 'Overshot. The gates are the score — go.', 1.6);
      sound.star();
    }
  }
  st.missiles = st.missiles.filter((m) => m.life < 10);
}
const stick = { roll: 0, pitch: 0 };
function readThrottleBankClimbInput(dt) {
  const has = (...codes) => codes.some((c) => keys.has(c));
  let roll = (has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0);
  let pitch = (has('ArrowUp') ? 1 : 0) - (has('ArrowDown') ? 1 : 0);
  const expo = (v) => Math.sign(v) * Math.pow(Math.abs(v), 1.3);
  if (mouse.active && roll === 0) roll = expo(clamp(mouse.x * 1.5, -1, 1));
  if (mouse.active && pitch === 0) pitch = expo(clamp(-mouse.y * 1.4, -1, 1));
  const ease = (cur, target) => {
    const rate = Math.abs(target) > Math.abs(cur) ? 11 : 8.5;
    return cur + (target - cur) * (1 - Math.exp(-dt * rate));
  };
  stick.roll = ease(stick.roll, roll);
  stick.pitch = ease(stick.pitch, pitch);
  if (Math.abs(stick.roll) < 0.004) stick.roll = 0;
  if (Math.abs(stick.pitch) < 0.004) stick.pitch = 0;
  return {
    roll: stick.roll, pitch: stick.pitch,
    throttleDelta: (has('KeyW') ? 0.55 : 0) - (has('KeyS') ? 0.55 : 0),
    brake: has('Space'),
  };
}
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  sound.start();
  if (st.mode === 'title') {
    if (e.code === 'ArrowDown' || e.code === 'KeyS') st.menuCursor = Math.min(2, (st.menuCursor || 0) + 1);
    else if (e.code === 'ArrowUp' || e.code === 'KeyW') st.menuCursor = Math.max(0, (st.menuCursor || 0) - 1);
    else if (e.code === 'Enter' || e.code === 'Space') {
      if (st.menuCursor === 0) startSectorRun(Math.min(st.unlocked, 4));
      else if (st.menuCursor === 1) { st.mode = 'levels'; st.levelCursor = Math.min(st.unlocked, 4); }
      else st.showOptions = !st.showOptions;
    }
  } else if (st.mode === 'levels') {
    if (e.code === 'ArrowRight' || e.code === 'KeyD') st.levelCursor = Math.min(4, st.levelCursor + 1);
    else if (e.code === 'ArrowLeft' || e.code === 'KeyA') st.levelCursor = Math.max(0, st.levelCursor - 1);
    else if (e.code === 'Enter' || e.code === 'Space') {
      if (st.levelCursor <= st.unlocked) startSectorRun(st.levelCursor);
      else warn('Locked — finish the previous level first.', 1.6);
    } else if (e.code === 'Escape') { titleScene(); }
    else if (/^Digit[1-5]$/.test(e.code)) {
      const i = Number(e.code.slice(5)) - 1;
      if (i <= st.unlocked) startSectorRun(i);
      else warn('Locked — finish the previous level first.', 1.6);
    }
  } else if (st.mode === 'fail') {
    if (e.code === 'Enter' || e.code === 'KeyR') startSectorRun(st.level);
    else if (e.code === 'KeyL' || e.code === 'Escape') { titleScene(); st.mode = 'levels'; st.levelCursor = st.level; }
  } else if (st.mode === 'results' && e.code === 'Enter') {
    if (st.level < 4) startSectorRun(st.level + 1);
    else { titleScene(); st.mode = 'levels'; }
  } else if (st.mode === 'results' && e.code === 'KeyL') {
    titleScene(); st.mode = 'levels'; st.levelCursor = st.level;
  } else if (st.mode === 'results' && e.code === 'KeyR') startSectorRun(st.level);
  else if (e.code === 'KeyP' || e.code === 'Escape') {
    if (st.mode === 'fly') st.mode = 'pause';
    else if (st.mode === 'pause') st.mode = 'fly';
  } else if (st.mode === 'pause' && e.code === 'Enter') resetRun();
  else if (e.code === 'KeyH' && (st.mode === 'fly' || st.mode === 'pause')) {
    st.showHud = st.showHud === false;
  } else if (e.code === 'KeyC' && (st.mode === 'fly' || st.mode === 'pause')) {
    st.camera = st.camera === 'chase' ? 'cockpit' : 'chase';
  } else if (e.code === 'KeyR' && (st.mode === 'fly' || st.mode === 'pause')) {
    startSectorRun(st.level);
  } else if (e.code === 'KeyL' && (st.mode === 'fly' || st.mode === 'pause')) {
    titleScene(); st.mode = 'levels'; st.levelCursor = st.level;
  } else if (e.code === 'KeyM') {
    warn(sound.toggleMute() ? 'Sound off (M)' : 'Sound on (M)', 1.4);
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => { keys.clear(); mouse.active = false; });
canvas.addEventListener('pointerleave', () => { mouse.active = false; });
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
  mouse.y = ((e.clientY - r.top) / r.height) * 2 - 1;
  mouse.active = Math.abs(mouse.x) > 0.06 || Math.abs(mouse.y) > 0.06;
});
canvas.addEventListener('pointerdown', (e) => {
  sound.start();
  if (st.mode === 'title') {
    const r = canvas.getBoundingClientRect();
    const mx = (e.clientX - r.left) / r.width * W, my = (e.clientY - r.top) / r.height * H;
    const hit = titleMenuRects(W, H).findIndex((q) => mx >= q.x && mx <= q.x + q.w && my >= q.y && my <= q.y + q.h);
    if (hit === 0) startSectorRun(Math.min(st.unlocked, 4));
    else if (hit === 2) { st.menuCursor = 2; st.showOptions = !st.showOptions; }
    else { st.mode = 'levels'; st.levelCursor = Math.min(st.unlocked, 4); }
  }
  else if (st.mode === 'levels') {
    const r = canvas.getBoundingClientRect();
    const mx = (e.clientX - r.left) / r.width * W;
    const my = (e.clientY - r.top) / r.height * H;
    levelCardRects(W, H).forEach((rect, i) => {
      if (mx >= rect.x && mx <= rect.x + rect.w && my >= rect.y && my <= rect.y + rect.h) {
        st.levelCursor = i;
        if (i <= st.unlocked) startSectorRun(i);
      }
    });
  } else if (st.mode === 'fly' || st.mode === 'pause') {
    const r = canvas.getBoundingClientRect(), q = altToggleRect(W, H);
    const mx = (e.clientX - r.left) / r.width * W, my = (e.clientY - r.top) / r.height * H;
    if (mx >= q.x && mx <= q.x + q.w && my >= q.y && my <= q.y + q.h) st.showHud = st.showHud === false;
  } else if (st.mode === 'fail') startSectorRun(st.level);
  else if (st.mode === 'results') {
    if (st.level < 4) startSectorRun(st.level + 1);
    else { titleScene(); st.mode = 'levels'; }
  }
});
window.addEventListener('wheel', (e) => {
  if (st.mode === 'fly') st.plane.throttle = clamp(st.plane.throttle - Math.sign(e.deltaY) * 0.06, 0.08, 1);
}, { passive: true });
function shotPreset(n) {
  st.still = true;
  st.time = 14.25;
  const pose = (level, gateIdx, dist, bank, side = 0, altOff = 4) => {
    startSectorRun(level);
    st.gateIdx = gateIdx;
    st.course.gates.forEach((g, i) => { g.done = i < gateIdx; });
    const gate = driftingScanGatePosition(st.course.gates[gateIdx], st.time);
    const dir = st.course.courseDir;
    st.plane = newPlane({
      x: gate.x - dir.ux * dist + dir.px * side,
      z: gate.z - dir.uz * dist + dir.pz * side,
      alt: gate.alt + altOff, heading: Math.atan2(dir.ux, dir.uz),
    });
    st.plane.bank = bank; st.plane.throttle = 0.82; st.plane.speed = 68;
    st.windNow = crosswindGustAt(st.levelDef, dir, st.time);
    return { gate, dir };
  };
  const parkInterceptors = (gate, dir, ahead, side, altOff) => {
    const tp = st.course.interceptors[0];
    tp.x = gate.x - dir.ux * ahead + dir.px * side;
    tp.z = gate.z - dir.uz * ahead + dir.pz * side;
    tp.alt = gate.alt + altOff;
    tp.phase = 0.25 - st.time * tp.speed / (tp.span * 2);
  };
  const parkSwarm = (gate, dir, ahead, side, altOff) => {
    const fl = st.course.threats[0];
    fl.x = gate.x - dir.ux * ahead + dir.px * side;
    fl.z = gate.z - dir.uz * ahead + dir.pz * side;
    fl.alt = gate.alt + altOff; fl.phase = -st.time * fl.speed;
  };
  const parkDef = (kind, gate, dir, ahead, side) => {
    const d = st.course.defenses.find((x) => x.kind === kind);
    if (!d) return null;
    d.x = gate.x - dir.ux * ahead + dir.px * side;
    d.z = gate.z - dir.uz * ahead + dir.pz * side;
    d.flash = 1;
    return d;
  };
  const fakeFire = (gate, dir, withMissile) => {
    const p = st.plane;
    st.tracers = [];
    for (let stream = 0; stream < 1; stream++) {
      const sx = gate.x - dir.ux * (60 + stream * 90) + dir.px * (stream - 1) * 130;
      const sz = gate.z - dir.uz * (60 + stream * 90) + dir.pz * (stream - 1) * 130;
      for (let i = 0; i < 4; i++) {
        const t = i / 4;
        st.tracers.push({
          x: sx + (p.x - sx) * t + (stream - 1) * 14, y: 55 + (p.alt - 55) * t + stream * 7,
          z: sz + (p.z - sz) * t, vx: (p.x - sx) * 0.85, vy: (p.alt - 55) * 0.85, vz: (p.z - sz) * 0.85, life: 0, maxLife: 9,
        });
      }
    }
    st.missiles = withMissile ? [{
      x: p.x - dir.ux * 150 + dir.px * 66, y: p.alt + 16, z: p.z - dir.uz * 150 + dir.pz * 66,
      vx: dir.ux * 90, vy: 0, vz: dir.uz * 90, life: 2, minD: 80, passed: false,
    }] : [];
    if (withMissile) for (let i = 1; i <= 9; i++) st.particles.push({
      x: st.missiles[0].x - dir.ux * i * 13 + dir.px * i * 2.2,
      y: st.missiles[0].y + i * 1.6, z: st.missiles[0].z - dir.uz * i * 13 + dir.pz * i * 2.2,
      vx: 0, vy: 0, vz: 0, life: 0.1, maxLife: 9, size: 3.4, colour: '#cfd8e6', shape: 'dot',
    });
  };
  if (n === 4) {
    startSectorRun(1);
    st.world.stops.forEach((isl) => { isl.lit = true; });
    st.objective = 5; st.scanned = 5;
    st.gateIdx = st.course.gates.length;
    st.course.gates.forEach((g) => { g.done = true; });
    st.score = 11240; st.elapsed = 131; st.timeLeft = 54;
    st.fuel = 41; st.hull = 88; st.shield = 26; st.exposure = 44; st.nearMisses = 3; st.combo = 3;
    st.plane = newPlane({ x: 10, z: RUNWAY.zSouth - 238, alt: RUNWAY.alt + 37, heading: 0.03 });
    st.plane.bank = 0.14; st.plane.pitch = -0.13;
    st.plane.throttle = 0.5; st.plane.speed = 49;
    st.windNow = { x: 0, z: 0, speed: 12, from: 'right' };
    st.tracers = []; st.missiles = [];
    st.banner = null;
    st.warning = '';
    return;
  }
  if (n === 2) {
    const { gate, dir } = pose(0, 1, 250, -0.34);
    st.camera = 'cockpit';
    st.score = 2450; st.elapsed = 47; st.timeLeft = 103;
    st.fuel = 86; st.hull = 97; st.shield = 34; st.exposure = 38; st.combo = 2;
    parkDef('aa', gate, dir, 120, -150);
    parkDef('light', gate, dir, 210, 170);
    fakeFire(gate, dir, false);
    st.banner = { title: 'Clean line +1400 · combo ×2', sub: 'Bank early — climb through the next ring.', t: 0.6, dur: 2.4 };
    st.warning = '';
    return;
  }
  if (n === 3) {
    const { gate, dir } = pose(4, 3, 260, -0.55);
    st.score = 8450; st.elapsed = 118; st.timeLeft = 92;
    st.fuel = 58; st.hull = 76; st.shield = 20; st.exposure = 74; st.nearMisses = 2;
    st.spotted = true; st.icing = 38;
    const light = parkDef('light', gate, dir, 95, -155);
    if (light) light.phase = Math.atan2(st.plane.x - light.x, st.plane.z - light.z) - st.time * 0.45;
    st.tracers = []; st.missiles = []; st.particles = [];
    st.windNow = { x: 0, z: 0, speed: 18, from: 'left' };
    st.banner = null;
    st.warning = '';
    return;
  }
  if (n === 1) { titleScene(); st.mode = 'title'; st.menuCursor = 0; st.showOptions = false; st.banner = null; st.warning = ''; return; }
  const { gate, dir } = pose(2, 2, 310, 0.52);
  st.score = 5120; st.elapsed = 86; st.timeLeft = 79;
  st.fuel = 67; st.hull = 82; st.shield = 18; st.exposure = 57; st.nearMisses = 1;
  st.icing = 47; st.empT = 0.3;
  parkInterceptors(gate, dir, 170, -100, 10);
  parkDef('aa', gate, dir, 100, 165);
  parkDef('light', gate, dir, 220, -175);
  fakeFire(gate, dir, true);
  st.missiles = [];
  st.windNow = { x: 0, z: 0, speed: 14, from: 'left' };
  st.banner = { title: 'Near miss! +350', sub: 'Interceptor overshot — icing 47%, descend to melt it.', t: 0.6, dur: 2.0 };
  st.warning = '';
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (st.still) dt = 0;
  st.frameDt = dt;
  st.time += dt;
  if (st.mode === 'title' || st.mode === 'levels') {
    st.plane.x += Math.sin(st.plane.heading) * 21 * dt;
    st.plane.z += Math.cos(st.plane.heading) * 21 * dt;
    st.plane.bank = -0.12 + Math.sin(st.time * 0.4) * 0.07;
    st.plane.prop += dt * 46;
    if (st.plane.z > 520) titleScene();
    updateFx(dt);
    if (st.warning && st.time > st.warnUntil) st.warning = '';
  } else if (st.mode === 'fly') {
    st.elapsed += dt; st.shieldFlash = Math.max(0, st.shieldFlash - dt * 2.4);
    st.gateFlash = Math.max(0, (st.gateFlash || 0) - dt * 1.6);
    const events = [];
    const inp = readThrottleBankClimbInput(dt);
    if (st.icing > 0) { const dull = 1 - st.icing / 100 * 0.62; inp.roll *= dull; inp.pitch *= dull; }
    if (st.empT > 0) { inp.roll *= 0.45; inp.pitch *= 0.45; }
    const steps = Math.max(1, Math.min(8, Math.ceil(dt / (1 / 120))));
    for (let i = 0; i < steps; i++) simulateAeroFlightPhysics(st.plane, inp, dt / steps, st.world, events);
    handleFlightLandingEvents(events);
    updateFuelIcingWindHazards(dt);
    updateAirDefenseCombat(dt);
    if (st.mode === 'fly' && !st.still) evaluateScanGateObjective();
    updateFx(dt);
    if (!st.warning && st.plane.alt < 34 && !st.plane.grounded) warn('Low over the water — climb a touch (↑).', 1.2);
    if (!st.warning && st.plane.speed < 31 && !st.plane.grounded) warn('Mushing — add throttle (W), easy target!', 1.2);
    if (st.landingTimer > 0) {
      st.landingTimer -= dt;
      if (st.landingTimer <= 0 && st.pendingLanding) {
        const landing = st.pendingLanding;
        st.pendingLanding = null;
        completeSectorAndScore(landing);
      }
    }
  } else if (st.mode === 'results') {
    updateFx(dt);
    if (st.warning && st.time > st.warnUntil) st.warning = '';
    st.plane.prop += dt * 6;
  }
  sound.update(st.plane, st.mode === 'fly');
  const pr = drawScene(ctx, W, H, st);
  if (st.mode === 'title') { drawTitle(ctx, W, H, st); drawWarning(ctx, W, H, st); }
  else if (st.mode === 'levels') { drawLevelSelect(ctx, W, H, st); drawWarning(ctx, W, H, st); }
  else if (st.mode === 'fail') { drawFlightHud(ctx, W, H, st, pr); drawFail(ctx, W, H, st); }
  else if (st.mode === 'results') drawResults(ctx, W, H, st);
  else {
    drawFlightHud(ctx, W, H, st, pr);
    if (st.mode === 'pause') drawPause(ctx, W, H, st);
  }
}
const shot = new URLSearchParams(location.search).get('shot');
if (shot) shotPreset(parseInt(shot, 10) || 1);
else titleScene();
window.__neonrecon = st;
requestAnimationFrame(frame);