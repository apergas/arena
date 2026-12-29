import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { makeArena } from '../sim/map.ts';
import { makeAtlas } from '../view/hall/atlas.ts';
import { makeDressing, makeShell } from '../view/hall/dressing.ts';
import { fitCrate, fitDress, partsOf } from '../view/hall/props.ts';
import { shellMeshes } from '../view/hall/shell.ts';

const read = async (name: string): Promise<T.Group> => {
  const b = readFileSync(join(import.meta.dirname, `../assets/${name}.glb`));
  return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer, ''))
    .scene;
};
const props = await read('props'),
  items = await read('items'),
  arena = makeArena();
const bounds = (shapes: T.BufferGeometry[]): T.Box3 =>
  shapes.reduce(
    (all, s) => all.union(new T.Box3().setFromBufferAttribute(s.attributes.position as T.BufferAttribute)),
    new T.Box3(),
  );

test('cada caja dibujada mide lo que su caja de las reglas', () => {
  const shell = makeShell(arena),
    patches = makeAtlas(shell, 2048),
    crates = shell.map((b, i) => ({ b, i })).filter(({ b }) => b.skin === 'container' || b.skin === 'planks');
  assert.equal(crates.length, arena.boxes.filter(b => b.kind === 'crate').length);
  for (const { b, i } of crates) {
    const g = fitCrate(props, b, 1.3, face => patches[i * 6 + face]!),
      box = bounds([g]);
    for (const k of [0, 1, 2]) {
      assert.ok(
        box.min.getComponent(k) > b.min[k]! - 0.002 && box.min.getComponent(k) < b.min[k]! + 0.01,
        `${b.skin} en ${b.min}: empieza en ${box.min.toArray()}`,
      );
      assert.ok(
        box.max.getComponent(k) < b.max[k]! + 0.002 && box.max.getComponent(k) > b.max[k]! - 0.01,
        `${b.skin} en ${b.min}: acaba en ${box.max.toArray()}`,
      );
    }
    // La luz de cada triángulo sale de un solo trozo de la suya.
    const uv = g.attributes.uv1!,
      own = patches.slice(i * 6, i * 6 + 6),
      e = 1e-5;
    for (let t = 0; t < uv.count; t += 3)
      assert.ok(
        own.some(p =>
          [t, t + 1, t + 2].every(
            v =>
              uv.getX(v) > p.u - e && uv.getX(v) < p.u + p.w + e && uv.getY(v) > p.v - e && uv.getY(v) < p.v + p.h + e,
          ),
        ),
        `${b.skin}: triángulo ${t / 3} con luz ajena`,
      );
  }
});
test('las piezas de cada piel se pueden unir en una sola malla', () => {
  const all = shellMeshes(arena, makeShell(arena), props),
    kind = (g: T.BufferGeometry): string => [g.index ? 'índice' : 'suelta', ...Object.keys(g.attributes).sort()].join();
  for (const skin of new Set(all.map(m => m.skin)))
    assert.equal(
      new Set(all.filter(m => m.skin === skin).map(m => kind(m.shape))).size,
      1,
      `${skin} mezcla mallas distintas`,
    );
});
test('focos, rejillas y abrazaderas no se salen de su hueco', () => {
  const some = makeDressing(arena).filter(d => ['lamp', 'grate', 'clamp'].includes(d.skin));
  assert.ok(some.length > 40);
  for (const d of some) {
    const box = bounds(fitDress(props, d, arena.half).map(p => p.shape));
    for (const k of [0, 1, 2])
      assert.ok(
        box.min.getComponent(k) > d.min[k]! - 0.006 && box.max.getComponent(k) < d.max[k]! + 0.006,
        `${d.skin} en ${d.min}: ${box.min.toArray()} a ${box.max.toArray()}`,
      );
  }
});
test('están todas las partes de la plataforma, el botiquín y el chaleco, y los modelos pesan poco', () => {
  const names = (root: T.Object3D, m: string): string[] =>
    partsOf(root, m)
      .map(p => p.part)
      .sort();
  assert.deepEqual(names(props, 'pad'), ['deck', 'glow', 'rim', 'steel']);
  assert.deepEqual(names(items, 'kit'), ['dark', 'red', 'steel', 'trim', 'white']);
  assert.deepEqual(names(items, 'vest'), ['belt', 'cloth', 'dark', 'flap', 'pouch', 'strap', 'web']);
  assert.ok(bounds(partsOf(props, 'pad').map(p => p.shape)).max.y < 0.07, 'la plataforma tropieza');
  for (const n of ['props', 'items'])
    assert.ok(readFileSync(join(import.meta.dirname, `../assets/${n}.glb`)).length < 1e6);
});
test('se ve la luz del foco desde abajo, y la de la plataforma entre sus placas', () => {
  const first = (model: string, x: number, up: number): string => {
    const ray = new T.Raycaster(new T.Vector3(x, -up, 0.013), new T.Vector3(0, up, 0));
    return partsOf(props, model)
      .flatMap(({ part, shape }) => ray.intersectObject(new T.Mesh(shape)).map(h => ({ part, far: h.distance })))
      .sort((a, b) => a.far - b.far)[0]!.part;
  };
  for (const x of [0.05, 0.15, 0.3]) assert.equal(first('bay', x, 1), 'glow');
  assert.equal(first('pad', 0.765, -1), 'glow');
  assert.equal(first('pad', 0.1, -1), 'glow');
  assert.equal(first('pad', 0.83, -1), 'rim');
  for (let x = 0.22; x < 0.72; x += 0.02) assert.notEqual(first('pad', x, -1), 'glow');
  assert.equal(first('pad', 0.18, -1), 'glow');
});
