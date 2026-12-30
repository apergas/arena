/** Lo de la campaña que va en pantalla y se puede probar sin navegador: el progreso y la marca de destino. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { better, isOpen, readProgress } from '../view/screen/progress.ts';
import { pin } from '../view/screen/pin.ts';

test('el progreso se lee, y lo estropeado se ignora sin perder lo demás', () => {
  const good = { level: 'normal', time: 42.5 };
  assert.deepEqual(readProgress(JSON.stringify([good, null]), 3), [good, null, null]);
  for (const bad of [null, '', '{', '7', 'null', '{"0":1}', '"hola"'])
    assert.deepEqual(readProgress(bad, 2), [null, null], String(bad));
  const mixed = [good, { level: 'imposible', time: 3 }, { level: 'hard', time: -1 }, { level: 'hard' }, 5, good];
  assert.deepEqual(readProgress(JSON.stringify(mixed), 6), [good, null, null, null, null, good]);
  assert.deepEqual(readProgress('[{"level":"toString","time":1}]', 1), [null]);
  // Sobran misiones: se quitaron de la lista.
  assert.equal(readProgress(JSON.stringify([good, good, good]), 2).length, 2);
});

test('se guarda la dificultad más alta y el mejor tiempo, cada cosa por su lado', () => {
  const old = { level: 'normal', time: 50 } as const;
  assert.deepEqual(better(null, old), old);
  assert.deepEqual(better(old, { level: 'hard', time: 80 }), { level: 'hard', time: 50 });
  assert.deepEqual(better(old, { level: 'easy', time: 30 }), { level: 'normal', time: 30 });
});

test('cada misión abre la siguiente; si no se puede guardar, están todas abiertas', () => {
  const done = { level: 'easy', time: 9 } as const,
    open = (saves: boolean) => [0, 1, 2].map(i => isOpen([done, null, null], i, saves));
  assert.deepEqual(open(true), [true, true, false]);
  assert.deepEqual(open(false), [true, true, true]);
});

test('la marca va en su sitio si se ve, y si no, pegada al borde del lado que toca', () => {
  const at = (x: number, y: number, behind = false) => pin(x, y, behind, 1600, 900, 100);
  assert.deepEqual(at(0, 0), { x: 800, y: 450, off: false });
  assert.deepEqual(at(3, 0), { x: 1500, y: 450, off: true });
  assert.deepEqual(at(0, 5), { x: 800, y: 100, off: true });
  // Detrás, la proyección sale al revés: lo que está a la derecha da negativo.
  assert.deepEqual(at(-0.2, 0, true), { x: 1500, y: 450, off: true });
  for (const p of [at(0, 0, true), at(9, 9), at(-9, 2), at(1e-9, 0, true)])
    assert.ok(p.x >= 99.9 && p.x <= 1500.1 && p.y >= 99.9 && p.y <= 800.1 && p.off);
});
