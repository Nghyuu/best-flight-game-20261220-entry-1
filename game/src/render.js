// render.js — pseudo-3D canvas renderer. The terrain is a heightfield mesh
// sampled in camera space and painted far-to-near with flat shading, sun
// light and distance fog; scenery, the strip and the lantern rings are
// projected into the same view. One art style throughout: flat colour,
// warm light, posterised sky.

import { SEA_Y, RUNWAY, TOWN, heightAt, groundColour, hash2, riverX } from './terrain.js';
import { RINGS, ringNormal } from './missions.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (c1, c2, t) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// Time-of-day palettes: 0 dawn, 1 morning, 2 sunset, 3 dusk.
const PALETTES = [
  { sky: [[38, 58, 104], [112, 118, 168], [238, 160, 110], [252, 205, 140]], fog: [238, 178, 130], sun: [255, 196, 110], sunAz: -0.52, sunEl: 0.16, light: [1.06, 0.92, 0.78], amb: 0.62 },
  { sky: [[52, 116, 188], [110, 176, 224], [186, 226, 238], [226, 242, 240]], fog: [196, 226, 234], sun: [255, 246, 214], sunAz: 0.9, sunEl: 0.62, light: [1.02, 1.0, 0.94], amb: 0.78 },
  { sky: [[44, 44, 96], [150, 84, 120], [240, 120, 84], [252, 188, 110]], fog: [240, 150, 108], sun: [255, 150, 84], sunAz: -0.88, sunEl: 0.10, light: [1.10, 0.82, 0.66], amb: 0.56 },
  { sky: [[22, 30, 66], [64, 66, 116], [150, 104, 128], [214, 150, 118]], fog: [150, 118, 128], sun: [255, 170, 110], sunAz: -1.3, sunEl: 0.03, light: [0.92, 0.78, 0.72], amb: 0.46 },
];
export function palette(tod) {
  const i = clamp(Math.floor(tod), 0, 2), f = clamp(tod - i, 0, 1);
  const a = PALETTES[i], b = PALETTES[i + 1];
  return {
    sky: a.sky.map((c, k) => mix(c, b.sky[k], f)),
    fog: mix(a.fog, b.fog, f), sun: mix(a.sun, b.sun, f),
    sunAz: lerp(a.sunAz, b.sunAz, f), sunEl: lerp(a.sunEl, b.sunEl, f),
    light: mix(a.light, b.light, f), amb: lerp(a.amb, b.amb, f),
  };
}

export function makeCamera(game) {
  const p = game.plane;
  const chase = game.camera === 'chase';
  const back = chase ? 27 : 0, up = chase ? 8.5 : 2.2;
  return {
    x: p.x - Math.sin(p.heading) * back,
    y: p.y + up,
    z: p.z - Math.cos(p.heading) * back,
    heading: p.heading,
    pitch: p.pitch * (chase ? 0.5 : 0.85) - (chase ? 0.115 : 0.02),
    roll: p.roll * (chase ? 0.38 : 0.82),
  };
}

export function projector(cam, w, h) {
  const focal = h * 0.98;
  const sh = Math.sin(cam.heading), ch = Math.cos(cam.heading);
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll);
  return (x, y, z) => {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const fwd = dx * sh + dz * ch;
    const right = dx * ch - dz * sh;
    const depth = fwd * cp + dy * sp;
    if (depth < 4) return null;
    const up = -fwd * sp + dy * cp;
    let sx = (right / depth) * focal;
    let sy = -(up / depth) * focal;
    const rx = sx * cr - sy * sr, ry = sx * sr + sy * cr;
    return { x: w / 2 + rx, y: h * 0.46 + ry, depth, scale: focal / depth };
  };
}

function drawSky(ctx, w, h, cam, pal, t) {
  const horizonY = h * 0.46 + Math.tan(cam.pitch) * h * 0.98;
  const bands = 14;
  for (let i = 0; i < bands; i++) {
    const f0 = i / bands, f1 = (i + 1) / bands;
    const seg = Math.min(2, Math.floor(f0 * 3));
    const local = f0 * 3 - seg;
    ctx.fillStyle = css(mix(pal.sky[seg], pal.sky[seg + 1], local));
    ctx.fillRect(0, horizonY * f0 - 2, w, horizonY * (f1 - f0) + 3);
  }
  ctx.fillStyle = css(pal.sky[3]);
  ctx.fillRect(0, horizonY - 2, w, h - horizonY + 2);
  // Sun disc with posterised glow rings, placed by its world azimuth.
  let rel = pal.sunAz - cam.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  if (Math.abs(rel) < 1.25) {
    const sx = w / 2 + Math.tan(rel) * h * 0.98;
    const sy = horizonY - Math.tan(pal.sunEl - cam.pitch) * h * 0.98;
    const r = h * 0.052;
    [[3.4, 0.10], [2.3, 0.16], [1.55, 0.24]].forEach(([k, a]) => {
      ctx.beginPath(); ctx.arc(sx, sy, r * k, 0, Math.PI * 2);
      ctx.fillStyle = css(pal.sun, a); ctx.fill();
    });
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fillStyle = css(mix(pal.sun, [255, 252, 240], 0.55)); ctx.fill();
  }
  // A few early stars at dusk.
  if (pal.amb < 0.55) {
    ctx.fillStyle = 'rgba(255,250,235,0.8)';
    for (let i = 0; i < 70; i++) {
      const x = hash2(i, 7) * w, y = hash2(i, 13) * horizonY * 0.55;
      const tw = 0.5 + 0.5 * Math.sin(t * 2 + i);
      ctx.globalAlpha = tw * (0.55 - pal.amb) * 1.6;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }
  return horizonY;
}

function drawTerrain(ctx, w, h, cam, proj, pal, t) {
  const sh = Math.sin(cam.heading), ch = Math.cos(cam.heading);
  const ROWS = 42, COLS = 50;
  const depths = [];
  for (let i = 0; i <= ROWS; i++) depths.push(26 * Math.pow(1.115, i)); // to ~2800
  const grid = [];
  for (let i = 0; i <= ROWS; i++) {
    const d = depths[i], row = [];
    for (let j = 0; j <= COLS; j++) {
      const lat = (j / COLS - 0.5) * 2.7 * d;
      const x = cam.x + sh * d + ch * lat;
      const z = cam.z + ch * d - sh * lat;
      const y = heightAt(x, z);
      row.push({ x, y, z, d, p: proj(x, Math.max(y, SEA_Y - 0.6), z) });
    }
    grid.push(row);
  }
  const sunDir = [Math.sin(pal.sunAz), Math.cos(pal.sunAz)];
  for (let i = ROWS - 1; i >= 0; i--) {
    for (let j = 0; j < COLS; j++) {
      const a = grid[i][j], b = grid[i][j + 1], c = grid[i + 1][j + 1], d = grid[i + 1][j];
      if (!a.p || !b.p || !c.p || !d.p) continue;
      if (Math.max(a.p.x, b.p.x, c.p.x, d.p.x) < -60 || Math.min(a.p.x, b.p.x, c.p.x, d.p.x) > w + 60) continue;
      const cx = (a.x + c.x) / 2, cz = (a.z + c.z) / 2, cy = (a.y + c.y) / 2;
      const slope = Math.hypot(b.y - a.y, d.y - a.y) / Math.max(8, a.d * 0.05);
      let col = groundColour(cx, cz, cy, slope);
      // Sun shading from the height gradient.
      const gx = (heightAt(cx + 26, cz) - heightAt(cx - 26, cz)) / 52;
      const gz = (heightAt(cx, cz + 26) - heightAt(cx, cz - 26)) / 52;
      const shade = clamp(pal.amb + 0.55 * (-(gx * sunDir[0] + gz * sunDir[1])) + 0.30, 0.34, 1.22);
      col = [col[0] * shade * pal.light[0], col[1] * shade * pal.light[1], col[2] * shade * pal.light[2]];
      // Water sparkle and a sun-glitter path.
      if (cy < SEA_Y + 0.4) {
        const sparkle = hash2(Math.floor(cx / 46), Math.floor(cz / 46) + Math.floor(t * 1.6));
        if (sparkle > 0.86) col = mix(col, pal.sun, 0.5);
      }
      const fogF = clamp(Math.pow(a.d / 2700, 1.35), 0, 0.92);
      col = mix(col, pal.fog, fogF).map(v => Math.round(v / 14) * 14);
      ctx.beginPath();
      ctx.moveTo(a.p.x, a.p.y); ctx.lineTo(b.p.x, b.p.y);
      ctx.lineTo(c.p.x, c.p.y); ctx.lineTo(d.p.x, d.p.y);
      ctx.closePath();
      ctx.fillStyle = css(col);
      ctx.fill();
      // Hairline stroke in the same colour hides seams between cells.
      ctx.strokeStyle = css(col);
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
}

function quad(ctx, proj, pts, fill) {
  const ps = pts.map(p => proj(p[0], p[1], p[2]));
  if (ps.some(p => !p)) return false;
  ctx.beginPath();
  ctx.moveTo(ps[0].x, ps[0].y);
  for (let i = 1; i < ps.length; i++) ctx.lineTo(ps[i].x, ps[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  return true;
}

function drawRunway(ctx, proj, pal, t) {
  const { x, z, len, wid, y } = RUNWAY;
  const segs = 16, segLen = len / segs;
  for (let i = 0; i < segs; i++) {
    const z0 = z - len / 2 + i * segLen, z1 = z0 + segLen;
    quad(ctx, proj, [[x - wid / 2, y + 0.25, z0], [x + wid / 2, y + 0.25, z0], [x + wid / 2, y + 0.25, z1], [x - wid / 2, y + 0.25, z1]],
      i % 2 ? '#3d4148' : '#43484f');
    // Edge lines and centreline dashes.
    quad(ctx, proj, [[x - wid / 2 + 1, y + 0.4, z0], [x - wid / 2 + 2.2, y + 0.4, z0], [x - wid / 2 + 2.2, y + 0.4, z1], [x - wid / 2 + 1, y + 0.4, z1]], '#e8e2d2');
    quad(ctx, proj, [[x + wid / 2 - 2.2, y + 0.4, z0], [x + wid / 2 - 1, y + 0.4, z0], [x + wid / 2 - 1, y + 0.4, z1], [x + wid / 2 - 2.2, y + 0.4, z1]], '#e8e2d2');
    if (i % 2 === 0) {
      quad(ctx, proj, [[x - 0.8, y + 0.4, z0 + 3], [x + 0.8, y + 0.4, z0 + 3], [x + 0.8, y + 0.4, z1 - 3], [x - 0.8, y + 0.4, z1 - 3]], '#f6ecd4');
    }
    // Threshold piano keys at both ends.
    if (i === 0 || i === segs - 1) {
      for (let k = -2; k <= 2; k++) {
        const kx = x + k * 6;
        quad(ctx, proj, [[kx - 1.6, y + 0.45, z0 + 2], [kx + 1.6, y + 0.45, z0 + 2], [kx + 1.6, y + 0.45, z1 - 2], [kx - 1.6, y + 0.45, z1 - 2]], '#ffffff');
      }
    }
  }
  // Apron, hangar, windsock and edge lights.
  quad(ctx, proj, [[x + wid / 2, y + 0.2, z - 90], [x + 96, y + 0.2, z - 90], [x + 96, y + 0.2, z + 40], [x + wid / 2, y + 0.2, z + 40]], '#565b60');
  const hx = x + 74, hz = z - 30;
  quad(ctx, proj, [[hx - 26, y, hz - 18], [hx + 26, y, hz - 18], [hx + 26, y + 15, hz - 18], [hx - 26, y + 15, hz - 18]], '#8a4a3a');
  quad(ctx, proj, [[hx - 28, y + 15, hz - 20], [hx + 28, y + 15, hz - 20], [hx, y + 24, hz - 20]], '#5c3a34');
  quad(ctx, proj, [[hx - 20, y + 1, hz - 18.4], [hx + 20, y + 1, hz - 18.4], [hx + 20, y + 13, hz - 18.4], [hx - 20, y + 13, hz - 18.4]], '#39424c');
  const sock = proj(x - 34, y + 11, z + 120);
  const sockBase = proj(x - 34, y, z + 120);
  if (sock && sockBase) {
    ctx.strokeStyle = '#e8e2d2'; ctx.lineWidth = Math.max(1.4, sock.scale * 0.5);
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sock.x, sock.y); ctx.stroke();
    const flap = Math.sin(t * 5) * 0.14;
    ctx.beginPath();
    ctx.moveTo(sock.x, sock.y - sock.scale * 1.1);
    ctx.lineTo(sock.x + sock.scale * (7 + Math.sin(t * 3) * 1.2), sock.y + sock.scale * (1 + flap * 4));
    ctx.lineTo(sock.x, sock.y + sock.scale * 1.1);
    ctx.closePath();
    ctx.fillStyle = '#e8732a'; ctx.fill();
  }
  const blink = Math.sin(t * 2.6) > -0.2;
  for (let i = 0; i <= 12; i++) {
    const lz = z - len / 2 + (i / 12) * len;
    for (const side of [-1, 1]) {
      const p = proj(x + side * (wid / 2 + 3), y + 1, lz);
      if (!p || p.depth > 1900) continue;
      const r = clamp(p.scale * 0.85, 1.2, 6);
      ctx.beginPath(); ctx.arc(p.x, p.y, r * 2.6, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,196,92,0.20)'; ctx.fill();
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = blink ? '#ffd98a' : '#c9a24d'; ctx.fill();
    }
  }
  // Approach lights leading in from the south.
  for (let i = 1; i <= 5; i++) {
    const p = proj(x, y + 1.2, z - len / 2 - i * 42);
    if (!p) continue;
    const r = clamp(p.scale * 0.9, 1.4, 6);
    ctx.beginPath(); ctx.arc(p.x, p.y, r * 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,240,200,0.22)'; ctx.fill();
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = '#fff3da'; ctx.fill();
  }
  void pal;
}

function drawObject(ctx, proj, pal, t, kind, o) {
  const p = proj(o.x, o.y, o.z);
  if (!p || p.depth > 2500) return;
  const s = p.scale;
  const fogF = clamp(Math.pow(p.depth / 2700, 1.35), 0, 0.9);
  const tint = (c) => css(mix(mix(c, [c[0] * pal.light[0], c[1] * pal.light[1], c[2] * pal.light[2]], 0.7), pal.fog, fogF).map(v => Math.round(v / 12) * 12));
  if (kind === 'tree') {
    if (s < 0.05) return;
    const hgt = (9 + o.r * 7) * s, wid = hgt * 0.42;
    ctx.fillStyle = tint([92, 64, 44]);
    ctx.fillRect(p.x - wid * 0.07, p.y - hgt * 0.18, wid * 0.14, hgt * 0.18);
    const greens = [[38, 82, 50], [46, 98, 56], [58, 116, 62]];
    for (let i = 0; i < 3; i++) {
      const base = p.y - hgt * (0.14 + i * 0.27), top = p.y - hgt * (0.55 + i * 0.27);
      const half = wid * (0.5 - i * 0.13);
      ctx.beginPath();
      ctx.moveTo(p.x - half, base); ctx.lineTo(p.x + half, base); ctx.lineTo(p.x, top);
      ctx.closePath();
      ctx.fillStyle = tint(greens[i]);
      ctx.fill();
    }
  } else if (kind === 'house') {
    const wdt = (o.tall ? 15 : 19 + o.r * 8) * s, hgt = (o.tall ? 30 : 11 + o.r * 5) * s;
    if (wdt < 2) return;
    const walls = [[238, 226, 200], [226, 196, 168], [240, 214, 186], [214, 186, 160]][Math.floor(o.r * 4) % 4];
    const roofs = [[168, 66, 50], [120, 62, 52], [88, 74, 84], [150, 84, 58]][Math.floor(o.r * 7) % 4];
    ctx.fillStyle = tint(walls);
    ctx.fillRect(p.x - wdt / 2, p.y - hgt, wdt, hgt);
    ctx.fillStyle = tint(mix(walls, [0, 0, 0], 0.18));
    ctx.fillRect(p.x + wdt * 0.18, p.y - hgt, wdt * 0.32, hgt);
    ctx.beginPath();
    ctx.moveTo(p.x - wdt * 0.62, p.y - hgt);
    ctx.lineTo(p.x + wdt * 0.62, p.y - hgt);
    ctx.lineTo(p.x, p.y - hgt - wdt * 0.42);
    ctx.closePath();
    ctx.fillStyle = tint(roofs);
    ctx.fill();
    // Lit windows: the town waking up (or going to bed).
    if (s > 0.16) {
      const cols = Math.max(2, Math.floor(wdt / (7 * s))), rows = Math.max(1, Math.floor(hgt / (8 * s)));
      for (let cxI = 0; cxI < cols; cxI++) {
        for (let ry = 0; ry < rows; ry++) {
          if (hash2(o.x + cxI * 3, o.z + ry * 5) < 0.42) continue;
          ctx.fillStyle = pal.amb < 0.7 ? 'rgba(255,196,92,0.95)' : 'rgba(70,90,110,0.8)';
          ctx.fillRect(p.x - wdt / 2 + 3 * s + cxI * 7 * s, p.y - hgt + 4 * s + ry * 8 * s, 3.6 * s, 4.6 * s);
        }
      }
    }
  } else if (kind === 'turbine') {
    const hgt = 62 * s;
    if (hgt < 4) return;
    ctx.strokeStyle = tint([232, 236, 238]);
    ctx.lineWidth = Math.max(1.2, 1.5 * s);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - hgt); ctx.stroke();
    const hubY = p.y - hgt, blade = 26 * s, a0 = t * 1.15 + o.r * 6.28;
    ctx.lineWidth = Math.max(1.2, 1.9 * s);
    for (let i = 0; i < 3; i++) {
      const a = a0 + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.moveTo(p.x, hubY);
      ctx.lineTo(p.x + Math.cos(a) * blade, hubY + Math.sin(a) * blade);
      ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(p.x, hubY, Math.max(1.6, 2.2 * s), 0, Math.PI * 2);
    ctx.fillStyle = tint([210, 216, 220]); ctx.fill();
  } else if (kind === 'boat') {
    const wdt = 26 * s;
    if (wdt < 3) return;
    const bob = Math.sin(t * 1.3 + o.r * 9) * 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(p.x - wdt / 2, p.y + bob);
    ctx.lineTo(p.x + wdt / 2, p.y + bob);
    ctx.lineTo(p.x + wdt * 0.32, p.y + 5 * s + bob);
    ctx.lineTo(p.x - wdt * 0.32, p.y + 5 * s + bob);
    ctx.closePath();
    ctx.fillStyle = tint([150, 60, 48]); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 30 * s + bob);
    ctx.lineTo(p.x, p.y + bob);
    ctx.lineTo(p.x + 17 * s, p.y + bob);
    ctx.closePath();
    ctx.fillStyle = tint([250, 246, 232]); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(p.x - 1.5 * s, p.y - 26 * s + bob);
    ctx.lineTo(p.x - 1.5 * s, p.y + bob);
    ctx.lineTo(p.x - 13 * s, p.y + bob);
    ctx.closePath();
    ctx.fillStyle = tint([232, 220, 196]); ctx.fill();
  } else if (kind === 'lighthouse') {
    const hgt = 54 * s, wdt = 13 * s;
    if (hgt < 5) return;
    for (let i = 0; i < 5; i++) {
      const y0 = p.y - (hgt / 5) * i, y1 = p.y - (hgt / 5) * (i + 1);
      const w0 = wdt * (1 - i * 0.09), w1 = wdt * (1 - (i + 1) * 0.09);
      ctx.beginPath();
      ctx.moveTo(p.x - w0 / 2, y0); ctx.lineTo(p.x + w0 / 2, y0);
      ctx.lineTo(p.x + w1 / 2, y1); ctx.lineTo(p.x - w1 / 2, y1);
      ctx.closePath();
      ctx.fillStyle = tint(i % 2 ? [250, 246, 232] : [201, 59, 46]);
      ctx.fill();
    }
    const lampY = p.y - hgt - 4 * s;
    ctx.fillStyle = tint([40, 40, 48]);
    ctx.fillRect(p.x - wdt * 0.34, lampY - 5 * s, wdt * 0.68, 7 * s);
    ctx.beginPath();
    ctx.moveTo(p.x - wdt * 0.44, lampY - 5 * s);
    ctx.lineTo(p.x + wdt * 0.44, lampY - 5 * s);
    ctx.lineTo(p.x, lampY - 13 * s);
    ctx.closePath();
    ctx.fillStyle = tint([40, 40, 48]); ctx.fill();
    // Rotating beam and lamp glow.
    const beamA = t * 0.55;
    const beamLen = 190 * s;
    ctx.beginPath();
    ctx.moveTo(p.x, lampY);
    ctx.lineTo(p.x + Math.cos(beamA) * beamLen, lampY + Math.sin(beamA) * beamLen * 0.24 - 12 * s);
    ctx.lineTo(p.x + Math.cos(beamA) * beamLen, lampY + Math.sin(beamA) * beamLen * 0.24 + 12 * s);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,226,150,0.13)';
    ctx.fill();
    ctx.beginPath(); ctx.arc(p.x, lampY, Math.max(2.4, 4.4 * s), 0, Math.PI * 2);
    ctx.fillStyle = '#ffe9a8'; ctx.fill();
    ctx.beginPath(); ctx.arc(p.x, lampY, Math.max(6, 11 * s), 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,220,140,0.22)'; ctx.fill();
  }
}

function drawClouds(ctx, proj, pal, scenery, t) {
  const sorted = scenery.clouds
    .map(c => ({ c, p: proj(c.x + Math.sin(t * 0.01 + c.r * 9) * 30, c.y, c.z) }))
    .filter(o => o.p && o.p.depth < 4200)
    .sort((a, b) => b.p.depth - a.p.depth);
  for (const { c, p } of sorted) {
    const wdt = c.w * p.scale;
    if (wdt < 14) continue;
    const base = mix([255, 252, 248], pal.sky[2], pal.amb < 0.6 ? 0.45 : 0.16);
    const shade = mix(base, pal.sky[0], 0.30);
    const puffs = 5;
    for (let i = 0; i < puffs; i++) {
      const fx = (i / (puffs - 1) - 0.5) * wdt;
      const r = wdt * (0.20 - Math.abs(i - 2) * 0.032) * (0.85 + hash2(c.x, i) * 0.4);
      ctx.beginPath();
      ctx.ellipse(p.x + fx, p.y + r * 0.30, r, r * 0.60, 0, 0, Math.PI * 2);
      ctx.fillStyle = css(shade);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(p.x + fx, p.y, r, r * 0.64, 0, 0, Math.PI * 2);
      ctx.fillStyle = css(base);
      ctx.fill();
    }
  }
}

function drawRings(ctx, w, h, proj, game) {
  const t = game.t;
  RINGS.forEach((ring, i) => {
    const state = i < game.ringIndex ? 'done' : i === game.ringIndex ? 'next' : 'later';
    const n = ringNormal(i);
    const ux = -n.z, uz = n.x;
    const pts = [];
    const SEG = 40;
    for (let k = 0; k <= SEG; k++) {
      const a = (k / SEG) * Math.PI * 2;
      pts.push(proj(
        ring.x + ux * Math.cos(a) * ring.r,
        ring.y + Math.sin(a) * ring.r,
        ring.z + uz * Math.cos(a) * ring.r));
    }
    if (pts.some(p => !p)) return;
    const centre = proj(ring.x, ring.y, ring.z);
    if (!centre || centre.depth > (state === 'done' ? 1500 : 3200)) return;
    const pulse = state === 'next' ? 0.75 + 0.25 * Math.sin(t * 4) : 1;
    const colour = state === 'next' ? [255, 184, 77] : state === 'done' ? [120, 220, 150] : [255, 243, 218];
    const alpha = state === 'next' ? 0.95 : state === 'done' ? 0.16 : 0.40;
    // Beacon column to the ground for the active ring.
    if (state === 'next') {
      const groundY = Math.max(heightAt(ring.x, ring.z), SEA_Y);
      const g = proj(ring.x, groundY, ring.z);
      if (g) {
        ctx.fillStyle = 'rgba(255,184,77,0.13)';
        const halfW = Math.max(3, ring.r * centre.scale * 0.30);
        ctx.fillRect(centre.x - halfW, centre.y, halfW * 2, g.y - centre.y);
      }
      // Translucent disc inside the hoop.
      ctx.beginPath();
      pts.forEach((p, k) => { if (k === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
      ctx.closePath();
      ctx.fillStyle = `rgba(255,184,77,${0.07 + 0.04 * pulse})`;
      ctx.fill();
    }
    // Glow pass, then the bright core, then lantern beads around the hoop.
    for (const [widthK, a] of [[3.2, alpha * 0.20], [1.7, alpha * 0.45], [0.85, alpha]]) {
      ctx.beginPath();
      pts.forEach((p, k) => { if (k === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
      ctx.closePath();
      ctx.strokeStyle = css(colour, a);
      ctx.lineWidth = Math.max(1.2, ring.r * centre.scale * 0.055 * widthK * pulse);
      ctx.stroke();
    }
    if (centre.scale > 0.12) {
      for (let k = 0; k < 12; k++) {
        const p = pts[Math.floor((k / 12) * SEG)];
        const tw = 0.7 + 0.3 * Math.sin(t * 5 + k * 1.7);
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1.6, 2.6 * centre.scale * tw), 0, Math.PI * 2);
        ctx.fillStyle = css(mix(colour, [255, 255, 255], 0.5), alpha);
        ctx.fill();
      }
    }
    if (state === 'next') {
      // Distance label and a bobbing chevron over the hoop.
      const dist = Math.round(Math.hypot(game.plane.x - ring.x, game.plane.z - ring.z));
      const top = pts.reduce((m, p) => Math.min(m, p.y), Infinity);
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(16,24,32,0.55)';
      const label = `RING ${i + 1} · ${dist} m`;
      const tw2 = ctx.measureText(label).width + 18;
      ctx.beginPath(); ctx.roundRect(centre.x - tw2 / 2, top - 44, tw2, 24, 8); ctx.fill();
      ctx.fillStyle = '#ffb84d';
      ctx.fillText(label, centre.x, top - 27);
      const bob = Math.sin(t * 3.4) * 5;
      ctx.beginPath();
      ctx.moveTo(centre.x - 13, top - 14 + bob);
      ctx.lineTo(centre.x + 13, top - 14 + bob);
      ctx.lineTo(centre.x, top - 2 + bob);
      ctx.closePath();
      ctx.fillStyle = '#ffb84d';
      ctx.fill();
    }
  });
  // Off-screen pointer to the active ring (or home strip).
  const target = game.ringIndex < RINGS.length
    ? RINGS[game.ringIndex]
    : { x: RUNWAY.x, y: RUNWAY.y + 30, z: RUNWAY.z };
  const tp = proj(target.x, target.y, target.z);
  const onScreen = tp && tp.x > 70 && tp.x < w - 70 && tp.y > 90 && tp.y < h - 90;
  if (!onScreen) {
    const dx = target.x - game.plane.x, dz = target.z - game.plane.z;
    const bearing = Math.atan2(dx, dz);
    let rel = bearing - game.plane.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const ex = clamp(w / 2 + Math.tan(clamp(rel, -1.2, 1.2)) * h * 0.7, 84, w - 84);
    const ey = Math.abs(rel) > 1.9 ? h - 150 : 190;
    ctx.save();
    ctx.translate(ex, ey);
    ctx.rotate(clamp(rel, -1.4, 1.4));
    ctx.beginPath();
    ctx.moveTo(0, -20); ctx.lineTo(13, 12); ctx.lineTo(0, 5); ctx.lineTo(-13, 12);
    ctx.closePath();
    ctx.fillStyle = '#ffb84d';
    ctx.fill();
    ctx.restore();
    ctx.font = '700 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb84d';
    ctx.fillText(game.ringIndex < RINGS.length ? 'NEXT RING' : 'HOME STRIP', ex, ey + 32);
  }
}

export function drawScene(ctx, w, h, game, scenery) {
  const pal = palette(game.tod);
  const cam = makeCamera(game);
  const proj = projector(cam, w, h);
  drawSky(ctx, w, h, cam, pal, game.t);
  drawClouds(ctx, proj, pal, scenery, game.t);
  drawTerrain(ctx, w, h, cam, proj, pal, game.t);
  drawRunway(ctx, proj, pal, game.t);

  // Plane shadow on the ground below.
  const p = game.plane;
  const gy = Math.max(heightAt(p.x, p.z), SEA_Y);
  const shadow = proj(p.x, gy + 0.4, p.z);
  if (shadow && game.camera === 'chase') {
    const alt = p.y - gy;
    const r = clamp(shadow.scale * 15, 4, 90);
    ctx.beginPath();
    ctx.ellipse(shadow.x, shadow.y, r, r * 0.34, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(20,30,26,${clamp(0.42 - alt / 420, 0.05, 0.4)})`;
    ctx.fill();
  }

  // Scenery far-to-near.
  const items = [];
  for (const o of scenery.trees) items.push(['tree', o]);
  for (const o of scenery.houses) items.push(['house', o]);
  for (const o of scenery.turbines) items.push(['turbine', o]);
  for (const o of scenery.boats) items.push(['boat', o]);
  items.push(['lighthouse', scenery.lighthouse]);
  items
    .map(([kind, o]) => ({ kind, o, d: Math.hypot(o.x - cam.x, o.z - cam.z) }))
    .filter(it => it.d < 2600)
    .sort((a, b) => b.d - a.d)
    .forEach(it => drawObject(ctx, proj, pal, game.t, it.kind, it.o));

  drawRings(ctx, w, h, proj, game);

  // Particles (exhaust, ring sparks, splash, smoke).
  for (const pt of game.particles) {
    const pp = proj(pt.x, pt.y, pt.z);
    if (!pp) continue;
    const r = clamp(pp.scale * pt.size, 1, 42);
    ctx.beginPath();
    ctx.arc(pp.x, pp.y, r, 0, Math.PI * 2);
    ctx.fillStyle = css(pt.colour, clamp(pt.life / pt.maxLife, 0, 1) * pt.alpha);
    ctx.fill();
  }
  void TOWN; void riverX;
}
