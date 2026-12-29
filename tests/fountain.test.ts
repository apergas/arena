import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BufferAttribute, BufferGeometry } from 'three';
import { wall } from '../sim/game.ts';
import type { Vec } from '../sim/map.ts';
import { TICK, blocked, makeBody, move } from '../sim/move.ts';
import { FOUNTAIN, levelAt, makePlace } from '../sim/place.ts';
import type { Place } from '../sim/place.ts';
import { markOn, middleOf } from '../view/valencia/fountain.ts';
import { makeProbe } from '../view/valencia/relief.ts';

const at = (file: string): string => join(import.meta.dirname, '../assets', file),
  real = JSON.parse(readFileSync(at('valencia.json'), 'utf8')) as Place,
  arena = makePlace(real),
  [cx, cz] = middleOf(real)!,
  /** El suelo de la plaza, hundido. */ low = levelAt(real, cx, cz);
interface Gltf {
  nodes: { name: string; mesh?: number }[];
  meshes: { primitives: { attributes: { POSITION: number }; indices: number }[] }[];
  accessors: { bufferView: number; byteOffset?: number; count: number; componentType: number }[];
  bufferViews: { byteOffset?: number }[];
}
const file = readFileSync(at('fountain.glb')),
  size = file.readUInt32LE(12),
  glb = JSON.parse(file.subarray(20, 20 + size).toString()) as Gltf,
  bin = file.subarray(28 + size);
/** Los triángulos de una pieza, ya en su sitio de la plaza. */
const shape = (name: string): BufferGeometry => {
  const { attributes, indices } = glb.meshes[glb.nodes.find(n => n.name === name)!.mesh!]!.primitives[0]!,
    from = (i: number): number =>
      (glb.bufferViews[glb.accessors[i]!.bufferView]!.byteOffset ?? 0) + (glb.accessors[i]!.byteOffset ?? 0),
    { count, componentType } = glb.accessors[indices]!,
    p = from(attributes.POSITION),
    q = from(indices),
    out = new Float32Array(count * 3);
  for (let k = 0; k < count; k++) {
    const v = componentType === 5125 ? bin.readUInt32LE(q + k * 4) : bin.readUInt16LE(q + k * 2);
    for (let c = 0; c < 3; c++) out[k * 3 + c] = bin.readFloatLE(p + v * 12 + c * 4) + [cx, low, cz][c]!;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(out, 3));
  return g;
};
const solid = ['Bronce', 'Cobre', 'Marmol', 'Vetas', 'Piedra'].map(shape),
  probe = makeProbe(solid, 0.5),
  settle = markOn(solid, [cx, cz], low);

test('la fuente trae todas sus piezas, el sitio de sus ocho chorros y no se pasa de triángulos', () => {
  for (const name of ['Bronce', 'Cobre', 'Marmol', 'Vetas', 'Piedra', 'Caida', 'Lamina', 'Espuma'])
    assert.ok(
      glb.nodes.some(n => n.name === name),
      name,
    );
  assert.equal(glb.nodes.filter(n => n.name.startsWith('Onda')).length, 8);
  const n = glb.meshes.reduce((s, m) => s + glb.accessors[m.primitives[0]!.indices]!.count / 3, 0);
  assert.ok(n > 100000 && n < 180000, String(n));
  assert.equal(real.props.filter(p => p.kind === 'girl').length, 8);
});

test('lo que se ve de la fuente y lo que choca están en el mismo sitio', () => {
  let seen = 0;
  for (const [y, slack] of (
    [
      [0.2, 0.1],
      [1.2, 0.25],
      [2.4, 0.35],
      [3.2, 0.35],
    ] as const
  ).map(([h, s]) => [h + low, s] as const))
    for (let k = 0; k < 180; k++) {
      const a = (k * Math.PI) / 90,
        o: Vec = [cx + Math.cos(a) * 11, y, cz + Math.sin(a) * 8],
        d: Vec = [cx - o[0], 0, cz - o[2]],
        n = Math.hypot(d[0], d[2]);
      d[0] /= n;
      d[2] /= n;
      const w = wall(o, d, arena.boxes, n, arena.blocks),
        hit = probe(o, d, 0, n);
      if (!hit || w.t >= n) continue;
      seen++;
      const x = o[0] + d[0] * hit.t,
        z = o[2] + d[2] * hit.t;
      // La pieza que se ve, si no choca, es un cántaro o un brazo: queda a un palmo de lo que sí.
      let near = Math.abs(w.t - hit.t) < slack;
      for (let i = 0; i < 16 && !near; i++)
        near = blocked(
          [x + Math.cos((i * Math.PI) / 8) * slack, y, z + Math.sin((i * Math.PI) / 8) * slack],
          arena.boxes,
          arena.blocks,
        );
      assert.ok(near, `a ${y} m de alto y ${k * 2} grados se ve a ${hit.t.toFixed(2)} y choca a ${w.t.toFixed(2)}`);
    }
  assert.ok(seen > 250, String(seen));
});

test('un tiro deja marca en el bronce y en la piedra, no en el agua, y no se mete con lo de fuera', () => {
  const shoot = (o: Vec, to: Vec) => {
      const n = Math.hypot(...to.map((v, i) => v - o[i]!)),
        d = to.map((v, i) => (v - o[i]!) / n) as Vec,
        w = wall(o, d, arena.boxes, 40, arena.blocks);
      return settle(o, o.map((v, i) => v + d[i]! * w.t) as Vec);
    },
    eye: Vec = [cx, 1.7 + low, cz + 11];
  const chest = shoot(eye, [cx + 1.1, 2.6 + low, cz]);
  assert.ok(chest && chest.at[1] > 2 + low && Math.abs(chest.at[2] - cz) < 1, 'el Turia');
  const rim = shoot(eye, [cx + 1, 0.2 + low, cz + 4.7]);
  assert.ok(rim && rim.at[1] < 0.46 + low, 'el vaso');
  assert.equal(shoot([cx + 1.6, 1.7 + low, cz + 6], [cx + 1.6, 0.3 + low, cz + 3.95]), null, 'el agua');
  assert.equal(settle(eye, [cx, 0.01 + low, cz + 8]), undefined);
  assert.equal(settle(eye, [cx + 20, 2, cz]), undefined);
});

test('en la fuente se entra andando, se vadea y se sale; al pedestal se sube de un salto', () => {
  const walk = (from: Vec, yaw: number, seconds: number, jump = false) => {
    const b = makeBody(from);
    let top = low;
    for (let k = 0; k < seconds / TICK; k++) {
      move(b, { forward: 1, side: 0, jump: jump && k % 60 < 5, yaw }, arena);
      if (b.ground) top = Math.max(top, b.pos[1]);
    }
    return { pos: b.pos, top };
  };
  const x = cx + 6.2,
    { pos, top } = walk([x, 0.001 + low, cz + 8], 0, 1.9);
  assert.ok(pos[2] < cz - 5, `se queda en ${pos}`);
  assert.ok(Math.abs(top - low - FOUNTAIN.basin.high) < 0.02, String(top));
  assert.ok(pos[1] < 0.05 + low);
  assert.ok(Math.abs(walk([cx - 1.4, 0.001 + low, cz + 8], 0, 2.5, true).top - low - FOUNTAIN.plinth.high) < 0.02);
});
