// NEON RECON — five sectors of flying first: gates, wind and weather; enemy fire is garnish.
export const LEVELS = [
  {
    name: 'Neon Perimeter', weather: 'clear', island: 0, gates: 3, time: 150, fuel: 100,
    gateR: 34, moving: 0, wind: 0, gust: 0, pillars: 0, radars: 0,
    drones: 1, fog: 0, vuln: 0.4, ridges: 2, towers: 9, interceptors: 1,
    aa: 2, sam: 0, lights: 1, emp: 0, tag: 'Slip in at dusk. Wide gates — learn the bank and climb.',
    threats: 'Wide gates · light wind · searchlight',
  },
  {
    name: 'Rain Harbor Grid', weather: 'rain', island: 1, gates: 4, time: 150, fuel: 92,
    gateR: 30, moving: 16, wind: 3, gust: 2, pillars: 2, radars: 0,
    drones: 2, fog: 0, vuln: 0.7, ridges: 3, towers: 13, interceptors: 2,
    aa: 3, sam: 1, lights: 1, emp: 0, tag: 'Rain over the harbor grid. Drifting gates, slick air.',
    threats: 'Rain drag · drifting gates · gusts',
  },
  {
    name: 'Snow Reactor', weather: 'snow', island: 2, gates: 5, time: 165, fuel: 88,
    gateR: 27, moving: 20, wind: 7, gust: 5, pillars: 4, radars: 2,
    drones: 2, fog: 0.12, vuln: 1.0, ridges: 4, towers: 17, interceptors: 3,
    aa: 4, sam: 1, lights: 2, emp: 1, tag: 'Snow squall over the reactor. Descend to shed the ice.',
    threats: 'Icing · crosswind · tighter gates',
  },
  {
    name: 'Fog Array', weather: 'fog', island: 3, gates: 6, time: 180, fuel: 84,
    gateR: 24, moving: 26, wind: 9, gust: 8, pillars: 5, radars: 3,
    drones: 3, fog: 0.42, vuln: 1.25, ridges: 5, towers: 21, interceptors: 4,
    aa: 5, sam: 2, lights: 2, emp: 1, tag: 'Fog and gusts over the array. Trust the marker, fly smooth.',
    threats: 'Fog · gusts · narrow gates',
  },
  {
    name: 'Polar Core', weather: 'night', island: 4, gates: 7, time: 210, fuel: 80,
    gateR: 21, moving: 32, wind: 11, gust: 10, pillars: 7, radars: 4,
    drones: 4, fog: 0.58, vuln: 1.6, landing: true, ridges: 6, towers: 26, interceptors: 5,
    aa: 6, sam: 3, lights: 3, emp: 2, tag: 'Polar night over the core. Tightest line, then land it clean.',
    threats: 'Polar night · tight gates · precision landing',
  },
];
export function buildSectorCourseAndDefenses(world, levelIdx) {
  const lv = LEVELS[levelIdx];
  const isl = world.stops[lv.island];
  const prev = lv.island === 0 ? world.islands[0] : world.stops[lv.island - 1];
  const ring = isl.ringPos;
  const dx = ring.x - prev.x, dz = ring.z - prev.z;
  const len = Math.hypot(dx, dz) || 1;
  const ux = dx / len, uz = dz / len;
  const px = -uz, pz = ux;
  const at = (t, side, alt) => ({
    x: prev.x + dx * t + px * side,
    z: prev.z + dz * t + pz * side,
    alt,
  });
  const gates = [];
  for (let i = 0; i < lv.gates; i++) {
    const t = 0.16 + (0.68 * i) / Math.max(1, lv.gates - 1 || 1);
    const side = Math.sin(i * 2.1 + levelIdx) * (70 + levelIdx * 26);
    const alt = ring.alt + Math.sin(i * 1.7 + 1) * 34 + (i % 2 ? 16 : -10);
    gates.push({
      ...at(t, side, Math.max(72, alt)), r: lv.gateR,
      moveAmp: lv.moving, movePhase: i * 1.9, done: false,
    });
  }
  const obstacles = [];
  const plant = (kind, count, sideBase, altBase, r, h) => {
    for (let i = 0; i < count; i++) {
      const t = 0.14 + (0.74 * (i + 0.5)) / count;
      const side = (i % 2 ? 1 : -1) * (sideBase + (i * 37) % 90);
      obstacles.push({
        kind, ...at(t, side, altBase + (i % 3) * 18), r, h,
        phase: i * 1.3 + levelIdx, hitCd: 0,
      });
    }
  };
  plant('pillar', lv.pillars, 55, 78, 17, 150);
  plant('radar', lv.radars, 95, 108, 30, 118);
  const threats = [];
  for (let i = 0; i < lv.drones; i++) {
    const t = 0.3 + 0.45 * (i / Math.max(1, lv.drones));
    threats.push({
      ...at(t, 0, ring.alt + 6), span: 260 + i * 40,
      speed: 0.16 + levelIdx * 0.03, phase: i * 2.4, px, pz, hitCd: 0,
    });
  }
  const cells = [];
  const canCount = levelIdx === 0 ? 1 : 2;
  for (let i = 0; i < canCount; i++) {
    const t = 0.38 + i * 0.34;
    cells.push({ ...at(t, (i ? -1 : 1) * 150, ring.alt - 26), taken: false });
  }
  const ridges = [];
  for (let i = 0; i < lv.ridges; i++) {
    const t = 0.18 + (0.66 * (i + 0.5)) / lv.ridges;
    const gapSide = Math.sin(i * 2.7 + levelIdx * 1.3) * 130;
    const spires = [];
    for (let k = -4; k <= 4; k++) {
      const side = k * 62;
      if (Math.abs(side - gapSide) < 78) continue;
      spires.push({
        ...at(t + Math.sin(k * 1.7 + i) * 0.012, side, 0),
        r: 20 + ((k * 13 + i * 7) % 12), h: 96 + ((k * 29 + i * 41) % 78) + levelIdx * 8,
        hitCd: 0,
      });
    }
    ridges.push({ spires, gapSide, t });
  }
  const buildings = [];
  for (let i = 0; i < lv.towers; i++) {
    const t = 0.22 + 0.72 * ((i * 0.618) % 1);
    const side = (i % 2 ? 1 : -1) * (95 + (i * 53) % 230);
    buildings.push({
      ...at(t, side, 0), w: 34 + (i * 17) % 26, d: 34 + (i * 23) % 26,
      h: 95 + (i * 37) % 115 + levelIdx * 10, seed: i * 7 + levelIdx, hitCd: 0,
    });
  }
  const interceptors = [];
  for (let i = 0; i < lv.interceptors; i++) {
    const t = 0.25 + 0.55 * (i / Math.max(1, lv.interceptors));
    interceptors.push({
      ...at(t, 0, ring.alt + (i % 2 ? 14 : -8)),
      span: 520 + i * 70, speed: 34 + levelIdx * 5 + i * 3,
      phase: i * 0.37 + levelIdx * 0.21, px, pz,
      colour: ['#d64541', '#b91c1c', '#e11d48', '#991b1b', '#c93b32'][i % 5],
      hitCd: 0, nearMissed: false,
    });
  }
  const defenses = [];
  const plantDef = (kind, count, sideBase, h) => {
    for (let i = 0; i < count; i++) {
      const t = 0.2 + (0.68 * (i + 0.5)) / Math.max(1, count);
      const side = (i % 2 ? 1 : -1) * (sideBase + (i * 61) % 110);
      defenses.push({ kind, ...at(t, side, 0), h, phase: i * 1.7 + levelIdx, cd: 0.6 + i * 0.7, flash: 0 });
    }
  };
  plantDef('aa', lv.aa, 85, 62);
  plantDef('sam', lv.sam, 150, 34);
  plantDef('light', lv.lights, 105, 78);
  const empZones = [];
  for (let i = 0; i < lv.emp; i++) {
    empZones.push({ ...at(0.4 + i * 0.3, (i % 2 ? -1 : 1) * 120, ring.alt), r: 115, phase: i * 2.1 });
  }
  return { gates, obstacles, threats, cells, ridges, buildings, interceptors, defenses, empZones, courseDir: { ux, uz, px, pz } };
}
export function driftingScanGatePosition(gate, time) {
  if (!gate.moveAmp) return gate;
  const sway = Math.sin(time * 0.85 + gate.movePhase) * gate.moveAmp;
  return {
    x: gate.x + sway * 0.8, z: gate.z + sway * 0.45,
    alt: gate.alt + Math.cos(time * 0.7 + gate.movePhase) * gate.moveAmp * 0.35,
    r: gate.r,
  };
}
export function crosswindGustAt(lv, courseDir, time) {
  const gAmp = lv.gust * (lv.weather === 'rain' ? 1.7 : 1);
  const gust = Math.sin(time * 0.55) * gAmp + Math.sin(time * 1.7) * gAmp * 0.4;
  const cross = lv.wind + gust;
  return {
    x: courseDir.px * cross, z: courseDir.pz * cross,
    speed: Math.abs(cross), from: cross >= 0 ? 'left' : 'right',
  };
}
export function interceptorPatrolPosition(tp, time) {
  const cycle = ((time * tp.speed / (tp.span * 2) + tp.phase) % 1 + 1) % 1;
  const tri = cycle < 0.5 ? cycle * 2 : 2 - cycle * 2;
  const side = (tri - 0.5) * tp.span * 2;
  const dir = cycle < 0.5 ? 1 : -1;
  return {
    x: tp.x + tp.px * side, z: tp.z + tp.pz * side, alt: tp.alt,
    heading: Math.atan2(tp.px * dir, tp.pz * dir),
  };
}
export function droneSwarmPosition(fl, time) {
  const side = Math.sin(time * fl.speed + fl.phase) * fl.span;
  return { x: fl.x + fl.px * side, z: fl.z + fl.pz * side, alt: fl.alt };
}