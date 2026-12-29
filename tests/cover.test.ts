/** La portada y la carga por mapa, sin navegador. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { MAPS } from '../sim/maps.ts';
import { decode, textOf } from '../view/blocks.ts';
import type { Page } from '../view/blocks.ts';

const root = join(import.meta.dirname, '..');

test('cada mapa tiene su imagen de portada, y entre todas no pesan de más', () => {
  let size = 0;
  for (const name of Object.keys(MAPS)) {
    const file = join(root, `assets/cover/${name}.webp`);
    assert.ok(existsSync(file), `falta la portada de ${name}: node scripts/covers.ts`);
    size += statSync(file).size;
  }
  assert.ok(size / Object.keys(MAPS).length < 4e5);
});

test('por la web llega antes lo de la nave que lo de Valencia', () => {
  const [first, last] = readFileSync(join(root, 'view/assets.ts'), 'utf8').split('// Solo Valencia.\n');
  assert.ok(last);
  for (const file of ['squad.glb', 'props.glb', 'light.jpg', 'sheet_map.jpg']) assert.ok(first!.includes(file), file);
  for (const file of ['plaza.glb', 'yard.glb', 'fountain.glb', 'day.jpg', 'water.ogg'])
    assert.ok(!first!.includes(file), file);
});

const page = (blocks: Record<string, { nextSibling: unknown; textContent: string }>): Page => ({
  readyState: 'loading',
  getElementById: id =>
    blocks[id] ? { ...blocks[id], childNodes: [{ length: blocks[id].textContent.length }], remove: () => {} } : null,
});

test('un bloque a medio llegar se espera, y uno que falta se dice', async () => {
  const blocks: Record<string, { nextSibling: unknown; textContent: string }> = {},
    p = page(blocks);
  let got = '',
    letters = 0;
  const wait = textOf('a', n => (letters = n), p).then(t => (got = t));
  blocks.a = { nextSibling: null, textContent: 'med' };
  await new Promise(ok => setTimeout(ok, 120));
  assert.equal(got, '');
  assert.equal(letters, 3);
  blocks.a = { nextSibling: {}, textContent: 'medio' };
  assert.equal(await wait, 'medio');
  const lost = textOf('b', undefined, p);
  p.readyState = 'complete';
  await assert.rejects(lost, /Falta «b»/);
});

test('los bytes salen igual con el lector del navegador y sin él', () => {
  const bytes = Uint8Array.from({ length: 1000 }, (_, i) => (i * 37) % 256),
    text = Buffer.from(bytes).toString('base64'),
    holder = Uint8Array as unknown as { fromBase64?: unknown },
    fast = holder.fromBase64;
  assert.deepEqual(decode(text), bytes);
  holder.fromBase64 = undefined;
  try {
    assert.deepEqual(decode(text), bytes);
  } finally {
    holder.fromBase64 = fast;
  }
});
