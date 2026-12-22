// NEON RECON HUD.
import { clamp, wrapAngle, headingDeg, compassPoint } from './flight.js';
import { RUNWAY } from './world.js';
import { LEVELS, driftingScanGatePosition } from './levels.js';
import { drawTacticalMinimapAndMissionSteps } from './minimap.js';
import { drawNamedWeatherInstruments } from './instruments.js';
import { evaluateWeatherCoupling } from './weather-coupling.js';
const INK = '#e6f4ff', GOLD = '#67e8f9', DIM = 'rgba(190,220,245,0.75)';
function panel(ctx, x, y, w, h, r = 12, slim = false) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = slim ? 'rgba(10,18,32,0.18)' : 'rgba(8,12,32,0.52)';
  ctx.fill();
  if (!slim) {
    ctx.strokeStyle = 'rgba(103,232,249,0.42)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}
function text(ctx, str, x, y, size, colour = INK, align = 'left', weight = 'bold', font = 'Verdana') {
  ctx.font = `${weight} ${size}px ${font}, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(6,4,20,0.88)';
  ctx.fillText(str, x + 1.4, y + 1.4);
  ctx.fillStyle = colour;
  ctx.fillText(str, x, y);
}
export function fmtTime(sec) {
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}
export function drawFlightHud(ctx, W, H, st, pr) {
  const p = st.plane, u = H / 720, cp = st.camera === 'cockpit';
  if (st.showHud !== false) {
    if (!cp) drawHeadingCompassTape(ctx, W, u, p);
    if (!cp) {
      ctx.save(); ctx.globalAlpha = 0.48;
      drawAltitudeSpeedTape(ctx, 30 * u, H * 0.32, H * 0.34, u, 'ALT', p.alt, 'm', 25, 400, GOLD);
      drawAltitudeSpeedTape(ctx, W - 30 * u, H * 0.32, H * 0.34, u, 'SPD', p.speed * 3.6, 'km/h', 50, 360, '#8fd8ff', true); ctx.restore();
    }
    drawScanObjectiveCard(ctx, W, H, u, st);
    if (!cp) {
      drawTacticalMinimapAndMissionSteps(ctx, W, H, st);
      drawNamedWeatherInstruments(ctx, W, H, st, evaluateWeatherCoupling(st.levelDef, p, st.icing, st.windNow));
      drawFuelHullExposureGauges(ctx, W, H, u, st);
      drawThrottle(ctx, W, H, u, p);
    }
    drawSectorScanManifest(ctx, W, H, u, st);
    if (st.banner) drawSlimEventBanner(ctx, W, H, u, st);
  }
  if (st.gateFlash > 0) {
    ctx.save(); ctx.globalAlpha = Math.min(0.8, st.gateFlash);
    ctx.strokeStyle = '#67e8f9'; ctx.lineWidth = 3 * u;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, (150 - 90 * (1 - st.gateFlash)) * u, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  drawMissileLockWarnings(ctx, W, H, u, st);
  drawMarker(ctx, W, H, u, st, pr);
  drawArtificialHorizonReticle(ctx, W, H, u, st);
  drawAltToggleButton(ctx, W, H, u, st);
  drawWarning(ctx, W, H, st);
}
export function drawWarning(ctx, W, H, st) {
  if (!st.warning) return;
  const u = H / 720;
  ctx.font = `bold ${21 * u}px Verdana, sans-serif`;
  const ww = ctx.measureText(st.warning).width + 44 * u;
  ctx.beginPath(); ctx.roundRect(W / 2 - ww / 2, H * 0.795 - 19 * u, ww, 38 * u, 19 * u);
  ctx.fillStyle = 'rgba(120,34,22,0.72)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,170,110,0.85)'; ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, st.warning, W / 2, H * 0.795, 21 * u, '#ffe2c4', 'center');
}
function drawHeadingCompassTape(ctx, W, u, p) {
  const w = 340 * u, x = W / 2 - w / 2, y = 14 * u, h = 36 * u;
  panel(ctx, x, y, w, h, 10, true);
  const hdg = headingDeg(p);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 8); ctx.clip();
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(hdg / 5) * 5 + d) % 360 + 360) % 360;
    const px = W / 2 + (deg - hdg > 180 ? deg - hdg - 360 : deg - hdg < -180 ? deg - hdg + 360 : deg - hdg) * 3.1 * u;
    if (px < x + 8 || px > x + w - 8) continue;
    const major = deg % 45 === 0;
    ctx.strokeStyle = major ? GOLD : 'rgba(255,232,200,0.55)';
    ctx.lineWidth = major ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(px, y + h - 6 * u);
    ctx.lineTo(px, y + h - (major ? 16 : 11) * u);
    ctx.stroke();
    if (major) text(ctx, compassPoint(deg), px, y + 15 * u, 16 * u, deg === 0 ? GOLD : INK, 'center');
    else if (deg % 30 === 0) text(ctx, String(deg / 10).padStart(2, '0'), px, y + 15 * u, 12 * u, DIM, 'center', 'normal');
  }
  ctx.restore();
  ctx.fillStyle = '#ff9d5c';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8 * u, y - 2 * u); ctx.lineTo(W / 2 + 8 * u, y - 2 * u); ctx.lineTo(W / 2, y + 9 * u);
  ctx.closePath(); ctx.fill();
  panel(ctx, W / 2 - 46 * u, y + h + 4 * u, 92 * u, 26 * u, 8, true);
  text(ctx, `${String(Math.round(hdg)).padStart(3, '0')}° ${compassPoint(hdg)}`, W / 2, y + h + 17 * u, 15 * u, INK, 'center');
}
function drawAltitudeSpeedTape(ctx, x, y, h, u, label, value, unit, step, max, colour, right = false) {
  const w = 72 * u;
  const px = right ? x - w : x;
  panel(ctx, px, y, w, h, 10, true);
  text(ctx, label, px + w / 2, y + 17 * u, 13 * u, DIM, 'center');
  ctx.save();
  ctx.beginPath(); ctx.roundRect(px + 3, y + 34 * u, w - 6, h - 72 * u, 6); ctx.clip();
  const cy = y + h / 2;
  const pxPer = (h * 0.52) / (step * 4);
  const base = Math.round(value / step) * step;
  for (let v = base - step * 5; v <= base + step * 5; v += step) {
    if (v < 0 || v > max) continue;
    const py = cy - (v - value) * pxPer;
    if (py < y + 46 * u || py > y + h - 40 * u) continue;
    ctx.strokeStyle = 'rgba(255,232,200,0.6)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px + (right ? w - 26 * u : 8 * u), py);
    ctx.lineTo(px + (right ? w - 8 * u : 26 * u), py);
    ctx.stroke();
    text(ctx, String(v), px + (right ? 30 * u : w - 30 * u), py, 13 * u, DIM, 'center', 'normal');
  }
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(px + 5 * u, cy - 16 * u, w - 10 * u, 32 * u, 8);
  ctx.fillStyle = 'rgba(255,170,90,0.82)';
  ctx.fill();
  text(ctx, String(Math.round(value)), px + w / 2, cy - 1 * u, 20 * u, '#2a1638', 'center');
  text(ctx, unit, px + w / 2, y + h - 15 * u, 12 * u, colour, 'center', 'normal');
}
function objectiveInfo(st) {
  const lv = st.levelDef;
  const isl = st.world.stops[st.objective];
  if (lv && st.course && st.gateIdx < st.course.gates.length) {
    const gate = driftingScanGatePosition(st.course.gates[st.gateIdx], st.time);
    return {
      title: `LEVEL ${st.level + 1} · ${lv.name.toUpperCase()}`,
      line1: `Scan gate ${st.gateIdx + 1} of ${st.course.gates.length} → ${isl ? isl.name : 'Exfil'}`,
      line2: lv.threats,
      target: { x: gate.x, y: gate.alt, z: gate.z },
      hint: lv.moving ? 'Scan gate drifting — lead it!' : 'Thread the cyan scan gate',
    };
  }
  if (st.objective < st.world.stops.length) {
    return {
      title: `LEVEL ${st.level + 1} · TOWER RING`,
      line1: `${isl.name} signal tower`,
      line2: `${isl.signal.scan} for ${isl.signal.sector}`,
      target: { x: isl.ringPos.x, y: isl.ringPos.alt, z: isl.ringPos.z },
      hint: 'Thread the ring to mark the tower',
    };
  }
  return {
    title: 'ALL SECTORS SCANNED — EXFIL',
    line1: 'Land at the Exfil Strip',
    line2: 'Northbound, gentle speed — precision scored',
    target: { x: RUNWAY.x, y: RUNWAY.alt + 24, z: RUNWAY.zSouth + 120 },
    hint: 'Follow the strip lights in — smooth and centred',
  };
}
function drawScanObjectiveCard(ctx, W, H, u, st) {
  const info = objectiveInfo(st);
  const p = st.plane;
  const dist = Math.hypot(info.target.x - p.x, info.target.z - p.z);
  const cp = st.camera === 'cockpit';
  const x = 30 * u, y = 14 * u, w = 318 * u, h = 76 * u;
  panel(ctx, x, y, w, h, 12, true);
  text(ctx, info.title, x + 16 * u, y + 19 * u, 13 * u, GOLD);
  text(ctx, info.line1, x + 16 * u, y + 42 * u, 20 * u, INK);
  text(ctx, dist > 950 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`,
    x + w - 14 * u, y + 22 * u, 18 * u, '#8fd8ff', 'right');
  text(ctx, '▸ ' + info.hint, x + 16 * u, y + 63 * u, 13.5 * u, 'rgba(255,217,143,0.95)', 'left', 'normal');
}
function drawSectorScanManifest(ctx, W, H, u, st) {
  const w = 262 * u, x = W - w - 30 * u, y = 14 * u, h = 76 * u;
  panel(ctx, x, y, w, h, 12, true);
  text(ctx, 'SCORE', x + 16 * u, y + 19 * u, 12 * u, DIM);
  text(ctx, String(st.score).padStart(6, '0'), x + 16 * u, y + 43 * u, 24 * u, GOLD);
  text(ctx, `TIME ${fmtTime(st.elapsed)}`, x + w - 14 * u, y + 21 * u, 15 * u, INK, 'right');
  for (let i = 0; i < 5; i++) {
    ctx.beginPath(); ctx.arc(x + (24 + i * 18) * u, y + 64 * u, 4 * u, 0, 7);
    ctx.fillStyle = st.world.stops[i].lit ? '#67e8f9' : 'rgba(190,220,245,0.35)'; ctx.fill();
  }
  text(ctx, (st.objective >= 5 ? '5/5 scanned' : st.levelDef ? `scan ${st.gateIdx}/${st.course ? st.course.gates.length : 0}` : `${st.scanned}/5 scanned`) + (st.combo > 1 ? ` · combo ×${st.combo}` : ''), x + w - 14 * u, y + 47 * u, 14 * u, st.combo > 1 ? '#ffd873' : DIM, 'right', 'normal');
}
function drawMarker(ctx, W, H, u, st, pr) {
  const info = objectiveInfo(st);
  const p = st.plane;
  const dist = Math.hypot(info.target.x - p.x, info.target.z - p.z);
  const pt = pr.at(info.target.x, info.target.y, info.target.z);
  const bearing = Math.atan2(info.target.x - p.x, info.target.z - p.z);
  const rel = wrapAngle(bearing - p.heading);
  let mx, my, edge = false;
  if (pt && pt.x > 70 && pt.x < W - 70 && pt.y > 110 && pt.y < H - 90) {
    mx = pt.x; my = pt.y - 74 * u;
  } else {
    edge = true;
    mx = clamp(W / 2 + Math.tan(clamp(rel, -1.2, 1.2)) * W * 0.42, 90 * u, W - 90 * u);
    my = pt ? clamp(pt.y - 74 * u, 130 * u, H - 150 * u) : H * 0.34;
  }
  const bob = Math.sin(st.time * 3) * 4 * u;
  ctx.save();
  ctx.translate(mx, my + bob);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = 'rgba(103,232,249,0.92)';
  ctx.strokeStyle = '#fff3da';
  ctx.lineWidth = 2;
  const s = 13 * u;
  ctx.beginPath(); ctx.rect(-s / 2, -s / 2, s, s); ctx.fill(); ctx.stroke();
  ctx.restore();
  if (edge) {
    ctx.save();
    ctx.translate(mx, my + bob + 30 * u);
    ctx.rotate(rel);
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(0, -13 * u); ctx.lineTo(9 * u, 8 * u); ctx.lineTo(0, 3 * u); ctx.lineTo(-9 * u, 8 * u);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  text(ctx, dist > 950 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`,
    mx, my + bob + (edge ? 56 : 30) * u, 15 * u, INK, 'center');
}
function drawArtificialHorizonReticle(ctx, W, H, u, st) {
  const cx = W / 2, cy = H * 0.46;
  ctx.strokeStyle = 'rgba(255,243,218,0.75)';
  ctx.lineWidth = 1.8;
  ctx.beginPath(); ctx.arc(cx, cy, 17 * u, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 30 * u, cy); ctx.lineTo(cx - 21 * u, cy);
  ctx.moveTo(cx + 21 * u, cy); ctx.lineTo(cx + 30 * u, cy);
  ctx.moveTo(cx, cy - 30 * u); ctx.lineTo(cx, cy - 21 * u);
  ctx.stroke();
  ctx.fillStyle = GOLD;
  ctx.beginPath(); ctx.arc(cx, cy, 2.4 * u, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-st.plane.bank * 0.8);
  ctx.strokeStyle = 'rgba(255,217,143,0.85)';
  ctx.lineWidth = 2.6;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 44 * u, 0);
    ctx.lineTo(side * 84 * u, 0);
    ctx.lineTo(side * 84 * u, 9 * u);
    ctx.stroke();
  }
  ctx.restore();
}
function drawThrottle(ctx, W, H, u, p) {
  const w = 210 * u, x = W / 2 - w / 2, y = H - 58 * u;
  panel(ctx, x, y, w, 30 * u, 9, true);
  text(ctx, 'THR', x + 14 * u, y + 15 * u, 12 * u, DIM);
  const bx = x + 52 * u, bw = w - 66 * u;
  ctx.beginPath(); ctx.roundRect(bx, y + 9 * u, bw, 12 * u, 6);
  ctx.fillStyle = 'rgba(255,232,200,0.22)'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(bx, y + 9 * u, bw * p.throttle, 12 * u, 6);
  ctx.fillStyle = p.throttle > 0.88 ? '#ff9d5c' : '#9fe8a8'; ctx.fill();
}
function drawSlimEventBanner(ctx, W, H, u, st) {
  const a = clamp(st.banner.t / 0.35, 0, 1) * clamp((st.banner.dur - st.banner.t) / 0.5, 0, 1);
  ctx.globalAlpha = a;
  const hot = /near miss/i.test(st.banner.title);
  const w = Math.min(W * 0.46, 500 * u), x = W / 2 - w / 2, y = H * (st.camera === 'cockpit' ? 0.16 : 0.14);
  ctx.beginPath(); ctx.roundRect(x, y, w, 42 * u, 21 * u);
  ctx.fillStyle = hot ? 'rgba(122,44,18,0.62)' : 'rgba(10,16,38,0.38)'; ctx.fill();
  ctx.strokeStyle = hot ? '#ffb37a' : 'rgba(103,232,249,0.55)';
  ctx.lineWidth = hot ? 2.2 : 1.4; ctx.stroke();
  text(ctx, (hot ? '⚡ ' : '') + st.banner.title, W / 2, y + 15 * u, 20 * u,
    hot ? '#ffe2a0' : GOLD, 'center', 'bold', 'Georgia');
  text(ctx, st.banner.sub, W / 2, y + 32 * u, 12.5 * u, INK, 'center', 'normal');
  ctx.globalAlpha = 1;
}
export function drawTitle(ctx, W, H, st) {
  const u = H / 720;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(24,12,48,0.42)');
  g.addColorStop(0.55, 'rgba(24,12,48,0.10)');
  g.addColorStop(1, 'rgba(24,12,48,0.46)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  text(ctx, '◉  DEEP-CITY TERRAIN SCAN  ◉', W / 2, H * 0.115, 17 * u, GOLD, 'center');
  ctx.font = `bold ${86 * u}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(30,12,40,0.65)';
  ctx.fillText('NEON RECON', W / 2 + 3, H * 0.205 + 3);
  const tg = ctx.createLinearGradient(0, H * 0.15, 0, H * 0.27);
  tg.addColorStop(0, '#e0faff'); tg.addColorStop(0.6, '#67e8f9'); tg.addColorStop(1, '#f0abfc');
  ctx.fillStyle = tg;
  ctx.fillText('NEON RECON', W / 2, H * 0.205);
  text(ctx, '敌后侦察', W / 2, H * 0.285, 24 * u, INK, 'center', 'normal', 'Georgia');
  text(ctx, 'A flight game first: bank, climb and thread the scan gates over five neon sectors.',
    W / 2, H * 0.335, 18.5 * u, DIM, 'center', 'normal');
  text(ctx, 'Clean lines and dead-centre combos pay best. Enemy fire is only the garnish.',
    W / 2, H * 0.368, 18.5 * u, DIM, 'center', 'normal');
  const mw = 560 * u, mx = W / 2 - mw / 2, my = H * 0.415;
  panel(ctx, mx, my, mw, 172 * u, 14);
  st.world.stops.forEach((isl, i) => {
    const y = my + (26 + i * 29) * u;
    ctx.strokeStyle = isl.signal.stripe; ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.moveTo(mx + 38 * u, y - 10 * u); ctx.lineTo(mx + 46 * u, y);
    ctx.lineTo(mx + 38 * u, y + 10 * u); ctx.lineTo(mx + 30 * u, y);
    ctx.closePath(); ctx.stroke();
    ctx.beginPath(); ctx.arc(mx + 38 * u, y, 2.6 * u, 0, 7);
    ctx.fillStyle = isl.signal.stripe; ctx.fill();
    text(ctx, `${i + 1}. ${isl.name}`, mx + 62 * u, y, 17.5 * u, INK);
    text(ctx, `${isl.signal.scan} → ${isl.signal.sector}`, mx + mw - 22 * u, y, 15.5 * u, DIM, 'right', 'normal');
  });
  const labels = ['▶  START MISSION', '◉  SELECT MISSION', '⚙  OPTIONS'];
  const bw = 360 * u, bh = 46 * u, bx = W / 2 - bw / 2;
  labels.forEach((label, i) => {
    const by = H * 0.662 + i * 52 * u, sel = (st.menuCursor || 0) === i;
    ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, 13 * u);
    const bg = ctx.createLinearGradient(0, by, 0, by + bh);
    if (sel) { bg.addColorStop(0, '#67e8f9'); bg.addColorStop(1, '#2563eb'); }
    else { bg.addColorStop(0, 'rgba(16,24,54,0.78)'); bg.addColorStop(1, 'rgba(16,24,54,0.62)'); }
    ctx.fillStyle = bg;
    ctx.shadowColor = sel ? 'rgba(103,232,249,0.75)' : 'transparent';
    ctx.shadowBlur = sel ? 20 * u : 0;
    ctx.fill(); ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(103,232,249,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
    text(ctx, label, W / 2, by + bh / 2 + 1, 22 * u, sel ? '#06202e' : INK, 'center');
  });
  if (st.showOptions) {
    panel(ctx, W / 2 - 320 * u, H * 0.40, 640 * u, 150 * u, 14);
    text(ctx, 'OPTIONS', W / 2, H * 0.40 + 28 * u, 22 * u, GOLD, 'center', 'bold', 'Georgia');
    text(ctx, 'Camera: C chase / cockpit · HUD: H show/hide · Sound: M · Pause: P', W / 2, H * 0.40 + 66 * u, 17 * u, INK, 'center', 'normal');
    text(ctx, 'Mouse steers · wheel throttle · Space brake · R retry · L sectors', W / 2, H * 0.40 + 96 * u, 17 * u, INK, 'center', 'normal');
    text(ctx, '↑↓ choose · Enter confirm', W / 2, H * 0.40 + 126 * u, 15 * u, DIM, 'center', 'normal');
  }
  text(ctx, 'A/D or ←→ bank · ↑↓ climb & descend · W/S throttle · mouse steers · wheel throttle',
    W / 2, H * 0.915, 15.5 * u, INK, 'center', 'normal');
  text(ctx, 'C chase/cockpit · H hide HUD · R retry · L sectors · P pause · M mute',
    W / 2, H * 0.95, 14.5 * u, DIM, 'center', 'normal');
  if (st.best) {
    text(ctx, `Best run: ${fmtTime(st.best.time)} · ${st.best.score} pts`,
      W / 2, H * 0.075, 15 * u, 'rgba(255,217,143,0.9)', 'center', 'normal');
  }
}
export function drawPause(ctx, W, H, st) {
  const u = H / 720;
  ctx.fillStyle = 'rgba(20,10,40,0.55)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, W / 2 - 250 * u, H * 0.32, 500 * u, 250 * u, 16);
  text(ctx, 'PAUSED', W / 2, H * 0.32 + 52 * u, 38 * u, GOLD, 'center', 'bold', 'Georgia');
  text(ctx, 'The city holds its fire — for now.', W / 2, H * 0.32 + 94 * u, 16 * u, DIM, 'center', 'normal');
  text(ctx, 'P or Esc — keep flying', W / 2, H * 0.32 + 140 * u, 18 * u, INK, 'center');
  text(ctx, 'R — retry level · L — level select', W / 2, H * 0.32 + 172 * u, 18 * u, INK, 'center');
  text(ctx, 'Enter — retry this level', W / 2, H * 0.32 + 204 * u, 18 * u, INK, 'center');
}
export function drawResults(ctx, W, H, st) {
  const u = H / 720;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(20,10,44,0.30)');
  g.addColorStop(1, 'rgba(20,10,44,0.52)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const r = st.result;
  text(ctx, `✦  LEVEL ${st.level + 1} COMPLETE  ✦`, W / 2, H * 0.13, 17 * u, GOLD, 'center');
  ctx.font = `bold ${58 * u}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(30,12,40,0.6)';
  ctx.fillText(st.level >= 4 ? 'City mapped — you got out' : `${st.world.stops[st.levelDef.island].name} scanned`, W / 2 + 2, H * 0.205 + 2);
  ctx.fillStyle = '#ffe9b8';
  ctx.fillText(st.level >= 4 ? 'City mapped — you got out' : `${st.world.stops[st.levelDef.island].name} scanned`, W / 2, H * 0.205);
  text(ctx, r.landing.word, W / 2, H * 0.27, 24 * u, INK, 'center', 'normal', 'Georgia');
  for (let i = 0; i < 3; i++) {
    const x = W / 2 + (i - 1) * 92 * u, y = H * 0.355, rad = (i === 1 ? 40 : 32) * u;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(st.time * 1.4 + i) * 0.06);
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k / 10) * Math.PI * 2;
      const rr = k % 2 ? rad * 0.46 : rad;
      const px = Math.cos(a) * rr, py = Math.sin(a) * rr;
      k ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
    }
    ctx.closePath();
    if (i < (r.levelStars || r.landing.stars)) {
      ctx.fillStyle = '#ffd873';
      ctx.shadowColor = 'rgba(255,190,80,0.9)';
      ctx.shadowBlur = 22 * u;
    } else ctx.fillStyle = 'rgba(255,232,200,0.22)';
    ctx.fill();
    ctx.restore();
  }
  const cw = 620 * u, cx = W / 2 - cw / 2, cy = H * 0.45;
  panel(ctx, cx, cy, cw, 218 * u, 14);
  const rows = [
    ['Scan gates threaded', `${st.course ? st.course.gates.length : 0} / ${st.course ? st.course.gates.length : 0}  ·  centre bonuses ${r.centres}`],
    ['Hull intact', `${Math.ceil(st.hull)}%  ·  bonus ${r.hullBonus || 0}`],
    ['Fuel left', `${Math.ceil(st.fuel)}%  ·  bonus ${r.fuelBonus || 0}`],
    ['Time bonus', `${r.timeBonus || 0}  ·  ${fmtTime(st.elapsed)} flown`],
    ['Near misses / stars', `${st.nearMisses} / ${r.stars}`],
    [st.level >= 4 ? 'Exfil precision' : 'Sector scan', `${r.landing.score} / 100`],
  ];
  rows.forEach(([k, v], i) => {
    const y = cy + (30 + i * 31) * u;
    text(ctx, k, cx + 30 * u, y, 16.5 * u, DIM, 'left', 'normal');
    text(ctx, v, cx + cw - 30 * u, y, 16.5 * u, INK, 'right');
  });
  text(ctx, `FINAL SCORE  ${st.score}`, W / 2, cy + 218 * u + 34 * u, 30 * u, GOLD, 'center', 'bold', 'Georgia');
  if (st.best && st.score >= st.best.score) {
    text(ctx, '★ A new best recon run ★', W / 2, cy + 218 * u + 68 * u, 16 * u, '#9fe8a8', 'center', 'normal');
  }
  text(ctx, st.level < 4 ? 'Enter — next level      R — replay      L — level select' : 'Enter — level select      R — replay the night run',
    W / 2, H * 0.94, 17 * u, INK, 'center', 'normal');
}
function bar(ctx, x, y, w, u, label, frac, colour, value) {
  text(ctx, label, x, y, 14.5 * u, INK);
  const bx = x + 86 * u, bw = w - 86 * u;
  ctx.beginPath(); ctx.roundRect(bx, y - 10 * u, bw, 20 * u, 8 * u);
  ctx.fillStyle = 'rgba(255,232,200,0.20)'; ctx.fill();
  ctx.beginPath(); ctx.roundRect(bx, y - 10 * u, bw * clamp(frac, 0, 1), 20 * u, 8 * u);
  ctx.fillStyle = frac < 0.25 ? '#ff6a5a' : colour; ctx.fill();
  text(ctx, value, bx + bw / 2, y, 14.5 * u, '#ffffff', 'center');
}
function drawFuelHullExposureGauges(ctx, W, H, u, st) {
  if (!st.levelDef) return;
  const w = 318 * u, x = 30 * u, y = H - 164 * u, h = 112 * u;
  panel(ctx, x, y, w, h, 12, true);
  bar(ctx, x + 14 * u, y + 20 * u, w - 32 * u, u, 'FUEL', st.fuel / 100, '#ffb37a', `${Math.ceil(st.fuel)}%`);
  bar(ctx, x + 14 * u, y + 46 * u, w - 32 * u, u, 'HULL', st.hull / 100, '#34f5a5', `${Math.ceil(st.hull)}% · shield ${Math.round(st.shield)}`);
  const exp = st.exposure || 0;
  bar(ctx, x + 14 * u, y + 72 * u, w - 32 * u, u, 'EXPOSED', exp / 100, exp > 65 ? '#ff3d5e' : '#f0abfc',
    exp > 65 ? `${Math.round(exp)}% — they see you!` : `${Math.round(exp)}%`);
  const tCol = st.timeLeft < 25 ? '#ff6a5a' : INK;
  text(ctx, `⏱ ${fmtTime(Math.max(0, st.timeLeft))}`, x + 14 * u, y + 98 * u, 18 * u, tCol);
}
function drawMissileLockWarnings(ctx, W, H, u, st) {
  if (!st.levelDef || st.mode !== 'fly') return;
  let msg = '', col = '#ff3d5e';
  if ((st.missiles || []).length && st.spotted) msg = '⚠ SPOTTED — searchlight + missile inbound!';
  else if ((st.missiles || []).length) msg = '⚠ MISSILE INBOUND — break hard!';
  else if ((st.lockT || 0) > 0.25) msg = `⚠ MISSILE LOCK ${Math.min(99, Math.round(st.lockT / 2.3 * 100))}%`;
  else if (st.spotted) msg = '⚠ SPOTTED — searchlight on you!';
  else if ((st.exposure || 0) > 72) { msg = `EXPOSED ${Math.round(st.exposure)}% — get low, get dark`; col = '#f0abfc'; }
  if (!msg) return;
  const blink = Math.sin(st.time * 9) > -0.4 ? 1 : 0.45;
  ctx.globalAlpha = blink;
  ctx.font = `bold ${20 * u}px Verdana, sans-serif`;
  const ww = ctx.measureText(msg).width + 52 * u;
  const ty = st.banner ? H * 0.255 : H * 0.205;
  ctx.beginPath(); ctx.roundRect(W / 2 - ww / 2, ty - 19 * u, ww, 38 * u, 19 * u);
  ctx.shadowColor = col; ctx.shadowBlur = 14 * u;
  ctx.fillStyle = 'rgba(46,2,14,0.94)'; ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.4 * u; ctx.stroke();
  ctx.beginPath(); ctx.roundRect(W / 2 - ww / 2 + 3 * u, ty - 16 * u, ww - 6 * u, 32 * u, 16 * u);
  ctx.strokeStyle = col; ctx.lineWidth = 2.6 * u; ctx.stroke(); ctx.shadowBlur = 0;
  text(ctx, msg, W / 2, ty, 20 * u, '#ffe2e8', 'center');
  ctx.globalAlpha = 1;
}
export function levelCardRects(W, H) {
  const u = H / 720;
  const cw = 228 * u, gap = 14 * u, total = cw * 5 + gap * 4;
  const x0 = W / 2 - total / 2, y = H * 0.40;
  return LEVELS.map((_, i) => ({ x: x0 + i * (cw + gap), y, w: cw, h: 252 * u }));
}
export function drawLevelSelect(ctx, W, H, st) {
  const u = H / 720;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(24,12,48,0.55)');
  g.addColorStop(1, 'rgba(24,12,48,0.62)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  text(ctx, '◉  CHOOSE YOUR SECTOR  ◉', W / 2, H * 0.105, 17 * u, GOLD, 'center');
  ctx.font = `bold ${54 * u}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe9b8';
  ctx.fillText('Five Sectors, Five Signal Towers', W / 2, H * 0.175);
  text(ctx, 'Five climates, tighter gates, stronger wind — fly the line, finish one to unlock the next.',
    W / 2, H * 0.245, 16.5 * u, DIM, 'center', 'normal');
  const rects = levelCardRects(W, H);
  LEVELS.forEach((lv, i) => {
    const r = rects[i];
    const isl = st.world.stops[lv.island];
    const unlocked = i <= st.unlocked;
    const selected = i === st.levelCursor;
    ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 14 * u);
    ctx.fillStyle = selected ? 'rgba(90,48,74,0.88)' : 'rgba(26,16,44,0.72)';
    ctx.fill();
    ctx.strokeStyle = selected ? GOLD : 'rgba(255,200,130,0.38)';
    ctx.lineWidth = selected ? 3 : 1.4; ctx.stroke();
    const cx = r.x + r.w / 2;
    text(ctx, `LEVEL ${i + 1}`, cx, r.y + 26 * u, 14 * u, GOLD, 'center');
    text(ctx, isl.name, cx, r.y + 54 * u, 20 * u, unlocked ? INK : DIM, 'center', 'bold', 'Georgia');
    text(ctx, lv.name, cx, r.y + 80 * u, 13.5 * u, '#ffb37a', 'center', 'normal');
    for (let d = 0; d < 5; d++) {
      ctx.beginPath(); ctx.arc(cx + (d - 2) * 20 * u, r.y + 106 * u, 6 * u, 0, Math.PI * 2);
      ctx.fillStyle = d <= i ? '#ff9d5c' : 'rgba(255,232,200,0.25)'; ctx.fill();
    }
    const lines = [
      `${lv.gates} scan gates · ring ${lv.gateR} m`,
      `⏱ ${fmtTime(lv.time)} · fuel ${lv.fuel}%`,
      lv.threats,
    ];
    lines.forEach((ln, k) => text(ctx, ln, cx, r.y + (136 + k * 24) * u, 12.5 * u, DIM, 'center', 'normal'));
    const stars = clamp(Math.round(st.levelStars[i] || 0), 0, 3);
    text(ctx, unlocked ? ('★'.repeat(stars) + '☆'.repeat(3 - stars)) : '🔒 LOCKED',
      cx, r.y + r.h - 24 * u, 17 * u, unlocked ? GOLD : DIM, 'center');
  });
  text(ctx, '← → choose · Enter / click to fly · Esc title', W / 2, H * 0.86, 16 * u, INK, 'center', 'normal');
  text(ctx, 'Dead-centre gates chain the combo. Near misses are a small bonus, not the point.',
    W / 2, H * 0.905, 14.5 * u, DIM, 'center', 'normal');
}
export function drawFail(ctx, W, H, st) {
  const u = H / 720;
  ctx.fillStyle = 'rgba(28,10,36,0.58)'; ctx.fillRect(0, 0, W, H);
  const cw = 640 * u, cx = W / 2 - cw / 2, cy = H * 0.27;
  panel(ctx, cx, cy, cw, 300 * u, 16);
  text(ctx, '◉  RECON LOST  ◉', W / 2, cy + 42 * u, 16 * u, '#ff9d5c', 'center');
  ctx.font = `bold ${42 * u}px Georgia, serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffe9b8';
  ctx.fillText(st.failReason || 'The sector stays unmapped…', W / 2, cy + 92 * u);
  text(ctx, st.failSub || '', W / 2, cy + 138 * u, 16.5 * u, DIM, 'center', 'normal');
  text(ctx, `Sector ${st.level + 1} · scan gates ${st.gateIdx}/${st.course ? st.course.gates.length : 0} · score ${st.score}`,
    W / 2, cy + 182 * u, 17 * u, INK, 'center');
  text(ctx, 'Enter — retry this sector      L — sector select', W / 2, cy + 238 * u, 18 * u, GOLD, 'center');
}
export function titleMenuRects(W, H) { const u = H / 720; return [0,1,2].map((i) => ({ x: W/2 - 180*u, y: H*0.662 + i*52*u, w: 360*u, h: 46*u })); }
export function altToggleRect(W, H) { const u = H / 720; return { x: W - 206 * u, y: H * 0.695, w: 164 * u, h: 34 * u }; }
function drawAltToggleButton(ctx, W, H, u, st) {
  const r = altToggleRect(W, H), on = st.showHud !== false;
  panel(ctx, r.x, r.y, r.w, r.h, 17 * u, st.camera !== 'cockpit');
  text(ctx, `${on ? '◉' : '○'} HUD ${on ? 'ON' : 'OFF'} [H]`, r.x + r.w / 2, r.y + r.h / 2, 15 * u, on ? GOLD : DIM, 'center');
}