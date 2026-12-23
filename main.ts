// Lantern Drift — entrypoint for the make.fun kart racer bounty.
//
// The race itself lives in game/: static files, no network, no build step,
// open game/index.html in a desktop browser and drive. This program is the
// marshal with the flag: it copies the game and its screenshots into the
// output folder, then writes dossier.json with the vendored make.fun
// library so the judge reads exactly what the gate rebuilds.

import { cpSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

mkdirSync(out, { recursive: true });
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });

const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});
writeFileSync(join(out, "dossier.json"), dossier);
console.log(`Lantern Drift: grid, screenshots and dossier (${dossier.length} bytes) handed in.`);
