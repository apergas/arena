/** Coloca los modelos de `props.glb`, hechos con scripts/sculta/props.sculta: cada nodo se llama <modelo>_<parte>. */
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Patch } from './atlas.ts';
import type { Dress, Shell } from './dressing.ts';

export interface Part {
  part: string;
  shape: T.BufferGeometry;
}
/** Las partes de un modelo, sueltas y ya en su sitio, solo con posición y normal. */
export const partsOf = (root: T.Object3D, model: string): Part[] => {
  const all: Part[] = [];
  root.updateMatrixWorld(true);
  root.traverse(o => {
    const m = o as T.Mesh;
    if (!m.isMesh || !o.name.startsWith(`${model}_`)) return;
    const from = m.geometry,
      shape = new T.BufferGeometry();
    for (const n of ['position', 'normal']) shape.setAttribute(n, from.attributes[n]!.clone());
    shape.setIndex(from.index!.clone());
    all.push({ part: o.name.slice(model.length + 1), shape: shape.applyMatrix4(m.matrixWorld) });
  });
  if (!all.length) throw new Error(`Falta el modelo ${model}`);
  return all;
};

export const crateModel = (b: { min: number[]; max: number[] }): string =>
  b.max[0]! - b.min[0]! > 1.5
    ? b.max[2]! - b.min[2]! > 1.7
      ? 'contA'
      : 'contB'
    : b.max[1]! - b.min[1]! > 1.05
      ? 'crateB'
      : 'crateA';

/** Qué trozo de malla está unido a cuál: así cada tabla se trata por separado. */
const pieces = (at: T.BufferAttribute): number[][] => {
  const up: number[] = [],
    seen = new Map<string, number>(),
    top = (i: number): number => {
      while (up[i] !== i) i = up[i] = up[up[i]!]!;
      return i;
    };
  const id = Array.from({ length: at.count }, (_, i) => {
    const k = `${Math.round(at.getX(i) * 1e4)},${Math.round(at.getY(i) * 1e4)},${Math.round(at.getZ(i) * 1e4)}`;
    let n = seen.get(k);
    if (n === undefined) {
      n = up.length;
      up.push(n);
      seen.set(k, n);
    }
    return n;
  });
  for (let i = 0; i < id.length; i += 3) for (const k of [1, 2]) up[top(id[i + k]!)] = top(id[i]!);
  const out = new Map<number, number[]>();
  for (let i = 0; i < id.length; i += 3) {
    const k = top(id[i]!);
    out.set(k, [...(out.get(k) ?? []), i]);
  }
  return [...out.values()];
};
/** Centro y dirección larga de una pieza. */
const grain = (at: T.BufferAttribute, tris: number[]): { mid: T.Vector3; long: T.Vector3 } => {
  const p = new T.Vector3(),
    mid = new T.Vector3(),
    all = tris.flatMap(i => [i, i + 1, i + 2]);
  for (const i of all) mid.add(p.fromBufferAttribute(at, i));
  mid.divideScalar(all.length);
  let far = 0;
  const long = new T.Vector3(1, 0, 0);
  for (const i of all) {
    p.fromBufferAttribute(at, i).sub(mid);
    if (p.length() > far) {
      far = p.length();
      long.copy(p);
    }
  }
  const next = new T.Vector3();
  for (let k = 0; k < 40; k++) {
    next.set(0, 0, 0);
    for (const i of all) {
      p.fromBufferAttribute(at, i).sub(mid);
      next.addScaledVector(p, p.dot(long));
    }
    long.copy(next).normalize();
  }
  return { mid, long };
};

/** La textura de tablas trae nueve, y la primera junta, aquí. */
const BOARDS = 9,
  SEAM = 62 / 1024;
/** El modelo de una caja o de un contenedor en el sitio de su caja: con la luz ya calculada para ella y lo hundido, más oscuro. */
export const fitCrate = (
  root: T.Object3D,
  b: Shell,
  span: number,
  patch: (face: number) => Patch,
): T.BufferGeometry => {
  // El gemelo del otro lado del mapa va girado media vuelta, como todo lo demás.
  const joined = mergeGeometries(partsOf(root, crateModel(b)).map(p => p.shape)),
    mid = b.min.map((v, i) => (v + b.max[i]!) / 2);
  if (mid[0]! < 0) joined.rotateY(Math.PI);
  return clad(joined.translate(mid[0]!, b.min[1], mid[2]!), b, span, patch);
};
/** Da a una malla, que ya está en su sitio, la textura y la luz de la caja que sustituye. Si trae color, lo oscurece donde se hunde. */
export const clad = (
  joined: T.BufferGeometry,
  b: Shell,
  span: number,
  patch: (face: number) => Patch,
  round = false,
): T.BufferGeometry => {
  const g = joined.index ? joined.toNonIndexed() : joined,
    own = g.attributes.color,
    at = g.attributes.position as T.BufferAttribute,
    uv = new Float32Array(at.count * 2),
    uv1 = new Float32Array(at.count * 2),
    other = new Float32Array(at.count * 3),
    smooth = g.attributes.normal!,
    colour = new Float32Array(at.count * 3);
  const p = new T.Vector3(),
    q = new T.Vector3(),
    r = new T.Vector3(),
    n = new T.Vector3(),
    side = new T.Vector3(),
    wood = b.skin === 'planks';
  /** Lo hundido que está un punto respecto a una cara: +x, -x, +y, -y, +z, -z. */
  const deep = (v: T.Vector3, face: number): number => {
    const a = face >> 1,
      x = v.getComponent(a);
    return face % 2 ? x - b.min[a]! : b.max[a]! - x;
  };
  const groups = wood ? pieces(at) : [Array.from({ length: at.count / 3 }, (_, i) => i * 3)];
  groups.forEach((tris, piece) => {
    const { mid: centre, long } = wood ? grain(at, tris) : { mid: p, long: n };
    for (const i of tris) {
      p.fromBufferAttribute(at, i);
      q.fromBufferAttribute(at, i + 1).sub(p);
      r.fromBufferAttribute(at, i + 2).sub(p);
      n.crossVectors(q, r).normalize();
      const middle = new T.Vector3()
        .fromBufferAttribute(at, i)
        .addScaledVector(q, 1 / 3)
        .addScaledVector(r, 1 / 3);
      // Coge la luz de la cara que tiene más cerca y más de frente. La de abajo no la ve nadie.
      let face = 2,
        best = -Infinity;
      for (const f of [0, 1, 2, 4, 5]) {
        const s = n.getComponent(f >> 1) * (f % 2 ? -1 : 1) - deep(middle, f) * 3;
        if (s > best) {
          best = s;
          face = f;
        }
      }
      // En lo redondo, un costado coge la luz de dos caras y pasa poco a poco de una a otra.
      let next = -1;
      if (round) {
        const s = [0, 1, 2].map(k => smooth.getX(i + k)).reduce((a, b) => a + b),
          t = [0, 1, 2].map(k => smooth.getZ(i + k)).reduce((a, b) => a + b);
        if (n.y > 0.7) face = 2;
        else {
          face = s < 0 ? 1 : 0;
          next = t < 0 ? 5 : 4;
        }
      }
      const axis = n.toArray().reduce((m, v, k, a) => (Math.abs(v) > Math.abs(a[m]!) + 1e-6 ? k : m), 0);
      if (wood) side.crossVectors(n, long).normalize();
      for (let k = i; k < i + 3; k++) {
        const v = new T.Vector3().fromBufferAttribute(at, k),
          part = (a: number): number =>
            Math.min(1, Math.max(0, (v.getComponent(a) - b.min[a]!) / (b.max[a]! - b.min[a]!)));
        const spot = (face: number): [number, number] => {
          const l = patch(face),
            [s, t] =
              face < 2
                ? [face ? part(2) : 1 - part(2), part(1)]
                : face === 2
                  ? [part(0), 1 - part(2)]
                  : [face === 4 ? part(0) : 1 - part(0), part(1)];
          return [l.u + s * l.w, l.v + t * l.h];
        };
        uv1.set(spot(face), k * 2);
        if (next >= 0) {
          const nx = smooth.getX(k) ** 2,
            nz = smooth.getZ(k) ** 2;
          other.set([...spot(next), nz / Math.max(1e-6, nx + nz)], k * 3);
        }
        const near = Math.min(...[0, 1, 2, 4, 5].map(f => Math.max(0, deep(v, f)))),
          shade = wood ? 1 - 0.72 * Math.min(1, near / 0.036) ** 1.5 : 1 - 0.34 * Math.min(1, near / 0.05);
        for (const c of [0, 1, 2]) colour[k * 3 + c] = shade * (own ? own.getComponent(k, c) : 1);
        if (wood) {
          v.sub(p.copy(centre));
          const across = Math.min(0.46, Math.max(-0.46, v.dot(side) / (span / BOARDS)));
          uv[k * 2] = SEAM + (((piece * 4) % BOARDS) + 0.5 + across) / BOARDS;
          uv[k * 2 + 1] = v.dot(long) / span + piece * 0.37;
        } else {
          const x = v.x - b.min[0],
            y = v.y - b.min[1],
            z = v.z - b.min[2];
          uv[k * 2] = (axis === 0 ? z : x) / span;
          uv[k * 2 + 1] = (axis === 1 ? z : y) / span;
        }
      }
    }
  });
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setAttribute('uv1', new T.BufferAttribute(uv1, 2));
  g.setAttribute('color', new T.BufferAttribute(colour, 3));
  g.setAttribute('other', new T.BufferAttribute(other, 3));
  return g;
};

/** Focos, rejillas y abrazaderas: el modelo que toca, girado hacia dentro de la nave. */
export const fitDress = (root: T.Object3D, d: Dress, half: number): Part[] => {
  const size = d.max.map((v, i) => v - d.min[i]!),
    [x, y, z] = d.min.map((v, i) => (v + d.max[i]!) / 2) as [number, number, number];
  if (d.skin === 'lamp') {
    const long = Math.max(size[0]!, size[2]!),
      turn = size[2]! > size[0]! ? Math.PI / 2 : 0;
    return partsOf(root, long < 1 ? 'bay' : long < 2.2 ? 'tubeA' : 'tubeB').map(({ part, shape }) => ({
      part,
      shape: shape.rotateY(turn).translate(x, d.min[1], z),
    }));
  }
  // Contra qué pared está: z mínima, x mínima, z máxima o x máxima.
  const wall = [d.min[2] + half, d.min[0] + half, half - d.max[2], half - d.max[0]].findIndex(v => Math.abs(v) < 1e-6),
    at: [number, number] = [
      [x, -half],
      [-half, z],
      [x, half],
      [half, z],
    ][wall] as [number, number];
  // La abrazadera tiene el origen en el centro del tubo; la rejilla, abajo.
  return partsOf(root, d.skin).map(({ part, shape }) => ({
    part,
    shape: shape.rotateY((wall * Math.PI) / 2).translate(at[0], d.skin === 'clamp' ? y : d.min[1], at[1]),
  }));
};
