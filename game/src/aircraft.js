// aircraft.js — the courier plane, drawn as layered vector shapes: cream
// fabric, vermilion trim, teal cheatline. Chase view from behind and above;
// cockpit view over a lit instrument panel. No image assets.

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}
function ellipse(ctx, x, y, rx, ry, fill) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

// state: {roll, pitch, propAngle, gear (0..1), throttle, blink, damage}
export function drawPlane(ctx, cx, cy, s, st) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(st.roll * 0.92);
  ctx.scale(s, s * (1 - Math.abs(st.pitch) * 0.12));
  const lift = -st.pitch * 26;
  ctx.translate(0, lift);

  // Propeller blur disc at the far nose, blades frozen mid-spin.
  ellipse(ctx, 0, -64, 66, 70, 'rgba(240,244,248,0.16)');
  ctx.strokeStyle = 'rgba(250,252,255,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, -64, 66, 70, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.save();
  ctx.translate(0, -64);
  ctx.rotate(st.propAngle);
  for (let i = 0; i < 3; i++) {
    ctx.rotate((Math.PI * 2) / 3);
    poly(ctx, [[-5, 0], [5, 0], [3, -64], [-3, -64]], 'rgba(38,34,40,0.72)');
    poly(ctx, [[-3, -64], [3, -64], [3, -52], [-3, -52]], '#e8b13c');
  }
  ctx.restore();

  // Main wing: broad, slight sweep, vermilion tips, roundels, ailerons.
  for (const side of [-1, 1]) {
    poly(ctx, [[side * 18, -34], [side * 218, -6], [side * 226, 12], [side * 30, 20]], '#f2e7d3');
    poly(ctx, [[side * 18, -34], [side * 218, -6], [side * 222, 4], [side * 24, -8]], '#fbf4e2');
    poly(ctx, [[side * 186, -11], [side * 218, -6], [side * 226, 12], [side * 192, 14]], '#c93b2e');
    poly(ctx, [[side * 60, 12], [side * 178, 12], [side * 180, 20], [side * 62, 20]], '#e3d3b4');
    ctx.strokeStyle = 'rgba(90,70,50,0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(side * 60, 12); ctx.lineTo(side * 178, 12);
    ctx.moveTo(side * 110, -20); ctx.lineTo(side * 112, 16);
    ctx.moveTo(side * 152, -15); ctx.lineTo(side * 154, 15);
    ctx.stroke();
    // Roundel: teal ring, cream, vermilion heart.
    ellipse(ctx, side * 138, 0, 21, 13, '#1d6f6a');
    ellipse(ctx, side * 138, 0, 14, 8.5, '#fbf4e2');
    ellipse(ctx, side * 138, 0, 7, 4.5, '#c93b2e');
    // Navigation light at the tip.
    const lit = st.blink > 0.45;
    ellipse(ctx, side * 222, 3, lit ? 6 : 3.5, lit ? 6 : 3.5, side < 0 ? '#ff4444' : '#3dff7a');
    if (lit) ellipse(ctx, side * 222, 3, 13, 13, side < 0 ? 'rgba(255,60,60,0.20)' : 'rgba(60,255,120,0.20)');
  }
  ctx.fillStyle = '#274b5c';
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LC-7', -86, 8);

  // Fuselage: tapered body running away to the nose, teal cheatline.
  poly(ctx, [[-17, 66], [-24, 6], [-15, -52], [-6, -76], [6, -76], [15, -52], [24, 6], [17, 66]], '#f2e7d3');
  poly(ctx, [[-24, 6], [-15, -52], [-6, -76], [0, -76], [0, 66], [-17, 66]], '#fbf4e2');
  poly(ctx, [[-23, 2], [-16, -40], [-13, -40], [-19, 4], [-16, 60], [-12, 60]], '#1d6f6a');
  poly(ctx, [[23, 2], [16, -40], [13, -40], [19, 4], [16, 60], [12, 60]], '#175a56');
  // Engine cowling and exhaust stubs.
  ellipse(ctx, 0, -68, 13, 12, '#c93b2e');
  ellipse(ctx, 0, -68, 6, 6, '#5c2a24');
  poly(ctx, [[-20, -34], [-30, -22], [-25, -18], [-16, -28]], '#4a423c');
  poly(ctx, [[20, -34], [30, -22], [25, -18], [16, -28]], '#4a423c');

  // Canopy: glass bubble with a dawn highlight and the pilot's helmet.
  poly(ctx, [[-13, -6], [-11, -44], [0, -54], [11, -44], [13, -6], [0, 2]], '#274b5c');
  poly(ctx, [[-11, -10], [-9, -42], [-2, -50], [-2, -2]], '#7fc4c9');
  poly(ctx, [[-8, -44], [-3, -49], [-3, -30], [-7, -28]], 'rgba(255,244,214,0.85)');
  ellipse(ctx, 0, -24, 7.5, 8.5, '#8a5a3b');       // helmet
  poly(ctx, [[-7.5, -27], [7.5, -27], [7.5, -21], [-7.5, -21]], '#f2e7d3'); // scarf band

  // Tailplane and fin, nearest the camera.
  for (const side of [-1, 1]) {
    poly(ctx, [[side * 8, 52], [side * 96, 66], [side * 100, 80], [side * 12, 78]], '#f2e7d3');
    poly(ctx, [[side * 76, 62], [side * 96, 66], [side * 100, 80], [side * 78, 76]], '#c93b2e');
  }
  poly(ctx, [[-4, 78], [-4, 6], [0, -2], [5, 10], [6, 78]], '#c93b2e');
  poly(ctx, [[-4, 78], [-4, 6], [0, -2], [1, 78]], '#e05240');
  ctx.fillStyle = '#fbf4e2';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('7', 1, 52);
  ellipse(ctx, 0, 80, 4, 4, st.blink > 0.45 ? '#ffffff' : '#cfd6da');

  // Fixed gear with spats, dropped when slow or low.
  if (st.gear > 0.05) {
    const drop = st.gear;
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#3c3630';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(side * 34, 16);
      ctx.lineTo(side * 46, 16 + 34 * drop);
      ctx.stroke();
      ellipse(ctx, side * 48, 22 + 34 * drop, 13, 17 * drop + 3, '#c93b2e');
      ellipse(ctx, side * 48, 30 + 34 * drop, 8, 9, '#26221f');
      ellipse(ctx, side * 48, 30 + 34 * drop, 3.5, 4, '#d8d2c4');
    }
  }
  // Battle wear: scorch streaks grow with damage.
  if (st.damage > 0.25) {
    ctx.fillStyle = `rgba(40,34,30,${0.25 + st.damage * 0.4})`;
    poly(ctx, [[14, -30], [24, 4], [18, 40], [10, 6]], ctx.fillStyle);
    if (st.damage > 0.6) poly(ctx, [[-20, -6], [-12, 30], [-18, 58], [-24, 20]], ctx.fillStyle);
  }
  ctx.restore();
}

// Cockpit: nose and prop ahead, panel of lit gauges below, yoke in hand.
export function drawCockpit(ctx, w, h, st) {
  const cx = w / 2, horizon = h * 0.52;
  // Prop disc and nose.
  ellipse(ctx, cx, horizon - h * 0.04, w * 0.082, h * 0.165, 'rgba(240,244,248,0.12)');
  ctx.strokeStyle = 'rgba(250,252,255,0.30)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(cx, horizon - h * 0.04, w * 0.082, h * 0.165, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.save();
  ctx.translate(cx, horizon - h * 0.04);
  ctx.rotate(st.propAngle);
  for (let i = 0; i < 3; i++) {
    ctx.rotate((Math.PI * 2) / 3);
    poly(ctx, [[-5, 0], [5, 0], [3, -h * 0.155], [-3, -h * 0.155]], 'rgba(38,34,40,0.60)');
  }
  ctx.restore();
  poly(ctx, [[cx - w * 0.052, h * 0.78], [cx - w * 0.016, horizon + h * 0.005], [cx + w * 0.016, horizon + h * 0.005], [cx + w * 0.052, h * 0.78]], '#c93b2e');
  poly(ctx, [[cx - w * 0.052, h * 0.78], [cx - w * 0.016, horizon + h * 0.005], [cx, horizon + h * 0.005], [cx, h * 0.78]], '#e05240');
  ellipse(ctx, cx, horizon - h * 0.03, 11, 9, '#5c2a24');

  // Windshield frame and pillars.
  ctx.strokeStyle = '#2b2622';
  ctx.lineWidth = Math.max(10, w * 0.012);
  ctx.beginPath();
  ctx.moveTo(-10, h * 0.98); ctx.lineTo(w * 0.16, h * 0.30); ctx.lineTo(w * 0.30, -10);
  ctx.moveTo(w + 10, h * 0.98); ctx.lineTo(w * 0.84, h * 0.30); ctx.lineTo(w * 0.70, -10);
  ctx.moveTo(w * 0.30, -10); ctx.lineTo(w * 0.70, -10);
  ctx.stroke();
  // Glass sheen.
  poly(ctx, [[w * 0.18, h * 0.34], [w * 0.34, 0], [w * 0.44, 0], [w * 0.26, h * 0.40]], 'rgba(255,246,220,0.10)');

  // Instrument panel: dark coaming, cream-faced gauges, amber backlight.
  const panelY = h * 0.735;
  poly(ctx, [[-10, h + 10], [-10, panelY + 46], [w * 0.18, panelY], [w * 0.82, panelY], [w + 10, panelY + 46], [w + 10, h + 10]], '#241f1c');
  poly(ctx, [[-10, panelY + 46], [w * 0.18, panelY], [w * 0.82, panelY], [w + 10, panelY + 46], [w + 10, panelY + 58], [w * 0.82, panelY + 12], [w * 0.18, panelY + 12], [-10, panelY + 58]], '#3a312b');

  const gauges = [
    { label: 'KNOTS', value: st.knots / 180, text: String(Math.round(st.knots)) },
    { label: 'ALT FT', value: (st.altFt % 1000) / 1000, text: String(Math.round(st.altFt)) },
    { label: 'HEADING', value: st.headingDeg / 360, text: String(Math.round(st.headingDeg)).padStart(3, '0') + '°' },
    { label: 'FUEL', value: st.fuel / 100, text: Math.round(st.fuel) + '%' },
    { label: 'RPM', value: st.throttle, text: String(Math.round(600 + st.throttle * 1900)) },
    { label: 'HULL', value: st.hull / 100, text: Math.round(st.hull) + '%' },
  ];
  const gr = Math.min(w * 0.052, h * 0.088);
  gauges.forEach((g, i) => {
    const gx = w * (0.185 + i * 0.126), gy = panelY + h * 0.115;
    ellipse(ctx, gx, gy, gr + 5, gr + 5, '#141110');
    ellipse(ctx, gx, gy, gr, gr, '#f6ecd4');
    ellipse(ctx, gx, gy, gr, gr, 'rgba(255,176,66,0.14)');
    for (let tick = 0; tick <= 10; tick++) {
      const a = Math.PI * 0.75 + (tick / 10) * Math.PI * 1.5;
      ctx.strokeStyle = '#3a312b';
      ctx.lineWidth = tick % 5 === 0 ? 3 : 1.6;
      ctx.beginPath();
      ctx.moveTo(gx + Math.cos(a) * gr * 0.8, gy + Math.sin(a) * gr * 0.8);
      ctx.lineTo(gx + Math.cos(a) * gr * 0.93, gy + Math.sin(a) * gr * 0.93);
      ctx.stroke();
    }
    const na = Math.PI * 0.75 + Math.max(0, Math.min(1, g.value)) * Math.PI * 1.5;
    ctx.strokeStyle = '#c93b2e';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.lineTo(gx + Math.cos(na) * gr * 0.78, gy + Math.sin(na) * gr * 0.78);
    ctx.stroke();
    ellipse(ctx, gx, gy, 4.5, 4.5, '#2b2622');
    ctx.fillStyle = '#3a312b';
    ctx.font = `bold ${Math.round(gr * 0.34)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(g.text, gx, gy + gr * 0.52);
    ctx.font = `600 ${Math.round(gr * 0.26)}px system-ui, sans-serif`;
    ctx.fillText(g.label, gx, gy - gr * 0.42);
  });

  // Yoke, tilted with the roll, and a brass route placard.
  ctx.save();
  ctx.translate(cx, h * 1.07);
  ctx.rotate(st.roll * 0.55);
  ctx.strokeStyle = '#17130f';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(0, -h * 0.10);
  ctx.moveTo(-w * 0.075, -h * 0.145); ctx.quadraticCurveTo(0, -h * 0.085, w * 0.075, -h * 0.145);
  ctx.stroke();
  ellipse(ctx, 0, -h * 0.105, 17, 13, '#c93b2e');
  ctx.restore();
  ctx.fillStyle = '#c9a24d';
  ctx.fillRect(w * 0.435, panelY + h * 0.205, w * 0.13, h * 0.032);
  ctx.fillStyle = '#2b2118';
  ctx.font = `bold ${Math.round(h * 0.019)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('LANTERN COAST · LC-7', cx, panelY + h * 0.228);
}
