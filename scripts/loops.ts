/** Recorta los sonidos de fondo de Valencia sin volver a comprimirlos: node scripts/loops.ts assets/source/ambient assets/sound */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sum } from './ogg.ts';

const [source, out] = process.argv.slice(2) as [string, string];
/** Los primeros `secs` segundos, hasta el final de una página, que se marca como la última. */
const trim = (d: Buffer, secs: number): Buffer => {
  let at = 0;
  for (;;) {
    const parts = d[at + 26]!,
      size = 27 + parts + d.subarray(at + 27, at + 27 + parts).reduce((a, b) => a + b, 0),
      time = Number(d.readBigInt64LE(at + 6)) / 48000,
      next = at + size;
    if (time >= secs || next >= d.length) {
      const o = Buffer.from(d.subarray(0, next));
      o[at + 5]! |= 4;
      o.writeUInt32LE(0, at + 22);
      o.writeUInt32LE(sum(o.subarray(at)), at + 22);
      return o;
    }
    at = next;
  }
};
for (const [from, name, secs] of [
  ['0602', 'plaza', 24],
  ['0913', 'water', 10],
] as const) {
  const b = trim(readFileSync(join(source, `${from}.ogg`)), secs);
  writeFileSync(join(out, `${name}.ogg`), b);
  console.log(name, `${(b.length / 1e3).toFixed(0)} kB`);
}
