// Ember Ridge GP — the hand-in program (Node 22, standard library only).
//
// It copies this repository's game/ and screenshots/ into the grader's
// output directory and writes /output/dossier.json with the vendored
// make.fun dossier library. It runs twice in the grader and both runs
// must write identical bytes, so it does nothing time- or random-based.
//
// Local check:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this competition: 160 KiB of dossier text, at
// most 4 screenshots of 256 KiB, game/ under 993 entries / 48 MiB.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

function copyGameTree(): void {
  const gameSrc = join(repoRoot, 'game');
  if (!existsSync(gameSrc)) fail('game/ is missing from the repository');
  if (!existsSync(join(gameSrc, 'index.html'))) fail('game/index.html is missing from the repository');
  mkdirSync(outputDir, { recursive: true });
  cpSync(gameSrc, join(outputDir, 'game'), { recursive: true });
  const shotsSrc = join(repoRoot, 'screenshots');
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  if (existsSync(shotsSrc)) {
    cpSync(shotsSrc, join(outputDir, 'screenshots'), { recursive: true });
  }
}

function checkShots(): void {
  // Fail loudly (instead of a bare dossier refusal) when the screenshots
  // a judge will see are missing or over the size cap.
  const dir = join(outputDir, 'screenshots');
  const names = readdirSync(dir).filter((n) => !n.startsWith('.')).sort();
  if (names.length < 3 || names.length > 4) {
    fail(`screenshots/ holds ${names.length} images, need 3 or 4`);
  }
  for (const name of names) {
    const bytes = statSync(join(dir, name)).size;
    if (bytes > 262144) fail(`screenshots/${name} is ${bytes} bytes (max 262144)`);
  }
}

function writeDossier(): void {
  try {
    writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, CAPS));
  } catch (err) {
    if (err instanceof DossierError) fail(`no dossier.json written: ${err.message}`);
    throw err;
  }
}

copyGameTree();
checkShots();
writeDossier();
console.log('main.ts: wrote game/, screenshots/ and dossier.json');
