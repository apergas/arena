/** Junta el juego en un solo fichero que se abre sin servidor: node scripts/build.ts [--abrir] */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';

const root = join(import.meta.dirname, '..'),
  out = join(root, 'dist/arena.html');
const js = (
  await build({
    entryPoints: [join(root, 'view/main.ts')],
    bundle: true,
    format: 'esm',
    target: 'es2022',
    minify: true,
    loader: {
      '.glb': 'binary',
      '.jpg': 'binary',
      '.hdr': 'binary',
      '.wav': 'binary',
      '.ogg': 'binary',
      '.json': 'json',
    },
    write: false,
    legalComments: 'inline',
  })
).outputFiles[0]!.text;
const css = readFileSync(join(root, 'view/style.css'), 'utf8'),
  html = readFileSync(join(root, 'view/index.html'), 'utf8'),
  { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
mkdirSync(join(root, 'dist'), { recursive: true });
// Con función: así los `$` del código no se leen como marcas del reemplazo.
writeFileSync(
  out,
  html
    .replace('<!--VERSION-->', `Versión ${version}`)
    .replace('/*CSS*/', () => css)
    .replace('/*JS*/', () => js.replaceAll('</script', '<\\/script')),
);
console.log(`${out} · ${((css.length + js.length) / 1e6).toFixed(1)} MB`);
if (process.argv.includes('--abrir')) spawnSync(process.platform === 'darwin' ? 'open' : 'xdg-open', [out]);
