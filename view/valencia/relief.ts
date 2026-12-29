/** Piezas para levantar fachadas de piedra: paredes con huecos, arcos, molduras, columnas y torrecillas. Sin pantalla: se prueba en tests/. */
import * as T from 'three';
import { edgesOf } from '../../sim/facade.ts';
import type { Edge } from '../../sim/facade.ts';
import type { Vec } from '../../sim/map.ts';
import type { Solid } from '../../sim/place.ts';

export type Spot = [number, number];
/** Una pared: un punto de su pie y hacia dónde mira. `s` crece hacia la derecha de quien la mira, y `d` es lo que sobresale. */
export interface Frame {
  at: Spot;
  out: Spot;
}
/** De qué está hecho. `carved` son los dibujos de `makeCarved`. */
export type Skin = 'ashlar' | 'stucco' | 'glaze' | 'tile' | 'carved' | 'leaf' | 'trim' | 'glass' | 'inside';
export interface Look {
  skin: Skin;
  tone: number;
  /** Trozo del dibujo, en partes de la imagen, contando desde arriba. */ cell?: readonly [
    number,
    number,
    number,
    number,
  ];
}

const SHEET = [2048, 1024] as const,
  cell = (x: number, y: number, w: number, h: number) =>
    [x / SHEET[0], y / SHEET[1], w / SHEET[0], h / SHEET[1]] as const;
/** Lo que no merece geometría: puertas y ventanas. Los pinta `makeCarved`. */
export const CARVED = {
  size: SHEET,
  door: cell(1088, 0, 384, 512),
  casement: cell(1472, 0, 256, 448),
  ogee: cell(1728, 0, 320, 448),
};

const less = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec): Vec => {
  const n = Math.hypot(...a) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};

export const put = ({ at: [x, z], out: [nx, nz] }: Frame, s: number, y: number, d: number): Vec => [
  x + nz * s + nx * d,
  y,
  z - nx * s + nz * d,
];
export const rect = (s0: number, s1: number, y0: number, y1: number): Spot[] => [
  [s0, y0],
  [s1, y0],
  [s1, y1],
  [s0, y1],
];
/** Un hueco acabado en arco, de abajo a arriba. Con `rise` igual a medio ancho es de medio punto; con más, apuntado; con menos, rebajado. */
export const arch = (s: number, half: number, y0: number, spring: number, rise: number, n = 7): Spot[] => {
  const right: Spot[] = [];
  if (rise > half) {
    const r = (half * half + rise * rise) / (2 * half),
      to = Math.atan2(rise, r - half);
    for (let k = 0; k <= n; k++) {
      const a = (to * k) / n;
      right.push([half - r + r * Math.cos(a), r * Math.sin(a)]);
    }
  } else
    for (let k = 0; k <= n; k++) {
      const a = ((Math.PI / 2) * k) / n;
      right.push([half * Math.cos(a), rise * Math.sin(a)]);
    }
  return [
    [s - half, y0],
    [s + half, y0],
    ...right.map(([u, v]): Spot => [s + u, spring + v]),
    ...right
      .slice(0, -1)
      .reverse()
      .map(([u, v]): Spot => [s - u, spring + v]),
  ];
};
const ringAt = (x: number, z: number, r: number, n: number, turn = 0): Spot[] =>
  Array.from({ length: n }, (_, k) => [
    x + r * Math.cos(turn + (k * 2 * Math.PI) / n),
    z + r * Math.sin(turn + (k * 2 * Math.PI) / n),
  ]);

/** Junta triángulos sueltos por materiales. */
export const makeClay = () => {
  const piles = new Map<Skin, { at: number[]; normal: number[]; uv: number[]; colour: number[] }>(),
    c = new T.Color();
  /** Pone cada triángulo del lado del que mira. */
  const tri = (look: Look, p: Vec[], n: Vec[], u: Spot[]): void => {
    let pile = piles.get(look.skin);
    if (!pile) piles.set(look.skin, (pile = { at: [], normal: [], uv: [], colour: [] }));
    const g = cross(less(p[1]!, p[0]!), less(p[2]!, p[0]!));
    if (Math.hypot(...g) < 1e-9) return;
    c.set(look.tone);
    for (const i of dot(g, n[0]!) + dot(g, n[1]!) + dot(g, n[2]!) >= 0 ? [0, 1, 2] : [0, 2, 1]) {
      pile.at.push(...p[i]!);
      pile.normal.push(...n[i]!);
      pile.uv.push(...u[i]!);
      pile.colour.push(c.r, c.g, c.b);
    }
  };
  const quad = (look: Look, p: [Vec, Vec, Vec, Vec], n: Vec, u: [Spot, Spot, Spot, Spot]): void => {
    tri(look, [p[0], p[1], p[2]], [n, n, n], [u[0], u[1], u[2]]);
    tri(look, [p[0], p[2], p[3]], [n, n, n], [u[0], u[2], u[3]]);
  };

  /** Una cara plana con agujeros. Los dibujos se estiran a lo que ocupa. */
  const face = (look: Look, f: Frame, path: Spot[], holes: Spot[][] = [], d = 0, back = false): void => {
    const all = [path, ...holes].flat(),
      to = (r: Spot[]): T.Vector2[] => r.map(p => new T.Vector2(...p)),
      n: Vec = back ? [-f.out[0], 0, -f.out[1]] : [f.out[0], 0, f.out[1]],
      xs = path.map(p => p[0]),
      ys = path.map(p => p[1]),
      x = Math.min(...xs),
      y = Math.min(...ys),
      w = Math.max(...xs) - x,
      h = Math.max(...ys) - y,
      k = look.cell;
    const uv = ([s, v]: Spot): Spot =>
      k ? [k[0] + (k[2] * (s - x)) / w, 1 - k[1] - k[3] * (1 - (v - y) / h)] : [s, v];
    for (const t of T.ShapeUtils.triangulateShape(to(path), holes.map(to))) {
      const q = t.map(i => all[i!]!);
      tri(
        look,
        q.map(([s, v]) => put(f, s, v, d)),
        [n, n, n],
        q.map(uv),
      );
    }
  };
  /** Los cantos de un hueco, de una profundidad a otra. `out` los vuelve hacia fuera, como los de una moldura. */
  const reveal = (look: Look, f: Frame, path: Spot[], d0: number, d1: number, out = false, open = false): void => {
    let run = 0;
    path.forEach((a, i) => {
      if (open && i === path.length - 1) return;
      const b = path[(i + 1) % path.length]!,
        ds = b[0] - a[0],
        dy = b[1] - a[1],
        long = Math.hypot(ds, dy);
      if (long < 1e-6) return;
      const k = (out ? -1 : 1) / long,
        s = -dy * k,
        n: Vec = [f.out[1] * s, ds * k, -f.out[0] * s];
      quad(look, [put(f, ...a, d0), put(f, ...b, d0), put(f, ...b, d1), put(f, ...a, d1)], n, [
        [run, d0],
        [run + long, d0],
        [run + long, d1],
        [run, d1],
      ]);
      run += long;
    });
  };
  /** Un hueco con su fondo. Devuelve el contorno, para quitárselo a la pared. */
  const niche = (f: Frame, path: Spot[], deep: number, side: Look, back: Look | null, d = 0): Spot[] => {
    reveal(side, f, path, d, d - deep);
    if (back) face(back, f, path, [], d - deep);
    return path;
  };
  /** Una moldura de ancho `wide` por fuera de una línea abierta. */
  const rim = (look: Look, f: Frame, line: Spot[], wide: number, d: number): void => {
    const turn = (a: Spot, b: Spot): Spot => {
      const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[1] - a[1]) / n, -(b[0] - a[0]) / n];
    };
    const outer = line.map((p, i): Spot => {
      const a = turn(line[i - 1] ?? p, i ? p : line[1]!),
        b = i < line.length - 1 ? turn(p, line[i + 1]!) : a,
        k = wide / Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]);
      return [p[0] + (a[0] + b[0]) * k, p[1] + (a[1] + b[1]) * k];
    });
    for (let i = 1; i < line.length; i++) face(look, f, [line[i - 1]!, outer[i - 1]!, outer[i]!, line[i]!], [], d);
    reveal(look, f, outer, d, 0, true, true);
    reveal(look, f, line, d, 0, false, true);
  };
  const box = (look: Look, f: Frame, s0: number, s1: number, y0: number, y1: number, d0: number, d1: number): void => {
    const p = rect(s0, s1, y0, y1);
    face(look, f, p, [], d1);
    reveal(look, f, p, d1, d0, true);
  };
  /** Una moldura que recorre una pared: `profile` va de abajo a arriba, en saliente y altura. */
  const belt = (look: Look, line: Spot[], outs: Spot[], profile: Spot[], closed: boolean): void => {
    const n = line.length,
      sides = closed ? n : n - 1;
    let run = 0;
    const shift = (i: number, d: number): Spot => {
      const a = outs[closed ? (i + n - 1) % n : Math.max(0, i - 1)]!,
        b = outs[Math.min(i, sides - 1)]!,
        k = d / Math.max(0.5, 1 + a[0] * b[0] + a[1] * b[1]);
      return [line[i]![0] + (a[0] + b[0]) * k, line[i]![1] + (a[1] + b[1]) * k];
    };
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % n,
        long = Math.hypot(line[j]![0] - line[i]![0], line[j]![1] - line[i]![1]),
        out = outs[i]!;
      let up = 0;
      if (long > 0.01)
        for (let k = 1; k < profile.length; k++) {
          const [d0, y0] = profile[k - 1]!,
            [d1, y1] = profile[k]!,
            v = Math.hypot(d1 - d0, y1 - y0);
          if (v < 1e-6) continue;
          const m = unit([out[0] * (y1 - y0), d0 - d1, out[1] * (y1 - y0)]),
            at = (e: number, d: number, y: number): Vec => {
              const [x, z] = shift(e, d);
              return [x, y, z];
            };
          quad(look, [at(i, d0, y0), at(j, d0, y0), at(j, d1, y1), at(i, d1, y1)], m, [
            [run, up],
            [run + long, up],
            [run + long, up + v],
            [run, up + v],
          ]);
          up += v;
        }
      run += long;
    }
  };
  /** Una piel entre anillos del mismo número de puntos, mirando hacia fuera. Con `smooth`, redonda. */
  const loft = (look: Look, rings: Vec[][], smooth = false): void => {
    const m = rings[0]!.length,
      mid = rings.map(r =>
        r.reduce((s, p): Vec => [s[0] + p[0] / m, s[1] + p[1] / m, s[2] + p[2] / m], [0, 0, 0] as Vec),
      ),
      heart = mid[Math.floor(mid.length / 2)]!;
    const away = (n: Vec, p: Vec, i: number): Vec => {
      const o = mid[i]!,
        side: Vec = [p[0] - o[0], (p[1] - heart[1]) * 0.02, p[2] - o[2]];
      return dot(n, side) < 0 ? [-n[0], -n[1], -n[2]] : n;
    };
    const bend = rings.map((r, i) =>
      r.map((p, j): Vec => {
        const a = r[(j + m - 1) % m]!,
          b = r[(j + 1) % m]!,
          low = rings[Math.max(0, i - 1)]![j]!,
          top = rings[Math.min(rings.length - 1, i + 1)]![j]!,
          n = cross(less(b, a), less(top, low));
        return Math.hypot(...n) < 1e-9 ? [0, top[1] >= low[1] ? 1 : -1, 0] : away(unit(n), p, i);
      }),
    );
    for (let i = 1; i < rings.length; i++)
      for (let j = 0; j < m; j++) {
        const k = (j + 1) % m,
          p = [rings[i - 1]![j]!, rings[i - 1]![k]!, rings[i]![k]!, rings[i]![j]!] as const,
          wide = Math.max(Math.hypot(...less(p[1], p[0])), Math.hypot(...less(p[2], p[3]))),
          tall = Math.hypot(...less(p[3], p[0])),
          y = p[0][1],
          u: [Spot, Spot, Spot, Spot] = [
            [j * wide, y],
            [(j + 1) * wide, y],
            [(j + 1) * wide, y + tall],
            [j * wide, y + tall],
          ];
        if (smooth) {
          const n = [bend[i - 1]![j]!, bend[i - 1]![k]!, bend[i]![k]!, bend[i]![j]!];
          tri(look, [p[0], p[1], p[2]], [n[0]!, n[1]!, n[2]!], [u[0], u[1], u[2]]);
          tri(look, [p[0], p[2], p[3]], [n[0]!, n[2]!, n[3]!], [u[0], u[2], u[3]]);
          continue;
        }
        let n = cross(less(p[1], p[0]), less(p[2], p[0]));
        if (Math.hypot(...n) < 1e-7) n = cross(less(p[2], p[0]), less(p[3], p[0]));
        if (Math.hypot(...n) < 1e-7) continue;
        quad(
          look,
          [...p],
          away(unit(n), [(p[0][0] + p[2][0]) / 2, (p[0][1] + p[2][1]) / 2, (p[0][2] + p[2][2]) / 2], i - 1),
          u,
        );
      }
  };
  const spun = (x: number, z: number, steps: readonly (readonly [number, number])[], n = 8, turn = 0): Vec[][] =>
    steps.map(([r, y]) => ringAt(x, z, Math.max(r, 0.001), n, turn).map(([a, b]): Vec => [a, y, b]));
  const column = (look: Look, x: number, z: number, r: number, y0: number, y1: number, n = 8): void =>
    loft(
      look,
      spun(
        x,
        z,
        [
          [r * 1.5, y0],
          [r * 1.5, y0 + r],
          [r, y0 + r * 1.6],
          [r * 0.92, y1 - r * 2.4],
          [r * 1.5, y1 - r * 0.8],
          [r * 1.5, y1],
        ],
        n,
      ),
    );
  /** Una tapa llana, hacia arriba o hacia abajo. */
  const lid = (look: Look, rings: Spot[][], y: number, up = true): void => {
    const all = rings.flat(),
      to = (r: Spot[]): T.Vector2[] => r.map(p => new T.Vector2(...p)),
      n: Vec = [0, up ? 1 : -1, 0];
    for (const t of T.ShapeUtils.triangulateShape(to(rings[0]!), rings.slice(1).map(to))) {
      const q = t.map(i => all[i!]!);
      tri(
        look,
        q.map(([x, z]): Vec => [x, y, z]),
        [n, n, n],
        q,
      );
    }
  };
  const build = (): Map<Skin, T.BufferGeometry> =>
    new Map(
      [...piles].map(([skin, p]) => {
        const g = new T.BufferGeometry();
        for (const [name, list, size] of [
          ['position', p.at, 3],
          ['normal', p.normal, 3],
          ['uv', p.uv, 2],
          ['color', p.colour, 3],
        ] as const)
          g.setAttribute(name, new T.Float32BufferAttribute(list, size));
        return [skin, g];
      }),
    );
  return { tri, quad, face, reveal, niche, rim, box, belt, loft, spun, column, lid, build };
};
export type Clay = ReturnType<typeof makeClay>;

export const frameOf = (e: Edge): Frame => ({
  at: [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2],
  out: [e.out[0], e.out[1]],
});
/** Una moldura alrededor de todo un cuerpo. */
export const hoop = (c: Clay, look: Look, s: Solid, profile: Spot[]): void => {
  const list = edgesOf(s)
    .filter(e => e.long > 0.01)
    .slice(0, s.rings[0]!.length);
  c.belt(
    look,
    list.map(e => e.a),
    list.map(e => [e.out[0], e.out[1]]),
    profile,
    true,
  );
};
export const cornice = (y: number, d: number, h: number): Spot[] => [
  [0, y],
  [d * 0.35, y + h * 0.15],
  [d * 0.45, y + h * 0.45],
  [d, y + h * 0.7],
  [d, y + h],
  [0, y + h],
];
/** Un contorno metido `d` metros hacia dentro por todos sus lados. */
export const inset = (s: Solid, d: number): Spot[] => {
  const list = edgesOf(s)
    .filter(e => e.long > 0.01)
    .slice(0, s.rings[0]!.length);
  return list.map((e, i): Spot => {
    const a = list[(i + list.length - 1) % list.length]!.out,
      b = e.out,
      k = -d / Math.max(0.5, 1 + a[0] * b[0] + a[1] * b[1]);
    return [e.a[0] + (a[0] + b[0]) * k, e.a[1] + (a[1] + b[1]) * k];
  });
};

/** Busca el primer triángulo que corta una línea, por casillas. Devuelve a qué distancia y hacia dónde mira. */
export const makeProbe = (shapes: T.BufferGeometry[], CELL = 4) => {
  const grid = new Map<number, number[]>(),
    at: number[] = [],
    key = (i: number, j: number): number => (i + 4096) * 8192 + j + 4096;
  for (const g of shapes) {
    const p = g.attributes.position!.array;
    for (let k = 0; k < p.length; k += 9) {
      const id = at.length;
      for (let i = 0; i < 9; i++) at.push(p[k + i]!);
      const lo = (o: number): number => Math.floor(Math.min(p[k + o]!, p[k + o + 3]!, p[k + o + 6]!) / CELL),
        hi = (o: number): number => Math.floor(Math.max(p[k + o]!, p[k + o + 3]!, p[k + o + 6]!) / CELL);
      for (let i = lo(0); i <= hi(0); i++)
        for (let j = lo(2); j <= hi(2); j++) {
          const c = key(i, j),
            had = grid.get(c);
          if (had) had.push(id);
          else grid.set(c, [id]);
        }
    }
  }
  const all = new Float32Array(at);
  return (o: Vec, d: Vec, from: number, to: number): { t: number; normal: Vec } | null => {
    let best = to,
      hit = -1;
    const seen = new Set<number>();
    for (let t = from; ; t += CELL / 4) {
      const e = Math.min(t, to);
      seen.add(key(Math.floor((o[0] + d[0] * e) / CELL), Math.floor((o[2] + d[2] * e) / CELL)));
      if (t >= to) break;
    }
    for (const c of seen)
      for (const k of grid.get(c) ?? []) {
        const x = all[k]!,
          y = all[k + 1]!,
          z = all[k + 2]!,
          a: Vec = [all[k + 3]! - x, all[k + 4]! - y, all[k + 5]! - z],
          b: Vec = [all[k + 6]! - x, all[k + 7]! - y, all[k + 8]! - z],
          p = cross(d, b),
          q = dot(a, p);
        if (q < 1e-9) continue;
        const s: Vec = [o[0] - x, o[1] - y, o[2] - z],
          u = dot(s, p) / q;
        if (u < 0 || u > 1) continue;
        const r = cross(s, a),
          v = dot(d, r) / q;
        if (v < 0 || u + v > 1) continue;
        const t = dot(b, r) / q;
        if (t >= from && t < best) {
          best = t;
          hit = k;
        }
      }
    if (hit < 0) return null;
    const e = (i: number): Vec => [
      all[hit + i]! - all[hit]!,
      all[hit + i + 1]! - all[hit + 1]!,
      all[hit + i + 2]! - all[hit + 2]!,
    ];
    return { t: best, normal: unit(cross(e(3), e(6))) };
  };
};
