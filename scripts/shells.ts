/** Saca de los modelos de la plaza los contornos con los que se choca: node scripts/shells.ts. Lee `placed.glb`, que deja `scripts/blender/plaza.py`, y escribe `shells.json`; de ahí los toma `scripts/place.ts`. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import type { Shell, Zone } from '../sim/place.ts';
import { count, fill, grow, like, makeGrid, mix, shrink, split, stroke, trace } from './outline.ts';
import type { Grid, Point, Ring } from './outline.ts';

/** `prints`: el suelo que ocupa cada grupo de edificios, para quitar de debajo los del mapa. */
export interface Shells {
  shells: Shell[];
  prints: { rings: Ring[]; high: number }[];
  pit: Ring[];
}
/** Cortes a la altura de una persona, y hasta dónde vale lo que sale de ellos. */
const BODY = [0.2, 0.6, 1, 1.4, 1.8, 2.3],
  HEAD = 2.6;
/** Los portales de la calle del Micalet tienen escalones y basas: lo que no llega a un metro choca solo hasta su altura; los bots andan por los escalones, y no por las basas. Los poyos, entre esos dos tamaños, chocan enteros: quien se subía quedaba encajado entre las jambas. Los cortes van a media altura de cada escalón. */
const STEPS = [0.08, 0.24, 0.4, 0.56, 0.72, 0.88],
  STEPPED: Zone[] = ['vestuari', 'houses', 'reina'],
  POYO = [0.3, 1];
/** Por encima: de cuánto en cuánto se corta y cuánto abarca cada tramo. */
const EVERY = 0.25,
  SPAN = 3;
const FINE = 0.025,
  COARSE = 0.05;

type Soup = Float32Array;
const load = (file: string): Map<string, Soup> => {
  const b = readFileSync(file),
    n = b.readUInt32LE(12),
    j = JSON.parse(b.subarray(20, 20 + n).toString()) as {
      meshes: { name: string; primitives: { attributes: { POSITION: number }; indices: number }[] }[];
      accessors: { bufferView: number; count: number }[];
      bufferViews: { byteOffset: number }[];
    },
    at = 28 + n;
  return new Map(
    j.meshes.map(m => {
      const p = m.primitives[0]!,
        from = at + j.bufferViews[j.accessors[p.attributes.POSITION]!.bufferView]!.byteOffset,
        ix = at + j.bufferViews[j.accessors[p.indices]!.bufferView]!.byteOffset,
        c = j.accessors[p.indices]!.count,
        out = new Float32Array(c * 3);
      for (let k = 0; k < c; k++) {
        const v = b.readUInt32LE(ix + k * 4);
        for (let i = 0; i < 3; i++) out[k * 3 + i] = b.readFloatLE(from + v * 12 + i * 4);
      }
      return [m.name, out];
    }),
  );
};
/** Los segmentos por los que un plano horizontal corta los triángulos. */
const slice = (s: Soup, y: number): [Point, Point][] => {
  const out: [Point, Point][] = [],
    cut: Point[] = [];
  for (let k = 0; k < s.length; k += 9) {
    cut.length = 0;
    for (let i = 0; i < 3; i++) {
      const p = k + i * 3,
        q = k + ((i + 1) % 3) * 3,
        a = s[p + 1]! - y,
        b = s[q + 1]! - y;
      if (a > 0 !== b > 0) {
        const t = a / (a - b);
        cut.push([s[p]! + (s[q]! - s[p]!) * t, s[p + 2]! + (s[q + 2]! - s[p + 2]!) * t]);
      }
    }
    if (cut.length === 2) out.push([cut[0]!, cut[1]!]);
  }
  return out;
};
const cm = (v: number): number => Math.round(v * 1000) / 1000 + 0,
  tidy = (rings: Ring[]): Ring[] => rings.map(r => r.map(([x, z]): Point => [cm(x), cm(z)]));
/** Busca la esquina exacta más cercana entre las puntas de los cortes. */
const corners = (lines: [Point, Point][], reach: number) => {
  const cells = new Map<string, Point[]>(),
    key = (x: number, z: number): string => `${Math.floor(x / reach)},${Math.floor(z / reach)}`;
  for (const p of lines.flat()) {
    const k = key(...p),
      had = cells.get(k);
    if (had) had.push(p);
    else cells.set(k, [p]);
  }
  return ([x, z]: Point): Point | undefined => {
    let best: Point | undefined,
      far = reach;
    for (const i of [-1, 0, 1])
      for (const j of [-1, 0, 1])
        for (const p of cells.get(key(x + i * reach, z + j * reach)) ?? []) {
          const d = Math.hypot(p[0] - x, p[1] - z);
          if (d < far) {
            far = d;
            best = p;
          }
        }
    return best;
  };
};
const bounds = (s: Soup): [number, number, number, number, number] => {
  const o: [number, number, number, number, number] = [1e9, 1e9, -1e9, -1e9, -1e9];
  for (let k = 0; k < s.length; k += 3) {
    o[0] = Math.min(o[0], s[k]!);
    o[1] = Math.min(o[1], s[k + 2]!);
    o[2] = Math.max(o[2], s[k]!);
    o[3] = Math.max(o[3], s[k + 2]!);
    o[4] = Math.max(o[4], s[k + 1]!);
  }
  return o;
};

/** La altura con más suelo entre otras dos: la de la huella de un escalón. */
const flats = (s: Soup): ((a: number, b: number) => number) => {
  const area = new Map<number, number>();
  for (let k = 0; k < s.length; k += 9) {
    const y = s[k + 1]!;
    if (y < 0 || y > 1.2 || Math.abs(s[k + 4]! - y) > 0.004 || Math.abs(s[k + 7]! - y) > 0.004) continue;
    const v = Math.round(y * 100) / 100;
    area.set(
      v,
      (area.get(v) ?? 0) +
        Math.abs((s[k + 3]! - s[k]!) * (s[k + 8]! - s[k + 2]!) - (s[k + 6]! - s[k]!) * (s[k + 5]! - s[k + 2]!)),
    );
  }
  return (a, b) => {
    let best = (a + b) / 2,
      most = 0;
    for (const [y, m] of area)
      if (y > a && y <= b && m > most) {
        most = m;
        best = y;
      }
    return best;
  };
};
const solidAt = (s: Soup, y: number, grid: Grid): { grid: Grid; lines: [Point, Point][] } => {
  const lines = slice(s, y + 1e-4),
    a = like(grid);
  for (const [p, q] of lines) stroke(a, p, q);
  return { grid: fill(a), lines };
};

/** Todo lo que choca de un grupo de edificios, de abajo arriba. `low`: por debajo ya hay otra cosa. */
const build = (zone: Zone, s: Soup, low = 0): { shells: Shell[]; prints: Shells['prints'] } => {
  const [x0, z0, x1, z1, top] = bounds(s),
    shells: Shell[] = [],
    add = (rings: Ring[], a: number, b: number, kind: Shell['kind']): void => {
      shells.push({ zone, rings: tidy(rings), low: cm(a), high: cm(b), kind, walk: false });
    };
  if (low < HEAD) {
    const either = (a: Grid, b: Grid): Grid => mix(a, b, (p, q) => p | q),
      without = (a: Grid, b: Grid): Grid => mix(a, b, (p, q) => p & (1 - q)),
      grid = makeGrid(x0, z0, x1, z1, FINE),
      cuts = BODY.map(y => solidAt(s, y, grid));
    let all = fill(cuts.map(c => c.grid).reduce(either));
    if (STEPPED.includes(zone)) {
      const low = STEPS.map(y => solidAt(s, y, grid)),
        tall = fill(
          [...cuts.slice(2), ...[1.2, 1.6, 1.7].map(y => solidAt(s, y, grid))].map(c => c.grid).reduce(either),
        ),
        tops = flats(s);
      let over = tall,
        ledges = like(grid);
      for (let k = STEPS.length - 1; k >= 0; k--) {
        const here = without(fill(low[k]!.grid), over),
          wide = split(
            mix(grow(shrink(here, 0.12), 0.16), here, (p, q) => p & q),
            0.05,
          )
            .filter(g => count(g) < POYO[0]! || count(g) > POYO[1]!)
            .reduce(either, like(grid)),
          top = tops(STEPS[k]!, STEPS[k]! + 0.16);
        for (const rings of trace(wide, 0.04, corners(low[k]!.lines, 0.035), 0.05))
          shells.push({
            zone,
            rings: tidy(rings),
            low: 0,
            high: cm(top),
            kind: 'stone',
            walk: size(rings[0]!) > POYO[1]!,
          });
        over = either(over, wide);
        ledges = either(ledges, wide);
      }
      all = fill(either(tall, without(all, ledges)));
    }
    for (const rings of trace(
      all,
      0.04,
      corners(
        cuts.flatMap(c => c.lines),
        0.035,
      ),
    ))
      add(rings, 0, HEAD, 'stone');
  }
  const grid = makeGrid(x0, z0, x1, z1, COARSE),
    foot = like(grid);
  let was: { grid: Grid; from: number; to: number } | null = null;
  const flush = (): void => {
    if (was) for (const rings of trace(was.grid, 0.1, undefined, 0.3)) add(rings, was.from, was.to, 'stone');
    was = null;
  };
  for (let from = Math.max(low, HEAD); from < top - 0.2; from += SPAN) {
    const to = Math.min(top, from + SPAN),
      n = Math.max(1, Math.round((to - from) / EVERY)),
      cuts = Array.from({ length: n }, (_, k) => solidAt(s, from + ((k + 0.5) * (to - from)) / n, grid).grid),
      votes = new Uint8Array(grid.on.length);
    for (const c of cuts) for (let k = 0; k < votes.length; k++) votes[k]! += c.on[k]!;
    const main = like(grid);
    for (let k = 0; k < votes.length; k++) main.on[k] = Number(votes[k]! * 2 >= n);
    // Lo que sobresale solo en parte del tramo: balcones, sobre todo. Cada uno con su altura.
    const near = grow(main, 0.12),
      out = like(grid);
    for (let k = 0; k < votes.length; k++) out.on[k] = Number(votes[k]! > 0 && !near.on[k]);
    for (const one of split(out, 0.3)) {
      const hit = cuts.map(c => count(mix(one, c, (p, q) => p & q)) > 0.12),
        a = hit.indexOf(true),
        b = hit.lastIndexOf(true);
      if (a < 0 || ((b - a + 1) * EVERY < 0.4 && a > 0 && b < n - 1)) continue;
      const join = mix(grow(one, 0.13), main, (p, q) => p & (1 - q));
      for (const rings of trace(join, 0.07, undefined, 0.3))
        add(rings.slice(0, 1), from + (a * (to - from)) / n, from + ((b + 1) * (to - from)) / n, 'fence');
    }
    for (let k = 0; k < votes.length; k++) foot.on[k]! |= main.on[k]!;
    if (
      was &&
      count(
        shrink(
          mix(was.grid, main, (p, q) => p ^ q),
          0.09,
        ),
      ) < 0.02
    )
      was.to = to;
    else {
      flush();
      was = { grid: main, from, to };
    }
  }
  flush();
  return {
    shells,
    prints: low
      ? []
      : trace(foot, 0.06, undefined, 2).map(rings => ({ rings: tidy(rings.slice(0, 1)), high: cm(top) })),
  };
};

/** Lo que se pisa: cada altura del suelo de l'Almoina, por separado, de abajo arriba. */
const terrace = (s: Soup): Shell[] => {
  const [x0, z0, x1, z1] = bounds(s),
    grid = makeGrid(x0, z0, x1, z1, FINE),
    high = new Float32Array(grid.on.length).fill(-1),
    lines: [Point, Point][] = [];
  for (let k = 0; k < s.length; k += 9) {
    const p = [0, 3, 6].map(i => [s[k + i]!, s[k + i + 1]!, s[k + i + 2]!] as const),
      [a, b, c] = p as [(typeof p)[0], (typeof p)[0], (typeof p)[0]],
      d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-7 || Math.max(a[1], b[1], c[1]) > 1.5) continue;
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const)
      lines.push([
        [u[0], u[2]],
        [v[0], v[2]],
      ]);
    for (
      let j = Math.floor((Math.min(a[2], b[2], c[2]) - grid.z0) / FINE);
      j <= (Math.max(a[2], b[2], c[2]) - grid.z0) / FINE;
      j++
    )
      for (
        let i = Math.floor((Math.min(a[0], b[0], c[0]) - grid.x0) / FINE);
        i <= (Math.max(a[0], b[0], c[0]) - grid.x0) / FINE;
        i++
      ) {
        const x = grid.x0 + (i + 0.5) * FINE,
          z = grid.z0 + (j + 0.5) * FINE,
          u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d,
          v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d,
          w = 1 - u - v;
        if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
        const y = u * a[1] + v * b[1] + w * c[1],
          at = j * grid.w + i;
        if (y > high[at]!) high[at] = y;
      }
  }
  // La rampa se parte en peldaños de seis centímetros; lo llano queda a su altura exacta, y se lleva lo que se aparta menos de tres centímetros y medio.
  const area = new Map<number, number>();
  for (const y of high)
    if (y > 0.02) {
      const k = Math.round(y * 100);
      area.set(k, (area.get(k) ?? 0) + FINE * FINE);
    }
  const flat: number[] = [];
  for (const [k, a] of [...area].sort((p, q) => q[1] - p[1]))
    if (a > 2 && flat.every(v => Math.abs(v - k / 100) > 0.035)) flat.push(k / 100);
  const level = (y: number): number => flat.find(v => Math.abs(v - y) < 0.035) ?? Math.ceil((y - 0.005) / 0.06) * 0.06;
  const tops = new Map<number, Grid>();
  high.forEach((y, k) => {
    if (y < 0.02) return;
    const v = Math.round(level(y) * 100) / 100;
    let g = tops.get(v);
    if (!g) tops.set(v, (g = like(grid)));
    g.on[k] = 1;
  });
  const pin = corners(lines, 0.035),
    out: Shell[] = [];
  for (const [y, g] of [...tops].sort((a, b) => a[0] - b[0]))
    for (const rings of trace(g, 0.03, pin, 0.08))
      out.push({ zone: 'almoina', rings: tidy(rings), low: 0, high: y, kind: 'stone', walk: true });
  return out;
};

const size = (r: Ring): number =>
  Math.abs(
    r.reduce((n, [x, z], i) => {
      const [p, q] = r[(i + 1) % r.length]!;
      return n + x * q - p * z;
    }, 0),
  ) / 2;
/** El contorno convexo de unos puntos. */
const wrap = (all: Point[]): Ring => {
  const list = [...all].sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    half = (line: Point[]): Point[] => {
      const h: Point[] = [];
      for (const v of line) {
        while (
          h.length > 1 &&
          (h.at(-1)![0] - h.at(-2)![0]) * (v[1] - h.at(-2)![1]) -
            (h.at(-1)![1] - h.at(-2)![1]) * (v[0] - h.at(-2)![0]) <=
            1e-3
        )
          h.pop();
        h.push(v);
      }
      return h.slice(0, -1);
    };
  return [...half(list), ...half(list.reverse())];
};
/** Los bordes por los que baja la plaza, de fuera a dentro: el lado de dentro de cada una de las tres losas del escalonado. */
const steps = (s: Soup): Ring[] =>
  [0, -0.15, -0.3].map(y => {
    const p: Point[] = [];
    for (let k = 0; k < s.length; k += 9)
      if ([1, 4, 7].every(i => Math.abs(s[k + i]! - y) < 0.004))
        for (const i of [0, 3, 6]) p.push([s[k + i]!, s[k + i + 2]!]);
    const rim = wrap(p),
      off = ([x, z]: Point): number =>
        Math.min(
          ...rim.map((a, i) => {
            const b = rim[(i + 1) % rim.length]!,
              n = Math.hypot(b[0] - a[0], b[1] - a[1]);
            return Math.abs((b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0])) / n;
          }),
        );
    return wrap(p.filter(q => off(q) > 0.03)).map(([x, z]): Point => [cm(x), cm(z)]);
  });

const DIR = join(import.meta.dirname, '../assets/source/virgen');
const work = (name: string, s: Soup): Pick<Shells, 'shells' | 'prints'> => {
  if (name === 'terrace') return { shells: terrace(s), prints: [] };
  const zone = name.split('_')[0] as Zone;
  return build(zone, s, zone === 'cimborrio' ? 21 : 0);
};
// Cada zona se corta en su propio hilo, de ocho en ocho, y solo si ha cambiado: lo de la última vez queda en `cuts.json`, con la huella de su modelo y de estos programas.
if (!isMainThread) {
  const name = workerData as string;
  parentPort!.postMessage(work(name, load(join(DIR, 'placed.glb')).get(name)!));
} else if (import.meta.main) {
  const all = load(join(DIR, 'placed.glb')),
    t = Date.now(),
    names = [...all.keys()].filter(n => n !== 'square').sort((a, b) => all.get(b)!.length - all.get(a)!.length),
    done = new Map<string, Pick<Shells, 'shells' | 'prints'>>(),
    kept = join(DIR, 'cuts.json'),
    had = (existsSync(kept) ? JSON.parse(readFileSync(kept, 'utf8')) : {}) as Record<
      string,
      { mark: string; cut: Pick<Shells, 'shells' | 'prints'> }
    >,
    code = ['shells.ts', 'outline.ts'].map(f => readFileSync(join(import.meta.dirname, f), 'utf8')).join(''),
    mark = (n: string): string => {
      const s = all.get(n)!;
      return createHash('sha256')
        .update(code)
        .update(new Uint8Array(s.buffer, s.byteOffset, s.byteLength))
        .digest('hex');
    },
    marks = new Map(names.map(n => [n, mark(n)])),
    left = names.filter(n => {
      const h = had[n];
      if (h?.mark !== marks.get(n)) return true;
      done.set(n, h!.cut);
      return false;
    });
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let name = left.shift(); name; name = left.shift())
        done.set(
          name,
          await new Promise((ok, no) => {
            const w = new Worker(new URL(import.meta.url), { workerData: name });
            w.once('message', ok);
            w.once('error', no);
          }),
        );
    }),
  );
  writeFileSync(
    kept,
    JSON.stringify(Object.fromEntries(names.map(n => [n, { mark: marks.get(n)!, cut: done.get(n)! }]))),
  );
  const out: Shells = { shells: [], prints: [], pit: steps(all.get('square')!) };
  for (const name of [...names].sort()) {
    const { shells, prints } = done.get(name)!;
    out.shells.push(...shells);
    out.prints.push(...prints);
    console.log(
      `${name}: ${shells.length} contornos, ${shells.reduce((n, h) => n + h.rings.reduce((m, r) => m + r.length, 0), 0)} puntos, ${prints.length} plantas`,
    );
  }
  writeFileSync(join(DIR, 'shells.json'), JSON.stringify(out) + '\n');
  console.log(
    `${out.shells.length} contornos en ${((Date.now() - t) / 1000).toFixed(0)} s; peldaños: ${out.pit.map(r => r.length).join(', ')} esquinas`,
  );
}
