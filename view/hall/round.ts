/** Formas redondas que caben dentro de una caja de las reglas: pilares, bidones y cofres. Se redondea hacia dentro, y así los choques siguen valiendo. */
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Arena, Box, Vec } from '../../sim/map.ts';
import { crateOf } from '../surface.ts';

type Block = { min: Vec; max: Vec };
/** Radio de las esquinas de un pilar y de los cantos de un cofre: entre la caja y lo dibujado quedan menos de 10 cm, salvo en los picos del cofre. */
export const PILLAR = 0.24,
  CASE = 0.17;
export type Round = 'pillar' | 'drums' | 'case';
export const roundOf = (b: Box, arena: Arena): Round | null => {
  if (b.kind === 'wall') return b.max[1] === arena.top ? null : 'pillar';
  const c = crateOf(b);
  return c === 'drums' || c === 'case' ? c : null;
};
/** Bidones en cuadrícula, tan anchos como dejan sus vecinos. */
const drums = (b: Block): { r: number; at: [number, number][] } => {
  const w = b.max[0] - b.min[0],
    d = b.max[2] - b.min[2],
    cols = Math.round(w / 0.66),
    rows = Math.round(d / 0.66);
  return {
    r: Math.min(w / cols, d / rows) / 2,
    at: Array.from({ length: cols * rows }, (_, k) => [
      b.min[0] + (((k % cols) + 0.5) * w) / cols,
      b.min[2] + ((Math.floor(k / cols) + 0.5) * d) / rows,
    ]),
  };
};
/** Alto del cubeto en que van: tapa el hueco sin luz que deja la caja en el suelo. */
const TRAY = 0.1;

/** Contorno de un rectángulo de esquinas redondas, con su normal y lo recorrido. */
const outline = (
  hx: number,
  hz: number,
  r: number,
  n = 8,
): { x: number; z: number; nx: number; nz: number; far: number }[] => {
  const out: { x: number; z: number; nx: number; nz: number; far: number }[] = [];
  let far = 0;
  for (let c = 0; c <= 4; c++)
    for (let k = 0; k <= (c === 4 ? 0 : n); k++) {
      const a = ((c + k / n) * Math.PI) / 2,
        nx = Math.cos(a),
        nz = Math.sin(a),
        sx = [1, -1, -1, 1][c % 4]!,
        sz = [1, 1, -1, -1][c % 4]!,
        x = sx * (hx - r) + nx * r,
        z = sz * (hz - r) + nz * r,
        was = out.at(-1);
      if (was) far += Math.hypot(x - was.x, z - was.z);
      out.push({ x, z, nx, nz, far });
    }
  return out;
};
/** Lados y tapas de una columna con ese contorno, centrada en x y z. */
export const column = (hx: number, hz: number, y0: number, y1: number, r: number, caps = false): T.BufferGeometry => {
  const line = outline(hx, hz, r),
    at: number[] = [],
    normal: number[] = [],
    index: number[] = [];
  for (const p of line)
    for (const y of [y0, y1]) {
      at.push(p.x, y, p.z);
      normal.push(p.nx, 0, p.nz);
    }
  for (let k = 0; k + 1 < line.length; k++) {
    const a = k * 2;
    index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
  }
  if (caps)
    for (const [y, s] of [
      [y0, -1],
      [y1, 1],
    ] as const) {
      const o = at.length / 3;
      at.push(0, y, 0);
      normal.push(0, s, 0);
      for (const p of line) {
        at.push(p.x, y, p.z);
        normal.push(0, s, 0);
      }
      for (let k = 1; k < line.length; k++)
        if (s > 0) index.push(o, o + k + 1, o + k);
        else index.push(o, o + k, o + k + 1);
    }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
};
const tinted = (g: T.BufferGeometry, colour: Vec): T.BufferGeometry => {
  const n = g.attributes.position!.count,
    c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set(colour, i * 3);
  g.deleteAttribute('uv');
  g.setAttribute('color', new T.BufferAttribute(c, 3));
  return g;
};
/** Multiplican el azul de la chapa de los contenedores. */
const RUST: Vec = [4.2, 1.15, 0.5],
  BLUE: Vec = [0.9, 1.15, 1.35],
  GREEN: Vec = [1.5, 1.5, 0.75],
  STEEL: Vec = [2.6, 2.1, 1.75],
  DARK: Vec = [0.5, 0.45, 0.4];
/** Bidón con dos nervios, reborde y tapa hundida. */
const drum = (r: number, h: number, colour: Vec): T.BufferGeometry => {
  const p = (x: number, y: number): T.Vector2 => new T.Vector2(x, y),
    body = r - 0.014,
    rib = (y: number): T.Vector2[] =>
      [-0.03, -0.018, 0, 0.018, 0.03].map((d, k) => p(body + [0, 0.009, 0.014, 0.009, 0][k]!, y + d));
  const side = new T.LatheGeometry(
    [
      p(body - 0.012, 0),
      p(r, 0.008),
      p(r, 0.024),
      p(body, 0.034),
      ...rib(h / 3),
      ...rib((h * 2) / 3),
      p(body, h - 0.034),
      p(r, h - 0.024),
      p(r, h - 0.006),
      p(r - 0.006, h),
      p(body - 0.012, h - 0.002),
      p(body - 0.018, h - 0.03),
    ],
    28,
  );
  const lid = new T.CircleGeometry(body - 0.016, 28).rotateX(-Math.PI / 2).translate(0, h - 0.03, 0),
    cap = new T.CylinderGeometry(0.034, 0.034, 0.02, 14).translate(r * 0.55, h - 0.021, 0);
  return mergeGeometries([tinted(side, colour), tinted(lid, colour), tinted(cap, STEEL)])!;
};
/** Las piezas de una caja redonda, ya en su sitio y con su color. Los pilares van sin él. */
export const roundShape = (b: Block, kind: Round): T.BufferGeometry => {
  const [w, h, d] = b.max.map((v, i) => v - b.min[i]!) as Vec,
    x = (b.min[0] + b.max[0]) / 2,
    z = (b.min[2] + b.max[2]) / 2;
  if (kind === 'pillar') return column(w / 2, d / 2, b.min[1], b.max[1], PILLAR).translate(x, 0, z);
  // El gemelo del otro lado va girado media vuelta: los colores también.
  const twin = x < 0;
  if (kind === 'drums') {
    const { r, at } = drums(b),
      n = at.length;
    return mergeGeometries([
      tinted(column(w / 2, d / 2, b.min[1], b.min[1] + TRAY, 0.08, true).translate(x, 0, z), DARK),
      ...at.map(([cx, cz], k) =>
        drum(r - 0.004, h - TRAY + 0.02, [RUST, BLUE, GREEN, BLUE, RUST, BLUE][twin ? n - 1 - k : k]!)
          .rotateY(k * 2.1)
          .translate(cx, b.min[1] + TRAY - 0.02, cz),
      ),
    ])!;
  }
  // Cofre: cuerpo, banda de cierre, nervios de la tapa, cierres y asas.
  const o = 0.012,
    parts = [
      tinted(new RoundedBoxGeometry(w - o * 2, h - o, d - o * 2, 5, CASE - 0.005).translate(0, (h - o) / 2, 0), GREEN),
      tinted(column(w / 2, d / 2, h * 0.62, h * 0.62 + 0.05, CASE, true), DARK),
    ];
  for (const s of [-1, 1]) {
    parts.push(
      tinted(new RoundedBoxGeometry(w - 0.34, 0.04, 0.07, 2, 0.018).translate(0, h - 0.02, s * d * 0.22), GREEN),
    );
    for (const k of [-1, 1])
      parts.push(
        tinted(
          new RoundedBoxGeometry(0.09, 0.15, 0.024, 2, 0.01).translate(
            k * w * 0.27,
            h * 0.62 + 0.02,
            s * (d / 2 - 0.012),
          ),
          STEEL,
        ),
      );
    parts.push(
      tinted(
        new T.TorusGeometry(0.09, 0.012, 6, 14, Math.PI)
          .rotateZ(Math.PI)
          .rotateY(Math.PI / 2)
          .translate(s * (w / 2 - 0.012), h * 0.46, 0),
        DARK,
      ),
    );
  }
  return mergeGeometries(parts.map(g => (g.index ? g.toNonIndexed() : g)))!.translate(x, b.min[1], z);
};

/** Lleva el sitio de un impacto de la caja a la superficie redonda que se ve. */
export const settle = (arena: Arena, p: Vec, normal: Vec): { at: Vec; normal: Vec } => {
  const e = 0.002,
    same = { at: p, normal },
    b = normal[1]
      ? undefined
      : arena.boxes.find(b => p.every((v, i) => v > b.min[i]! - e && v < b.max[i]! + e) && roundOf(b, arena));
  if (!b) return same;
  const kind = roundOf(b, arena)!;
  if (kind === 'drums') {
    if (p[1] < b.min[1] + TRAY) return same;
    const { r, at } = drums(b);
    let best = Infinity,
      out = same;
    for (const [x, z] of at) {
      const dx = p[0] - x,
        dz = p[2] - z,
        d = Math.hypot(dx, dz),
        gap = Math.abs(d - r);
      if (d > 1e-6 && gap < best) {
        best = gap;
        const n: Vec = [dx / d, 0, dz / d];
        out = { at: [x + n[0] * (r - 0.012), p[1], z + n[2] * (r - 0.012)], normal: n };
      }
    }
    return out;
  }
  const r = kind === 'pillar' ? PILLAR : CASE,
    inner = p.map((v, i) =>
      kind === 'pillar' && i === 1 ? v : Math.min(b.max[i]! - r, Math.max(b.min[i]! + r, v)),
    ) as Vec,
    d = p.map((v, i) => v - inner[i]!) as Vec,
    long = Math.hypot(...d);
  if (long < 1e-6) return same;
  const n = d.map(v => v / long) as Vec;
  return { at: inner.map((v, i) => v + n[i]! * r) as Vec, normal: n };
};
