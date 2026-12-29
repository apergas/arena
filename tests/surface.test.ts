import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeArena } from '../sim/map.ts';
import { ROOF, stopShot, surfaceAt } from '../view/surface.ts';

const { boxes, half } = makeArena();
test('cada sitio suena y salta como lo que es', () => {
  assert.equal(surfaceAt(boxes, [0, 0, 8]), 'concrete');
  assert.equal(surfaceAt(boxes, [0, 3, 0]), 'metal');
  assert.equal(surfaceAt(boxes, [20, 6, 5]), 'metal');
  assert.equal(surfaceAt(boxes, [-22, 5, 0]), 'concrete');
  assert.equal(surfaceAt(boxes, [10, 0.375, 10.9]), 'metal');
  assert.equal(surfaceAt(boxes, [10, 1, -6]), 'metal', 'el contenedor');
  assert.equal(surfaceAt(boxes, [10, 2.2, -5]), 'metal', 'el cofre de encima');
});
test('los tiros al aire acaban en el techo o en lo alto de la pared', () => {
  const up = stopShot([0, 1, 0], [10, 101, 0], half)!;
  assert.equal(up.to[1], ROOF);
  assert.deepEqual(up.normal, [0, -1, 0]);
  const side = stopShot([0, 6, 0], [-100, 40, 0], half)!;
  assert.equal(side.to[0], -half);
  assert.deepEqual(side.normal, [1, 0, 0]);
  assert.equal(stopShot([0, 1, 0], [3, 2, 0], half), null);
});
