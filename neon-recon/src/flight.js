// NEON RECON — a forgiving recon-jet flight model.
import { terrainHeightAt, RUNWAY } from './world.js';
export const LIMITS = {
  minSpeed: 26,
  maxSpeed: 92,
  cruise: 58,
  maxBank: 1.02,
  turnRate: 0.74,
  maxPitch: 0.46,
  ceiling: 520,
};
export function newPlane(start) {
  return {
    x: start.x, z: start.z, alt: start.alt,
    heading: start.heading, pitch: 0, bank: 0,
    speed: LIMITS.cruise, throttle: 0.62,
    sink: 0, prop: 0, grounded: false, splashed: 0,
  };
}
export function simulateAeroFlightPhysics(plane, input, dt, world, events) {
  const p = plane;
  if (p.grounded) {
    p.speed = Math.max(0, p.speed - 14 * dt);
    p.x += Math.sin(p.heading) * p.speed * dt;
    p.z += Math.cos(p.heading) * p.speed * dt;
    p.alt = RUNWAY.alt + 2.2;
    p.bank *= Math.max(0, 1 - 4 * dt);
    p.pitch *= Math.max(0, 1 - 4 * dt);
    p.prop += dt * (4 + p.throttle * 30);
    return;
  }
  const damp = (rate) => 1 - Math.exp(-dt * rate);
  p.bank += (input.roll * LIMITS.maxBank - p.bank) * damp(6.4);
  p.pitch += (input.pitch * LIMITS.maxPitch - p.pitch) * damp(5.4);
  p.heading += Math.sin(p.bank) * LIMITS.turnRate * dt * (LIMITS.cruise / Math.max(30, p.speed)) ** 0.35;
  p.throttle = clamp(p.throttle + input.throttleDelta * dt, 0.08, 1);
  const targetSpeed = LIMITS.minSpeed + p.throttle * (LIMITS.maxSpeed - LIMITS.minSpeed)
    - Math.sin(p.pitch) * 21 - Math.abs(Math.sin(p.bank)) * 4 + (input.brake ? -16 : 0);
  p.speed += (targetSpeed - p.speed) * (1 - Math.exp(-dt * 1.1));
  p.speed = clamp(p.speed, 14, LIMITS.maxSpeed + 14);
  const lift = Math.sin(p.pitch) * p.speed * 1.1 - Math.abs(Math.sin(p.bank)) * 2.2;
  const mush = p.speed < LIMITS.minSpeed + 6 ? (LIMITS.minSpeed + 6 - p.speed) * 0.55 : 0;
  p.sink += ((lift - mush - 1.2) - p.sink) * (1 - Math.exp(-dt * 4.8));
  if (p.alt < 26 && p.sink < 0) p.sink *= 0.55;
  p.x += Math.sin(p.heading) * p.speed * Math.cos(p.pitch) * dt;
  p.z += Math.cos(p.heading) * p.speed * Math.cos(p.pitch) * dt;
  p.alt += p.sink * dt;
  if (p.alt > LIMITS.ceiling) { p.alt = LIMITS.ceiling; p.pitch = Math.min(p.pitch, 0); }
  p.prop += dt * (10 + p.throttle * 55);
  const homeDist = Math.hypot(p.x - 1100, p.z - 350);
  if (homeDist > 3900) {
    const toHome = Math.atan2(1100 - p.x, 350 - p.z);
    p.heading += wrapAngle(toHome - p.heading) * dt * 0.5;
    p.edgeCd = (p.edgeCd || 0) - dt;
    if (p.edgeCd <= 0) { p.edgeCd = 2.4; events.push({ type: 'edge' }); }
  }
  resolveTerrainCollision(p, world, events);
}
function resolveTerrainCollision(p, world, events) {
  const ground = terrainHeightAt(world.islands, p.x, p.z);
  const overRunway = Math.abs(p.x - RUNWAY.x) < RUNWAY.halfWidth + 6
    && p.z > RUNWAY.zSouth - 10 && p.z < RUNWAY.zNorth + 10;
  if (overRunway && p.alt <= RUNWAY.alt + 3.4 && p.sink < 1.2) {
    events.push({
      type: 'touchdown',
      speed: p.speed, sink: p.sink,
      centre: Math.abs(p.x - RUNWAY.x) / RUNWAY.halfWidth,
      headingErr: Math.abs(wrapAngle(p.heading - RUNWAY.heading)),
      z: p.z,
    });
    p.grounded = true;
    p.alt = RUNWAY.alt + 2.2;
    return;
  }
  const floor = Math.max(ground, 0) + 3.2;
  if (p.alt < floor) {
    const wasWater = ground <= 0.5;
    p.alt = floor + 16;
    p.pitch = Math.max(p.pitch, 0.16);
    p.speed = Math.max(p.speed, 44);
    p.splashed = 1.6;
    events.push({ type: wasWater ? 'splash' : 'bump' });
  }
}
export function scorePrecisionRunwayTouchdown(t) {
  let score = 100;
  score -= Math.max(0, t.speed - 40) * 1.6;
  score -= Math.max(0, -t.sink - 3.5) * 7;
  score -= t.centre * 26;
  score -= t.headingErr * 60;
  if (t.z < RUNWAY.zSouth + 40) score -= 8;
  if (t.z > RUNWAY.zNorth - 90) score -= 14;
  score = Math.max(5, Math.round(score));
  const stars = score >= 82 ? 3 : score >= 58 ? 2 : 1;
  const word = score >= 82 ? 'Ghost extraction' : score >= 58 ? 'Clean exfil'
    : score >= 34 ? 'Bumpy, but out' : 'The data survived. Just.';
  return { score, stars, word };
}
export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
export function headingDeg(p) {
  const d = (p.heading * 180 / Math.PI) % 360;
  return (d + 360) % 360;
}
export function compassPoint(deg) {
  const pts = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return pts[Math.round(deg / 45) % 8];
}