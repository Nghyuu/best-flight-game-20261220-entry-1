# Lantern Coast Courier

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/Nghyuu/best-flight-game-20261220-entry-1/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/Nghyuu/best-flight-game-20261220-entry-1/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

Dawn over Brinewick. You fly LC-7, the valley's little courier plane, on the
morning round: eight lantern rings to light — over the lighthouse, out across
the bay, up the northern ridge, through the wind farm, low down the river —
then home to the strip before dark.

Fuel, hull and daylight all run down. Boost is thirsty, the sea wind gusts,
and clipping a lantern frame costs hull. Land at the strip mid-route to
refuel and patch up, but the clock keeps ticking. Centre the hoop for bonus
points; the debrief grades your route from D to S.

## Controls

- **↑ ↓ / W S** — push and pull the stick (mind the stall)
- **← → / A D** — bank into turns
- **Shift / Z** throttle up, **X** throttle down, mouse wheel trims power
- **Drag the mouse** — steer like a stick
- **Space** — boost
- **C** camera (chase / cockpit), **P** pause, **M** mute, **R** restart

## Play

Static files, no build step, no network: serve `game/` with any static HTTP
server and open `index.html` in desktop Chrome. Everything — terrain, plane,
instruments, engine hum — is drawn and synthesised in code.

Handing in: `MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts` copies `game/` and
`screenshots/` to the output directory and writes `dossier.json`.

MIT licensed. Built for the make.fun flight-game bounty linked above.
