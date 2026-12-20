// hud.js — flight instruments over the world: speed and altitude tapes,
// compass ribbon, route minimap, fuel/hull/throttle bars, mission banner,
// warnings, and the title / debrief cards. Amber-on-glass, readable at dawn.

import { RINGS } from './missions.js';
import { RUNWAY, TOWN, riverX } from './terrain.js';

const AMBER = '#ffb84d';
const CREAM = '#fff3da';
const GLASS = 'rgba(16,24,32,0.88)';
const LINE = 'rgba(255,184,77,0.55)';

function panel(ctx, x, y, w, h, r = 10) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = GLASS;
  ctx.fill();
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}
function text(ctx, str, x, y, size, colour = CREAM, align = 'center', weight = 700) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function tape(ctx, x, y, h, value, step, label, unit, dangerLow) {
  panel(ctx, x, y, 74, h);
  const cy = y + h / 2;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, 74, h, 10);
  ctx.clip();
  const pxPer = h / (step * 6);
  const first = Math.floor((value - step * 3.4) / step) * step;
  for (let v = first; v < value + step * 3.6; v += step) {
    if (v < 0) continue;
    const ty = cy - (v - value) * pxPer;
    ctx.strokeStyle = 'rgba(255,243,218,0.75)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x + 8, ty); ctx.lineTo(x + 22, ty);
    ctx.stroke();
    text(ctx, String(v), x + 46, ty, 14, 'rgba(255,243,218,0.9)');
  }
  if (dangerLow !== null) {
    const dy = cy - (dangerLow - value) * pxPer;
    ctx.fillStyle = 'rgba(220,60,50,0.5)';
    ctx.fillRect(x, Math.max(y, dy), 6, y + h - Math.max(y, dy));
  }
  ctx.restore();
  // Current value box with pointer.
  ctx.beginPath();
  ctx.moveTo(x + 74, cy); ctx.lineTo(x + 62, cy - 15); ctx.lineTo(x + 6, cy - 15);
  ctx.lineTo(x + 6, cy + 15); ctx.lineTo(x + 62, cy + 15);
  ctx.closePath();
  ctx.fillStyle = '#13202b';
  ctx.fill();
  ctx.strokeStyle = AMBER;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  text(ctx, String(Math.round(value)), x + 36, cy + 1, 21, AMBER);
  ctx.beginPath(); ctx.roundRect(x + 2, y - 24, 70, 20, 7); ctx.fillStyle = GLASS; ctx.fill();
  text(ctx, label, x + 37, y - 13, 11.5, CREAM);
  text(ctx, unit, x + 37, y + h + 13, 11, 'rgba(255,243,218,0.75)');
}

function compass(ctx, w, headingDeg) {
  const cw = Math.min(460, w * 0.42), x = w / 2 - cw / 2, y = 16;
  panel(ctx, x, y, cw, 40);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, cw, 40, 10);
  ctx.clip();
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let d = -70; d <= 70; d += 5) {
    let deg = Math.round((headingDeg + d) / 5) * 5;
    const off = deg - headingDeg;
    const tx = w / 2 + off * (cw / 130);
    deg = ((deg % 360) + 360) % 360;
    ctx.strokeStyle = 'rgba(255,243,218,0.8)';
    ctx.lineWidth = deg % 45 === 0 ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(tx, y + 34); ctx.lineTo(tx, y + (deg % 45 === 0 ? 23 : 28));
    ctx.stroke();
    if (names[deg]) text(ctx, names[deg], tx, y + 12, 15, deg === 0 ? AMBER : CREAM);
    else if (deg % 30 === 0) text(ctx, String(deg / 10), tx, y + 12, 12, 'rgba(255,243,218,0.8)');
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(w / 2 - 8, y + 40); ctx.lineTo(w / 2 + 8, y + 40); ctx.lineTo(w / 2, y + 50);
  ctx.closePath();
  ctx.fillStyle = AMBER;
  ctx.fill();
  text(ctx, String(Math.round(headingDeg)).padStart(3, '0') + '°', w / 2, y + 66, 15, AMBER);
}

function minimap(ctx, x, y, size, game) {
  panel(ctx, x, y, size, size, 12);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, size, size, 12);
  ctx.clip();
  const mx = (wx) => x + ((wx + 1100) / 2600) * size;
  const mz = (wz) => y + size - ((wz + 1800) / 3600) * size;
  ctx.fillStyle = '#1d4e5e'; // sea
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = '#3f6b46'; // land east of the coast
  ctx.beginPath();
  ctx.moveTo(mx(-180), y);
  for (let z = 1800; z >= -1800; z -= 200) ctx.lineTo(mx(-230 + 90 * Math.sin(z / 520)), mz(z));
  ctx.lineTo(x + size, y + size); ctx.lineTo(x + size, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#5d7d4a'; // eastern high ground
  ctx.fillRect(mx(700), y, x + size - mx(700), size);
  ctx.strokeStyle = '#7fc4c9'; // river
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let z = 1700; z >= -1700; z -= 100) {
    const px = mx(riverX(z)), py = mz(z);
    if (z === 1700) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
  // Town, strip, rings, plane.
  ctx.fillStyle = '#e8d9ae';
  ctx.beginPath(); ctx.arc(mx(TOWN.x), mz(TOWN.z), 7, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#fff3da';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(mx(RUNWAY.x), mz(RUNWAY.z - RUNWAY.len / 2));
  ctx.lineTo(mx(RUNWAY.x), mz(RUNWAY.z + RUNWAY.len / 2));
  ctx.stroke();
  RINGS.forEach((ring, i) => {
    const done = i < game.ringIndex, next = i === game.ringIndex;
    ctx.strokeStyle = done ? 'rgba(120,220,150,0.85)' : next ? AMBER : 'rgba(255,243,218,0.55)';
    ctx.lineWidth = next ? 3 : 2;
    ctx.beginPath(); ctx.arc(mx(ring.x), mz(ring.z), next ? 8 : 6, 0, Math.PI * 2); ctx.stroke();
    if (next) text(ctx, String(i + 1), mx(ring.x), mz(ring.z) + 1, 11, AMBER);
  });
  const px = mx(game.plane.x), py = mz(game.plane.z);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(game.plane.heading);
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(6, 8); ctx.lineTo(0, 4); ctx.lineTo(-6, 8);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#c93b2e';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  text(ctx, 'LANTERN COAST', x + size / 2, y + 14, 11, 'rgba(255,243,218,0.9)');
  text(ctx, 'N↑', x + size - 40, y + 14, 12, AMBER);
}

function bar(ctx, x, y, w, label, frac, colour) {
  text(ctx, label, x, y + 7, 12, CREAM, 'left');
  ctx.beginPath();
  ctx.roundRect(x + 58, y, w, 14, 7);
  ctx.fillStyle = 'rgba(10,16,22,0.65)';
  ctx.fill();
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  if (frac > 0.01) {
    ctx.beginPath();
    ctx.roundRect(x + 60, y + 2, Math.max(8, (w - 4) * Math.min(1, frac)), 10, 5);
    ctx.fillStyle = colour;
    ctx.fill();
  }
  text(ctx, Math.round(frac * 100) + '%', x + 66 + w, y + 7, 12, CREAM, 'left');
}

export function drawHUD(ctx, w, h, game) {
  const p = game.plane;
  const cockpit = game.camera === 'cockpit';
  compass(ctx, w, game.headingDeg);
  if (!cockpit) {
    tape(ctx, 22, h * 0.30, h * 0.40, game.knots, 10, 'AIRSPEED', 'KNOTS', 46);
    tape(ctx, w - 96, h * 0.30, h * 0.40, game.altFt, 100, 'ALTITUDE', 'FEET', null);
  }

  // Score, daylight clock, mission banner.
  panel(ctx, 22, 16, 168, 62);
  text(ctx, 'SCORE', 38, 34, 12, 'rgba(255,243,218,0.8)', 'left');
  text(ctx, String(game.score).padStart(5, '0'), 38, 58, 26, AMBER, 'left');
  const mins = Math.max(0, Math.floor(game.timeLeft / 60));
  const secs = Math.max(0, Math.floor(game.timeLeft % 60));
  panel(ctx, w - 190, 16, 168, 62);
  text(ctx, 'DAYLIGHT LEFT', w - 174, 34, 12, 'rgba(255,243,218,0.8)', 'left');
  text(ctx, `${mins}:${String(secs).padStart(2, '0')}`, w - 174, 58, 26,
    game.timeLeft < 45 ? '#ff6a5e' : AMBER, 'left');

  const bannerW = Math.min(560, w * 0.52);
  panel(ctx, w / 2 - bannerW / 2, 92, bannerW, 52);
  text(ctx, game.missionTitle, w / 2, 109, 17, AMBER);
  text(ctx, game.missionHint, w / 2, 130, 13.5, CREAM, 'center', 500);

  // Centre reticle and flight-path marker.
  const cx = w / 2, cy = h * 0.46;
  ctx.strokeStyle = 'rgba(255,184,77,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, 17, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy); ctx.lineTo(cx - 21, cy);
  ctx.moveTo(cx + 21, cy); ctx.lineTo(cx + 34, cy);
  ctx.moveTo(cx, cy - 30); ctx.lineTo(cx, cy - 21);
  ctx.stroke();
  text(ctx, '◦', cx, cy + 1, 14, AMBER);

  if (!cockpit) minimap(ctx, 22, h - 196, 174, game);

  // Throttle / fuel / hull, bottom right.
  if (!cockpit) {
    const bx = w - 272, by = h - 108;
    panel(ctx, bx - 14, by - 14, 264, 100);
    bar(ctx, bx, by, 128, 'THROTTLE', game.throttle, '#ffb84d');
    bar(ctx, bx, by + 28, 128, 'FUEL', game.fuel / 100, game.fuel < 22 ? '#ff6a5e' : '#7fc4c9');
    bar(ctx, bx, by + 56, 128, 'HULL', game.hull / 100, game.hull < 35 ? '#ff6a5e' : '#8fd07a');
  }

  // Warnings stack above the panel.
  const warnings = [];
  if (game.stalled) warnings.push('STALL — NOSE DOWN, ADD POWER');
  if (game.terrainWarn) warnings.push('TERRAIN — PULL UP');
  if (game.fuel < 22) warnings.push('LOW FUEL — LAND AT THE STRIP TO REFUEL');
  if (game.hull < 35) warnings.push('HULL CRITICAL — LAND GENTLY');
  warnings.slice(0, 2).forEach((msg, i) => {
    const ww = 430;
    ctx.beginPath();
    ctx.roundRect(w / 2 - ww / 2, h - 196 + i * 40, ww, 32, 8);
    ctx.fillStyle = (Math.floor(game.t * 2.4) % 2 === 0) ? 'rgba(160,32,26,0.82)' : 'rgba(120,24,20,0.82)';
    ctx.fill();
    text(ctx, '⚠ ' + msg, w / 2, h - 179 + i * 40, 15.5, '#ffffff');
  });

  // Transient message (ring cleared, refuelled, …).
  if (game.message && game.t < game.messageUntil) {
    const a = Math.min(1, (game.messageUntil - game.t) / 0.6);
    ctx.globalAlpha = a;
    text(ctx, game.message, w / 2, h * 0.30, 34, AMBER);
    ctx.globalAlpha = 1;
  }
  if (game.paused) {
    panel(ctx, w / 2 - 190, h / 2 - 64, 380, 128, 16);
    text(ctx, 'PAUSED', w / 2, h / 2 - 26, 34, AMBER);
    text(ctx, 'P to resume · R to restart the route', w / 2, h / 2 + 18, 16, CREAM, 'center', 500);
  }
  void p;
}

export function drawTitle(ctx, w, h, game) {
  ctx.fillStyle = 'rgba(10,18,28,0.34)';
  ctx.fillRect(0, 0, w, h);
  const pw = Math.min(760, w * 0.86), ph = 470;
  const x = w / 2 - pw / 2, y = h / 2 - ph / 2;
  panel(ctx, x, y, pw, ph, 20);
  text(ctx, 'LANTERN COAST', w / 2, y + 66, 58, AMBER);
  text(ctx, 'C O U R I E R', w / 2, y + 112, 26, CREAM);
  text(ctx, 'Dawn over Brinewick. Eight lantern rings to light before dark,', w / 2, y + 158, 18, CREAM, 'center', 500);
  text(ctx, 'then bring LC-7 home to the strip — gently.', w / 2, y + 186, 18, CREAM, 'center', 500);
  const lines = [
    ['↑ ↓ / W S', 'push and pull the stick'],
    ['← → / A D', 'bank into turns'],
    ['SHIFT / Z · X · wheel', 'throttle up and down'],
    ['Drag mouse', 'steer like a stick'],
    ['SPACE', 'boost (thirsty!)'],
    ['C camera · P pause · M mute · R restart', ''],
  ];
  lines.forEach(([key, what], i) => {
    text(ctx, key, w / 2 - 30, y + 232 + i * 30, 16.5, AMBER, 'right');
    text(ctx, what, w / 2 - 12, y + 232 + i * 30, 16.5, CREAM, 'left', 500);
  });
  const pulse = 0.72 + 0.28 * Math.sin(game.t * 3.2);
  ctx.globalAlpha = pulse;
  text(ctx, 'Press ENTER or click to take off', w / 2, y + ph - 34, 21, '#8fd07a');
  ctx.globalAlpha = 1;
}

export function drawDebrief(ctx, w, h, game) {
  ctx.fillStyle = 'rgba(10,18,28,0.42)';
  ctx.fillRect(0, 0, w, h);
  const pw = Math.min(680, w * 0.84), ph = 420;
  const x = w / 2 - pw / 2, y = h / 2 - ph / 2;
  panel(ctx, x, y, pw, ph, 20);
  text(ctx, game.won ? 'ROUTE COMPLETE' : 'FLIGHT OVER', w / 2, y + 58, 42, game.won ? '#8fd07a' : '#ff8a7a');
  text(ctx, game.endReason, w / 2, y + 100, 18, CREAM, 'center', 500);
  const rows = [
    ['Lantern rings', `${game.ringIndex} / ${RINGS.length}`],
    ['Score', String(game.score)],
    ['Fuel remaining', Math.round(game.fuel) + '%'],
    ['Hull', Math.round(game.hull) + '%'],
    ['Grade', game.grade],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, w / 2 - 24, y + 156 + i * 38, 18, 'rgba(255,243,218,0.85)', 'right', 500);
    text(ctx, v, w / 2 + 2, y + 156 + i * 38, 19, AMBER, 'left');
  });
  const pulse = 0.72 + 0.28 * Math.sin(game.t * 3.2);
  ctx.globalAlpha = pulse;
  text(ctx, 'Press ENTER to fly the route again', w / 2, y + ph - 36, 20, '#8fd07a');
  ctx.globalAlpha = 1;
}
