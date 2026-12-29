import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeArena } from '../sim/map.ts';
import { makeAtlas } from '../view/hall/atlas.ts';

const { boxes } = makeArena(),
  SIZE = 2048,
  all = makeAtlas(boxes, SIZE);
test('cada cara tiene su trozo, dentro y con dos píxeles de margen', () => {
  assert.equal(all.length, boxes.length * 6);
  assert.equal(new Set(all.map(p => `${p.box}/${p.face}`)).size, all.length);
  const gap = 2 / SIZE - 1e-9;
  for (const p of all) assert.ok(p.w > 0 && p.h > 0 && p.u >= 0 && p.v >= 0 && p.u + p.w <= 1 && p.v + p.h <= 1);
  for (let i = 0; i < all.length; i++)
    for (let k = i + 1; k < all.length; k++) {
      const a = all[i]!,
        b = all[k]!;
      assert.ok(
        a.u + a.w + gap <= b.u || b.u + b.w + gap <= a.u || a.v + a.h + gap <= b.v || b.v + b.h + gap <= a.v,
        `se pisan ${i} y ${k}`,
      );
    }
});
