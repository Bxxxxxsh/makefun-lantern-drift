import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const rootDir = dirname(fileURLToPath(import.meta.url));
const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

mkdirSync(outputDir, { recursive: true });
cpSync(join(rootDir, 'game'), join(outputDir, 'game'), { recursive: true });
cpSync(join(rootDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });

const dossierBytes = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
});

const dossierPath = join(outputDir, 'dossier.json');
writeFileSync(dossierPath, dossierBytes);

const parsed = JSON.parse(Buffer.from(dossierBytes).toString('utf8')) as {
  images: Array<{ name: string }>;
  text: string;
};
console.log(
  `Lantern Drift packaged to ${outputDir}: ${dossierBytes.byteLength} bytes dossier.json (${parsed.images.length} screenshots, ${Buffer.byteLength(parsed.text, 'utf8')} text bytes)`
);
