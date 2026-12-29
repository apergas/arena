/** Modela con Sculta lo que no sale de Blender y lo deja limpio en assets/: node scripts/sculta.ts [props|items] [carpeta de vistas] */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Versión fija: otra podría dar otras mallas. */
const TOOL = 'sculta-3d@0.5.1',
  root = join(import.meta.dirname, '..'),
  only = process.argv[2],
  views = process.argv[3];

/** Quita las notas que Sculta deja en cada malla: ocupan más que la propia malla y el juego no las lee. */
const clean = (b: Buffer): Buffer => {
  const size = b.readUInt32LE(12),
    j = JSON.parse(b.subarray(20, 20 + size).toString(), (k, v: unknown) => (k === 'extras' ? undefined : v)) as object;
  const text = Buffer.from(JSON.stringify(j)),
    json = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]),
    rest = b.subarray(20 + size),
    head = Buffer.from(b.subarray(0, 20));
  head.writeUInt32LE(20 + json.length + rest.length, 8);
  head.writeUInt32LE(json.length, 12);
  return Buffer.concat([head, json, rest]);
};

for (const name of ['props', 'items'].filter(n => !only || n === only)) {
  const dir = mkdtempSync(join(tmpdir(), 'arena-')),
    raw = join(dir, `${name}.glb`),
    out = join(root, `assets/${name}.glb`);
  try {
    const run = spawnSync(
      'npx',
      [
        '-y',
        '-p',
        TOOL,
        'sculta',
        'eval',
        '--scene',
        '--out',
        raw,
        ...(views ? ['--render', join(views, `${name}.png`), '--size', '1400', '--view', 'iso'] : []),
        join(root, `scripts/sculta/${name}.sculta`),
      ],
      { encoding: 'utf8' },
    );
    if (run.status) throw new Error(`Sculta falla con ${name}:\n${run.stderr || run.stdout}`);
    const b = clean(readFileSync(raw));
    writeFileSync(out, b);
    console.log(`${out} · ${(b.length / 1e3).toFixed(0)} kB`);
  } finally {
    rmSync(dir, { recursive: true });
  }
}
