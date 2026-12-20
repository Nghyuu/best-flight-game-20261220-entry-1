// main.js — Lantern Coast Courier: game state, flight model, mission flow.
// Fly eight lantern rings over the valley and land back at the strip before
// dark. Fuel, hull and daylight all run down; landing at the strip refuels
// and patches the plane, but the clock keeps ticking.

import { heightAt, SEA_Y, RUNWAY, buildScenery } from './terrain.js';
import { RINGS, ROUTE_TIME, ringApproach, gradeFor } from './missions.js';
import { drawScene } from './render.js';
import { drawPlane, drawCockpit } from './aircraft.js';
import { drawHUD, drawTitle, drawDebrief } from './hud.js';
import { attachInput, readControls } from './input.js';
import { FlightAudio } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const scenery = buildScenery();
const audio = new FlightAudio();
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const game = {
  mode: 'title', // title | flying | landed | over
  camera: 'chase',
  keys: new Set(),
  mouseSteer: { x: 0, y: 0 },
  plane: { x: RUNWAY.x, y: RUNWAY.y + 3, z: RUNWAY.z - 190, heading: 0, pitch: 0, roll: 0, speed: 0 },
  throttle: 0, fuel: 100, hull: 100, score: 0,
  ringIndex: 0, timeLeft: ROUTE_TIME, t: 0, tod: 0.15,
  knots: 0, altFt: 0, headingDeg: 0,
  stalled: false, terrainWarn: false, paused: false,
  message: '', messageUntil: 0, particles: [],
  missionTitle: '', missionHint: '',
  won: false, endReason: '', grade: '',
  prevAlong: null, exhaustTimer: 0, demo: false, airborne: false,
  onKey(k) {
    if (k === 'enter') {
      if (game.mode === 'title' || game.mode === 'over') startRoute();
      else if (game.mode === 'landed') takeOffAgain();
    }
    if (k === 'r' && game.mode !== 'title') startRoute();
    if (k === 'c') game.camera = game.camera === 'chase' ? 'cockpit' : 'chase';
    if (k === 'p' && game.mode === 'flying') game.paused = !game.paused;
    if (k === 'm') say(audio.toggleMute() ? 'Sound off' : 'Sound on');
  },
  onPointerDown() {
    audio.start();
    if (game.mode === 'title' || game.mode === 'over') startRoute();
    else if (game.mode === 'landed') takeOffAgain();
  },
};

function say(msg, seconds = 2.6) {
  game.message = msg;
  game.messageUntil = game.t + seconds;
  statusEl.textContent = msg;
}

function updateMissionText() {
  if (game.ringIndex < RINGS.length) {
    const ring = RINGS[game.ringIndex];
    game.missionTitle = ring.name.toUpperCase();
    game.missionHint = ring.hint;
  } else {
    game.missionTitle = 'ALL LANTERNS LIT — LAND AT THE STRIP';
    game.missionHint = 'Line up on the runway lights, slow and gentle. Follow the arrow home.';
  }
}

function startRoute() {
  audio.start();
  game.mode = 'flying';
  game.plane = { x: RUNWAY.x, y: RUNWAY.y + 3, z: RUNWAY.z - 190, heading: 0, pitch: 0, roll: 0, speed: 12 };
  game.throttle = 0.85;
  game.fuel = 100; game.hull = 100; game.score = 0;
  game.ringIndex = 0; game.timeLeft = ROUTE_TIME; game.tod = 0.15;
  game.paused = false; game.particles = []; game.prevAlong = null; game.airborne = false;
  updateMissionText();
  say('Full throttle — rotate at 55 knots!', 3.4);
}

function takeOffAgain() {
  game.mode = 'flying';
  game.plane.speed = 12;
  game.throttle = 0.9;
  say('Refuelled and patched. Away again!', 3);
}

function endFlight(won, reason) {
  game.mode = 'over';
  game.won = won;
  game.endReason = reason;
  if (won) game.score += Math.round(game.timeLeft) * 4 + Math.round(game.fuel) * 3;
  game.grade = gradeFor(game.score, game.ringIndex, won);
  statusEl.textContent = reason;
}

function burst(x, y, z, colour, count, speed, size, alpha) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, e = (Math.random() - 0.5) * 1.6;
    game.particles.push({
      x, y, z,
      vx: Math.cos(a) * Math.cos(e) * speed, vy: Math.sin(e) * speed + 3, vz: Math.sin(a) * Math.cos(e) * speed,
      life: 0.9 + Math.random() * 0.9, maxLife: 1.8, size: size * (0.6 + Math.random() * 0.8),
      colour, alpha,
    });
  }
}

function step(dt) {
  const p = game.plane;
  const ctl = readControls(game, dt);
  game.timeLeft -= dt;
  game.tod = 0.15 + (1 - game.timeLeft / ROUTE_TIME) * 2.55; // dawn slides to dusk
  if (game.timeLeft <= 0) {
    endFlight(false, 'Darkness caught LC-7 over the valley.');
    return;
  }

  // Stick: roll banks into a turn, pitch trades speed for height.
  const targetRoll = ctl.roll * 0.95;
  p.roll += (targetRoll - p.roll) * Math.min(1, dt * 3.4);
  const authority = clamp(p.speed / 34, 0.25, 1.15);
  p.heading += Math.sin(p.roll) * 0.62 * authority * dt;
  const targetPitch = ctl.pitch * 0.42;
  p.pitch += (targetPitch - p.pitch) * Math.min(1, dt * 2.6);

  // Engine, drag, gravity along the flight path, boost at a fuel cost.
  const boost = ctl.boost && game.fuel > 0 ? 1 : 0;
  const thrust = game.fuel > 0 ? game.throttle * 26 + boost * 17 : 0;
  const drag = 0.0042 * p.speed * p.speed + Math.abs(p.roll) * 2.2;
  p.speed += (thrust - drag - Math.sin(p.pitch) * 21) * dt;
  p.speed = clamp(p.speed, 0, 96);
  game.fuel = Math.max(0, game.fuel - dt * (0.08 + game.throttle * 0.28 + boost * 0.85));

  game.stalled = p.speed < 25 && p.y > heightAt(p.x, p.z) + 6;
  if (game.stalled) p.pitch -= dt * 0.55; // nose drops, as it should

  // Crosswind gusts off the sea, stronger over the water.
  const gust = Math.sin(game.t * 0.45) * 2.4 + Math.sin(game.t * 1.7) * 1.1;
  const vx = Math.sin(p.heading) * Math.cos(p.pitch) * p.speed + gust;
  const vz = Math.cos(p.heading) * Math.cos(p.pitch) * p.speed;
  let vy = Math.sin(p.pitch) * p.speed - (game.stalled ? 7 : 0) - clamp(25 - p.speed, 0, 9) * 0.55;
  // On the strip at low speed the gear carries the plane: no sink, and the
  // nose only lifts once there is flying speed to rotate with.
  const stripGround = Math.abs(p.x - RUNWAY.x) < RUNWAY.wid / 2 + 6 &&
    Math.abs(p.z - RUNWAY.z) < RUNWAY.len / 2 + 30 && p.y <= RUNWAY.y + 3.2;
  if (stripGround && p.speed < 28) { vy = Math.max(vy, 0); p.pitch = Math.min(p.pitch, 0.03); }
  if (p.y > Math.max(heightAt(p.x, p.z), SEA_Y) + 14) game.airborne = true;
  p.x += vx * dt; p.z += vz * dt; p.y += vy * dt;
  p.x = clamp(p.x, -1900, 2400); p.z = clamp(p.z, -2400, 2400);
  p.y = Math.min(p.y, 520);

  // Exhaust puffs trail behind at high power.
  game.exhaustTimer -= dt;
  if (game.throttle > 0.55 && game.exhaustTimer <= 0) {
    game.exhaustTimer = 0.05;
    game.particles.push({
      x: p.x - Math.sin(p.heading) * 7, y: p.y - 0.6, z: p.z - Math.cos(p.heading) * 7,
      vx: -Math.sin(p.heading) * 6, vy: 1.2, vz: -Math.cos(p.heading) * 6,
      life: 0.8, maxLife: 0.8, size: 1.5, colour: [238, 232, 222], alpha: 0.30,
    });
  }

  // Ring pass: crossing the hoop plane inside the rim.
  if (game.ringIndex < RINGS.length) {
    const ring = RINGS[game.ringIndex];
    const prev = game.ringIndex === 0 ? { x: RUNWAY.x, z: RUNWAY.z } : RINGS[game.ringIndex - 1];
    const { along, radial } = ringApproach(p, ring, prev);
    if (game.prevAlong !== null && Math.sign(along) !== Math.sign(game.prevAlong) && Math.abs(along) < 26) {
      if (radial < ring.r) {
        const centreBonus = Math.round((1 - radial / ring.r) * 300);
        game.score += 500 + centreBonus;
        game.ringIndex++;
        game.prevAlong = null;
        burst(ring.x, ring.y, ring.z, [255, 196, 92], 42, 15, 1.7, 0.9);
        audio.chime(centreBonus > 180);
        say(centreBonus > 180 ? `Dead centre! +${500 + centreBonus}` : `Lantern lit! +${500 + centreBonus}`);
        updateMissionText();
      } else if (radial < ring.r + 9) {
        game.hull = Math.max(0, game.hull - 14);
        audio.thud();
        say('Clipped the lantern frame! Hull -14%', 2.2);
      }
    } else {
      game.prevAlong = along;
    }
    if (Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z) > 900) game.prevAlong = along;
  }

  // Ground contact: landing, refuelling, or the other thing.
  const ground = Math.max(heightAt(p.x, p.z), SEA_Y);
  game.terrainWarn = p.y - ground < 34 && vy < -4 && p.speed > 30;
  const onStrip = Math.abs(p.x - RUNWAY.x) < RUNWAY.wid / 2 + 4 &&
    Math.abs(p.z - RUNWAY.z) < RUNWAY.len / 2;
  if (p.y <= ground + 2.4) {
    const aligned = Math.abs(Math.sin(p.heading)) < 0.34;
    if (onStrip && aligned && p.speed < 46 && vy > -9) {
      p.y = RUNWAY.y + 2.4;
      p.pitch = 0; p.roll = 0;
      if (game.ringIndex >= RINGS.length) {
        game.score += 800;
        endFlight(true, 'Touchdown at Brinewick strip, every lantern lit. The valley glows.');
        audio.chime(true);
      } else if (p.speed < 14 && game.airborne) {
        game.mode = 'landed';
        game.airborne = false;
        game.fuel = 100;
        game.hull = Math.min(100, game.hull + 45);
        say('Down safe. Press ENTER to refuel, patch up and go again.', 5);
      } else if (game.airborne) {
        p.speed = Math.max(0, p.speed - dt * 13);
        game.throttle = Math.max(0, game.throttle - dt * 1.6);
      }
    } else if (p.y <= SEA_Y + 2.4 && heightAt(p.x, p.z) < SEA_Y) {
      burst(p.x, SEA_Y + 2, p.z, [190, 230, 238], 60, 13, 2.2, 0.85);
      audio.thud();
      endFlight(false, 'LC-7 ditched in the bay. The boat crew rowed out, unimpressed.');
    } else if (vy < -11 || p.speed > 52 || Math.abs(p.roll) > 0.75) {
      burst(p.x, ground + 3, p.z, [90, 78, 70], 55, 12, 2.6, 0.8);
      audio.thud();
      endFlight(false, 'A hard arrival in the farmland. LC-7 will fly again — after repairs.');
    } else {
      // A rough field landing: damage, then a bumpy stop and a tow home.
      game.hull = Math.max(0, game.hull - 30);
      p.y = ground + 2.4; p.pitch = 0; p.roll = 0;
      p.speed = Math.max(0, p.speed - dt * 16);
      if (game.hull <= 0) endFlight(false, 'The airframe gave up in a sheep field.');
      else if (p.speed < 3) {
        p.x = RUNWAY.x; p.z = RUNWAY.z - 190; p.y = RUNWAY.y + 2.4; p.heading = 0;
        game.mode = 'landed';
        say('Towed back to the strip, dented but whole. ENTER to go again.', 5);
      }
    }
  }
  if (game.hull <= 0 && game.mode === 'flying') {
    endFlight(false, 'LC-7 came apart over the valley. The lanterns wait for another dawn.');
  }
}

function deriveInstruments() {
  const p = game.plane;
  game.knots = p.speed * 1.94;
  game.altFt = Math.max(0, (p.y - SEA_Y) * 9.5);
  game.headingDeg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
}

// ---- Screenshot demo scenes (#shot1..#shot4): real renders, frozen state --
function setupShot(n) {
  game.demo = true;
  game.mode = 'flying';
  const scenes = {
    1: { // Cover: dawn chase, first ring and the strip country ahead.
      plane: { x: 214, y: 84, z: -468, heading: 0.07, pitch: 0.09, roll: -0.20, speed: 47 },
      ringIndex: 0, tod: 0.12, t: 42, score: 0, fuel: 96, hull: 100, throttle: 0.82, timeLeft: 284,
    },
    2: { // Low over Brinewick and the river, morning light.
      plane: { x: 128, y: 56, z: -52, heading: -0.33, pitch: 0.02, roll: -0.30, speed: 52 },
      ringIndex: 1, tod: 0.95, t: 96, score: 740, fuel: 81, hull: 100, throttle: 0.74, timeLeft: 238,
    },
    3: { // Sunset approach to a ring among the turbines.
      plane: { x: 548, y: 202, z: 1032, heading: 2.36, pitch: -0.03, roll: -0.32, speed: 55 },
      ringIndex: 4, tod: 2.05, t: 168, score: 2960, fuel: 57, hull: 86, throttle: 0.68, timeLeft: 151,
    },
    4: { // Dusk cockpit, lined up on the lit strip for landing.
      plane: { x: RUNWAY.x, y: 54, z: RUNWAY.z - 492, heading: 0, pitch: -0.07, roll: 0.04, speed: 31 },
      ringIndex: 8, tod: 2.78, t: 244, score: 4980, fuel: 34, hull: 86, throttle: 0.38, timeLeft: 63,
      camera: 'cockpit',
    },
  };
  const s = scenes[n] || scenes[1];
  Object.assign(game.plane, s.plane);
  game.ringIndex = s.ringIndex;
  game.tod = s.tod; game.t = s.t; game.score = s.score;
  game.fuel = s.fuel; game.hull = s.hull; game.throttle = s.throttle;
  game.timeLeft = s.timeLeft;
  if (s.camera) game.camera = s.camera;
  updateMissionText();
  // A few exhaust puffs and ring sparks so the frame feels alive.
  for (let i = 1; i <= 7; i++) {
    game.particles.push({
      x: game.plane.x - Math.sin(game.plane.heading) * i * 6,
      y: game.plane.y - 0.6 + i * 0.35,
      z: game.plane.z - Math.cos(game.plane.heading) * i * 6,
      vx: 0, vy: 0, vz: 0, life: 0.8 - i * 0.07, maxLife: 0.8,
      size: 1.4 + i * 0.5, colour: [240, 234, 224], alpha: 0.26,
    });
  }
  deriveInstruments();
}

const shotMatch = location.hash.match(/shot([1-4])/);
if (shotMatch) setupShot(Number(shotMatch[1]));
else {
  // Title backdrop: a gentle dawn circuit over the valley.
  game.plane = { x: 60, y: 120, z: -520, heading: 0.25, pitch: 0.04, roll: -0.18, speed: 44 };
  game.throttle = 0.7; game.tod = 0.2; game.timeLeft = ROUTE_TIME;
  updateMissionText();
  deriveInstruments();
}
attachInput(canvas, game);

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
}
addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const w = canvas.width, h = canvas.height;
  if (!game.demo) {
    game.t += dt;
    if (game.mode === 'title') {
      // Slow scenic circuit behind the title card.
      const p = game.plane;
      p.heading += dt * 0.055;
      p.x += Math.sin(p.heading) * p.speed * dt;
      p.z += Math.cos(p.heading) * p.speed * dt;
      p.y += Math.sin(game.t * 0.4) * dt * 3;
      p.roll = -0.22 + Math.sin(game.t * 0.5) * 0.08;
    } else if (game.mode === 'flying' && !game.paused) {
      step(dt);
    }
    for (const pt of game.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
      pt.vy -= dt * 2.2;
    }
    game.particles = game.particles.filter(pt => pt.life > 0);
    deriveInstruments();
    audio.update(game.throttle, game.plane.speed, game.mode === 'flying');
  }

  drawScene(ctx, w, h, game, scenery);
  const p = game.plane;
  const propAngle = game.t * (14 + game.throttle * 46);
  const blink = (game.t % 1.1) / 1.1;
  if (game.camera === 'chase') {
    const s = Math.min(w, h) / 720 * 1.04;
    drawPlane(ctx, w / 2, h * 0.65, s, {
      roll: p.roll, pitch: p.pitch, propAngle, blink,
      gear: clamp((38 - p.speed) / 16, 0, 1) * (p.y - heightAt(p.x, p.z) < 90 ? 1 : 0.25),
      throttle: game.throttle, damage: 1 - game.hull / 100,
    });
  } else {
    drawCockpit(ctx, w, h, {
      roll: p.roll, propAngle, knots: game.knots, altFt: game.altFt,
      headingDeg: game.headingDeg, fuel: game.fuel, hull: game.hull, throttle: game.throttle,
    });
  }
  if (game.mode !== 'title') drawHUD(ctx, w, h, game);
  if (game.mode === 'title') drawTitle(ctx, w, h, game);
  if (game.mode === 'over') drawDebrief(ctx, w, h, game);
  if (game.mode === 'landed') {
    ctx.fillStyle = 'rgba(16,24,32,0.55)';
    const bw = Math.min(640, w * 0.8);
    ctx.beginPath(); ctx.roundRect(w / 2 - bw / 2, h * 0.70, bw, 58, 12); ctx.fill();
    ctx.fillStyle = '#8fd07a';
    ctx.font = '700 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ON THE STRIP — ENTER to refuel and take off again', w / 2, h * 0.70 + 36);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
