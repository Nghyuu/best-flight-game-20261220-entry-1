// missions.js — the courier route: eight lantern rings over the valley,
// then home to the strip before dark. Each ring asks for something different:
// a climb, a dive under the ridge, a low run down the river, a tight turn.

export const RINGS = [
  { x: 240, y: 96, z: 60, r: 30, name: 'Ring 1 · Climb out of Brinewick', hint: 'Climb through the first lantern' },
  { x: -60, y: 78, z: 520, r: 28, name: 'Ring 2 · Over the lighthouse', hint: 'Bank left toward the coast' },
  { x: -420, y: 64, z: 980, r: 27, name: 'Ring 3 · Out over the water', hint: 'Low over the bay — mind the stall' },
  { x: 180, y: 150, z: 1330, r: 30, name: 'Ring 4 · The northern ridge', hint: 'Climb hard, the ridge is close' },
  { x: 760, y: 205, z: 820, r: 29, name: 'Ring 5 · Among the turbines', hint: 'Thread the wind farm' },
  { x: 620, y: 118, z: 60, r: 26, name: 'Ring 6 · Down the valley wall', hint: 'Dive, but keep your speed in hand' },
  { x: 90, y: 58, z: -360, r: 25, name: 'Ring 7 · Low along the river', hint: 'Follow the river south, low and fast' },
  { x: 240, y: 92, z: -880, r: 28, name: 'Ring 8 · Turn for home', hint: 'Last lantern — then land on the strip' },
];

export const ROUTE_TIME = 300; // seconds of daylight left

// Signed distance of the plane from the ring plane, and radial offset from
// the ring centre. A pass is a sign change with the offset inside the hoop.
export function ringApproach(plane, ring, prev) {
  // Ring faces along the route: its normal points from the previous mark.
  const nx = ring.x - prev.x, nz = ring.z - prev.z;
  const nl = Math.hypot(nx, nz) || 1;
  const ux = nx / nl, uz = nz / nl;
  const dx = plane.x - ring.x, dy = plane.y - ring.y, dz = plane.z - ring.z;
  const along = dx * ux + dz * uz;
  const radial = Math.hypot(dx - along * ux, dy, dz - along * uz);
  return { along, radial };
}

export function ringNormal(index) {
  const ring = RINGS[index];
  const prev = index === 0 ? { x: 240, z: -420 } : RINGS[index - 1];
  const nx = ring.x - prev.x, nz = ring.z - prev.z;
  const nl = Math.hypot(nx, nz) || 1;
  return { x: nx / nl, z: nz / nl };
}

export function gradeFor(score, rings, landed) {
  if (landed && rings === RINGS.length && score >= 5200) return 'S — Lantern Keeper';
  if (landed && rings === RINGS.length) return 'A — Dawn Courier';
  if (rings >= 6) return 'B — Valley Regular';
  if (rings >= 3) return 'C — Fair-weather Flyer';
  return 'D — The valley keeps its lanterns';
}
