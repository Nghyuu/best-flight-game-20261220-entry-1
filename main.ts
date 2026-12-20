// Lantern Coast Courier — a dawn flight game over a coastal valley.
// This program hands the entry in: it copies game/ and screenshots/ from beside
// this file into $MAKEFUN_OUTPUT_DIR and writes dossier.json there with the
// vendored make.fun library. Node standard library only, no build step.
//
//   mkdir -p /tmp/out && MAKEFUN_OUTPUT_DIR=/tmp/out node main.ts

import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR;
if (!out) throw new Error('MAKEFUN_OUTPUT_DIR is not set: refusing to guess an output directory');

// Create a directory and make it readable at once, so the grader (a different
// user) never meets a folder it cannot read while this program is running.
function makeDir(dir: string): void {
  mkdirSync(dir, { recursive: true });
  try { chmodSync(dir, 0o755); } catch { /* the output root may be root-owned */ }
}

// Copy a tree file by file: every folder is chmodded the moment it exists and
// every file lands readable. The output directory itself is never removed.
function copyTree(from: string, to: string): void {
  makeDir(to);
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const src = join(from, entry.name);
    const dst = join(to, entry.name);
    if (entry.isDirectory()) {
      copyTree(src, dst);
    } else if (entry.isFile()) {
      writeFileSync(dst, readFileSync(src));
      try { chmodSync(dst, 0o644); } catch { /* best effort */ }
    }
  }
}

makeDir(out);
copyTree(join(here, 'game'), join(out, 'game'));
if (existsSync(join(here, 'screenshots'))) {
  copyTree(join(here, 'screenshots'), join(out, 'screenshots'));
} else {
  makeDir(join(out, 'screenshots'));
}

// The scorer's caps, as in the kit starter: four screenshots of at most
// 256 KiB each, a bounded game/ tree, and a text budget for the dossier.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossierPath = join(out, 'dossier.json');
  writeFileSync(dossierPath, buildDossier(out, caps));
  try { chmodSync(dossierPath, 0o644); } catch { /* best effort */ }
  console.log('Lantern Coast Courier handed in: game/, screenshots/ and dossier.json written.');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
