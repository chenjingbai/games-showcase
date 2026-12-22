// NEON RECON — the occupied coast.
export const SEA_LEVEL = 0;
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
export const ISLANDS = [
  {
    id: 'home', name: 'Exfil Strip', x: 0, z: 0, r: 340, h: 26, seed: 11,
    grass: '#2e5d54', rock: '#4a4a63', sand: '#8a7a68', home: true,
  },
  {
    id: 'vanta', name: 'Vanta Spire', x: 650, z: 1150, r: 300, h: 74, seed: 23,
    grass: '#27544c', rock: '#45455e', sand: '#7d7268',
    signal: { dx: 60, dz: 40, scan: 'Terrain scan', sector: 'Sector A-1', stripe: '#ff3d7f' },
    ring: { dx: -170, dz: -230, alt: 118, r: 30 },
  },
  {
    id: 'brinewick', name: 'Neon Harbor', x: 1750, z: 2100, r: 380, h: 58, seed: 37,
    grass: '#2a5a50', rock: '#4c4c66', sand: '#857a6a',
    signal: { dx: -90, dz: 120, scan: 'Harbor grid', sector: 'Sector B-4', stripe: '#22d3ee' },
    ring: { dx: -330, dz: -300, alt: 132, r: 30 },
  },
  {
    id: 'embercay', name: 'Ember Reactor', x: 2650, z: 1250, r: 320, h: 96, seed: 41,
    grass: '#33584a', rock: '#554a5e', sand: '#8a7c66',
    signal: { dx: 30, dz: 90, scan: 'Reactor scan', sector: 'Sector C-7', stripe: '#ffb02e' },
    ring: { dx: -260, dz: 330, alt: 158, r: 29 },
  },
  {
    id: 'mistral', name: 'Mistral Array', x: 2050, z: -350, r: 360, h: 66, seed: 53,
    grass: '#26504e', rock: '#42425c', sand: '#7a7268',
    signal: { dx: -120, dz: -60, scan: 'Array scan', sector: 'Sector D-2', stripe: '#a78bfa' },
    ring: { dx: 240, dz: 330, alt: 124, r: 29 },
  },
  {
    id: 'lantern', name: 'Polar Core', x: 850, z: -1250, r: 300, h: 84, seed: 67,
    grass: '#2c5c52', rock: '#484862', sand: '#807668',
    signal: { dx: 70, dz: -30, scan: 'Core scan', sector: 'Sector E-9', stripe: '#34f5c5' },
    ring: { dx: 330, dz: 260, alt: 138, r: 28 },
  },
];
export const RUNWAY = {
  x: 0, zSouth: -210, zNorth: 230, halfWidth: 26, alt: 27,
  heading: 0,
};
function starTrail(a, b, n, alt, bow) {
  const out = [];
  for (let i = 1; i <= n; i++) {
    const t = i / (n + 1);
    const mx = a.x + (b.x - a.x) * t, mz = a.z + (b.z - a.z) * t;
    const px = -(b.z - a.z), pz = (b.x - a.x);
    const len = Math.hypot(px, pz) || 1;
    const off = Math.sin(t * Math.PI) * bow;
    out.push({ x: mx + (px / len) * off, z: mz + (pz / len) * off, alt: alt + Math.sin(t * Math.PI * 2) * 14, taken: false });
  }
  return out;
}
export function buildIslandCityWorld() {
  const islands = ISLANDS.map((s) => ({ ...s }));
  const stops = islands.filter((i) => i.signal);
  for (const isl of stops) {
    isl.tower = { x: isl.x + isl.signal.dx, z: isl.z + isl.signal.dz };
    isl.tower.base = terrainHeightAt(islands, isl.tower.x, isl.tower.z);
    isl.ringPos = { x: isl.x + isl.ring.dx, z: isl.z + isl.ring.dz, alt: isl.ring.alt, r: isl.ring.r };
    isl.lit = false;
  }
  for (const isl of islands) {
    const rand = rng(isl.seed * 7919);
    isl.trees = [];
    isl.houses = [];
    const treeCount = isl.home ? 46 : 70;
    for (let i = 0; i < treeCount; i++) {
      const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * isl.r * 0.82;
      const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
      if (isl.home && Math.abs(x) < 70 && z > RUNWAY.zSouth - 60 && z < RUNWAY.zNorth + 60) continue;
      isl.trees.push({ x, z, s: 0.7 + rand() * 0.9, hue: rand() });
    }
    const houseCount = isl.home ? 7 : 5;
    for (let i = 0; i < houseCount; i++) {
      const a = rand() * Math.PI * 2, d = isl.r * (0.45 + rand() * 0.35);
      const x = isl.x + Math.cos(a) * d, z = isl.z + Math.sin(a) * d;
      if (isl.home && Math.abs(x) < 90) continue;
      isl.houses.push({ x, z, s: 0.8 + rand() * 0.5, rot: rand() * Math.PI, wall: ['#2b3350', '#33284d', '#243447', '#3a2b4a'][i % 4] });
    }
  }
  const boats = [
    { cx: 420, cz: 620, r: 260, speed: 0.014, phase: 0.4, hull: '#3a3f5c' },
    { cx: 1500, cz: 1500, r: 340, speed: -0.010, phase: 2.1, hull: '#2e4a6b' },
    { cx: 2300, cz: 500, r: 300, speed: 0.012, phase: 4.0, hull: '#27544c' },
    { cx: 1100, cz: -700, r: 380, speed: -0.009, phase: 1.2, hull: '#5c4632' },
    { cx: -500, cz: 900, r: 420, speed: 0.008, phase: 5.3, hull: '#463a63' },
  ];
  const rand = rng(20261219);
  const clouds = [];
  for (let i = 0; i < 42; i++) {
    clouds.push({
      x: -1400 + rand() * 5200, z: -2200 + rand() * 5200,
      alt: 150 + rand() * 190, s: 90 + rand() * 190, drift: 1.5 + rand() * 2.5,
      puff: 0.6 + rand() * 0.7, scored: false,
    });
  }
  const swarms = stops.map((isl, i) => ({
    cx: isl.x + 140, cz: isl.z - 120, r: 120 + i * 18, alt: 95 + i * 9,
    speed: 0.05 + i * 0.006, phase: i * 1.7, n: 7,
  }));
  const route = [islands[0], ...stops, islands[0]];
  let stars = [];
  for (let i = 0; i < route.length - 1; i++) {
    stars = stars.concat(starTrail(route[i], route[i + 1], 5, 128 + (i % 3) * 16, 160));
  }
  return { islands, stops, boats, clouds, swarms, stars };
}
export function terrainHeightAt(islands, x, z) {
  let best = SEA_LEVEL;
  for (const isl of islands) {
    const d = Math.hypot(x - isl.x, z - isl.z);
    if (d >= isl.r) continue;
    const t = 1 - d / isl.r;
    const h = isl.h * Math.pow(t, 1.35);
    if (h > best) best = h;
  }
  return best;
}
export function runwayApproachPoint(world, objectiveIndex) {
  if (objectiveIndex < world.stops.length) {
    const isl = world.stops[objectiveIndex];
    const prev = objectiveIndex === 0 ? world.islands[0] : world.stops[objectiveIndex - 1];
    const dx = isl.ringPos.x - prev.x, dz = isl.ringPos.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    return {
      x: isl.ringPos.x - (dx / len) * 620, z: isl.ringPos.z - (dz / len) * 620,
      alt: isl.ringPos.alt + 26, heading: Math.atan2(dx, dz),
    };
  }
  return { x: 0, z: RUNWAY.zSouth - 780, alt: 150, heading: 0 };
}