import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STRIDE, TOP_PACE, gait } from '../view/fight/gait.ts';

const near = (a: number, b: number, e = 1e-6): void => assert.ok(Math.abs(a - b) < e, `${a} no es ${b}`);
/** Lo que avanza el pie apoyado por segundo con esa mezcla. */
const pace = (g: ReturnType<typeof gait>): number =>
  Math.abs(g.beat) * (g.walk * STRIDE.walk + g.jog * STRIDE.jog + g.sprint * STRIDE.sprint);

test('los pies van a la velocidad del cuerpo, a cualquier paso', () => {
  for (const s of [0.3, 0.975, 2, 5.357, 7, 8.25, 10, TOP_PACE]) near(pace(gait(0, -s, 0, false)), s);
});
test('por encima del tope la zancada no se acelera más', () => near(pace(gait(0, -20, 0, false)), TOP_PACE));
test('las mezclas suman uno y quieto no da pasos', () => {
  for (const s of [0, 0.5, 3, 9]) {
    const g = gait(0, -s, 0, false);
    near(g.idle + g.walk + g.jog + g.sprint, 1);
  }
  const g = gait(0, 0, 0, false);
  near(g.idle, 1);
  near(g.beat, 0);
});
test('las piernas giran hacia donde va', () => {
  near(gait(0, -10, 0, false).turn, 0);
  near(gait(-10, 0, 0, false).turn, Math.PI / 2);
  near(gait(10, 0, 0, false).turn, -Math.PI / 2);
  const b = gait(0, 10, 0, false);
  assert.equal(b.back, true);
  assert.ok(b.beat < 0);
  near(Math.sin(b.turn), 0);
  // Mirando a la izquierda (90°) y yendo a la izquierda, va de frente.
  near(gait(-10, 0, Math.PI / 2, false).turn, 0);
});
test('yendo justo de lado no cambia de adelante a atrás en cada paso', () => {
  for (const s of [-0.3, 0.3]) {
    assert.equal(gait(-10, s, 0, false).back, false);
    assert.equal(gait(-10, s, 0, true).back, true);
  }
});
