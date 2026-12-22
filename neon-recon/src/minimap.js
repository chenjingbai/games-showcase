// minimap.js — tactical minimap + mission-step checklist (landing closure).
import { RUNWAY } from './world.js';
import { driftingScanGatePosition } from './levels.js';
export function missionSteps(st) {
  const gates = st.course ? st.course.gates.length : 0;
  return [
    { label: `SCAN GATES ${Math.min(st.gateIdx, gates)}/${gates}`, done: st.gateIdx >= gates },
    { label: 'MARK SIGNAL TOWER', done: st.objective >= 5 || (st.world.stops[st.objective] && st.world.stops[st.objective].lit) },
    { label: 'EXFIL · LAND NORTH', done: false },
  ];
}
export function drawTacticalMinimapAndMissionSteps(ctx, W, H, st) {
  if (!st.course || !st.plane) return;
  const u = H / 720, w = 126 * u, h = 126 * u, x = W - w - 118 * u, y = 104 * u;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12);
  ctx.fillStyle = 'rgba(10,18,32,0.18)'; ctx.fill();
  ctx.font = `bold ${11 * u}px Verdana`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(6,4,20,0.88)'; ctx.fillText('TACTICAL MAP', x + 12 * u + 1.4, y + 16 * u + 1.4);
  ctx.fillStyle = '#67e8f9'; ctx.fillText('TACTICAL MAP', x + 12 * u, y + 16 * u);
  const p = st.plane, span = 1600, cx = x + w / 2, cy = y + h / 2 + 8 * u;
  const mx = (wx) => cx + (wx - p.x) / span * w, mz = (wz) => cy - (wz - p.z) / span * h;
  ctx.strokeStyle = 'rgba(103,232,249,0.18)';
  for (const r of [0.25, 0.5]) { ctx.beginPath(); ctx.arc(cx, cy, w * r, 0, 7); ctx.stroke(); }
  for (const isl of st.world.islands) {
    ctx.fillStyle = isl.lit ? 'rgba(103,232,249,0.75)' : 'rgba(255,61,94,0.8)';
    ctx.beginPath(); ctx.arc(mx(isl.x), mz(isl.z), 4.5 * u, 0, 7); ctx.fill();
  }
  st.course.gates.forEach((g, i) => {
    const gp = driftingScanGatePosition(g, st.time);
    ctx.strokeStyle = g.done ? 'rgba(159,232,168,0.9)' : i === st.gateIdx ? '#67e8f9' : 'rgba(190,220,245,0.45)';
    ctx.lineWidth = i === st.gateIdx ? 2.4 : 1.4;
    ctx.beginPath(); ctx.arc(mx(gp.x), mz(gp.z), 6 * u, 0, 7); ctx.stroke();
  });
  for (const d of st.course.defenses) {
    ctx.fillStyle = d.kind === 'sam' ? '#ff3d5e' : d.kind === 'aa' ? '#ffb37a' : '#f0abfc';
    ctx.fillRect(mx(d.x) - 2.5 * u, mz(d.z) - 2.5 * u, 5 * u, 5 * u);
  }
  ctx.strokeStyle = '#9fe8a8'; ctx.lineWidth = 3 * u;
  ctx.beginPath(); ctx.moveTo(mx(RUNWAY.x), mz(RUNWAY.zSouth)); ctx.lineTo(mx(RUNWAY.x), mz(RUNWAY.zSouth + 260)); ctx.stroke();
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(p.heading);
  ctx.fillStyle = '#fff3da'; ctx.beginPath();
  ctx.moveTo(0, -10 * u); ctx.lineTo(6 * u, 8 * u); ctx.lineTo(0, 4 * u); ctx.lineTo(-6 * u, 8 * u);
  ctx.closePath(); ctx.fill(); ctx.restore();
}