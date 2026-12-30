/** Prepara los sonidos: node scripts/sounds.ts assets/source assets/sound */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { TAKES } from '../view/sound/takes.ts';
import type { Noise } from '../view/sound/takes.ts';

const source = resolve(process.argv[2] ?? 'assets/source'),
  out = resolve(process.argv[3] ?? 'assets/sound'),
  HZ = 44100;
mkdirSync(out, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), 'arena-')),
  files = new Map<string, string>();
const collect = (dir: string): void => {
  for (const f of readdirSync(dir, { recursive: true, withFileTypes: true }))
    if (f.isFile() && /\.(wav|ogg)$/.test(f.name) && !f.name.startsWith('.'))
      files.set(basename(f.name, extname(f.name)), join(f.parentPath, f.name));
};
for (const [name, only] of [
  ['firearm/prepared.7z', ['*Walther*', '*Bersa*', '*1911/*', '*Carl Gustav*', '*Mossberg*', '*Model 12*', '*AK-47/*']],
  ['steps/metal.7z', []],
  ['kenney/kenney_impact-sounds.zip', []],
] as const)
  execFileSync('bsdtar', ['-xf', join(source, name), '-C', tmp, ...only.flatMap(o => ['--include', o])]);
collect(tmp);
collect(join(source, 'casings'));
collect(join(source, 'grunts'));

// Descodifica el navegador, que es quien los va a leer. Se coge el canal izquierdo: en Kenney, sumar los dos casi los anula.
const browser = await chromium.launch({ channel: 'chromium' }),
  page = await browser.newPage(),
  known = new Map<string, Float32Array>();
const read = async (name: string): Promise<Float32Array> => {
  if (known.has(name)) return known.get(name)!;
  const file = files.get(name);
  if (!file) throw new Error(`Falta ${name}`);
  const text = await page.evaluate(
    async ([s, hz]) => {
      const a = await new OfflineAudioContext(1, 1, hz).decodeAudioData(
          Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer,
        ),
        b = new Uint8Array(a.getChannelData(0).slice().buffer);
      let t = '';
      for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768));
      return btoa(t);
    },
    [readFileSync(file).toString('base64'), HZ] as const,
  );
  const b = Buffer.from(text, 'base64'),
    x = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  known.set(name, x);
  return x;
};
/** Desde el primer golpe después de `from` segundos, con un milisegundo de margen. */
const cut = async (name: string, from: number, secs: number, onset = 0.1): Promise<Float32Array> => {
  const x = await read(name);
  let i = Math.floor(from * HZ);
  while (i < x.length && Math.abs(x[i]!) < onset) i++;
  i = Math.max(0, i - 44);
  const y = new Float32Array(Math.round(secs * HZ));
  y.set(x.subarray(i, i + y.length));
  return y;
};
const span = async (name: string, from: number, to: number): Promise<Float32Array> =>
  (await read(name)).slice(Math.floor(from * HZ), Math.floor(to * HZ));
/** Iguala por los 50 ms más fuertes, sin pasar de 0,95, y apaga el final. */
const level = (x: Float32Array, loud: number): Float32Array => {
  const h = 2205;
  let top = 1e-6,
    peak = 1e-6;
  for (let i = 0; i < x.length; i += h / 5) {
    let s = 0;
    const n = Math.min(h, x.length - i);
    for (let k = 0; k < n; k++) s += x[i + k]! ** 2;
    top = Math.max(top, Math.sqrt(s / h));
  }
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  const g = Math.min(loud / top, 0.95 / peak),
    fade = Math.min(x.length / 4, HZ * 0.25);
  return x.map((v, i) => v * g * Math.min(1, i / 40) * Math.min(1, (x.length - i) / fade));
};
/** Como un disco a menos vueltas: más grave y más largo. */
const slow = (x: Float32Array, k: number): Float32Array =>
  k === 1
    ? x
    : Float32Array.from({ length: Math.round(x.length / k) }, (_, i) => {
        const p = i * k,
          n = Math.floor(p),
          v = x[n] ?? 0;
        return v + ((x[n + 1] ?? 0) - v) * (p - n);
      });
/** Grabado al aire libre, un tiro es un chasquido y casi nada detrás. Se junta el golpe de cerca con el cuerpo de una toma algo más lejana, se comprime y se refuerza el grave. `secs` es lo que dura: las ráfagas piden tomas cortas. `pitch` baja el tono: con 0,75, todo suena un cuarto más grave. */
const gun = async (near: [string, number], far: [string, number], secs = 0.9, pitch = 1): Promise<Float32Array> => {
  const a = slow(await cut(...near, secs * pitch), pitch),
    b = slow(await cut(...far, secs * pitch), pitch);
  let env = 0,
    low = 0;
  return level(
    a.map((v, i) => {
      const t = i / HZ,
        x = v + b[i]! * 0.8;
      env = Math.max(Math.abs(x), env * Math.exp(-1 / (HZ * 0.03)));
      const y = Math.tanh(1.6 * x * (env + 0.002) ** -0.65);
      low += (y - low) * 0.5;
      return low + Math.sin(2 * Math.PI * (48 * t + 1.6 * (1 - Math.exp(-t * 40)))) * 0.35 * Math.exp(-t * 22);
    }),
    0.42,
  );
};
/** Quita parte del grave, que en un portátil no se oye y se come lo demás. */
const lean = (x: Float32Array): Float32Array => {
  let a = 0,
    b = 0;
  const k = 1 - Math.exp((-2 * Math.PI * 320) / HZ);
  return x.map(v => {
    a += (v - a) * k;
    const y = v - a;
    b += (y - b) * k;
    return y - b + v * 0.12;
  });
};
const kenney = async (
  kind: string,
  picks: number[],
  secs: number,
  loud: number,
  thin = false,
): Promise<Float32Array[]> =>
  Promise.all(
    picks.map(async n => {
      const x = await cut(`${kind}_00${n}`, 0, secs, 0.02);
      return level(thin ? lean(x) : x, loud);
    }),
  );
const voice = async (parts: [number, number][], loud: number): Promise<Float32Array[]> =>
  Promise.all(parts.map(async ([a, b]) => level(await span('grunts', a - 0.02, b + 0.05), loud)));

const made: Record<Noise, Float32Array[]> = {
  shot: [
    await gun(['X_39P', 1.3], ['F_41P', 0.3]),
    await gun(['X_39P', 6.3], ['F_41P', 4.7]),
    await gun(['X_39P', 10.5], ['A_34P', 1.4]),
    await gun(['X_31P', 1], ['A_34P', 6.5]),
  ],
  smg: [
    await gun(['G_20P', 0.2], ['G_31P', 0.2], 0.35),
    await gun(['G_20P', 2.1], ['G_31P', 3.4], 0.35),
    await gun(['G_20P', 5.1], ['G_31P', 6.6], 0.35),
    await gun(['G_31P', 3.4], ['G_20P', 2.1], 0.35),
  ],
  shotgun: [
    await gun(['N_26P', 0.7], ['N_30P', 1.6], 0.9, 0.75),
    await gun(['N_26P', 4.5], ['N_30P', 4.9], 0.9, 0.75),
    await gun(['K_22P', 0.75], ['N_30P', 1.6], 0.9, 0.75),
  ],
  ak: [
    await gun(['C_28P', 0.5], ['C_31P', 0.2], 0.5, 0.9),
    await gun(['C_28P', 3.1], ['C_31P', 4.2], 0.5, 0.9),
    await gun(['C_28P', 5.9], ['C_31P', 0.2], 0.5, 0.9),
    await gun(['C_28P', 9], ['C_31P', 4.2], 0.5, 0.9),
  ],
  concrete: await kenney('impactMining', [0, 1, 3], 0.5, 0.25, true),
  metal: await kenney('impactPlate_medium', [0, 1, 2], 0.5, 0.25),
  wood: await kenney('impactPlank_medium', [0, 1, 3], 0.4, 0.25, true),
  step_concrete: await kenney('footstep_concrete', [0, 1, 2, 3, 4], 0.12, 0.2),
  step_wood: await kenney('footstep_wood', [0, 1, 2, 3, 4], 0.15, 0.2, true),
  step_metal: await Promise.all(
    ['07', '09', '10', '11', '12'].map(async n => level(await cut(`metal_steps_${n}`, 0, 0.18, 0.02), 0.2)),
  ),
  land: await kenney('impactSoft_heavy', [1, 2], 0.4, 0.3, true),
  casing: await Promise.all(['1355', '1356', '1357', '1358'].map(async n => level(await cut(n, 0, 0.6, 0.05), 0.12))),
  hurt: await voice(
    [
      [6.94, 7.33],
      [8.36, 9.09],
      [29.86, 30.27],
      [40.4, 41],
    ],
    0.25,
  ),
  die: await voice(
    [
      [14.46, 16.07],
      [35.98, 37.26],
      [47.38, 48.82],
    ],
    0.28,
  ),
};
await browser.close();
rmSync(tmp, { recursive: true });
for (const [name, takes] of Object.entries(made)) {
  if (takes.length !== TAKES[name as Noise]) throw new Error(`${name}: ${takes.length} tomas`);
  const slot = Math.max(...takes.map(t => t.length)),
    data = Buffer.alloc(slot * takes.length * 2),
    head = Buffer.alloc(44);
  takes.forEach((t, k) =>
    t.forEach((v, i) => data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), (k * slot + i) * 2)),
  );
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(HZ, 24);
  head.writeUInt32LE(HZ * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  writeFileSync(join(out, `${name}.wav`), Buffer.concat([head, data]));
  console.log(
    name.padEnd(14),
    takes.length,
    `tomas de ${(slot / HZ).toFixed(2)} s · ${(data.length / 1e3).toFixed(0)} kB`,
  );
}
copyFileSync(join(source, 'ambient/0504.ogg'), join(out, 'ambient.ogg'));
