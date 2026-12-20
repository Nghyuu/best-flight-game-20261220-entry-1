// input.js — keyboard and mouse. Arrows / WASD fly, Shift and Ctrl work the
// throttle, dragging with the mouse steers like a stick, wheel trims power.

export function attachInput(canvas, game) {
  const keys = game.keys;
  addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    keys.add(k);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    game.onKey(k);
  });
  addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => keys.clear());

  let dragging = false, lastX = 0, lastY = 0;
  canvas.addEventListener('pointerdown', (e) => {
    dragging = true; lastX = e.clientX; lastY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    game.onPointerDown();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    game.mouseSteer.x += (e.clientX - lastX) / 160;
    game.mouseSteer.y += (e.clientY - lastY) / 160;
    lastX = e.clientX; lastY = e.clientY;
  });
  const end = () => { dragging = false; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    game.throttle = Math.max(0, Math.min(1, game.throttle - Math.sign(e.deltaY) * 0.06));
  }, { passive: false });
}

// Read the held keys into stick and throttle demands for this frame.
export function readControls(game, dt) {
  const k = game.keys;
  let pitch = 0, roll = 0;
  if (k.has('arrowup') || k.has('w')) pitch -= 1;    // push: nose down
  if (k.has('arrowdown') || k.has('s')) pitch += 1;  // pull: nose up
  if (k.has('arrowleft') || k.has('a')) roll -= 1;
  if (k.has('arrowright') || k.has('d')) roll += 1;
  pitch += game.mouseSteer.y;
  roll += game.mouseSteer.x;
  game.mouseSteer.x *= Math.pow(0.02, dt);
  game.mouseSteer.y *= Math.pow(0.02, dt);
  if (k.has('shift')) game.throttle = Math.min(1, game.throttle + dt * 0.55);
  if (k.has('control') || k.has('c')) { /* c is camera; handled on keydown */ }
  if (k.has('x')) game.throttle = Math.max(0, game.throttle - dt * 0.55);
  if (k.has('z')) game.throttle = Math.min(1, game.throttle + dt * 0.55);
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  return { pitch: clamp(pitch), roll: clamp(roll), boost: k.has(' ') };
}
