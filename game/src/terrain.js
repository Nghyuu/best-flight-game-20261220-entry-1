// terrain.js — the Lantern Coast valley: heightfield, colours, scenery.
// World axes: +x east, +z north, +y up. The sea lies west, a river winds
// down from the eastern peaks past the town of Brinewick to the coast, and
// the courier strip sits on the flat south of town.

export const SEA_Y = 6;
export const RUNWAY = { x: 240, z: -420, len: 520, wid: 34, y: 15 };
export const TOWN = { x: 60, z: 160 };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// Deterministic hash noise so every flight (and every screenshot) sees the
// same valley.
export function hash2(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
function vnoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  return lerp(
    lerp(hash2(xi, zi), hash2(xi + 1, zi), u),
    lerp(hash2(xi, zi + 1), hash2(xi + 1, zi + 1), u), v);
}

export function riverX(z) { return -40 + 150 * Math.sin(z / 640) + 60 * Math.sin(z / 210 + 1.7); }

export function heightAt(x, z) {
  // Rolling farmland rising from the shore.
  let h = 12 + 16 * vnoise(x / 420, z / 420) + 7 * vnoise(x / 150, z / 150);
  // Eastern peaks and a northern ridge.
  const east = smooth(650, 1750, x);
  h += east * east * (150 + 90 * vnoise(x / 380 + 9, z / 380));
  const north = smooth(1250, 2100, z);
  h += north * north * 120;
  const south = smooth(-1250, -2100, z);
  h += south * south * 70;
  // The sea floor shelves away west of the coast.
  const coast = smooth(-520, -60, x + 90 * Math.sin(z / 520));
  h = lerp(-14, h, coast);
  // The river carves its bed through the farmland.
  const rd = Math.abs(x - riverX(z));
  const river = smooth(95, 26, rd) * smooth(-1500, -500, z) * 0 + smooth(95, 26, rd);
  if (x > -420) h = lerp(h, 3.5, river * 0.92);
  // Flat ground for the town and the courier strip.
  const townFlat = smooth(430, 210, Math.hypot(x - TOWN.x, z - TOWN.z));
  h = lerp(h, 15, townFlat * 0.94);
  const rwFlat = smooth(430, 190, Math.hypot(x - RUNWAY.x, (z - RUNWAY.z) * 0.62));
  h = lerp(h, RUNWAY.y, rwFlat * 0.97);
  return h;
}

// Colour of one terrain cell, by height, slope and patchwork noise.
// Returns [r,g,b] before sun shading and fog.
export function groundColour(x, z, h, slope) {
  if (h < SEA_Y + 0.4) { // water: deep west, pale over the shelf
    const d = clamp((SEA_Y - h) / 16, 0, 1);
    return [lerp(64, 18, d), lerp(150, 74, d), lerp(158, 110, d)];
  }
  if (h < 9.5) return [232, 205, 150];               // sand
  if (h > 165) return [238, 240, 244];               // snow caps
  if (slope > 0.85 || h > 118) return [128, 116, 108]; // bare rock
  const patch = vnoise(x / 260 + 40, z / 260);
  const field = hash2(Math.floor(x / 130), Math.floor(z / 130));
  const nearTown = Math.hypot(x - TOWN.x, z - TOWN.z) < 520 || Math.hypot(x - RUNWAY.x, z - RUNWAY.z) < 480;
  if (nearTown && field > 0.55) { // ploughed and hay fields by the strip
    return field > 0.8 ? [214, 178, 96] : [156, 118, 74];
  }
  if (patch > 0.62) return [52, 96, 58];             // pine forest floor
  if (patch > 0.45) return [86, 138, 70];            // meadow
  return [116, 160, 78];                             // pasture
}

// ---- Scenery objects (built once, deterministic) -------------------------
function scatter(count, seed, test) {
  const out = [];
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  let guard = count * 30;
  while (out.length < count && guard-- > 0) {
    const x = -900 + rnd() * 2800, z = -1700 + rnd() * 3400;
    const h = heightAt(x, z);
    if (test(x, z, h, rnd)) out.push({ x, z, y: h, r: rnd() });
  }
  return out;
}

export function buildScenery() {
  const trees = scatter(900, 1234567, (x, z, h, rnd) =>
    h > 10 && h < 105 && Math.abs(x - riverX(z)) > 55 &&
    Math.hypot(x - TOWN.x, z - TOWN.z) > 240 &&
    Math.hypot(x - RUNWAY.x, (z - RUNWAY.z) * 0.7) > 230 &&
    vnoise(x / 260 + 40, z / 260) > 0.42 && rnd() > 0.25);
  const houses = [];
  let s = 987654;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 110; i++) {
    const a = rnd() * Math.PI * 2, d = 40 + rnd() * 250;
    const x = TOWN.x + Math.cos(a) * d * 1.25, z = TOWN.z + Math.sin(a) * d;
    if (Math.abs(x - riverX(z)) < 60) continue;
    houses.push({ x, z, y: heightAt(x, z), r: rnd(), tall: rnd() > 0.86 });
  }
  const turbines = [
    { x: 880, z: -760 }, { x: 1010, z: -480 }, { x: 940, z: -180 },
    { x: 1080, z: 140 }, { x: 860, z: 520 },
  ].map(p => ({ ...p, y: heightAt(p.x, p.z), r: Math.random() }));
  const boats = [
    { x: -640, z: 420, r: 0.2 }, { x: -820, z: -260, r: 0.7 }, { x: -560, z: -880, r: 0.45 },
  ].map(p => ({ ...p, y: SEA_Y }));
  const clouds = [];
  for (let i = 0; i < 34; i++) {
    clouds.push({
      x: -1600 + rnd() * 3600, z: -2000 + rnd() * 4200,
      y: 320 + rnd() * 190, w: 110 + rnd() * 210, r: rnd(),
    });
  }
  const lighthouse = { x: -300, z: 640 };
  lighthouse.y = Math.max(heightAt(lighthouse.x, lighthouse.z), 10);
  return { trees, houses, turbines, boats, clouds, lighthouse };
}
