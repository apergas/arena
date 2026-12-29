import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cutBlocks } from '../sim/blocks.ts';
import { wall } from '../sim/game.ts';
import type { Arena, Vec } from '../sim/map.ts';
import { BODY, RUN, TICK, blocked, makeBody, move } from '../sim/move.ts';
import type { Body, Input } from '../sim/move.ts';
import { makeNav, nearest, survey } from '../sim/nav.ts';

type Ring = [number, number][];
const still: Input = { forward: 0, side: 0, jump: false, yaw: 0 };
const turn = (ring: Ring, a: number, x = 0, z = 0): Ring =>
  ring.map(([p, q]) => [x + p * Math.cos(a) - q * Math.sin(a), z + p * Math.sin(a) + q * Math.cos(a)]);
const rect = (w: number, d: number): Ring => [
  [-w / 2, -d / 2],
  [w / 2, -d / 2],
  [w / 2, d / 2],
  [-w / 2, d / 2],
];
/** Suelo liso con los edificios que se digan. */
const town = (rings: Ring[], high = 12, half = 60): Arena => ({
  boxes: [{ kind: 'floor', min: [-half, -1, -half], max: [half, 0, half] }],
  pads: [],
  spawns: [],
  half,
  top: 50,
  blocks: rings.flatMap(r => cutBlocks([r], 0, high, 'house', high < 3)),
});
const run = (b: Body, a: Arena, secs: number, input: (k: number) => Partial<Input>, each?: () => void): Body => {
  for (let k = 0; k < secs / TICK; k++) {
    move(b, { ...still, ...input(k) }, a);
    each?.();
  }
  return b;
};
const inside = (b: Body, a: Arena): boolean => blocked(b.pos, a.boxes, a.blocks);
const L: Ring = [
  [0, 0],
  [12, 0],
  [12, 5],
  [5, 5],
  [5, 12],
  [0, 12],
];
/** Barrio inventado: plaza en medio, calles torcidas, una manzana que se rodea, un edificio en L y un callejón. */
const barrio = town([
  turn(rect(16, 10), 0.3, -22, -18),
  turn(rect(14, 12), 0.3, -24, 6),
  turn(rect(12, 18), 0.72, 22, -16),
  turn(L, 0.72, 18, 10),
  turn(rect(4, 16), 0.3, 0, 32),
  turn(rect(4, 16), 0.3, 7.5, 34),
  turn(rect(11, 3), 0.3, 1, 43),
]);

test('partir un edificio conserva su superficie, con patio y con entrantes', () => {
  const area = (r: Ring): number =>
    Math.abs(
      r.reduce((s, [x, z], i) => {
        const [p, q] = r[(i + 1) % r.length]!;
        return s + x * q - p * z;
      }, 0),
    ) / 2;
  const sum = (rings: Ring[]): number => cutBlocks(rings, 0, 9, 'house', false).reduce((s, b) => s + area(b.base), 0);
  assert.ok(Math.abs(sum([L]) - 95) < 1e-6, String(sum([L])));
  assert.ok(Math.abs(sum([[...L].reverse()]) - 95) < 1e-6);
  assert.ok(Math.abs(sum([rect(20, 20), rect(8, 6)]) - 352) < 1e-6, String(sum([rect(20, 20), rect(8, 6)])));
  for (const b of cutBlocks([turn(rect(20, 20), 0.4), turn(rect(8, 6), 0.4)], 0, 9, 'house', false))
    for (const [x, z] of b.base)
      for (const s of b.sides) assert.ok(s.x * x + s.z * z <= s.at + 1e-6, 'cada trozo es convexo');
});

test('contra una fachada en cualquier ángulo no se entra y se conserva lo que va a lo largo', () => {
  for (let k = 0; k < 24; k++)
    for (const v of [10, 13, 20])
      for (const lean of [0.3, 0.8, 1.3]) {
        const a = (k * Math.PI) / 12 + 0.01,
          arena = town([turn(rect(60, 6), a)]),
          n: [number, number] = [-Math.sin(a), Math.cos(a)],
          t: [number, number] = [Math.cos(a), Math.sin(a)];
        const b = makeBody([n[0] * 3.9 - t[0] * 8, 1, n[1] * 3.9 - t[1] * 8]);
        b.vel = [
          (t[0] * Math.cos(lean) - n[0] * Math.sin(lean)) * v,
          0,
          (t[1] * Math.cos(lean) - n[1] * Math.sin(lean)) * v,
        ];
        run(
          b,
          arena,
          0.25,
          () => ({}),
          () => assert.ok(!inside(b, arena), `dentro a ${a} rad y ${v} m/s`),
        );
        const along = b.vel[0] * t[0] + b.vel[2] * t[1];
        assert.ok(Math.abs(along - v * Math.cos(lean)) < v * 0.05, `a ${a} rad: ${along} de ${v * Math.cos(lean)}`);
        assert.ok(b.vel[0] * n[0] + b.vel[2] * n[1] > -0.01, 'no sigue empujando contra la pared');
      }
});

test('por la junta entre dos trozos se pasa sin frenar', () => {
  for (let k = 0; k < 16; k++) {
    // Una fachada larga con salientes por detrás: sale partida en muchos trozos.
    const a = (k * Math.PI) / 8 + 0.07,
      comb: Ring = [
        [-30, 0],
        [30, 0],
        [30, 5],
        [20, 5],
        [20, 9],
        [10, 9],
        [10, 4],
        [-5, 4],
        [-5, 8],
        [-18, 8],
        [-18, 3],
        [-30, 3],
      ],
      arena = town([turn(comb, a)]);
    const t: [number, number] = [Math.cos(a), Math.sin(a)],
      n: [number, number] = [Math.sin(a), -Math.cos(a)],
      out = BODY.half * (Math.abs(n[0]) + Math.abs(n[1])) + 0.02;
    const b = makeBody([n[0] * out - t[0] * 26, 0, n[1] * out - t[1] * 26]),
      yaw = Math.atan2(-(t[0] - n[0] * 0.3), -(t[1] - n[1] * 0.3));
    let least = 99;
    run(b, arena, 0.6, () => ({ forward: 1, yaw }));
    run(
      b,
      arena,
      3.5,
      () => ({ forward: 1, yaw }),
      () => {
        least = Math.min(least, Math.hypot(b.vel[0], b.vel[2]));
        assert.ok(!inside(b, arena));
      },
    );
    assert.ok(least > RUN * 0.85, `a ${a} rad frena hasta ${least}`);
  }
});

test('dando vueltas y saltando contra todo nunca se entra en un edificio ni se sale del suelo', () => {
  let seed = 7;
  const dice = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let k = 0; k < 60; k++) {
    const b = makeBody([dice() * 8 - 4, 0, dice() * 8 - 4]);
    let yaw = dice() * 6.28;
    if (inside(b, barrio)) continue;
    for (let j = 0; j < 12; j++) {
      yaw += dice() * 3 - 1.5;
      const jump = dice() < 0.5,
        side = dice() < 0.3 ? 1 : 0;
      run(
        b,
        barrio,
        1,
        () => ({ forward: 1, side, jump, yaw }),
        () => assert.ok(!inside(b, barrio), b.pos.join()),
      );
      if (Math.abs(b.pos[0]) > 55 || Math.abs(b.pos[2]) > 55) break;
    }
  }
});

test('en un rincón se para sin temblar', () => {
  for (const a of [0, 0.3, 0.72, 1.1]) {
    const arena = town([turn(L, a)]),
      to = turn([[5, 5]], a)[0]!,
      from = turn([[9, 9]], a)[0]!,
      b = makeBody([from[0], 0, from[1]]),
      yaw = Math.atan2(-(to[0] - from[0]), -(to[1] - from[1]));
    run(b, arena, 1.5, () => ({ forward: 1, yaw }));
    const at = [...b.pos];
    let far = 0;
    run(
      b,
      arena,
      1,
      () => ({ forward: 1, yaw }),
      () => {
        far = Math.max(far, Math.hypot(b.pos[0] - at[0]!, b.pos[2] - at[2]!));
      },
    );
    assert.ok(far < 0.02, `con ${a} rad se mueve ${far}`);
  }
});

test('a un bordillo alto se sube andando y a una caja torcida, saltando', () => {
  const curb = town([turn(rect(6, 6), 0.5)], 0.5),
    crate = town([turn(rect(6, 6), 0.5)], 1.2),
    go = (a: Arena, jump: boolean): number => run(makeBody([0, 0, 8]), a, 0.8, () => ({ forward: 1, jump })).pos[1];
  assert.ok(Math.abs(go(curb, false) - 0.5) < 0.01, String(go(curb, false)));
  assert.ok(go(crate, false) < 0.01);
  let top = 0;
  const b = makeBody([0, 0, 8]);
  run(
    b,
    crate,
    1.2,
    () => ({ forward: 1, jump: b.pos[2] < 6.2 }),
    () => {
      if (b.ground) top = Math.max(top, b.pos[1]);
    },
  );
  assert.ok(Math.abs(top - 1.2) < 0.01, String(top));
});

test('un tiro para en la pared torcida, con la dirección de su cara, y no la atraviesa', () => {
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6 + 0.1,
      arena = town([turn(rect(40, 6), a)]),
      n: Vec = [-Math.sin(a), 0, Math.cos(a)],
      hit = wall([n[0] * 13, 1.6, n[2] * 13], [-n[0], 0, -n[2]], arena.boxes, 120, arena.blocks);
    assert.ok(Math.abs(hit.t - 10) < 1e-6, String(hit.t));
    assert.ok(Math.hypot(hit.normal![0] - n[0], hit.normal![2] - n[2]) < 1e-6);
    assert.equal(
      wall([n[0] * 13, 14, n[2] * 13], [-n[0], 0, -n[2]], arena.boxes, 120, arena.blocks).t,
      120,
      'por encima pasa',
    );
  }
  const down = wall([0, 20, 0], [0, -1, 0], [], 120, town([rect(4, 4)]).blocks);
  assert.equal(down.t, 8);
  assert.deepEqual(down.normal, [0, 1, 0]);
});

test('en un barrio torcido hay caminos por toda la calle y ninguno por las azoteas', () => {
  const nav = makeNav(barrio);
  assert.ok(
    nav.at.every(p => p[1] < 0.1),
    'nadie anda por las azoteas',
  );
  const { cost } = survey(nav, nearest(nav, [0, 0, 0])),
    lost = nav.at.filter((_, i) => !Number.isFinite(cost[i]!));
  assert.ok(lost.length < nav.at.length * 0.01, `${lost.length} de ${nav.at.length} sin camino`);
});

test('mirar solo las casillas del camino da lo mismo que mirar todos los bloques', () => {
  let seed = 3;
  const dice = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const blocks = Array.from({ length: 160 }, () => {
    const x = dice() * 120 - 60,
      z = dice() * 120 - 60,
      r = 1 + dice() * 9,
      a = dice() * 6,
      low = dice() < 0.3 ? 2 : 0;
    return cutBlocks(
      [
        [0, 1, 2, 3].map((k): [number, number] => [
          x + Math.cos(a + (k * Math.PI) / 2) * r,
          z + Math.sin(a + (k * Math.PI) / 2) * r,
        ]),
      ],
      low,
      low + 1 + dice() * 9,
      'house',
      false,
    );
  }).flat();
  for (let k = 0; k < 3000; k++) {
    const o: Vec = [dice() * 130 - 65, dice() * 4, dice() * 130 - 65],
      a = dice() * 6.3,
      up = k % 5 ? dice() * 0.4 - 0.2 : 0,
      n = Math.hypot(1, up),
      d: Vec = k % 50 ? [Math.cos(a) / n, up / n, Math.sin(a) / n] : [k % 100 ? 1 : 0, 0, k % 100 ? 0 : -1];
    const all = Math.min(100, ...blocks.map(b => wall(o, d, [], 100, [b]).t));
    assert.ok(Math.abs(wall(o, d, [], 100, blocks).t - all) < 1e-9, `${o} ${d}`);
  }
});
