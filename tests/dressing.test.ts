import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeArena } from '../sim/map.ts';
import { makeDressing } from '../view/hall/dressing.ts';

const arena = makeArena(),
  all = makeDressing(arena),
  OUT = 0.1 + 1e-6;
test('ningún adorno sobresale más de 10 cm, salvo por encima de las paredes', () => {
  assert.ok(all.length > 40, 'el mapa sigue pelado');
  for (const d of all)
    assert.ok(
      d.min[1] >= arena.top ||
        arena.boxes.some(
          b => d.min.every((v, i) => v >= b.min[i]! - OUT) && d.max.every((v, i) => v <= b.max[i]! + OUT),
        ),
      `${d.skin} en ${d.min}`,
    );
});
test('los adornos son simétricos, como el mapa', () => {
  const key = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, s: string): string =>
      [x0, x1, y0, y1, z0, z1].map(v => (v + 0).toFixed(3).replace('-0.000', '0.000')).join() + s,
    set = new Set(all.map(d => key(d.min[0], d.max[0], d.min[1], d.max[1], d.min[2], d.max[2], d.skin)));
  for (const d of all)
    assert.ok(
      set.has(key(-d.max[0], -d.min[0], d.min[1], d.max[1], -d.max[2], -d.min[2], d.skin)),
      `sin gemelo: ${d.skin} en ${d.min}`,
    );
});
