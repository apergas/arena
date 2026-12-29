/** Recorta los sonidos de fondo de Valencia sin volver a comprimirlos: node scripts/loops.ts assets/source/ambient assets/sound */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [source, out] = process.argv.slice(2) as [string, string];
/** Cada página de un Ogg lleva su suma de control. */
const TABLE = Uint32Array.from({ length: 256 }, (_, i) => {
  let r = i << 24;
  for (let k = 0; k < 8; k++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
  return r >>> 0;
});
const sum = (b: Buffer): number => {
  let c = 0;
  for (const v of b) c = ((c << 8) ^ TABLE[(c >>> 24) ^ v]!) >>> 0;
  return c;
};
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
