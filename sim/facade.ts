/** Dónde van ventanas, balcones, puertas y locales de cada casa. Está en las reglas porque los balcones chocan. */
import type { Place, Solid } from './place.ts';

type Point = [number, number];
export type Part = 'window' | 'balcony' | 'door' | 'shop' | 'grille';
/** Un hueco, en metros a lo largo del lado (su centro) y desde el suelo (su parte de abajo). */
export interface Slot {
  kind: Part;
  s: number;
  y: number;
  w: number;
  h: number;
}
/** Un hueco ya en su pared. `out` es hacia dónde mira y `dice` lo que hace distinta a cada casa: sale de ella sola, y no cambia si cambia otra. */
export interface Opening extends Slot {
  at: Point;
  out: Point;
  owner: number;
  dice: number;
  near: boolean;
}
/** Un lado de un edificio visto desde la calle. */
export interface Edge {
  a: Point;
  b: Point;
  out: Point;
  long: number;
}

/** Vuelo de un balcón, grueso de su losa y alto de su barandilla. */
export const BALCONY = { deep: 0.45, slab: 0.12, rail: 1 };
export const GROUND = 3.5;
const FLOOR = 3,
  EAVE = 0.4,
  SIDE = 0.55;

export const mix = (n: number, seed: number): number => {
  let t = Math.imul(n ^ Math.imul(seed, 0x9e3779b1), 0x85ebca6b);
  t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
};
/** El número de cada casa: sale de su primera esquina, así que no cambia si cambian las demás. Las partes de un edificio comparten el suyo. */
export const seedOf = (s: Pick<Solid, 'rings' | 'home'>): number => {
  if (s.home !== undefined) return s.home;
  const [x, z] = s.rings[0]![0]!;
  return Math.imul(Math.round(x * 100), 73856093) ^ Math.imul(Math.round(z * 100), 19349663);
};

/** Los lados de un edificio y de sus patios, siempre con la calle hacia `out`. */
export const edgesOf = (s: Solid): Edge[] =>
  s.rings.flatMap((r, k) => {
    const turn =
      r.reduce((t, [x, z], i) => {
        const [p, q] = r[(i + 1) % r.length]!;
        return t + x * q - p * z;
      }, 0) >
        0 ===
      (k === 0)
        ? r
        : [...r].reverse();
    return turn.map((a, i): Edge => {
      const b = turn[(i + 1) % turn.length]!,
        long = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return { a, b, long, out: [(b[1] - a[1]) / long, -(b[0] - a[0]) / long] };
    });
  });

/** Los pisos por encima de la planta baja: cuántos y cuánto mide cada uno. */
export const floorsOf = (high: number): { count: number; step: number } => {
  const count = Math.max(0, Math.round((high - GROUND - EAVE) / FLOOR));
  return { count, step: count ? (high - GROUND - EAVE) / count : 0 };
};

/** Reparte los huecos de un lado. Cuanto más bajo `rich`, más balcones. Todas las plantas llevan las mismas columnas, como en una casa de verdad. */
export const split = (long: number, high: number, seed: number, side: number, rich = mix(seed, 2)): Slot[] => {
  const out: Slot[] = [],
    { count, step } = floorsOf(high),
    bay = 2.5 + mix(seed, 1) * 0.8,
    n = Math.floor((long - SIDE * 2) / bay);
  if (n < 1 || high < 2.6) return out;
  const pitch = (long - SIDE * 2) / n,
    wide = 0.95 + mix(seed, 3) * 0.25,
    gate = Math.floor(mix(seed, 40 + side) * n),
    top = Math.min(high, GROUND) - 0.35;
  for (let i = 0; i < n; i++) {
    const s = SIDE + (i + 0.5) * pitch,
      what = mix(seed, 100 + side * 31 + i);
    if (i === gate && n > 1) out.push({ kind: 'door', s, y: 0, w: Math.min(1.7, pitch - 0.5), h: Math.min(2.8, top) });
    else if (what < 0.5) out.push({ kind: 'shop', s, y: 0, w: Math.min(2.5, pitch - 0.45), h: Math.min(2.7, top) });
    else if (top > 2.4) out.push({ kind: 'grille', s, y: 1.05, w: 1, h: Math.min(1.5, top - 1.15) });
    for (let f = 0; f < count; f++) {
      const y = GROUND + f * step,
        last = f === count - 1 && count > 2,
        hang = !last && (f === 0 ? rich < 0.85 : rich < 0.45 || (rich < 0.7 && i % 2 === seed % 2));
      if (hang) out.push({ kind: 'balcony', s, y: y + 0.1, w: wide + 0.1, h: Math.min(2.3, step - 0.4) });
      else {
        const h = Math.min(last ? 1.2 : 1.6, step - 1.05);
        out.push({ kind: 'window', s, y: y + 0.85, w: wide, h });
      }
    }
  }
  return out;
};

/** Las ventanas de un mirador, que vuela sobre la calle: una columna aunque sea estrecho. */
const bay = (long: number, low: number, high: number): Slot[] => {
  const count = Math.round((high - low) / FLOOR),
    n = Math.max(1, Math.floor((long - 0.3) / 2.9)),
    pitch = (long - 0.3) / n;
  if (long < 1.6 || count < 1) return [];
  return Array.from({ length: n * count }, (_, k): Slot => ({
    kind: 'window',
    s: 0.15 + ((k % n) + 0.5) * pitch,
    y: low + (Math.floor(k / n) * (high - low)) / count + 0.7,
    w: Math.min(1.3, pitch - 0.7),
    h: Math.min(1.6, (high - low) / count - 1.1),
  }));
};
/** La planta baja que sostiene un mirador: una reja o una puerta en cada tramo donde no caben más. */
const foot = (long: number, high: number, dice: number): Slot[] =>
  long < 2 || high < 2.6
    ? []
    : [
        dice < 0.35
          ? { kind: 'door', s: long / 2, y: 0, w: 1.2, h: Math.min(2.4, high - 0.5) }
          : { kind: 'grille', s: long / 2, y: 1.05, w: 1, h: Math.min(1.5, high - 1.5) },
      ];
/** Una columna de ventanas en un saliente estrecho, donde no caben más. */
const slim = (long: number, high: number): Slot[] => {
  const { count, step } = floorsOf(high);
  return long < 1.5
    ? []
    : Array.from({ length: count }, (_, k): Slot => ({
        kind: 'window',
        s: long / 2,
        y: GROUND + k * step + 0.85,
        w: Math.min(1.05, long - 0.75),
        h: Math.min(k === count - 1 && count > 2 ? 1.2 : 1.6, step - 1.05),
      }));
};
/** Junta los tramos seguidos de una misma pared. Los edificios hechos de partes la traen cortada en cada junta, y en un tramo corto no cabe nada. */
const walls = (edges: Edge[]): Edge[][] => {
  const out: Edge[][] = [];
  for (const e of edges) {
    const w = out.at(-1),
      p = w?.at(-1);
    if (p && p.b === e.a && p.out[0] * e.out[0] + p.out[1] * e.out[1] > 0.999) w!.push(e);
    else out.push([e]);
  }
  const a = out[0]!,
    z = out.at(-1)!,
    p = z.at(-1)!;
  if (out.length > 1 && p.b === a[0]!.a && p.out[0] * a[0]!.out[0] + p.out[1] * a[0]!.out[1] > 0.999) {
    out[0] = [...z, ...a];
    out.pop();
  }
  return out;
};

const inside = (r: Point[], x: number, z: number): boolean => {
  let on = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [a, b] = r[i]!,
      [c, d] = r[j]!;
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) on = !on;
  }
  return on;
};
const done = new WeakMap<Place, Opening[]>();
/** Todos los huecos del mapa, sin los que tapa otro edificio. Los monumentos (`plain`) no llevan. */
export const facades = (d: Place): Opening[] => {
  const had = done.get(d);
  if (had) return had;
  const boxes = [...d.solids, ...(d.shells ?? [])].map(s => {
    const xs = s.rings[0]!.map(p => p[0]),
      zs = s.rings[0]!.map(p => p[1]);
    return { s, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  });
  const full = (x: number, z: number, low: number, high: number): boolean =>
    boxes.some(
      b =>
        x > b.x0 &&
        x < b.x1 &&
        z > b.z0 &&
        z < b.z1 &&
        b.s.low < high &&
        b.s.high > low &&
        inside(b.s.rings[0]!, x, z) &&
        !b.s.rings.slice(1).some(h => inside(h, x, z)),
    );
  const out: Opening[] = [];
  d.solids.forEach((o, owner) => {
    if (
      o.plain ||
      (o.low > 0 && (o.home === undefined || o.low < 2.4)) ||
      (o.kind !== 'house' && o.kind !== 'stone') ||
      o.high < 2.6
    )
      return;
    const seed = seedOf(o);
    let own = 0;
    (o.home === undefined ? edgesOf(o).map(e => [e]) : walls(edgesOf(o))).forEach((wall, side) => {
      const long = wall.reduce((n, e) => n + e.long, 0);
      let slots =
        o.low > 0 ? bay(long, o.low, o.high) : split(long, o.high, seed, side, o.tone === undefined ? undefined : 0);
      if (!slots.length && o.home !== undefined && o.low === 0 && o.high <= GROUND)
        slots = foot(long, o.high, mix(seed, 300 + side));
      if (!slots.length && (o.play || o.home !== undefined) && o.low === 0) slots = slim(long, o.high);
      for (const slot of slots) {
        if (!o.play && slot.y < GROUND) continue;
        let s = slot.s,
          k = 0;
        while (k < wall.length - 1 && s > wall[k]!.long) s -= wall[k++]!.long;
        const e = wall[k]!,
          u = [(e.b[0] - e.a[0]) / e.long, (e.b[1] - e.a[1]) / e.long] as const,
          x = e.a[0] + u[0] * s,
          z = e.a[1] + u[1] * s,
          deep = slot.kind === 'balcony' ? BALCONY.deep + 0.15 : 0.3,
          half = slot.w / 2 + (slot.kind === 'balcony' ? 0.3 : 0.1),
          low = slot.y + (slot.y ? 0 : 0.3),
          high = slot.y + slot.h;
        if (
          [-1, 0, 1].some(k =>
            full(x + u[0] * half * k + e.out[0] * deep, z + u[1] * half * k + e.out[1] * deep, low, high),
          )
        )
          continue;
        // Dos partes del mismo edificio pueden compartir pared: el hueco se pone una vez.
        if (
          o.home !== undefined &&
          out.some(
            b =>
              d.solids[b.owner]!.home === o.home &&
              b.out[0] * e.out[0] + b.out[1] * e.out[1] > 0.9 &&
              Math.hypot(b.at[0] - x, b.at[1] - z) < (b.w + slot.w) / 2 + 0.3 &&
              slot.y < b.y + b.h &&
              b.y < slot.y + slot.h,
          )
        )
          continue;
        out.push({ ...slot, at: [x, z], out: e.out, owner, dice: mix(seed, 1000 + own++), near: o.play });
      }
    });
  });
  done.set(d, out);
  return out;
};
/** La planta de un balcón: contorno de su losa. */
export const ledge = (o: Opening): Point[] => {
  const [nx, nz] = o.out,
    w = o.w / 2 + 0.22,
    d = BALCONY.deep;
  return [
    [-w, 0],
    [w, 0],
    [w, d],
    [-w, d],
  ].map(([a, b]): Point => [o.at[0] - nz * a! + nx * b!, o.at[1] + nx * a! + nz * b!]);
};
