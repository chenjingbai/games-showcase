// NEON RECON — the occupied-city renderer.
import { RUNWAY, rng } from './world.js';
import { clamp, wrapAngle } from './flight.js';
import { driftingScanGatePosition, interceptorPatrolPosition, droneSwarmPosition } from './levels.js';
import { drawStealthReconJetChaseView, drawLitCockpitInstruments } from './jet-view.js';
const SUN_AZIMUTH = -0.40;
const SUN_ELEV = 0.115;
const PALETTES = {
 clear: { sky: ['#070418', '#1b0f3d', '#3d1458', '#7a1e5e', '#e85d3d'],
  sea: ['#7a3a5e', '#3d2a5e', '#1d1d42', '#0a0a24'], sun: 0.85, stars: 0.9,
  cloud: ['150,120,200', '100,80,160', '60,50,110'], glitter: '#67e8f9' },
 rain: { sky: ['#0a1024', '#16203c', '#24365a', '#3a527a', '#5a7aa8'],
  sea: ['#3a527a', '#24365a', '#16233f', '#0a1226'], sun: 0.12, stars: 0,
  cloud: ['120,140,180', '80,100,140', '50,65,100'], glitter: '#67e8f9' },
 snow: { sky: ['#2c3a5e', '#4a5f8c', '#7a94bc', '#b3c6de', '#e8eef7'],
  sea: ['#7a94bc', '#4c6484', '#2c3f5c', '#16233f'], sun: 0.3, stars: 0.2,
  cloud: ['230,238,250', '190,205,230', '140,160,195'], glitter: '#a5f3fc' },
 fog: { sky: ['#14102e', '#2c2450', '#4a3d73', '#6e5a94', '#9a7ab3'],
  sea: ['#5a4a7d', '#3d3263', '#241d42', '#120e26'], sun: 0.22, stars: 0.3,
  cloud: ['170,150,205', '130,110,170', '90,75,130'], glitter: '#f0abfc' },
 night: { sky: ['#02040f', '#050b24', '#0a1a3d', '#10294f', '#1a3a63'],
  sea: ['#1d3a5f', '#12294a', '#0a1a36', '#040b1e'], sun: 0, stars: 1,
  cloud: ['70,96,140', '44,64,104', '24,38,72'], glitter: '#9fd8ff' },
};
function palette(st) {
 return PALETTES[st.levelDef ? st.levelDef.weather : 'clear'] || PALETTES.clear;
}
let camState = null;
export function smoothChaseCockpitCamera(plane, mode, dt, snap) {
 const target = makeCamera(plane, mode);
 if (!camState || snap || !(dt > 0) ||
   Math.hypot(target.x - camState.x, target.z - camState.z) > 220) {
  camState = { ...target };
  return camState;
 }
 const rate = mode === 'cockpit' ? 16 : 5.2;
 const k = 1 - Math.exp(-dt * rate);
 const kh = 1 - Math.exp(-dt * (mode === 'cockpit' ? 16 : 4.4));
 camState.x += (target.x - camState.x) * k;
 camState.z += (target.z - camState.z) * k;
 camState.alt += (target.alt - camState.alt) * k;
 camState.heading += wrapAngle(target.heading - camState.heading) * kh;
 camState.pitch += (target.pitch - camState.pitch) * (1 - Math.exp(-dt * 7));
 camState.bank += (target.bank - camState.bank) * (1 - Math.exp(-dt * 6));
 return camState;
}
export function makeCamera(plane, mode) {
 const fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
 if (mode === 'cockpit') {
  return { x: plane.x + fx * 2.4, z: plane.z + fz * 2.4, alt: plane.alt + 2.3,
      heading: plane.heading, pitch: plane.pitch * 0.92, bank: plane.bank };
 }
 return { x: plane.x - fx * 36, z: plane.z - fz * 36, alt: plane.alt + 12.5,
     heading: plane.heading, pitch: plane.pitch * 0.55 - 0.055, bank: plane.bank * 0.55 };
}
let fovState = 0.88;
export function projector(cam, W, H, speed = 58, pulse = 0, dt = 0) {
 const target = 0.88 - clamp((speed - 55) / 45, 0, 1) * 0.10 - pulse * 0.03;
 fovState += (target - fovState) * (dt > 0 ? 1 - Math.exp(-dt * 3.2) : 1);
 const f = H * fovState;
 const sh = Math.sin(cam.heading), ch = Math.cos(cam.heading);
 const tanP = Math.tan(cam.pitch);
 const cb = Math.cos(cam.bank * 0.6), sb = Math.sin(cam.bank * 0.6);
 return {
  f, W, H,
  at(x, y, z) {
   const dx = x - cam.x, dz = z - cam.z;
   const rz = dx * sh + dz * ch;
   if (rz < 2.5) return null;
   const rx = dx * ch - dz * sh;
   const ry = (y - cam.alt) - rz * tanP;
   let sx = (f * rx) / rz, sy = -(f * ry) / rz;
   const rxr = sx * cb - sy * sb, ryr = sx * sb + sy * cb;
   return { x: W / 2 + rxr, y: H / 2 + ryr, z: rz, s: f / rz };
  },
  horizonY() { return H / 2 + f * tanP; },
  direction(azimuth, elev) {
   const dAz = wrapAngle(azimuth - cam.heading);
   return { x: W / 2 + Math.tan(dAz) * f, y: H / 2 - Math.tan(elev - cam.pitch) * f, dAz };
  },
 };
}
export function drawScene(ctx, W, H, st) {
 const cam = smoothChaseCockpitCamera(st.plane, st.camera, st.frameDt || 0, st.still);
 const pr = projector(cam, W, H, st.plane.speed, st.gateFlash || 0, st.frameDt || 0);
 drawSky(ctx, W, H, pr, st);
 drawSea(ctx, W, H, pr, cam, st);
 drawClouds(ctx, pr, cam, st, true);
 const sorted = [...st.world.islands].sort((a, b) =>
  dist2(cam, b) - dist2(cam, a));
 for (const isl of sorted) drawIslandTerrainAndCity(ctx, pr, cam, isl, st);
 drawLitExfilRunway(ctx, pr, st);
 for (const boat of st.world.boats) drawBoat(ctx, pr, boat, st.time);
 drawStars(ctx, pr, st);
 drawScanCourseGatesAndTowers(ctx, pr, st);
 drawCyanScanGateRing(ctx, pr, st);
 drawPods(ctx, pr, st);
 drawDrones(ctx, pr, st);
 drawClouds(ctx, pr, cam, st, false);
 drawParticles(ctx, pr, st);
 if (st.camera === 'cockpit') drawLitCockpitInstruments(ctx, W, H, st);
 else drawStealthReconJetChaseView(ctx, W, H, st);
 drawFog(ctx, W, H, st);
 drawWeather(ctx, W, H, st);
 drawSpeedWind(ctx, W, H, st);
 const vg = ctx.createRadialGradient(W / 2, H * 0.46, H * 0.42, W / 2, H * 0.55, H * 1.05);
 const night = st.levelDef && st.levelDef.weather === 'night';
 vg.addColorStop(0, night ? 'rgba(90,200,255,0.04)' : 'rgba(255,150,70,0.05)');
 vg.addColorStop(1, night ? 'rgba(2,4,18,0.42)' : 'rgba(24,8,44,0.34)');
 ctx.fillStyle = vg;
 ctx.fillRect(0, 0, W, H);
 return pr;
}
function dist2(cam, isl) { return (isl.x - cam.x) ** 2 + (isl.z - cam.z) ** 2; }
function drawSky(ctx, W, H, pr, st) {
 const horizon = clamp(pr.horizonY(), -H * 0.4, H * 1.2);
 const pal = palette(st);
 const g = ctx.createLinearGradient(0, 0, 0, Math.max(horizon, 1));
 [0, 0.38, 0.66, 0.88, 1].forEach((t, i) => g.addColorStop(t, pal.sky[i]));
 ctx.fillStyle = g;
 ctx.fillRect(0, 0, W, Math.max(horizon, 0));
 const rand = rng(4242);
 ctx.fillStyle = 'rgba(235,244,255,0.95)';
 const starN = pal.stars > 0.9 ? 220 : 90;
 for (let i = 0; i < starN; i++) {
  const x = rand() * W, y = rand() * H * (pal.stars > 0.9 ? 0.62 : 0.34);
  const a = pal.stars * (1 - y / (H * 0.7)) * (0.3 + rand() * 0.7);
  ctx.globalAlpha = a;
  ctx.fillRect(x, y, rand() < 0.12 ? 2.4 : 1.4, rand() < 0.12 ? 2.4 : 1.4);
 }
 ctx.globalAlpha = 1;
 {
  const ox = W * 0.78 - Math.sin(st.plane.heading) * W * 0.05, oy = H * 0.13;
  ctx.save();
  ctx.strokeStyle = 'rgba(103,232,249,0.5)'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.ellipse(ox, oy, W * 0.16, H * 0.045, -0.16, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(240,171,252,0.35)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.ellipse(ox, oy, W * 0.185, H * 0.055, -0.16, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(16,20,44,0.92)';
  ctx.beginPath(); ctx.ellipse(ox, oy, W * 0.055, H * 0.020, -0.16, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#67e8f9';
  for (let i = -3; i <= 3; i++) ctx.fillRect(ox + i * W * 0.013 - 1.5, oy - 1.5, 3, 3);
  if (Math.sin(st.time * 2.2) > 0.3) { ctx.fillStyle = '#ff5a5a'; ctx.beginPath(); ctx.arc(ox, oy - H * 0.024, 3, 0, Math.PI * 2); ctx.fill(); }
  ctx.restore();
 }
 const sun = pr.direction(SUN_AZIMUTH, SUN_ELEV);
 if (pal.sun === 0 && Math.abs(sun.dAz) < 1.25) {
  const glow = ctx.createRadialGradient(sun.x, sun.y - H * 0.16, 4, sun.x, sun.y - H * 0.16, H * 0.34);
  glow.addColorStop(0, 'rgba(190,225,255,0.5)');
  glow.addColorStop(1, 'rgba(120,180,255,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
  ctx.beginPath(); ctx.arc(sun.x, sun.y - H * 0.16, H * 0.034, 0, Math.PI * 2);
  ctx.fillStyle = '#eaf4ff'; ctx.fill();
  ctx.beginPath(); ctx.arc(sun.x + H * 0.014, sun.y - H * 0.168, H * 0.03, 0, Math.PI * 2);
  ctx.fillStyle = pal.sky[1]; ctx.fill();
 }
 if (pal.sun > 0 && Math.abs(sun.dAz) < 1.25) {
  ctx.globalAlpha = pal.sun;
  const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, H * 0.62);
  glow.addColorStop(0, 'rgba(255,214,140,0.95)');
  glow.addColorStop(0.16, 'rgba(255,166,88,0.55)');
  glow.addColorStop(0.5, 'rgba(240,110,90,0.18)');
  glow.addColorStop(1, 'rgba(240,110,90,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  ctx.beginPath();
  ctx.arc(sun.x, sun.y, H * 0.052, 0, Math.PI * 2);
  ctx.fillStyle = '#ffe9b8';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(sun.x, sun.y, H * 0.044, 0, Math.PI * 2);
  ctx.fillStyle = '#fff6d8';
  ctx.fill();
  ctx.fillStyle = 'rgba(146,70,96,0.35)';
  for (let i = 0; i < 4; i++) {
   const y = sun.y + (i - 1.2) * H * 0.028 + Math.sin(st.time * 0.05 + i) * 2;
   ctx.beginPath();
   ctx.ellipse(sun.x + (i % 2 ? 26 : -18), y, H * (0.11 + i * 0.02), H * 0.0085, 0, 0, Math.PI * 2);
   ctx.fill();
  }
  ctx.globalAlpha = 1;
 }
 st.sunScreen = sun;
}
function drawSea(ctx, W, H, pr, cam, st) {
 const horizon = clamp(pr.horizonY(), 0, H);
 const pal = palette(st);
 const g = ctx.createLinearGradient(0, horizon, 0, H);
 [0, 0.14, 0.42, 1].forEach((t, i) => g.addColorStop(t, pal.sea[i]));
 ctx.fillStyle = g;
 ctx.fillRect(0, horizon, W, H - horizon);
 const sun = st.sunScreen;
 if (sun && Math.abs(sun.dAz) < 1.1) {
  const rand = rng(777);
  for (let i = 0; i < 130; i++) {
   const t = rand();
   const y = horizon + Math.pow(t, 1.7) * (H - horizon);
   const spread = 14 + t * W * 0.17;
   const x = sun.x + (rand() - 0.5) * 2 * spread
    + Math.sin(st.time * 1.7 + i * 2.4) * (2 + t * 7);
   const wdt = 3 + t * 42 * rand();
   ctx.globalAlpha = 0.10 + (1 - t) * 0.4 * rand();
   ctx.fillStyle = rand() < 0.6 ? pal.glitter : '#ffb37a';
   ctx.fillRect(x - wdt / 2, y, wdt, 1.4 + t * 2.2);
  }
  ctx.globalAlpha = 1;
 }
 ctx.fillStyle = pal.sun === 0 ? 'rgba(160,210,255,0.5)' : 'rgba(255,205,170,0.5)';
 for (let ring = 0; ring < 13; ring++) {
  const d = 90 * Math.pow(1.34, ring);
  const n = 18 + ring * 2;
  for (let i = 0; i < n; i++) {
   const a = cam.heading + (i / n - 0.5) * 2.4 + Math.sin(ring * 12.9 + i * 7.7) * 0.03;
   const x = cam.x + Math.sin(a) * d, z = cam.z + Math.cos(a) * d;
   const p = pr.at(x, 0, z);
   if (!p || p.y < horizon || p.y > H + 6 || p.x < -30 || p.x > W + 30) continue;
   const tw = 0.5 + 0.5 * Math.sin(st.time * 2.1 + i * 3.1 + ring * 5.3);
   ctx.globalAlpha = clamp(0.34 - ring * 0.016, 0.03, 0.34) * (0.4 + tw * 0.6);
   const wdt = clamp(p.s * 9, 1.2, 26);
   ctx.fillRect(p.x - wdt / 2, p.y, wdt, clamp(p.s * 0.5, 0.8, 2.4));
  }
 }
 ctx.globalAlpha = 1;
}
function drawClouds(ctx, pr, cam, st, far) {
 const list = st.world.clouds
  .map((c) => ({ c, d: Math.hypot(c.x - cam.x, c.z - cam.z) }))
  .filter(({ d }) => (far ? d > 1500 : d <= 1500))
  .sort((a, b) => b.d - a.d);
 for (const { c } of list) {
  const p = pr.at(c.x, c.alt, c.z);
  if (!p || p.x < -420 || p.x > pr.W + 420) continue;
  const wdt = c.s * p.s, hgt = wdt * 0.40 * c.puff;
  if (wdt < 6) continue;
  const warm = clamp(1 - p.z / 4200, 0.25, 1);
  ctx.globalAlpha = 0.30 + warm * 0.4;
  const puffs = [[0, 0, 1], [-0.42, 0.14, 0.66], [0.44, 0.12, 0.72], [-0.16, -0.22, 0.6], [0.2, -0.18, 0.55]];
  const cc = palette(st).cloud;
  for (const [ox, oy, os] of puffs) {
   if (far) {
    ctx.fillStyle = `rgba(${cc[1]},0.55)`;
   } else {
    const g = ctx.createRadialGradient(p.x + ox * wdt, p.y + oy * hgt - hgt * 0.24, 2,
     p.x + ox * wdt, p.y + oy * hgt, wdt * 0.52 * os);
    g.addColorStop(0, `rgba(${cc[0]},0.95)`);
    g.addColorStop(0.55, `rgba(${cc[1]},0.62)`);
    g.addColorStop(1, `rgba(${cc[2]},0)`);
    ctx.fillStyle = g;
   }
   ctx.beginPath();
   ctx.ellipse(p.x + ox * wdt, p.y + oy * hgt, wdt * 0.52 * os, hgt * 0.95 * os, 0, 0, Math.PI * 2);
   ctx.fill();
  }
 }
 ctx.globalAlpha = 1;
}
function shade(hex, f) {
 let r, g, b;
 if (hex.startsWith('rgb')) {
  [r, g, b] = hex.match(/\d+/g).map(Number);
 } else {
  const n = parseInt(hex.slice(1), 16);
  r = (n >> 16) & 255; g = (n >> 8) & 255; b = n & 255;
 }
 return `rgb(${clamp(r * f, 0, 255) | 0},${clamp(g * f, 0, 255) | 0},${clamp(b * f, 0, 255) | 0})`;
}
function mountainH(isl, x, z) {
 const dx = x - isl.x, dz = z - isl.z;
 const d = Math.hypot(dx, dz);
 if (d >= isl.r) return 0;
 const a = Math.atan2(dz, dx);
 const t = 1 - d / isl.r;
 let h = Math.pow(t, 1.3) * 0.52;
 const peaks = isl._peaks || (isl._peaks = (() => {
  const rand = rng(isl.seed * 31337);
  return [
   { ox: (rand() - 0.5) * 0.36, oz: (rand() - 0.5) * 0.36, amp: 0.78, sig: 0.34 },
   { ox: (rand() - 0.5) * 0.95, oz: (rand() - 0.5) * 0.95, amp: 0.46, sig: 0.26 },
   { ox: (rand() - 0.5) * 1.05, oz: (rand() - 0.5) * 1.05, amp: 0.38, sig: 0.22 },
  ];
 })());
 for (const pk of peaks) {
  const px = isl.x + pk.ox * isl.r, pz = isl.z + pk.oz * isl.r;
  const pd = Math.hypot(x - px, z - pz) / (pk.sig * isl.r);
  h += pk.amp * Math.exp(-pd * pd);
 }
 h *= 1 + 0.13 * Math.sin(a * 3 + isl.seed * 1.7) * Math.sin(t * Math.PI)
    + 0.09 * Math.sin(a * 7 - isl.seed) * t * (1 - t) * 4 * 0.25;
 h = Math.min(h, 1.16) * isl.h * (isl.home ? 1 : 1.28) * Math.min(1, t * 6);
 if (isl.tower) {
  const td = Math.hypot(x - isl.tower.x, z - isl.tower.z);
  if (td < 95) { const k = td / 95; h = isl.tower.base * (1 - k * k) + h * k * k; }
 }
 if (isl.home && Math.abs(x) < 120 && z > RUNWAY.zSouth - 90 && z < RUNWAY.zNorth + 90) {
  const k = clamp((Math.abs(x) - 55) / 65, 0, 1);
  h = RUNWAY.alt * (1 - k) + h * k;
 }
 return h;
}
function islandMesh(isl, coarse) {
 const key = coarse ? '_meshCoarse' : '_mesh';
 if (isl[key]) return isl[key];
 const SECT = coarse ? 12 : 24;
 const RINGS = coarse ? [0.2, 0.45, 0.7, 0.9, 1.0]
  : [0.12, 0.26, 0.40, 0.54, 0.68, 0.80, 0.90, 0.97, 1.0];
 const verts = [{ x: isl.x, z: isl.z, y: mountainH(isl, isl.x, isl.z) }];
 for (const frac of RINGS) {
  for (let i = 0; i < SECT; i++) {
   const a = (i / SECT) * Math.PI * 2;
   const wob = 1 + 0.06 * Math.sin(a * 3 + isl.seed) + 0.04 * Math.sin(a * 5 + isl.seed * 2);
   const x = isl.x + Math.cos(a) * isl.r * frac * wob;
   const z = isl.z + Math.sin(a) * isl.r * frac * wob;
   verts.push({ x, z, y: frac >= 1 ? 0.4 : mountainH(isl, x, z) });
  }
 }
 const quads = [];
 const sun = [-0.55, 0.78, -0.35];
 const addQuad = (idx) => {
  const vs = idx.map((i) => verts[i]);
  const yAvg = vs.reduce((s2, v) => s2 + v.y, 0) / vs.length;
  const yMax = Math.max(...vs.map((v) => v.y)), yMin = Math.min(...vs.map((v) => v.y));
  const [A, B, C] = vs;
  const ux = B.x - A.x, uy = B.y - A.y, uz = B.z - A.z;
  const vx = C.x - A.x, vy = C.y - A.y, vz = C.z - A.z;
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
  const nl = Math.hypot(nx, ny, nz) || 1;
  nx /= nl; ny /= nl; nz /= nl;
  if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
  const light = clamp(0.66 + 0.55 * (nx * sun[0] + ny * sun[1] + nz * sun[2]), 0.42, 1.22);
  const frac = yAvg / Math.max(1, isl.h);
  const steep = (yMax - yMin) > isl.h * 0.16;
  let base;
  if (frac < 0.045) base = isl.sand;
  else if (steep && frac > 0.30) base = isl.rock;
  else if (frac < 0.36) base = shade(isl.grass, 0.68);
  else if (frac < 0.58) base = isl.grass;
  else if (frac < 0.78) base = shade(isl.rock, 1.12);
  else base = isl.h > 55 ? '#f2f6fc' : shade(isl.rock, 1.2);
  quads.push({ idx, cx: vs.reduce((s2, v) => s2 + v.x, 0) / vs.length,
        cz: vs.reduce((s2, v) => s2 + v.z, 0) / vs.length,
        fill: shade(base.startsWith('#') ? base : isl.grass, 1), light, base });
 };
 for (let i = 0; i < SECT; i++) addQuad([0, 1 + i, 1 + (i + 1) % SECT]);
 for (let rI = 0; rI < RINGS.length - 1; rI++) {
  const a0 = 1 + rI * SECT, b0 = 1 + (rI + 1) * SECT;
  for (let i = 0; i < SECT; i++) {
   const i2 = (i + 1) % SECT;
   addQuad([a0 + i, b0 + i, b0 + i2, a0 + i2]);
  }
 }
 isl[key] = { verts, quads };
 return isl[key];
}
function drawIslandTerrainAndCity(ctx, pr, cam, isl, st) {
 const dCam = Math.hypot(isl.x - cam.x, isl.z - cam.z);
 if (dCam > isl.r + 3800) return;
 const centre = pr.at(isl.x, isl.h * 0.4, isl.z);
 if (!centre && dCam > isl.r) return;
 const weather = st.levelDef ? st.levelDef.weather : 'clear';
 const tint = weather === 'night' ? 0.42 : weather === 'rain' ? 0.78
  : weather === 'fog' ? 0.82 : weather === 'snow' ? 1.02 : 1;
 const { verts, quads } = islandMesh(isl, dCam > 1700);
 const proj = verts.map((v) => pr.at(v.x, v.y, v.z));
 ctx.beginPath();
 let started = false;
 for (let i = 0; i <= 24; i++) {
  const a = (i / 24) * Math.PI * 2;
  const wob = 1 + 0.06 * Math.sin(a * 3 + isl.seed) + 0.04 * Math.sin(a * 5 + isl.seed * 2);
  const p = pr.at(isl.x + Math.cos(a) * isl.r * 1.01 * wob, 0.5, isl.z + Math.sin(a) * isl.r * 1.01 * wob);
  if (!p) { started = false; continue; }
  if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
 }
 ctx.closePath();
 ctx.fillStyle = weather === 'night' ? 'rgba(140,190,235,0.30)' : 'rgba(255,240,220,0.45)';
 ctx.fill();
 const order = quads
  .map((q) => ({ q, d: (q.cx - cam.x) ** 2 + (q.cz - cam.z) ** 2 }))
  .sort((a, b) => b.d - a.d);
 for (const { q } of order) {
  ctx.beginPath();
  let ok = true;
  q.idx.forEach((vi, k) => {
   const p = proj[vi];
   if (!p) { ok = false; return; }
   if (k === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
  });
  if (!ok) continue;
  ctx.closePath();
  const ck = tint;
  q._fill = q._fill || {};
  ctx.fillStyle = q._fill[ck] || (q._fill[ck] = shade(q.base, q.light * tint));
  ctx.fill();
 }
 if (dCam > 3400) return;
 for (const hse of isl.houses) {
  const base = pr.at(hse.x, groundY(isl, hse), hse.z);
  if (!base || base.s < 0.05) continue;
  const w = 16 * hse.s * base.s, h = 10 * hse.s * base.s;
  if (w < 2.5) continue;
  ctx.fillStyle = shade(hse.wall, 0.96);
  ctx.fillRect(base.x - w / 2, base.y - h * 1.5, w, h * 1.5);
  ctx.fillStyle = 'rgba(103,232,249,0.85)';
  ctx.fillRect(base.x - w / 2, base.y - h * 1.5, w, Math.max(1.2, h * 0.07));
  ctx.fillStyle = 'rgba(240,171,252,0.9)';
  ctx.fillRect(base.x - w * 0.3, base.y - h * 1.15, Math.max(1.6, w * 0.2), Math.max(1.6, h * 0.22));
  ctx.fillStyle = 'rgba(255,214,130,0.95)';
  ctx.fillRect(base.x + w * 0.12, base.y - h * 0.7, Math.max(1.6, w * 0.2), Math.max(1.6, h * 0.22));
 }
 for (const tree of isl.trees) {
  const gy = groundY(isl, tree);
  if (gy > isl.h * 0.66) continue;
  const base = pr.at(tree.x, gy, tree.z);
  if (!base || base.s < 0.04) continue;
  const h = 22 * tree.s * base.s, w = h * 0.42;
  if (h < 3) continue;
  ctx.fillStyle = tree.hue < 0.5 ? '#2e5d3a' : '#3a7046';
  ctx.beginPath();
  ctx.moveTo(base.x, base.y - h);
  ctx.lineTo(base.x - w / 2, base.y);
  ctx.lineTo(base.x + w / 2, base.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,170,100,0.35)';
  ctx.beginPath();
  ctx.moveTo(base.x, base.y - h);
  ctx.lineTo(base.x - w / 2, base.y);
  ctx.lineTo(base.x, base.y);
  ctx.closePath();
  ctx.fill();
 }
 if (isl.signal) drawSignal(ctx, pr, isl, st);
 if (isl.home) drawFieldBuildings(ctx, pr, st);
}
function groundY(isl, pt) { return mountainH(isl, pt.x, pt.z); }
function drawSignal(ctx, pr, isl, st) {
 const t = isl.tower;
 const base = pr.at(t.x, t.base, t.z);
 const top = pr.at(t.x, t.base + 58, t.z);
 if (!base || !top) return;
 const wBase = Math.max(2.6, 14 * base.s), wTop = Math.max(1.9, 9 * top.s);
 const bands = 5;
 for (let i = 0; i < bands; i++) {
  const y0 = base.y + (top.y - base.y) * (i / bands);
  const y1 = base.y + (top.y - base.y) * ((i + 1) / bands);
  const w0 = wBase + (wTop - wBase) * (i / bands);
  const w1 = wBase + (wTop - wBase) * ((i + 1) / bands);
  ctx.beginPath();
  ctx.moveTo(base.x - w0 / 2, y0); ctx.lineTo(base.x + w0 / 2, y0);
  ctx.lineTo(base.x + w1 / 2, y1); ctx.lineTo(base.x - w1 / 2, y1);
  ctx.closePath();
  ctx.fillStyle = i % 2 ? '#232842' : isl.signal.stripe;
  ctx.fill();
  ctx.fillStyle = 'rgba(103,232,249,0.22)';
  ctx.fillRect(base.x - w0 / 2, Math.min(y0, y1), Math.max(1, w0 * 0.22), Math.abs(y1 - y0));
 }
 const lampY = top.y - Math.max(3, 7 * top.s);
 ctx.fillStyle = '#33304a';
 ctx.fillRect(top.x - wTop * 0.85, top.y - Math.max(2, 2.4 * top.s), wTop * 1.7, Math.max(2, 2.4 * top.s));
 const lampW = wTop * 1.05, lampH = Math.max(4, 8.5 * top.s);
 ctx.fillStyle = isl.lit ? '#67e8f9' : (Math.sin(st.time * 3.4 + isl.seed) > 0 ? '#ff3d5e' : '#5e2438');
 ctx.fillRect(top.x - lampW / 2, lampY - lampH, lampW, lampH);
 ctx.beginPath();
 ctx.moveTo(top.x - lampW * 0.75, lampY - lampH);
 ctx.lineTo(top.x, lampY - lampH - Math.max(3, 6 * top.s));
 ctx.lineTo(top.x + lampW * 0.75, lampY - lampH);
 ctx.closePath();
 ctx.fillStyle = '#33304a';
 ctx.fill();
 {
  const pulse = 0.75 + 0.25 * Math.sin(st.time * 2.2 + isl.seed);
  const col = isl.lit ? '103,232,249' : '255,61,94';
  const glow = ctx.createRadialGradient(top.x, lampY - lampH / 2, 1, top.x, lampY - lampH / 2, 90 * top.s * pulse + 14);
  glow.addColorStop(0, `rgba(${col},0.85)`);
  glow.addColorStop(1, `rgba(${col},0)`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(top.x, lampY - lampH / 2, 90 * top.s * pulse + 14, 0, Math.PI * 2);
  ctx.fill();
  if (isl.lit) {
   const g = ctx.createLinearGradient(0, lampY, 0, lampY - H_BEAM(top));
   g.addColorStop(0, 'rgba(103,232,249,0.5)'); g.addColorStop(1, 'rgba(103,232,249,0)');
   ctx.fillStyle = g;
   ctx.fillRect(top.x - Math.max(1.5, 2.4 * top.s), lampY - H_BEAM(top), Math.max(3, 4.8 * top.s), H_BEAM(top));
  } else {
   const beamAz = st.time * 0.5 + isl.seed;
   const end = pr.at(t.x + Math.sin(beamAz) * 820, t.base + 90, t.z + Math.cos(beamAz) * 820);
   if (end) {
    const g = ctx.createLinearGradient(top.x, lampY, end.x, end.y);
    g.addColorStop(0, 'rgba(255,240,200,0.36)');
    g.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(top.x, lampY - lampH / 2);
    ctx.lineTo(end.x, end.y - 34 * end.s - 5);
    ctx.lineTo(end.x, end.y + 34 * end.s + 5);
    ctx.closePath();
    ctx.fill();
   }
  }
 }
}
function H_BEAM(top) { return 260 * top.s + 60; }
function drawFieldBuildings(ctx, pr, st) {
 const hangar = pr.at(96, RUNWAY.alt, -60);
 if (hangar && hangar.s > 0.05) {
  const w = 54 * hangar.s, h = 20 * hangar.s;
  ctx.fillStyle = '#2b3350';
  ctx.beginPath();
  ctx.moveTo(hangar.x - w / 2, hangar.y);
  ctx.lineTo(hangar.x - w / 2, hangar.y - h * 0.55);
  ctx.quadraticCurveTo(hangar.x, hangar.y - h * 1.25, hangar.x + w / 2, hangar.y - h * 0.55);
  ctx.lineTo(hangar.x + w / 2, hangar.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,205,110,0.9)';
  ctx.fillRect(hangar.x - w * 0.3, hangar.y - h * 0.5, w * 0.6, h * 0.5);
 }
 const tower = pr.at(78, RUNWAY.alt, 90);
 if (tower && tower.s > 0.05) {
  const w = 13 * tower.s, h = 34 * tower.s;
  ctx.fillStyle = '#232842';
  ctx.fillRect(tower.x - w / 2, tower.y - h, w, h);
  ctx.fillStyle = '#67e8f9';
  ctx.fillRect(tower.x - w * 0.75, tower.y - h - 8 * tower.s, w * 1.5, 8 * tower.s);
  ctx.fillStyle = '#33304a';
  ctx.fillRect(tower.x - w * 0.9, tower.y - h - 10.5 * tower.s, w * 1.8, 2.6 * tower.s);
 }
 const sock = pr.at(-58, RUNWAY.alt, -150);
 if (sock && sock.s > 0.05) {
  const h = 15 * sock.s;
  ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = Math.max(1, 0.5 * sock.s);
  ctx.beginPath(); ctx.moveTo(sock.x, sock.y); ctx.lineTo(sock.x, sock.y - h); ctx.stroke();
  const flap = Math.sin(st.time * 3.2) * 0.14;
  ctx.fillStyle = '#f07f3c';
  ctx.beginPath();
  ctx.moveTo(sock.x, sock.y - h);
  ctx.lineTo(sock.x + 13 * sock.s, sock.y - h + (2.6 + flap * 6) * sock.s);
  ctx.lineTo(sock.x, sock.y - h + 4.6 * sock.s);
  ctx.closePath(); ctx.fill();
 }
}
function drawLitExfilRunway(ctx, pr, st) {
 const hw = RUNWAY.halfWidth, alt = RUNWAY.alt;
 const corners = [
  pr.at(-hw, alt, RUNWAY.zSouth), pr.at(hw, alt, RUNWAY.zSouth),
  pr.at(hw, alt, RUNWAY.zNorth), pr.at(-hw, alt, RUNWAY.zNorth),
 ];
 if (corners.some((c) => !c)) return;
 const quad = (pts, fill) => {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
 };
 quad(corners, '#24222f');
 const sheen = ctx.createLinearGradient(corners[0].x, corners[0].y, corners[3].x, corners[3].y);
 sheen.addColorStop(0, 'rgba(255,170,100,0.20)');
 sheen.addColorStop(1, 'rgba(255,170,100,0)');
 quad(corners, sheen);
 ctx.fillStyle = '#f6efe2';
 for (let i = -2; i <= 2; i++) {
  const a = pr.at(i * 9 - 2.4, alt, RUNWAY.zSouth + 8), b = pr.at(i * 9 + 2.4, alt, RUNWAY.zSouth + 8);
  const c = pr.at(i * 9 + 2.4, alt, RUNWAY.zSouth + 34), d = pr.at(i * 9 - 2.4, alt, RUNWAY.zSouth + 34);
  if (a && b && c && d) quad([a, b, c, d], '#f6efe2');
 }
 for (let z = RUNWAY.zSouth + 56; z < RUNWAY.zNorth - 30; z += 44) {
  const a = pr.at(-1.1, alt, z), b = pr.at(1.1, alt, z);
  const c = pr.at(1.1, alt, z + 22), d = pr.at(-1.1, alt, z + 22);
  if (a && b && c && d) quad([a, b, c, d], 'rgba(246,239,226,0.92)');
 }
if (st.levelDef && st.levelDef.weather === 'rain') { for (let z = RUNWAY.zSouth + 6; z < RUNWAY.zNorth - 20; z += 30) { for (const side of [-1, 1]) {
const a = pr.at(side * (hw - 2), alt, z), b = pr.at(side * (hw - 7), alt, z + 46); if (!a || !b) continue;
ctx.strokeStyle = 'rgba(255,214,130,0.30)'; ctx.lineWidth = clamp(2.6 * a.s, 1.4, 6); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
const c1 = pr.at(0, alt, z), c2 = pr.at(0, alt, z + 40); if (c1 && c2) { ctx.strokeStyle = 'rgba(170,220,255,0.20)'; ctx.lineWidth = clamp(5 * c1.s, 2, 11);
ctx.beginPath(); ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.stroke(); } } for (let i = 1; i <= 7; i++) {
const p = pr.at(0, alt + 1.5, RUNWAY.zSouth - i * 34); if (!p) continue; const r = clamp(2.6 * p.s, 1.8, 9), chase = 0.45 + 0.55 * ((st.time * 2.2 + i / 7) % 1);
const halo = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, Math.min(r * 5, 30));
halo.addColorStop(0, `rgba(255,240,200,${0.75 * chase})`); halo.addColorStop(1, 'rgba(255,240,200,0)');
ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(p.x, p.y, Math.min(r * 5, 30), 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
ctx.fillStyle = `rgba(255,248,225,${chase})`; ctx.fill(); } }
 const blink = 0.72 + 0.28 * Math.sin(st.time * 2.6);
 for (let z = RUNWAY.zSouth; z <= RUNWAY.zNorth; z += 36) {
  for (const side of [-1, 1]) {
   const p = pr.at(side * (hw + 3.5), alt + 1, z);
   if (!p) continue;
   const r = clamp(2.1 * p.s, 1.6, 7.5);
   const col = z === RUNWAY.zSouth ? '90,255,160' : z >= RUNWAY.zNorth - 1 ? '255,90,90' : '255,214,130';
   ctx.beginPath(); ctx.arc(p.x, p.y, r * (st.levelDef && st.levelDef.weather === 'rain' ? 4.6 : 2.6), 0, Math.PI * 2);
   ctx.fillStyle = `rgba(${col},${0.30 * blink})`; ctx.fill();
   ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
   ctx.fillStyle = `rgba(${col},${0.95 * blink})`; ctx.fill();
  }
 }
}
function drawBoat(ctx, pr, boat, time) {
 const a = boat.phase + time * boat.speed;
 const x = boat.cx + Math.cos(a) * boat.r, z = boat.cz + Math.sin(a) * boat.r;
 const p = pr.at(x, 0, z);
 if (!p || p.s < 0.03) return;
 const w = 26 * p.s, h = 30 * p.s;
 ctx.strokeStyle = 'rgba(255,235,215,0.4)';
 ctx.lineWidth = Math.max(1, 1.1 * p.s);
 ctx.beginPath();
 ctx.moveTo(p.x - w * 0.4, p.y + 2);
 ctx.lineTo(p.x - w * 1.7, p.y + 4 * p.s + 2);
 ctx.moveTo(p.x + w * 0.4, p.y + 2);
 ctx.lineTo(p.x + w * 1.7, p.y + 4 * p.s + 2);
 ctx.stroke();
 ctx.fillStyle = boat.hull;
 ctx.beginPath();
 ctx.moveTo(p.x - w / 2, p.y - 3 * p.s);
 ctx.lineTo(p.x + w / 2, p.y - 3 * p.s);
 ctx.lineTo(p.x + w * 0.34, p.y + 2.5 * p.s);
 ctx.lineTo(p.x - w * 0.34, p.y + 2.5 * p.s);
 ctx.closePath(); ctx.fill();
 ctx.beginPath();
 ctx.moveTo(p.x, p.y - h);
 ctx.lineTo(p.x, p.y - 4 * p.s);
 ctx.lineTo(p.x + w * 0.46, p.y - 4 * p.s);
 ctx.closePath();
 ctx.fillStyle = '#fdf3df'; ctx.fill();
 ctx.beginPath();
 ctx.moveTo(p.x - 1.5 * p.s, p.y - h * 0.86);
 ctx.lineTo(p.x - 1.5 * p.s, p.y - 4 * p.s);
 ctx.lineTo(p.x - w * 0.36, p.y - 4 * p.s);
 ctx.closePath();
 ctx.fillStyle = 'rgba(253,227,200,0.92)'; ctx.fill();
}
function drawStars(ctx, pr, st) {
 for (const star of st.world.stars) {
  if (star.taken) continue;
  const p = pr.at(star.x, star.alt + Math.sin(st.time * 1.8 + star.x) * 2.2, star.z);
  if (!p || p.z > 2600) continue;
  const r = clamp(5.2 * p.s, 2.5, 17) * (1 + 0.16 * Math.sin(st.time * 3.4 + star.z));
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(st.time * 0.9 + star.x * 0.01);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
   const ang = (i / 8) * Math.PI * 2, rad = i % 2 ? r * 0.34 : r;
   const px = Math.cos(ang) * rad, py = Math.sin(ang) * rad;
   i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#67e8f9';
  ctx.shadowColor = 'rgba(103,232,249,0.9)';
  ctx.shadowBlur = 12;
  ctx.fill();
  ctx.restore();
 }
}
function drawCyanScanGateRing(ctx, pr, st) {
 const isl = st.world.stops[st.objective];
 if (!isl) return;
 if (st.course && st.gateIdx < st.course.gates.length) return;
 const ring = isl.ringPos;
 const prev = st.objective === 0 ? st.world.islands[0] : st.world.stops[st.objective - 1];
 const nx = ring.x - prev.x, nz = ring.z - prev.z;
 const nl = Math.hypot(nx, nz) || 1;
 const ux = -nz / nl, uz = nx / nl;
 const pulse = 1 + 0.045 * Math.sin(st.time * 3.1);
 const pts = [];
 for (let i = 0; i <= 44; i++) {
  const a = (i / 44) * Math.PI * 2;
  const px = ring.x + ux * Math.cos(a) * ring.r * pulse;
  const pz = ring.z + uz * Math.cos(a) * ring.r * pulse;
  const py = ring.alt + Math.sin(a) * ring.r * pulse;
  pts.push(pr.at(px, py, pz));
 }
 if (pts.some((p) => !p)) return;
 const centre = pr.at(ring.x, ring.alt, ring.z);
 const tube = clamp(2.6 * centre.s, 2.2, 15);
 const haloR = ring.r * centre.s * 1.55;
 const halo = ctx.createRadialGradient(centre.x, centre.y, ring.r * centre.s * 0.4, centre.x, centre.y, haloR);
 halo.addColorStop(0, 'rgba(103,232,249,0.18)');
 halo.addColorStop(0.75, 'rgba(240,171,252,0.10)');
 halo.addColorStop(1, 'rgba(103,232,249,0)');
 ctx.fillStyle = halo;
 ctx.beginPath(); ctx.arc(centre.x, centre.y, haloR, 0, Math.PI * 2); ctx.fill();
 const hoop = (width, style) => {
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.stroke();
 };
 hoop(tube * 3.4, 'rgba(103,232,249,0.20)');
 hoop(tube * 1.9, 'rgba(103,232,249,0.55)');
 hoop(tube, '#a5f3fc');
 hoop(tube * 0.42, '#ffffff');
 for (let i = 0; i < 10; i++) {
  const a = st.time * 1.5 + (i / 10) * Math.PI * 2;
  const px = ring.x + ux * Math.cos(a) * ring.r * 1.12;
  const pz = ring.z + uz * Math.cos(a) * ring.r * 1.12;
  const p = pr.at(px, ring.alt + Math.sin(a) * ring.r * 1.12, pz);
  if (!p) continue;
  const r = clamp(1.7 * p.s, 1.4, 6) * (0.7 + 0.5 * Math.sin(st.time * 5 + i * 2));
  ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1, r), 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(165,243,252,0.95)'; ctx.fill();
 }
 const bob = Math.sin(st.time * 2.6) * ring.r * 0.06;
 ctx.fillStyle = 'rgba(224,250,255,0.92)';
 for (let i = 0; i < 3; i++) {
  const cy = centre.y - (i - 1) * ring.r * centre.s * 0.34 + bob * centre.s;
  const cw = ring.r * centre.s * 0.30, chh = ring.r * centre.s * 0.17;
  ctx.globalAlpha = 0.35 + i * 0.3;
  ctx.beginPath();
  ctx.moveTo(centre.x - cw, cy - chh);
  ctx.lineTo(centre.x, cy + chh * 0.4);
  ctx.lineTo(centre.x + cw, cy - chh);
  ctx.lineTo(centre.x + cw, cy - chh * 0.25);
  ctx.lineTo(centre.x, cy + chh * 1.1);
  ctx.lineTo(centre.x - cw, cy - chh * 0.25);
  ctx.closePath(); ctx.fill();
 }
 ctx.globalAlpha = 1;
}
function drawPods(ctx, pr, st) {
 for (const pod of st.pods) {
  const p = pr.at(pod.x, pod.alt, pod.z);
  if (!p) continue;
  const s = p.s;
  const sway = Math.sin(st.time * 1.6 + pod.phase) * 3.2 * s;
  ctx.beginPath();
  ctx.arc(p.x + sway, p.y - 13 * s, 11 * s, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = pod.colour;
  ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,50,0.7)';
  ctx.lineWidth = Math.max(0.8, 0.35 * s);
  for (const off of [-9, -3, 3, 9]) {
   ctx.beginPath();
   ctx.moveTo(p.x + sway + off * s, p.y - 13 * s);
   ctx.lineTo(p.x + sway * 0.4, p.y - 2 * s);
   ctx.stroke();
  }
  const w = 8.5 * s, h = 7 * s;
  ctx.fillStyle = '#232842';
  ctx.fillRect(p.x + sway * 0.4 - w / 2, p.y - 2 * s, w, h);
  ctx.fillStyle = '#67e8f9';
  ctx.fillRect(p.x + sway * 0.4 - w * 0.09, p.y - 2 * s, w * 0.18, h);
  ctx.fillRect(p.x + sway * 0.4 - w / 2, p.y + h * 0.32, w, h * 0.18);
 }
}
function drawDrones(ctx, pr, st) {
 ctx.strokeStyle = 'rgba(255,90,90,0.9)';
 for (const swarm of st.world.swarms) {
  for (let i = 0; i < swarm.n; i++) {
   const a = swarm.phase + st.time * swarm.speed + i * 0.55;
   const x = swarm.cx + Math.cos(a) * (swarm.r + (i % 3) * 16);
   const z = swarm.cz + Math.sin(a) * (swarm.r + (i % 3) * 16);
   const p = pr.at(x, swarm.alt + Math.sin(st.time * 0.9 + i) * 4, z);
   if (!p || p.s < 0.05) continue;
   const w = clamp(3.4 * p.s, 2, 13);
   const flap = Math.sin(st.time * 22 + i * 1.9) * w * 0.18;
   ctx.lineWidth = Math.max(1, 0.5 * p.s);
   ctx.beginPath();
   ctx.moveTo(p.x - w, p.y - flap);
   ctx.quadraticCurveTo(p.x - w * 0.3, p.y + w * 0.22, p.x, p.y);
   ctx.quadraticCurveTo(p.x + w * 0.3, p.y + w * 0.22, p.x + w, p.y - flap);
   ctx.stroke();
  }
 }
}
function drawParticles(ctx, pr, st) {
 for (const pt of st.particles) {
  const p = pr.at(pt.x, pt.y, pt.z);
  if (!p) continue;
  ctx.globalAlpha = clamp(1 - pt.life / pt.maxLife, 0, 1);
  ctx.fillStyle = pt.colour;
  const r = clamp(pt.size * p.s, 0.8, 15);
  if (pt.shape === 'rect') ctx.fillRect(p.x - r / 2, p.y - r / 2, r, r * 0.62);
  else { ctx.beginPath(); ctx.arc(p.x, p.y, r / 2, 0, Math.PI * 2); ctx.fill(); }
 }
 ctx.globalAlpha = 1;
}
function hoopAt(ctx, pr, pos, r, colour, alpha, time) {
 const c = pr.at(pos.x, pos.alt, pos.z);
 if (!c) return;
 const rad = r * c.s;
 if (rad < 3) return;
 ctx.save();
 ctx.globalAlpha = alpha;
 if (alpha >= 0.99) {
  ctx.shadowColor = colour; ctx.shadowBlur = clamp(10 * c.s, 6, 26);
  ctx.beginPath(); ctx.arc(c.x, c.y, rad * 1.1, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(103,232,249,0.38)'; ctx.lineWidth = clamp(5 * c.s, 4, 22); ctx.stroke();
  ctx.shadowBlur = 0;
 }
 ctx.beginPath(); ctx.arc(c.x, c.y, rad, 0, Math.PI * 2);
 ctx.strokeStyle = 'rgba(24,16,48,0.55)'; ctx.lineWidth = clamp(3.6 * c.s, 3, 19); ctx.stroke();
 ctx.beginPath(); ctx.arc(c.x, c.y, rad, 0, Math.PI * 2);
 ctx.strokeStyle = colour; ctx.lineWidth = clamp(2.4 * c.s, 2, 13); ctx.stroke();
 ctx.beginPath(); ctx.arc(c.x, c.y, rad, 0, Math.PI * 2);
 ctx.strokeStyle = 'rgba(255,248,226,0.9)'; ctx.lineWidth = clamp(0.9 * c.s, 1, 5); ctx.stroke();
 for (let i = 0; i < 8; i++) {
  const a = time * 1.6 + i / 8 * Math.PI * 2;
  ctx.beginPath();
  ctx.arc(c.x + Math.cos(a) * rad, c.y + Math.sin(a) * rad, clamp(1.5 * c.s, 1.2, 5), 0, Math.PI * 2);
  ctx.fillStyle = '#ffe8aa'; ctx.fill();
 }
 ctx.restore();
}
function drawSnowCappedMountainRidge(ctx, base, top, halfW, seed, st) {
 const rand = rng(seed || 7);
 const H = base.y - top.y;
 if (H < 6 || halfW < 4) return;
 halfW = Math.max(halfW, H * 0.82);
 const xs = [-1, -0.78, -0.55, -0.34, -0.13, 0.08, 0.30, 0.52, 0.76, 1];
 const hs = [0, 0.30, 0.52, 0.78, 0.97, 0.80, 0.90, 0.60, 0.32, 0]
  .map((h, i) => (i === 0 || i === 9) ? 0 : clamp(h + (rand() - 0.5) * 0.13, 0.18, 1));
 const pts = xs.map((x, i) => ({ x: base.x + x * halfW, y: base.y - hs[i] * H, h: hs[i] }));
 const weather = st.levelDef ? st.levelDef.weather : 'clear';
 const night = weather === 'night';
 const silhouette = () => {
  ctx.beginPath();
  pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
  ctx.closePath();
 };
 silhouette();
 const g = ctx.createLinearGradient(base.x - halfW, 0, base.x + halfW, 0);
 if (night) { g.addColorStop(0, '#3d5478'); g.addColorStop(0.5, '#24365a'); g.addColorStop(1, '#101e3c'); }
 else { g.addColorStop(0, '#9a7a68'); g.addColorStop(0.45, '#6e5468'); g.addColorStop(1, '#40334f'); }
 ctx.fillStyle = g;
 ctx.fill();
 ctx.save();
 silhouette();
 ctx.clip();
 ctx.beginPath();
 ctx.moveTo(base.x - halfW, base.y);
 for (let i = 0; i <= 12; i++) {
  const fx = -1 + (i / 12) * 2;
  const treeLine = 0.30 + 0.10 * Math.sin(i * 2.7 + seed) + (rand() - 0.5) * 0.05;
  ctx.lineTo(base.x + fx * halfW, base.y - treeLine * H);
 }
 ctx.lineTo(base.x + halfW, base.y);
 ctx.closePath();
 const fg = ctx.createLinearGradient(0, base.y - H * 0.42, 0, base.y);
 if (night) { fg.addColorStop(0, '#1d3a3a'); fg.addColorStop(1, '#0e2430'); }
 else { fg.addColorStop(0, '#3f7350'); fg.addColorStop(1, '#2a5238'); }
 ctx.fillStyle = fg;
 ctx.fill();
 ctx.fillStyle = night ? 'rgba(6,12,30,0.35)' : 'rgba(30,18,48,0.30)';
 ctx.beginPath();
 ctx.moveTo(base.x + halfW * 0.05, base.y - H);
 ctx.lineTo(base.x + halfW, base.y - H * 0.3);
 ctx.lineTo(base.x + halfW, base.y);
 ctx.lineTo(base.x + halfW * 0.05, base.y);
 ctx.closePath();
 ctx.fill();
 ctx.strokeStyle = night ? 'rgba(160,200,240,0.20)' : 'rgba(255,190,130,0.28)';
 ctx.lineWidth = Math.max(1, halfW * 0.012);
 for (const p of pts) {
  if (p.h < 0.8) continue;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y + 2);
  ctx.lineTo(p.x - halfW * 0.16, base.y - H * 0.34);
  ctx.moveTo(p.x, p.y + 2);
  ctx.lineTo(p.x + halfW * 0.13, base.y - H * 0.40);
  ctx.stroke();
 }
 ctx.restore();
 ctx.fillStyle = night ? '#cfe2f6' : '#f6f9fd';
 for (let i = 1; i < pts.length - 1; i++) {
  const p = pts[i];
  if (p.h < 0.8 || p.h < pts[i - 1].h || p.h < pts[i + 1].h) continue;
  const capY = base.y - (p.h - 0.11) * H;
  ctx.beginPath();
  ctx.moveTo(p.x - halfW * 0.20, capY + H * 0.02);
  ctx.lineTo(p.x - halfW * 0.05, capY - H * 0.015);
  ctx.lineTo(p.x, p.y);
  ctx.lineTo(p.x + halfW * 0.06, capY - H * 0.01);
  ctx.lineTo(p.x + halfW * 0.21, capY + H * 0.025);
  ctx.lineTo(p.x + halfW * 0.04, capY + H * 0.055);
  ctx.lineTo(p.x - halfW * 0.04, capY + H * 0.05);
  ctx.closePath();
  ctx.fill();
 }
}
function drawScanCourseGatesAndTowers(ctx, pr, st) {
 const course = st.course;
 if (!course) return;
 const t = st.time;
 for (const ridge of course.ridges) for (const sp of ridge.spires) {
  const base = pr.at(sp.x, 0, sp.z), top = pr.at(sp.x, sp.h, sp.z);
  if (!base || !top) continue;
  drawSnowCappedMountainRidge(ctx, base, top, Math.max(14, sp.r * 2.7 * base.s),
   Math.abs(Math.round(sp.x * 3 + sp.z * 7)), st);
 }
 for (const b of course.buildings) {
  const base = pr.at(b.x, 0, b.z), top = pr.at(b.x, b.h, b.z);
  if (!base || !top || base.s < 0.02) continue;
  const w = Math.max(4, b.w * base.s);
  ctx.fillStyle = '#141a33';
  ctx.fillRect(base.x - w / 2, top.y, w, base.y - top.y);
  ctx.fillStyle = 'rgba(103,232,249,0.16)';
  ctx.fillRect(base.x - w / 2, top.y, w * 0.3, base.y - top.y);
  ctx.fillStyle = '#0b0f24';
  ctx.fillRect(base.x - w / 2 - 2, top.y - 3, w + 4, 4);
  ctx.fillStyle = b.seed % 3 ? 'rgba(103,232,249,0.8)' : 'rgba(240,171,252,0.8)';
  ctx.fillRect(base.x + w / 2 - 2, top.y, 2, base.y - top.y);
  const rows = Math.min(14, Math.floor((base.y - top.y) / 13));
  const cols = Math.max(2, Math.floor(w / 11));
  for (let rI = 0; rI < rows; rI++) for (let cI = 0; cI < cols; cI++) {
   if (((rI * 7 + cI * 13 + b.seed) % 5) < 2) continue;
   ctx.fillStyle = (rI + cI + b.seed) % 4 === 0 ? 'rgba(240,171,252,0.26)'
    : (rI * cI + b.seed) % 5 === 0 ? 'rgba(255,214,130,0.26)' : 'rgba(140,230,255,0.26)';
   ctx.fillRect(base.x - w / 2 + 4 + cI * 11, top.y + 7 + rI * 13, 5, 6);
  }
  if (b.seed % 3 === 0 && w > 26) {
   const bw = w * 0.86, bh = Math.min(46, (base.y - top.y) * 0.3);
   const bx = base.x - bw / 2, by = top.y + (base.y - top.y) * 0.16;
   ctx.fillStyle = 'rgba(20,60,90,0.42)'; ctx.fillRect(bx, by, bw, bh);
   ctx.strokeStyle = 'rgba(103,232,249,0.45)'; ctx.lineWidth = 1.6; ctx.strokeRect(bx, by, bw, bh);
   ctx.fillStyle = 'rgba(240,171,252,0.72)';
   ctx.font = `bold ${Math.max(9, bh * 0.42)}px Verdana, sans-serif`;
   ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
   ctx.fillText(['◉ SCAN', '⚠ SECTOR', '⬢ CORE', '◈ GRID'][b.seed % 4], base.x, by + bh / 2);
  }
  if (Math.sin(t * 2.4 + b.seed) > 0.2) {
   ctx.beginPath(); ctx.arc(top.x, top.y - 6, clamp(2.2 * base.s, 1.6, 5), 0, Math.PI * 2);
   ctx.fillStyle = '#ff5a5a'; ctx.shadowColor = '#ff5a5a'; ctx.shadowBlur = 10; ctx.fill(); ctx.shadowBlur = 0;
  }
 }
 for (const ob of course.obstacles) {
  const base = pr.at(ob.x, 0, ob.z), top = pr.at(ob.x, ob.alt, ob.z);
  if (!base || !top) continue;
  if (ob.kind === 'pillar') {
   drawSnowCappedMountainRidge(ctx, base, top, Math.max(13, ob.r * 2.9 * base.s),
    Math.abs(Math.round(ob.x * 5 + ob.z * 3)), st);
  } else {
   const w = Math.max(2, 5 * base.s);
   ctx.fillStyle = '#2b3350';
   ctx.fillRect(base.x - w / 2, top.y, w, base.y - top.y);
   const dish = clamp(26 * top.s, 6, 76);
   ctx.save(); ctx.translate(top.x, top.y);
   ctx.rotate(Math.sin(t * 0.9 + ob.phase) * 0.7);
   ctx.beginPath(); ctx.ellipse(0, 0, dish, dish * 0.42, -0.5, 0, Math.PI * 2);
   ctx.fillStyle = 'rgba(190,220,245,0.95)'; ctx.fill();
   ctx.strokeStyle = 'rgba(103,232,249,0.8)'; ctx.lineWidth = 1.6; ctx.stroke();
   ctx.restore();
   ctx.beginPath(); ctx.arc(top.x, top.y, clamp(3 * top.s, 2, 7), 0, Math.PI * 2);
   ctx.fillStyle = Math.sin(t * 3 + ob.phase) > 0 ? '#ff3d5e' : '#5e2438'; ctx.fill();
  }
 }
 for (const cell of course.cells) {
  if (cell.taken) continue;
  const p = pr.at(cell.x, cell.alt + Math.sin(t * 2 + cell.x) * 3, cell.z);
  if (!p) continue;
  const s = clamp(9 * p.s, 5, 34);
  ctx.fillStyle = '#0e3d2e';
  ctx.beginPath(); ctx.roundRect(p.x - s / 2, p.y - s * 0.7, s, s * 1.4, s * 0.18); ctx.fill();
  ctx.fillStyle = '#34f5a5';
  ctx.font = `bold ${s * 0.72}px Verdana, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('+', p.x, p.y);
  ctx.beginPath(); ctx.arc(p.x, p.y, s * 1.25, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(52,245,165,0.8)'; ctx.lineWidth = 2; ctx.stroke();
 }
 ctx.strokeStyle = 'rgba(20,24,48,0.95)';
 for (const fl of course.threats) {
  const c = droneSwarmPosition(fl, t);
  for (let i = 0; i < 9; i++) {
   const ox = (i % 3 - 1) * 15, oz = Math.floor(i / 3) * 13 - 13;
   const p = pr.at(c.x + ox, c.alt + Math.sin(t * 3 + i) * 3, c.z + oz);
   if (!p || p.s < 0.03) continue;
   const w = clamp(4.6 * p.s, 3, 18);
   ctx.lineWidth = Math.max(1.4, 0.7 * p.s);
   ctx.beginPath();
   ctx.moveTo(p.x - w, p.y - w * 0.3); ctx.lineTo(p.x + w, p.y + w * 0.3);
   ctx.moveTo(p.x - w, p.y + w * 0.3); ctx.lineTo(p.x + w, p.y - w * 0.3);
   ctx.stroke();
   ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, w * 0.24), 0, Math.PI * 2);
   ctx.fillStyle = Math.sin(t * 6 + i) > 0 ? '#ff3d5e' : '#7a1e33'; ctx.fill();
  }
 }
 for (const tp of course.interceptors) {
  const pos = interceptorPatrolPosition(tp, t);
  const p = pr.at(pos.x, pos.alt, pos.z);
  if (!p || p.s < 0.02) continue;
  const s = clamp(13 * p.s, 4, 40);
  const rel = wrapAngle(pos.heading - st.plane.heading);
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.sin(rel) * 0.5);
  ctx.fillStyle = tp.colour;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 1.5, s * 0.34, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#7f1d2d';
  ctx.beginPath();
  ctx.moveTo(-s * 0.2, 0); ctx.lineTo(s * 0.35, -s * 1.25); ctx.lineTo(s * 0.75, -s * 1.25); ctx.lineTo(s * 0.45, 0);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-s * 0.2, 0); ctx.lineTo(s * 0.35, s * 1.25); ctx.lineTo(s * 0.75, s * 1.25); ctx.lineTo(s * 0.45, 0);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-s * 1.45, 0); ctx.lineTo(-s * 1.8, -s * 0.62); ctx.lineTo(-s * 1.15, -s * 0.1);
  ctx.closePath(); ctx.fillStyle = tp.colour; ctx.fill();
  const blink = (t * 1.6 + tp.phase) % 1 < 0.16;
  ctx.beginPath(); ctx.arc(s * 0.55, -s * 1.25, blink ? 4 : 2.2, 0, Math.PI * 2);
  ctx.fillStyle = '#ff5a5a'; ctx.fill();
  ctx.beginPath(); ctx.arc(s * 0.55, s * 1.25, blink ? 4 : 2.2, 0, Math.PI * 2);
  ctx.fillStyle = '#ff5a5a'; ctx.fill();
  ctx.restore();
 }
 course.gates.forEach((gate, i) => {
  const pos = driftingScanGatePosition(gate, t);
  if (gate.done && i === st.gateIdx - 1) hoopAt(ctx, pr, pos, gate.r, '#9fe8a8', 0.16, t);
  else if (i === st.gateIdx) hoopAt(ctx, pr, pos, gate.r * 1.14, '#67e8f9', 1, t);
  else if (i === st.gateIdx + 1) hoopAt(ctx, pr, pos, gate.r, '#f0abfc', 0.45, t);
 });
 drawFlakSamSearchlightDefenses(ctx, pr, st);
}
function drawFlakSamSearchlightDefenses(ctx, pr, st) {
 const course = st.course, t = st.time;
 if (!course || !course.defenses) return;
 const isl = st.world.stops[st.objective];
 if (isl && !isl.lit) {
  const base = pr.at(isl.x, 0, isl.z);
  if (base && base.s > 0.02) {
   const rx = isl.r * 0.92 * base.s, ry = rx * 0.52;
   ctx.save();
   ctx.beginPath(); ctx.ellipse(base.x, base.y, rx, ry, 0, Math.PI, Math.PI * 2);
   ctx.strokeStyle = 'rgba(103,232,249,0.4)'; ctx.lineWidth = 2; ctx.stroke();
   ctx.beginPath(); ctx.ellipse(base.x, base.y, rx * 0.72, ry * 0.72, 0, Math.PI, Math.PI * 2);
   ctx.strokeStyle = 'rgba(240,171,252,0.25)'; ctx.stroke();
   ctx.restore();
  }
 }
 for (let lane = 0; lane < 3; lane++) {
  const alt = 62 + lane * 26;
  for (let i = 0; i < 14; i++) {
   const prog = ((i / 14 + t * (0.014 + lane * 0.005) * (lane % 2 ? -1 : 1)) % 1 + 1) % 1;
   const gx = course.gates[Math.min(lane, course.gates.length - 1)];
   const x = gx.x + (prog - 0.5) * 1500, z = gx.z + (lane - 1) * 190;
   const p = pr.at(x, alt, z);
   if (!p || p.s < 0.03) continue;
   ctx.beginPath(); ctx.arc(p.x, p.y, clamp(2.4 * p.s, 1.4, 5), 0, Math.PI * 2);
   ctx.fillStyle = lane % 2 ? 'rgba(240,171,252,0.95)' : 'rgba(140,230,255,0.95)'; ctx.fill();
   ctx.fillStyle = 'rgba(140,230,255,0.35)';
   ctx.fillRect(p.x - clamp(16 * p.s, 4, 30), p.y - 1, clamp(16 * p.s, 4, 30), 2);
  }
 }
 for (const z of course.empZones || []) {
  const p = pr.at(z.x, z.alt, z.z);
  if (!p) continue;
  const r = z.r * p.s;
  if (r < 8) continue;
  const g = ctx.createRadialGradient(p.x, p.y, r * 0.2, p.x, p.y, r);
  g.addColorStop(0, 'rgba(167,139,250,0.05)'); g.addColorStop(0.85, 'rgba(167,139,250,0.16)');
  g.addColorStop(1, 'rgba(167,139,250,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(167,139,250,0.55)'; ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 6]); ctx.lineDashOffset = -t * 26;
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.92, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(216,200,255,0.95)';
  ctx.font = `bold ${clamp(15 * p.s, 10, 20)}px Verdana, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('⚡ EMP', p.x, p.y - r * 0.55);
 }
 for (const d of course.defenses) {
  if (d.kind !== 'light') continue;
  const base = pr.at(d.x, d.h, d.z);
  if (!base) continue;
const sweep = t * 0.45 + d.phase; const lock = st.spotted; const bd = Math.hypot(st.plane.x - d.x, st.plane.z - d.z) || 1;
  const end = lock ? pr.at(st.plane.x + (st.plane.x - d.x) / bd * 300, st.plane.alt + 26, st.plane.z + (st.plane.z - d.z) / bd * 300)
: pr.at(d.x + Math.sin(sweep) * 560, 150, d.z + Math.cos(sweep) * 560); if (end) { const bw = Math.min((lock ? 150 : 62) * end.s + 12, 195);
for (const [f, a] of [[1, lock ? 0.42 : 0.20], [0.55, lock ? 0.58 : 0.30], [0.24, lock ? 0.72 : 0.38]]) {
const g = ctx.createLinearGradient(base.x, base.y, end.x, end.y); g.addColorStop(0, `rgba(255,246,210,${a})`); g.addColorStop(1, `rgba(255,240,190,${a * 0.55})`);
ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(end.x - bw * f, end.y + bw * 0.18 * f); ctx.lineTo(end.x + bw * f, end.y + bw * 0.18 * f);
ctx.closePath(); ctx.fill(); } if (lock) { const halo = ctx.createRadialGradient(end.x, end.y, 2, end.x, end.y, bw * 1.15);
halo.addColorStop(0, 'rgba(255,250,220,0.55)'); halo.addColorStop(1, 'rgba(255,250,220,0)'); ctx.fillStyle = halo;
ctx.beginPath(); ctx.ellipse(end.x, end.y, bw * 1.15, bw * 0.62, 0, 0, Math.PI * 2); ctx.fill(); } } }
 for (const d of course.defenses) {
  const base = pr.at(d.x, 0, d.z), top = pr.at(d.x, d.h, d.z);
  if (!base || !top || base.s < 0.02) continue;
  const w = Math.max(5, 26 * base.s);
  ctx.fillStyle = '#1b2140';
  ctx.fillRect(base.x - w / 2, top.y, w, base.y - top.y);
  ctx.fillStyle = d.kind === 'sam' ? 'rgba(255,61,94,0.85)' : 'rgba(255,176,46,0.8)';
  ctx.fillRect(base.x - w / 2, top.y, w, Math.max(2, 3 * base.s));
  if (d.kind === 'aa') {
   const ang = Math.atan2(st.plane.alt - d.h, Math.hypot(st.plane.x - d.x, st.plane.z - d.z));
   ctx.strokeStyle = '#0b0f24'; ctx.lineWidth = Math.max(2, 3.4 * base.s);
   for (const off of [-0.16, 0.16]) {
    ctx.beginPath(); ctx.moveTo(top.x + off * w, top.y);
    ctx.lineTo(top.x + off * w + Math.cos(ang) * w * 0.9, top.y - Math.sin(ang) * w * 0.9);
    ctx.stroke();
   }
   if (d.flash > 0.4) {
    ctx.beginPath(); ctx.arc(top.x, top.y - w * 0.55, w * 0.34 * d.flash, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,200,90,0.95)'; ctx.fill();
   }
  } else if (d.kind === 'sam') {
   ctx.fillStyle = '#2b3350';
   ctx.fillRect(top.x - w * 0.62, top.y - w * 0.5, w * 1.24, w * 0.5);
   ctx.fillStyle = '#e8eef7';
   for (let i = -1; i <= 1; i++) ctx.fillRect(top.x + i * w * 0.36 - 2, top.y - w * 0.95, 4, w * 0.5);
   if (Math.sin(t * 4 + d.phase) > 0.2) {
    ctx.beginPath(); ctx.arc(top.x, top.y - w * 1.05, Math.max(2, 3 * base.s), 0, Math.PI * 2);
    ctx.fillStyle = '#ff3d5e'; ctx.fill();
   }
  } else {
   ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(3, 6 * base.s), 0, Math.PI * 2);
   ctx.fillStyle = '#fff3c4'; ctx.shadowColor = '#ffe9a8'; ctx.shadowBlur = 16; ctx.fill(); ctx.shadowBlur = 0;
  }
 }
 ctx.lineCap = 'round';
 for (const tr of st.tracers || []) {
  if (tr.life < 0) continue;
  const p = pr.at(tr.x, tr.y, tr.z);
  const tail = pr.at(tr.x - tr.vx * 0.055, tr.y - tr.vy * 0.055, tr.z - tr.vz * 0.055);
  if (!p || !tail) continue;
  ctx.strokeStyle = 'rgba(255,190,70,0.98)'; ctx.shadowColor = 'rgba(255,160,40,0.9)'; ctx.shadowBlur = 7;
  ctx.lineWidth = clamp(3.4 * p.s, 2.2, 6.5);
  ctx.beginPath(); ctx.moveTo(tail.x, tail.y); ctx.lineTo(p.x, p.y); ctx.stroke();
  ctx.beginPath(); ctx.arc(p.x, p.y, clamp(2.2 * p.s, 1.4, 4.5), 0, Math.PI * 2);
  ctx.fillStyle = '#fff0c0'; ctx.fill(); ctx.shadowBlur = 0;
 }
 for (const m of st.missiles || []) {
  const p = pr.at(m.x, m.y, m.z);
  if (!p) continue;
  const s = clamp(11 * p.s, 4, 34);
  const ang = Math.atan2(-(m.vy), Math.hypot(m.vx, m.vz) || 1);
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(ang * 0.6);
  ctx.fillStyle = '#e8eef7';
  ctx.beginPath(); ctx.ellipse(0, 0, s * 1.15, s * 0.26, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff3d5e';
  ctx.beginPath(); ctx.moveTo(s * 0.7, -s * 0.26); ctx.lineTo(s * 1.3, 0); ctx.lineTo(s * 0.7, s * 0.26); ctx.closePath(); ctx.fill();
  const flame = s * (0.9 + 0.4 * Math.sin(t * 40));
  const fg = ctx.createLinearGradient(-s, 0, -s - flame, 0);
  fg.addColorStop(0, 'rgba(255,220,140,0.95)'); fg.addColorStop(1, 'rgba(255,90,40,0)');
  ctx.fillStyle = fg;
  ctx.beginPath(); ctx.moveTo(-s * 0.9, -s * 0.2); ctx.lineTo(-s - flame, 0); ctx.lineTo(-s * 0.9, s * 0.2); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,61,94,0.95)'; ctx.lineWidth = 2;
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.PI / 4);
  const ds = s * 1.7; ctx.strokeRect(-ds / 2, -ds / 2, ds, ds); ctx.restore();
 }
}
function drawFog(ctx, W, H, st) {
 const fog = st.levelDef ? st.levelDef.fog * (st.levelDef.weather === 'night' ? 0.5 : 1) : 0;
 if (!fog) return;
 const fc = st.levelDef.weather === 'night' ? '26,48,88'
  : st.levelDef.weather === 'snow' ? '226,234,246' : '205,192,212';
 const g = ctx.createLinearGradient(0, H * 0.18, 0, H);
 g.addColorStop(0, `rgba(${fc},${fog * 0.55})`);
 g.addColorStop(0.55, `rgba(${fc},${fog * 0.34})`);
 g.addColorStop(1, `rgba(${fc},${fog * 0.5})`);
 ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
 ctx.fillStyle = `rgba(${fc},${fog * 0.30})`;
 for (let i = 0; i < 7; i++) {
  const x = ((i * 271 + st.time * (14 + i * 5)) % (W + 420)) - 210;
  const y = H * (0.34 + (i % 4) * 0.16);
  ctx.beginPath(); ctx.ellipse(x, y, 230, 34 + (i % 3) * 14, 0, 0, Math.PI * 2); ctx.fill();
 }
}
function drawWeather(ctx, W, H, st) {
 const w = st.levelDef ? st.levelDef.weather : null;
 if (!w || w === 'clear' || w === 'fog') return;
 const t = st.time;
 if (w === 'night') {
  ctx.fillStyle = 'rgba(4,8,30,0.16)'; ctx.fillRect(0, 0, W, H);
  for (let band = 0; band < 3; band++) {
   ctx.beginPath();
   for (let x = 0; x <= W; x += 32) {
    const y = H * (0.10 + band * 0.055) + Math.sin(x * 0.004 + t * 0.35 + band * 1.7) * 26;
    x ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
   }
   ctx.strokeStyle = band === 1 ? 'rgba(120,255,190,0.42)' : 'rgba(90,220,255,0.28)';
   ctx.lineWidth = 15 - band * 3; ctx.stroke();
  }
  return;
 }
if (w === 'rain') { ctx.fillStyle = 'rgba(52,64,92,0.14)'; ctx.fillRect(0, 0, W, H); for (const [n, sp, len, a] of [[130, 1150, 40, 0.62], [70, 700, 24, 0.4]]) {
ctx.strokeStyle = `rgba(200,228,255,${a})`; ctx.lineWidth = 1.5; ctx.beginPath(); for (let i = 0; i < n; i++) { const x = (Math.abs(Math.sin(i * 127.1 + sp) * 43758.5) % 1 * (W + 90) + t * sp * 0.55) % (W + 90) - 45;
const y = (Math.abs(Math.sin(i * 311.7 + sp) * 12543.8) % 1 * (H + 70) + t * sp) % (H + 70) - 35; ctx.moveTo(x, y); ctx.lineTo(x - len * 0.28, y + len); } ctx.stroke(); }
const spdF = clamp((st.plane.speed - 30) / 45, 0, 1); if (spdF > 0.05) { ctx.strokeStyle = `rgba(210,235,255,${0.15 * spdF})`; ctx.lineWidth = 1.6; ctx.beginPath();
for (let i = 0; i < 22; i++) { const ang = i / 22 * Math.PI * 2 + 0.12; const r0 = H * (0.40 + (i % 5) * 0.045), r1 = r0 + H * 0.075 * spdF;
ctx.moveTo(W / 2 + Math.cos(ang) * r0 * 1.3, H * 0.52 + Math.sin(ang) * r0); ctx.lineTo(W / 2 + Math.cos(ang) * r1 * 1.3, H * 0.52 + Math.sin(ang) * r1); }
ctx.stroke(); } for (let i = 0; i < 46; i++) { const x = (i * 263 + 90) % W, y = (i * 197 + t * (26 + (i % 5) * 13)) % (H + 40) - 20; const r = 1.6 + (i % 4) * 1.1;
ctx.beginPath(); ctx.ellipse(x, y, r * 0.72, r * 1.25, 0.24, 0, Math.PI * 2); ctx.fillStyle = 'rgba(190,225,255,0.20)'; ctx.fill();
ctx.strokeStyle = 'rgba(225,245,255,0.5)'; ctx.lineWidth = 1; ctx.stroke();
} return; }
 if (w === 'snow') {
  ctx.fillStyle = 'rgba(225,232,245,0.16)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (let i = 0; i < 130; i++) {
   const x = (i * 149 + Math.sin(t * 1.3 + i) * 26 + t * 55) % (W + 30);
   const y = (i * 233 + t * (90 + (i % 5) * 26)) % (H + 24) - 12;
   ctx.beginPath(); ctx.arc(x, y, 1.4 + (i % 4) * 0.8, 0, Math.PI * 2); ctx.fill();
  }
 }
}
function drawSpeedWind(ctx, W, H, st) {
 if (st.mode !== 'fly' || st.still) return;
 const f = clamp((st.plane.speed - 52) / 42, 0, 1);
 if (f <= 0.03) return;
 ctx.strokeStyle = `rgba(200,235,255,${0.20 * f})`; ctx.lineWidth = 1.4; ctx.beginPath();
 for (let i = 0; i < 26; i++) {
  const ang = i / 26 * Math.PI * 2 + Math.sin(st.time * 0.7 + i) * 0.05;
  const phase = (st.time * (0.55 + f) + i * 0.618) % 1;
  const r0 = H * (0.30 + phase * 0.34), r1 = r0 + H * 0.05 * f;
  ctx.moveTo(W/2 + Math.cos(ang)*r0*1.35, H*0.52 + Math.sin(ang)*r0);
  ctx.lineTo(W/2 + Math.cos(ang)*r1*1.35, H*0.52 + Math.sin(ang)*r1);
 }
 ctx.stroke();
}