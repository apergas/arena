/** Muros en cualquier ángulo: prismas verticales de base convexa. Un edificio se parte en varios. */
import type { Block, Kind, Vec } from './map.ts';

type Point = [number, number];
const cross = (o: Point, a: Point, b: Point): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const area = (r: Point[]): number =>
  r.reduce((s, [x, z], i) => {
    const [p, q] = r[(i + 1) % r.length]!;
    return s + x * q - p * z;
  }, 0) / 2;
const same = (a: Point, b: Point): boolean => a[0] === b[0] && a[1] === b[1];

/** Con los lados de `base` ya marcados. `tips`: esquinas de verdad que paran de frente a quien viene por ese eje. */
export const makeBlock = (
  base: Point[],
  open: boolean[],
  tips: Block['tips'],
  low: number,
  high: number,
  kind: Kind,
  walk: boolean,
): Block => {
  const xs = base.map(p => p[0]),
    zs = base.map(p => p[1]);
  const sides = base.map((a, i) => {
    const b = base[(i + 1) % base.length]!,
      n = Math.hypot(b[0] - a[0], b[1] - a[1]),
      x = (b[1] - a[1]) / n,
      z = -(b[0] - a[0]) / n;
    return { x, z, at: x * a[0] + z * a[1], open: open[i]! };
  });
  return {
    base,
    open,
    tips,
    low,
    high,
    kind,
    walk,
    sides,
    min: [Math.min(...xs), low, Math.min(...zs)],
    max: [Math.max(...xs), high, Math.max(...zs)],
  };
};

/** Quita puntos repetidos y los que están en mitad de un lado recto. */
export const tidy = (ring: Point[]): Point[] => {
  let r = ring.filter((p, i) => !same(p, ring[(i + 1) % ring.length]!));
  for (let again = true; again && r.length > 3;) {
    again = false;
    for (let i = 0; i < r.length; i++) {
      const a = r[(i + r.length - 1) % r.length]!,
        b = r[i]!,
        c = r[(i + 1) % r.length]!;
      if (Math.abs(cross(a, b, c)) < 1e-3 * Math.hypot(c[0] - a[0], c[1] - a[1])) {
        r = r.filter((_, k) => k !== i);
        again = true;
        break;
      }
    }
  }
  return r;
};

/** Une cada patio al contorno con un corte, para que quede un solo anillo. */
const bridge = (outer: Point[], holes: Point[][]): Point[] => {
  let ring = outer;
  const crosses = (a: Point, b: Point, c: Point, d: Point): boolean => {
    if (same(a, c) || same(a, d) || same(b, c) || same(b, d)) return false;
    return cross(a, b, c) * cross(a, b, d) <= 0 && cross(c, d, a) * cross(c, d, b) <= 0;
  };
  const left = [...holes].sort((a, b) => Math.max(...b.map(p => p[0])) - Math.max(...a.map(p => p[0])));
  left.forEach((hole, h) => {
    const walls = [ring, ...left.slice(h)];
    let best: [number, number] | null = null,
      least = Infinity;
    ring.forEach((p, i) => {
      const a = ring[(i + ring.length - 1) % ring.length]!,
        c = ring[(i + 1) % ring.length]!;
      hole.forEach((q, j) => {
        const d = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (d >= least) return;
        // Tiene que salir hacia dentro del edificio, y no cruzar ninguna pared.
        const inward =
          cross(a, p, c) >= 0 ? cross(a, p, q) > 0 && cross(p, c, q) > 0 : cross(a, p, q) > 0 || cross(p, c, q) > 0;
        if (!inward) return;
        if (walls.some(w => w.some((u, k) => crosses(p, q, u, w[(k + 1) % w.length]!)))) return;
        least = d;
        best = [i, j];
      });
    });
    if (!best) throw new Error('Un patio no se puede unir a su edificio');
    const [i, j] = best as [number, number];
    ring = [...ring.slice(0, i + 1), ...hole.slice(j), ...hole.slice(0, j + 1), ...ring.slice(i)];
  });
  return ring;
};

const triangles = (ring: Point[]): Point[][] => {
  const r = [...ring],
    out: Point[][] = [];
  while (r.length > 3) {
    let cut = -1,
      best = -1;
    for (let i = 0; i < r.length; i++) {
      const a = r[(i + r.length - 1) % r.length]!,
        b = r[i]!,
        c = r[(i + 1) % r.length]!,
        turn = cross(a, b, c);
      if (turn <= 1e-9) continue;
      if (
        r.some(
          p =>
            !same(p, a) &&
            !same(p, b) &&
            !same(p, c) &&
            cross(a, b, p) >= -1e-9 &&
            cross(b, c, p) >= -1e-9 &&
            cross(c, a, p) >= -1e-9,
        )
      )
        continue;
      // La oreja menos afilada: los trozos salen más gordos.
      const thin =
        turn /
        Math.max(
          Math.hypot(b[0] - a[0], b[1] - a[1]),
          Math.hypot(c[0] - b[0], c[1] - b[1]),
          Math.hypot(c[0] - a[0], c[1] - a[1]),
        ) **
          2;
      if (thin > best) {
        best = thin;
        cut = i;
      }
    }
    // Lo que queda no tiene superficie: un corte de ida y vuelta.
    if (cut < 0) {
      if (Math.abs(area(r)) < 1e-6) return out;
      const flat = r.findIndex(
        (b, i) => Math.abs(cross(r[(i + r.length - 1) % r.length]!, b, r[(i + 1) % r.length]!)) < 1e-9,
      );
      if (flat < 0) throw new Error('Un edificio se cruza consigo mismo');
      r.splice(flat, 1);
      continue;
    }
    out.push([r[(cut + r.length - 1) % r.length]!, r[cut]!, r[(cut + 1) % r.length]!]);
    r.splice(cut, 1);
  }
  if (area(r) > 1e-9) out.push(r);
  return out;
};

/** Junta trozos vecinos mientras el resultado siga siendo convexo. */
const merge = (parts: Point[][]): Point[][] => {
  const all = [...parts];
  let fresh = 0;
  // Tras juntar dos se vuelve al principio, pero antes de `fresh`, el trozo nuevo, ya se probaron todas las parejas menos las suyas.
  for (let i = 0; i < all.length; i++)
    for (let j = i < fresh ? fresh : i + 1; j < (i < fresh ? fresh + 1 : all.length); j++) {
      const a = all[i]!,
        b = all[j]!;
      let whole: Point[] | null = null;
      for (let k = 0; k < a.length && !whole; k++)
        for (let m = 0; m < b.length; m++)
          if (same(a[k]!, b[(m + 1) % b.length]!) && same(a[(k + 1) % a.length]!, b[m]!)) {
            const ring = [...a.slice(k + 1), ...a.slice(0, k + 1), ...[...b, ...b].slice(m + 2, m + b.length)];
            if (
              ring.every(
                (p, x) => cross(ring[(x + ring.length - 1) % ring.length]!, p, ring[(x + 1) % ring.length]!) >= -1e-9,
              )
            )
              whole = ring;
            break;
          }
      if (whole) {
        all[i] = whole;
        all.splice(j, 1);
        fresh = i;
        i = -1;
        break;
      }
    }
  return all;
};

/** Parte un edificio en bloques. `rings`: primero el contorno y luego sus patios, en cualquier sentido. */
export const cutBlocks = (rings: Point[][], low: number, high: number, kind: Kind, walk: boolean): Block[] => {
  const [outer, ...holes] = rings.map((r, i) => {
      const t = tidy(r);
      return area(t) > 0 === (i === 0) ? t : t.reverse();
    }),
    edges = new Set<string>(),
    corners = new Map<string, Block['tips']>();
  const name = (a: Point, b: Point): string => `${a.join()} ${b.join()}`;
  for (const ring of [outer!, ...holes])
    ring.forEach((v, i) => {
      const p = ring[(i + ring.length - 1) % ring.length]!,
        n = ring[(i + 1) % ring.length]!;
      edges.add(name(v, n));
      if (cross(p, v, n) <= 0) return;
      const tips: Block['tips'] = [];
      for (const k of [0, 1] as const) {
        if (p[k] >= v[k] && n[k] >= v[k]) tips.push({ axis: k === 0 ? 0 : 2, sign: -1, at: v[k] });
        if (p[k] <= v[k] && n[k] <= v[k]) tips.push({ axis: k === 0 ? 0 : 2, sign: 1, at: v[k] });
      }
      corners.set(v.join(), tips);
    });
  return merge(triangles(bridge(outer!, holes))).map(base =>
    makeBlock(
      base,
      base.map((a, i) => edges.has(name(a, base[(i + 1) % base.length]!))),
      base.flatMap(v => corners.get(v.join()) ?? []),
      low,
      high,
      kind,
      walk,
    ),
  );
};

const EPS = 1e-4;
/** Si un cuerpo cuadrado de lado `half * 2` pisa la base. */
export const covers = (b: Block, x: number, z: number, half: number): boolean => {
  if (x + half <= b.min[0] || x - half >= b.max[0] || z + half <= b.min[2] || z - half >= b.max[2]) return false;
  for (const s of b.sides) if (s.x * x + s.z * z - s.at >= half * (Math.abs(s.x) + Math.abs(s.z))) return false;
  return true;
};
/** Por dónde se sale antes del bloque: hacia dónde y cuánto. */
export const exit = (b: Block, x: number, z: number, half: number): { x: number; z: number; far: number } | null => {
  let best: { x: number; z: number; far: number } | null = null;
  const offer = (nx: number, nz: number, far: number): void => {
    if (!best || far < best.far) best = { x: nx, z: nz, far: far + EPS };
  };
  for (const s of b.sides)
    if (s.open) offer(s.x, s.z, half * (Math.abs(s.x) + Math.abs(s.z)) - (s.x * x + s.z * z - s.at));
  for (const t of b.tips)
    if (t.axis === 0) offer(t.sign, 0, half - (x - t.at) * t.sign);
    else offer(0, t.sign, half - (z - t.at) * t.sign);
  return best;
};

const CELL = 4,
  REACH = 1.5,
  grids = new WeakMap<Block[], Map<number, Block[]>>(),
  none: Block[] = [];
const cell = (x: number, z: number): number => (Math.floor(x / CELL) + 4096) * 8192 + Math.floor(z / CELL) + 4096;
/** Los bloques que un cuerpo puede tocar desde ahí. */
export const around = (blocks: Block[], x: number, z: number): Block[] => {
  let grid = grids.get(blocks);
  if (!grid) {
    grid = new Map();
    grids.set(blocks, grid);
    for (const b of blocks)
      for (let i = Math.floor((b.min[0] - REACH) / CELL); i <= Math.floor((b.max[0] + REACH) / CELL); i++)
        for (let j = Math.floor((b.min[2] - REACH) / CELL); j <= Math.floor((b.max[2] + REACH) / CELL); j++) {
          const cx = (i + 0.5) * CELL,
            cz = (j + 0.5) * CELL;
          if (!covers(b, cx, cz, CELL / 2 + REACH)) continue;
          const k = cell(cx, cz),
            had = grid.get(k);
          if (had) had.push(b);
          else grid.set(k, [b]);
        }
  }
  return grid.get(cell(x, z)) ?? none;
};

const WIDE = 8,
  sights = new WeakMap<Block[], Map<number, Block[]>>();
/** Recorre una línea por casillas y enseña a `look` los bloques de cada una, de cerca a lejos. `look` devuelve hasta dónde sigue interesando mirar. */
export const along = (blocks: Block[], o: Vec, d: Vec, reach: number, look: (b: Block) => number): void => {
  const key = (i: number, j: number): number => (i + 4096) * 8192 + j + 4096;
  let grid = sights.get(blocks);
  if (!grid) {
    grid = new Map();
    sights.set(blocks, grid);
    for (const b of blocks)
      for (let i = Math.floor(b.min[0] / WIDE); i <= Math.floor(b.max[0] / WIDE); i++)
        for (let j = Math.floor(b.min[2] / WIDE); j <= Math.floor(b.max[2] / WIDE); j++) {
          if (!covers(b, (i + 0.5) * WIDE, (j + 0.5) * WIDE, WIDE / 2 + 0.01)) continue;
          const k = key(i, j),
            had = grid.get(k);
          if (had) had.push(b);
          else grid.set(k, [b]);
        }
  }
  let i = Math.floor(o[0] / WIDE),
    j = Math.floor(o[2] / WIDE),
    t = 0;
  const si = d[0] > 0 ? 1 : -1,
    sj = d[2] > 0 ? 1 : -1,
    di = Math.abs(d[0]) < 1e-9 ? Infinity : WIDE / Math.abs(d[0]),
    dj = Math.abs(d[2]) < 1e-9 ? Infinity : WIDE / Math.abs(d[2]);
  let ti = di === Infinity ? Infinity : ((i + (si > 0 ? 1 : 0)) * WIDE - o[0]) / d[0],
    tj = dj === Infinity ? Infinity : ((j + (sj > 0 ? 1 : 0)) * WIDE - o[2]) / d[2];
  while (t <= reach) {
    for (const b of grid.get(key(i, j)) ?? none) reach = Math.min(reach, look(b));
    if (ti === Infinity && tj === Infinity) return;
    if (ti < tj) {
      t = ti;
      ti += di;
      i += si;
    } else {
      t = tj;
      tj += dj;
      j += sj;
    }
  }
};
