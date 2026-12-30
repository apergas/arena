/** Junta el juego en un solo fichero que se abre sin servidor: node scripts/build.ts [--abrir] */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { build } from 'esbuild';
import type { Plugin } from 'esbuild';
import { MAPS } from '../sim/maps.ts';

const root = join(import.meta.dirname, '..'),
  assets = join(root, 'assets'),
  out = join(root, 'dist/arena.html');
const read = (file: string): string => readFileSync(join(root, file), 'utf8'),
  base64 = (id: string): string => readFileSync(join(assets, id), 'base64');

/** Los recursos no van dentro del programa: de cada uno queda su nombre y su tamaño, y el fichero va aparte, en su bloque. */
const used = new Set<string>();
const blocks: Plugin = {
  name: 'blocks',
  setup: b => {
    b.onLoad({ filter: /\.(glb|jpg|hdr|wav|ogg)$/ }, ({ path }) => {
      const id = relative(assets, path).replaceAll('\\', '/');
      used.add(id);
      return { contents: `export default ${JSON.stringify({ id, size: statSync(path).size })}`, loader: 'js' };
    });
  },
};
const bundle = async (entry: string, globalName?: string): Promise<string> => {
  const { outputFiles } = await build({
    entryPoints: [join(root, entry)],
    bundle: true,
    format: 'iife',
    ...(globalName && { globalName }),
    target: 'es2022',
    minify: true,
    plugins: [blocks],
    write: false,
    legalComments: 'inline',
  });
  return outputFiles[0]!.text.replaceAll('</script', '<\\/script');
};
const cover = await bundle('view/cover.ts'),
  game = await bundle('view/main.ts', 'Arena');

// En el orden en que los nombra `view/assets.ts`: lo primero que llega por la web es lo del primer mapa.
const order = read('view/assets.ts'),
  data = [...used].sort((a, b) => order.indexOf(`assets/${a}'`) - order.indexOf(`assets/${b}'`));
const block = (id: string, text: string): string => `<script type="text/plain" id="${id}">${text}</script>\n`;
const names = Object.entries(MAPS),
  maps = names
    .map(([name, { title }]) => `<label><input type="radio" name="map" value="${name}" />${title}</label>`)
    .join(''),
  covers = names
    .map(
      ([name]) =>
        `<div class="cover" data-map="${name}" style="background-image:url(data:image/webp;base64,${base64(`cover/${name}.webp`)})"></div>`,
    )
    .join('\n');
const { version } = JSON.parse(read('package.json')) as { version: string };
const parts: Record<string, string> = {
  '<!--VERSION-->': `Versión ${version}`,
  '<!--MAPS-->': maps,
  '<!--COVERS-->': covers,
  '/*CSS*/': read('view/style.css'),
  '/*COVER*/': cover,
  '<!--BLOCKS-->': block('game', game) + data.map(id => block(id, base64(id))).join(''),
};
let html = read('view/index.html');
// Con función: así los `$` del código no se leen como marcas del reemplazo.
for (const [mark, text] of Object.entries(parts)) {
  if (!html.includes(mark)) throw new Error(`Falta ${mark} en index.html`);
  html = html.replace(mark, () => text);
}
mkdirSync(join(root, 'dist'), { recursive: true });
writeFileSync(out, html);
console.log(
  `${out} · ${(html.length / 1e6).toFixed(1)} MB; portada, ${(html.indexOf('id="game"') / 1e6).toFixed(1)} MB`,
);
const opener: Partial<Record<NodeJS.Platform, string>> = { darwin: 'open', win32: 'explorer' };
if (process.argv.includes('--abrir')) spawnSync(opener[process.platform] ?? 'xdg-open', [out]);
