import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePicker } from '../view/sound/takes.ts';

test('no repite la misma toma seguida, usa todas y no mezcla sonidos', () => {
  let s = 1;
  const pick = makePicker(() => (s = (s * 16807) % 2147483647) / 2147483647),
    seen = new Set<number>();
  let last = -1;
  for (let k = 0; k < 200; k++) {
    const n = pick('step', 4);
    assert.ok(Number.isInteger(n) && n >= 0 && n < 4);
    assert.notEqual(n, last);
    last = n;
    seen.add(n);
    pick('shot', 3);
  }
  assert.equal(seen.size, 4);
  assert.equal(pick('solo', 1), 0);
  assert.equal(pick('solo', 1), 0);
});
