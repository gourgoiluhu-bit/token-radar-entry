// Token launch radar entry: scores pre-token protocols and writes the ranked board.
// Node 22+ standard library only.
//
// Reads a sealed snapshot (default /input/snapshot.json, or --input <file|dir>),
// scores the pre-token protocols with the radar model in lib/model.ts, refuses any
// board the gate would reject, then writes into one output directory:
//
//   board.json     the ranked board
//   data.js        the dashboard dataset as a single script
//   dashboard/     the static dashboard, copied from ./dashboard
//   screenshots/   the required board/detail/filtered images, copied from ./screenshots
//   dossier.json   the make.fun dossier, built by vendor/makefun-board.ts
//
// The output directory is --output, else $MAKEFUN_OUTPUT_DIR, else /output.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** Scorer caps for text and screenshots (gate specification). */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
const MIN_SCREENSHOTS = 3;

/** The command line this entry accepts. */
interface Options {
  input: string;
  output: string;
}

/** Parse `--name <value>` and `--name=<value>` flags over their defaults. */
function parseArgs(argv: string[], defaults: Options): Options {
  const options: Options = { ...defaults };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i]!;
    const eq = flag.indexOf('=');
    const name = eq === -1 ? flag : flag.slice(0, eq);
    if (name !== '--input' && name !== '--output') continue;
    let value: string | undefined;
    if (eq === -1) {
      value = argv[i + 1];
      if (value === undefined) return fail(`token radar: ${name} needs a value\n`);
      i += 1;
    } else {
      value = flag.slice(eq + 1);
    }
    if (value === '') return fail(`token radar: ${name} needs a non-empty value\n`);
    options[name.slice(2) as keyof Options] = value;
  }
  return options;
}

/** Print a message to stderr and stop. */
function fail(message: string): never {
  process.stderr.write(message);
  process.exit(1);
}

/** The snapshot file: a .json path is used as given, anything else is a directory holding snapshot.json. */
function resolveInput(path: string): string {
  const file = path.endsWith('.json') ? path : join(path, 'snapshot.json');
  if (!existsSync(file)) {
    process.stderr.write(`token radar: no snapshot at ${file}: pass --input <snapshot.json|directory> or mount sealed /input\n`);
    process.exit(2);
  }
  return file;
}

/** Copy a directory's regular files into a destination, skipping dotfiles; the names copied. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

/** The board/detail/filtered screenshots, refused unless the gate's minimum and name scheme hold. */
function requireScreenshots(from: string, to: string): string[] {
  const shots = copyFiles(from, to);
  if (shots.length < MIN_SCREENSHOTS) {
    process.stderr.write(`token radar: screenshots/ holds ${shots.length} image(s): require 3 (board, detail, filtered)\n`);
    process.exit(1);
  }
  for (const name of shots) {
    if (!IMAGE_NAME.test(name)) {
      process.stderr.write(`token radar: screenshots/${name} filename violates schema\n`);
      process.exit(1);
    }
  }
  return shots;
}

const options = parseArgs(process.argv.slice(2), {
  input: '/input',
  output: process.env.MAKEFUN_OUTPUT_DIR ?? '/output',
});
const inputFile = resolveInput(options.input);
const outDir = options.output;

// Score the snapshot, then refuse any board the gate would reject.
const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
if (snapshot.protocols.length === 0) fail('token radar: snapshot has no protocols\n');
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) fail(`token radar: invalid board for gate: ${issue}\n`);

// Write the board and its dataset into a fresh output directory.
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(outDir, 'data.js'), dataScript(radar));

// Copy the static dashboard and the screenshots the dossier builder will read back.
copyFiles(join(here, 'dashboard'), join(outDir, 'dashboard'));
const shots = requireScreenshots(join(here, 'screenshots'), join(outDir, 'screenshots'));

// Write dossier.json using vendored make.fun dossier builder.
writeFileSync(
  join(outDir, 'dossier.json'),
  buildDossier(outDir, {
    text_max_bytes: TEXT_MAX_BYTES,
    screenshots: SCREENSHOT_CAPS,
    dashboard: { max_files: 400, max_bytes: 4_194_304 },
  }),
);

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: wrote ${join(outDir, 'board.json')}, ${join(outDir, 'data.js')}, ${join(outDir, 'dashboard')} (3 files), ${join(outDir, 'screenshots')} (${shots.length} images) and ${join(outDir, 'dossier.json')}\n`,
);
