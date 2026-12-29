import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeArena } from '../sim/map.ts';
import type { Arena, Vec } from '../sim/map.ts';
import { BODY, CREEP, HOP_MAX, MAX, RUN, TICK, blocked, makeBody, move } from '../sim/move.ts';
import type { Body, Input } from '../sim/move.ts';

const arena = makeArena(),
  still: Input = { forward: 0, side: 0, jump: false, yaw: 0 };
const flat: Arena = {
  boxes: [{ kind: 'floor', min: [-500, -1, -500], max: [500, 0, 500] }],
  pads: [],
  spawns: [],
  half: 500,
  top: 50,
};
const run = (b: Body, a: Arena, secs: number, input: (k: number) => Partial<Input>): Body => {
  for (let k = 0; k < secs / TICK; k++) move(b, { ...still, ...input(k) }, a);
  return b;
};
const speed = (b: Body): number => Math.hypot(b.vel[0], b.vel[2]);
const near = (a: number, b: number, d: number, what = ''): void =>
  assert.ok(Math.abs(a - b) <= d, `${what} ${a} no está a ${d} de ${b}`);

test('corre a su velocidad en poco tiempo y se para en poco espacio', () => {
  const b = run(makeBody([0, 0, 0]), flat, 0.35, () => ({ forward: 1 }));
  near(speed(b), RUN, 0.5);
  assert.ok(b.pos[2] < 0, 'con yaw 0 avanza hacia -z');
  const z = b.pos[2];
  run(b, flat, 1, () => ({}));
  assert.equal(speed(b) < 0.01, true);
  assert.ok(z - b.pos[2] < 2, `resbala ${z - b.pos[2]}`);
});

test('en diagonal no se corre más', () =>
  near(speed(run(makeBody([0, 0, 0]), flat, 1, () => ({ forward: 1, side: 1 }))), RUN, 0.5));

test('un salto sube a las cajas de 1,2 y no a las de 1,5', () => {
  const b = run(makeBody([0, 0, 0]), flat, 0.1, () => ({}));
  let top = 0;
  run(b, flat, 0.7, k => {
    top = Math.max(top, b.pos[1]);
    return { jump: k < 5 };
  });
  assert.ok(top > 1.3 && top < 1.5, String(top));
});

test('encadenar saltos acelera hasta un tope, y soltar el salto lo pierde', () => {
  const b = run(makeBody([0, 0, 0]), flat, 0.5, () => ({ forward: 1 })),
    before = speed(b);
  run(b, flat, 2.2, () => ({ forward: 1, jump: true }));
  assert.ok(speed(b) > before + 1, `${before} y ${speed(b)}`);
  assert.ok(b.chain >= 2);
  run(b, flat, 10, () => ({ forward: 1, jump: true }));
  near(speed(b), HOP_MAX, 0.3);
  run(b, flat, 1.5, () => ({ forward: 1 }));
  near(speed(b), RUN, 0.5);
});

test('girando en el aire se gana más que yendo recto, sin pasar del máximo', () => {
  const b = run(makeBody([0, 0, 0]), flat, 0.5, () => ({ forward: 1 }));
  let yaw = 0,
    top = 0;
  run(b, flat, 20, k => {
    const right = Math.floor(k / 80) % 2 === 0;
    yaw += (right ? -1 : 1) * 2.2 * TICK;
    top = Math.max(top, speed(b));
    return { side: right ? 1 : -1, jump: true, yaw };
  });
  assert.ok(top > HOP_MAX && top <= MAX + 1e-6, String(top));
});

test('en el aire se gira hacia donde se mira sin perder velocidad', () => {
  const b = run(makeBody([0, 0, 0]), flat, 0.5, () => ({ forward: 1 }));
  move(b, { ...still, forward: 1, jump: true }, flat);
  const s = speed(b);
  let yaw = 0;
  run(b, flat, 0.5, () => {
    yaw = Math.min(0.8, yaw + 2 * TICK);
    return { forward: 1, yaw };
  });
  assert.ok(speed(b) > s - 0.3);
  near(Math.atan2(-b.vel[0], -b.vel[2]), 0.8, 0.25);
});

test('nadie aparece dentro de nada y todos tienen suelo', () => {
  for (const s of arena.spawns) {
    const at: Vec = [s.at[0], s.at[1] + 0.01, s.at[2]];
    assert.equal(blocked(at, arena.boxes), false, String(s.at));
    const b = run(makeBody(at), arena, 0.3, () => ({}));
    assert.ok(b.ground);
    near(b.pos[1], s.at[1], 0.01);
  }
});

test('las escaleras se suben corriendo y se bajan sin despegarse', () => {
  const b = run(makeBody([-10.2, 0.01, -8]), arena, 1.3, () => ({ forward: 1 }));
  near(b.pos[1], 3, 0.01, 'arriba');
  let loose = 0;
  run(b, arena, 1.4, () => {
    if (!b.ground) loose++;
    return { forward: 1, yaw: Math.PI };
  });
  near(b.pos[1], 0, 0.01, 'abajo');
  assert.equal(loose, 0);
  const c = run(makeBody([10, 3.01, -20.3]), arena, 1.3, () => ({ side: 1 }));
  near(c.pos[1], 6, 0.01, 'balcón alto');
});

test('las plataformas llevan a su destino aunque no se toque nada, desde cualquier punto de ellas', () => {
  for (const pad of arena.pads)
    for (const [dx, dz] of [
      [0, 0],
      [0.7, 0.7],
      [-0.7, 0.7],
      [0.7, -0.7],
      [-0.7, -0.7],
    ] as const) {
      const b = makeBody([pad.at[0] + dx, pad.at[1] + 0.01, pad.at[2] + dz]);
      let top = 0;
      run(b, arena, 0.1, () => ({}));
      assert.ok(b.launched >= 0);
      while (!b.ground && b.tick < 600) {
        move(b, still, arena);
        top = Math.max(top, b.pos[1]);
      }
      near(b.pos[1], pad.to[1], 0.01, 'altura');
      near(b.pos[0], pad.to[0], 0.3, 'x');
      near(b.pos[2], pad.to[2], 0.3, 'z');
      near(top, pad.apex, 0.2, 'cima');
    }
});

test('moviéndose a lo loco nadie se sale, se queda dentro de una caja ni se atasca', () => {
  let seed = 7;
  const rnd = (): number => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const heights = new Set<number>();
  for (const s of arena.spawns) {
    const b = makeBody([...s.at]);
    let i: Input = still,
      from: Vec = [...b.pos],
      far = 0;
    for (let k = 0; k < 60 / TICK; k++) {
      if (k % 50 === 0)
        i = {
          forward: rnd() < 0.8 ? 1 : -1,
          side: Math.floor(rnd() * 3) - 1,
          jump: rnd() < 0.6,
          yaw: i.yaw + (rnd() - 0.5) * 3,
        };
      move(b, i, arena);
      assert.ok(!blocked(b.pos, arena.boxes), `dentro de algo en ${b.pos}`);
      assert.ok(
        Math.abs(b.pos[0]) <= arena.half - BODY.half &&
          Math.abs(b.pos[2]) <= arena.half - BODY.half &&
          b.pos[1] >= 0 &&
          b.pos[1] < arena.top,
        `fuera: ${b.pos}`,
      );
      if (b.ground) heights.add(Math.round(b.pos[1]));
      far = Math.max(far, Math.hypot(b.pos[0] - from[0], b.pos[2] - from[2]));
      if (k % 1200 === 1199) {
        assert.ok(far > 1.5, `atascado en ${b.pos}`);
        from = [...b.pos];
        far = 0;
      }
    }
  }
  assert.ok(
    [0, 3, 6].every(h => heights.has(h)),
    `alturas pisadas: ${[...heights]}`,
  );
});

test('agachado va más despacio, y al soltar se levanta', () => {
  const b = run(makeBody([0, 0, 0]), flat, 1, () => ({ forward: 1, duck: true }));
  assert.equal(b.low, true);
  near(speed(b), RUN * CREEP, 0.3);
  run(b, flat, 0.5, () => ({ forward: 1 }));
  assert.equal(b.low, false);
  near(speed(b), RUN, 0.5);
});

test('agachado cabe donde de pie no, y allí no puede levantarse ni saltar', () => {
  const roof: Arena = { ...flat, boxes: [...flat.boxes, { kind: 'wall', min: [-5, 1.4, -6], max: [5, 3, -2] }] };
  const up = run(makeBody([0, 0, 0]), roof, 2, () => ({ forward: 1 }));
  assert.ok(up.pos[2] > -2);
  const b = run(makeBody([0, 0, 0]), roof, 0.9, () => ({ forward: 1, duck: true }));
  assert.ok(b.pos[2] < -2.5 && b.pos[2] > -6, String(b.pos[2]));
  run(b, roof, 0.3, () => ({ jump: true }));
  assert.equal(b.low, true);
  near(b.pos[1], 0, 0.01);
  run(b, roof, 2, () => ({ forward: 1 }));
  assert.equal(b.low, false);
  assert.ok(b.pos[2] < -6);
});

test('encadenar saltos con la tecla de agacharse no deja ir agachado a toda velocidad', () => {
  const b = run(makeBody([0, 0, 0]), flat, 0.5, () => ({ forward: 1 }));
  run(b, flat, 2, () => ({ forward: 1, jump: true, duck: true }));
  assert.equal(b.low, false);
});
