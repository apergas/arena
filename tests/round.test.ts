import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { makeArena } from '../sim/map.ts';
import type { Vec } from '../sim/map.ts';
import { roundOf, roundShape, settle } from '../view/hall/round.ts';

const arena = makeArena(),
  round = arena.boxes.flatMap(b => {
    const kind = roundOf(b, arena);
    return kind ? [{ b, kind }] : [];
  });
test('hay pilares, bidones y cofres, y ninguno se sale de su caja', () => {
  assert.deepEqual([...new Set(round.map(r => r.kind))].sort(), ['case', 'drums', 'pillar']);
  assert.ok(round.every(({ b }) => (b.kind === 'wall' && b.max[1] < arena.top) || b.kind === 'crate'));
  for (const { b, kind } of round) {
    const box = new T.Box3().setFromBufferAttribute(roundShape(b, kind).attributes.position as T.BufferAttribute);
    for (const k of [0, 1, 2]) {
      assert.ok(
        box.min.getComponent(k) > b.min[k]! - 0.002 && box.max.getComponent(k) < b.max[k]! + 0.002,
        `${kind} en ${b.min}: de ${box.min.toArray()} a ${box.max.toArray()}`,
      );
      assert.ok(
        box.min.getComponent(k) < b.min[k]! + 0.05 && box.max.getComponent(k) > b.max[k]! - 0.05,
        `${kind} en ${b.min} se queda corto`,
      );
    }
  }
});
test('la marca de un tiro queda pegada a lo que se ve, y cerca de donde dio', () => {
  for (const { b, kind } of round) {
    const mesh = new T.Mesh(roundShape(b, kind), new T.MeshBasicMaterial({ side: T.DoubleSide })),
      h = b.max[1] - b.min[1],
      limit = kind === 'drums' ? 0.36 : kind === 'pillar' ? 0.25 : 0.18;
    for (const [axis, s] of [
      [0, 1],
      [0, -1],
      [2, 1],
      [2, -1],
    ] as const)
      for (let k = 0; k <= 20; k++) {
        const p: Vec = [0, b.min[1] + h * 0.5, 0],
          normal: Vec = [0, 0, 0],
          other = 2 - axis;
        p[axis] = s > 0 ? b.max[axis] : b.min[axis];
        p[other] = b.min[other]! + ((b.max[other]! - b.min[other]!) * k) / 20;
        normal[axis] = s;
        const spot = settle(arena, p, normal),
          n = new T.Vector3(...spot.normal),
          hit = new T.Raycaster(
            new T.Vector3(...spot.at).addScaledVector(n, 0.1),
            n.clone().negate(),
            0,
            0.2,
          ).intersectObject(mesh)[0];
        assert.ok(Math.abs(n.length() - 1) < 1e-6);
        assert.ok(
          hit && Math.abs(hit.distance - 0.1) < 0.02,
          `${kind} en ${p}: la marca flota ${hit ? hit.distance - 0.1 : 'sin nada detrás'}`,
        );
        assert.ok(Math.hypot(...p.map((v, i) => v - spot.at[i]!)) < limit, `${kind} en ${p}: se va lejos`);
      }
  }
});
test('en el suelo, las losas y las cajas rectas la marca no se mueve', () => {
  for (const [p, n] of [
    [
      [0, 0, 9],
      [0, 1, 0],
    ],
    [
      [5, 2.8, 0],
      [1, 0, 0],
    ],
    [
      [9, 0.6, -5],
      [-1, 0, 0],
    ],
  ] as [Vec, Vec][])
    assert.deepEqual(settle(arena, p, n), { at: p, normal: n });
});
