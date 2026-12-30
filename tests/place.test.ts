import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { convert, furnish } from '../scripts/place.ts';
import type { Element, Plan } from '../scripts/place.ts';
import type { Shells } from '../scripts/shells.ts';
import { cutBlocks } from '../sim/blocks.ts';
import type { Arena } from '../sim/map.ts';
import { BODY, RUN, TICK, blocked, makeBody, move } from '../sim/move.ts';
import { makeNav, nearest, survey } from '../sim/nav.ts';
import { makePlace, seam } from '../sim/place.ts';
import type { Place } from '../sim/place.ts';
import { isGun } from '../sim/weapons.ts';

const plan: Plan = {
  name: 'Prueba',
  centre: { lat: 39.476275, lon: -0.375195 },
  half: 30,
  far: 40,
  seed: 42,
  date: '2026-01-01',
};
const east = 111320 * Math.cos((plan.centre.lat * Math.PI) / 180),
  geo = (x: number, z: number): { lat: number; lon: number } => ({
    lat: plan.centre.lat - z / 110950,
    lon: plan.centre.lon + x / east,
  });
const ring = (x0: number, z0: number, x1: number, z1: number) => [
  geo(x0, z0),
  geo(x1, z0),
  geo(x1, z1),
  geo(x0, z1),
  geo(x0, z0),
];
let id = 1;
const way = (geometry: ReturnType<typeof ring>, tags: Record<string, string>): Element => ({
  type: 'way',
  id: id++,
  geometry,
  tags,
});
const small = (): Element[] => {
  id = 1;
  return [
    way(ring(8, -20, 20, -8), { building: 'yes', height: '11' }),
    way(ring(-20, -20, -8, -8), { building: 'yes', 'building:levels': '4' }),
    way(ring(-20, 8, -8, 20), { building: 'yes' }),
    way(ring(26, 5, 40, 15), { building: 'yes', height: '9' }),
    {
      type: 'relation',
      id: id++,
      tags: { building: 'yes', height: '8' },
      members: [
        { type: 'way', role: 'outer', geometry: ring(6, 8, 20, 22) },
        { type: 'way', role: 'inner', geometry: ring(10, 12, 16, 18) },
      ],
    },
    way(ring(-2, -20, 2, -16), { building: 'yes' }),
    way(ring(-2, -20, 2, -16), { 'building:part': 'yes', 'building:levels': '2', 'building:min_level': '1' }),
    { type: 'node', id: id++, ...geo(0, 5), tags: { natural: 'tree' } },
  ];
};
const real = JSON.parse(readFileSync(join(import.meta.dirname, '../assets/valencia.json'), 'utf8')) as Place;

test('los datos pasan a metros, con el norte hacia -z, y cada altura sale de lo que se sabe', () => {
  const d = convert(small(), plan),
    at = (x: number, z: number) =>
      d.solids.find(s => s.kind === 'house' && s.rings[0]!.some(p => Math.hypot(p[0] - x, p[1] - z) < 0.02))!;
  assert.equal(at(8, -20).high, 11);
  assert.equal(at(-20, -20).high, 12);
  const guess = at(-20, 8).high;
  assert.ok([9, 12, 15].includes(guess), String(guess));
  assert.equal(d.guessed, 1);
  assert.equal(at(6, 8).rings.length, 2, 'con su patio');
  assert.equal(at(-2, -20).low, 3, 'por debajo del arco se pasa');
  assert.deepEqual(d.poles, [{ at: [0, 5], kind: 'tree' }]);
  assert.equal(at(26, 5).play, true, 'el que corta el borde también choca');
});

test('los mismos datos y la misma semilla dan el mismo mapa', () => {
  const make = (seed: number): string => JSON.stringify(furnish(convert(small(), { ...plan, seed })).place);
  assert.equal(make(42), make(42));
  assert.notEqual(make(42), make(7));
  assert.equal(
    JSON.stringify(convert([...small()].reverse(), plan)),
    JSON.stringify(convert(small(), plan)),
    'da igual el orden en que lleguen',
  );
});

test('del mapa no se sale: donde no hay edificio en el borde hay valla', () => {
  const d = convert(small(), plan),
    a = makePlace(d);
  let seed = 5;
  const dice = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let k = 0; k < 40; k++) {
    const b = makeBody([0, 0, 0]);
    let yaw = dice() * 6.28;
    for (let j = 0; j < 1200; j++) {
      if (j % 100 === 0) yaw += dice() * 1.6 - 0.8;
      move(b, { forward: 1, side: 0, jump: dice() < 0.5, yaw }, a);
    }
    assert.ok(Math.max(Math.abs(b.pos[0]), Math.abs(b.pos[2])) < plan.half, b.pos.join());
  }
});

test('dos fachadas seguidas de edificios distintos se recorren sin engancharse', () => {
  for (let k = 0; k < 16; k++)
    for (const jog of [0, 0.08]) {
      const a = (k * Math.PI) / 8 + 0.05,
        t = [Math.cos(a), Math.sin(a)] as const,
        n = [Math.sin(a), -Math.cos(a)] as const,
        put = (u: number, v: number): [number, number] => [t[0] * u - n[0] * v, t[1] * u - n[1] * v];
      const blocks = seam(
        [0, 1, 2, 3].flatMap(i => {
          const s = i % 2 ? jog : 0;
          return cutBlocks(
            [[put(i * 7 - 14, s), put(i * 7 - 7, s), put(i * 7 - 7, 9), put(i * 7 - 14, 9)]],
            0,
            12,
            'house',
            false,
          );
        }),
      );
      const arena: Arena = {
          boxes: [{ kind: 'floor', min: [-60, -1, -60], max: [60, 0, 60] }],
          pads: [],
          spawns: [],
          half: 60,
          top: 50,
          blocks,
        },
        out = BODY.half * (Math.abs(n[0]) + Math.abs(n[1])) + 0.02;
      const b = makeBody([n[0] * out - t[0] * 13, 0, n[1] * out - t[1] * 13]),
        yaw = Math.atan2(-(t[0] - n[0] * 0.3), -(t[1] - n[1] * 0.3));
      let least = 99;
      for (let j = 0; j < 2.4 / TICK; j++) {
        move(b, { forward: 1, side: 0, jump: false, yaw }, arena);
        if (j > 60) least = Math.min(least, Math.hypot(b.vel[0], b.vel[2]));
      }
      assert.ok(least > RUN * 0.8, `a ${a} rad y con saliente ${jog} frena hasta ${least}`);
    }
});

test('en Valencia se llega andando de cada aparición a todo, y nada está dentro de un muro', () => {
  const a = makePlace(real),
    nav = makeNav(a);
  assert.equal(real.spawns.length, 8);
  assert.equal(real.items.length, 13);
  assert.ok(nav.at.length > 4000, String(nav.at.length));
  for (const s of real.spawns) {
    const { cost } = survey(nav, nearest(nav, s.at));
    for (const p of [...real.spawns, ...real.items]) {
      assert.ok(!blocked([p.at[0], p.at[1] + 0.001, p.at[2]], a.boxes, a.blocks), p.at.join());
      assert.ok(Number.isFinite(cost[nearest(nav, p.at)]!), `de ${s.at} a ${p.at}`);
    }
  }
  for (const i of real.items)
    if (isGun(i.kind)) for (const s of real.spawns) assert.ok(Math.hypot(i.at[0] - s.at[0], i.at[2] - s.at[2]) > 6);
});

test('los edificios de Valencia están donde dice OpenStreetMap', t => {
  let text = '';
  try {
    text = readFileSync(join(import.meta.dirname, '../assets/source/valencia/osm.json'), 'utf8');
  } catch {
    t.skip('sin los datos originales');
    return;
  }
  const all = (JSON.parse(text) as { elements: Element[] }).elements,
    corners = real.solids.flatMap(s => s.rings.flat()),
    models = JSON.parse(
      readFileSync(join(import.meta.dirname, '../assets/source/virgen/shells.json'), 'utf8'),
    ) as Shells;
  let seen = 0;
  /** Lejos de lo que el modelo de la plaza sustituye: ahí el mapa ya no manda. */
  const kept = (x: number, z: number): boolean =>
    !models.prints.some(p => {
      const r = p.rings[0]!,
        xs = r.map(q => q[0]),
        zs = r.map(q => q[1]);
      return x > Math.min(...xs) - 4 && x < Math.max(...xs) + 4 && z > Math.min(...zs) - 4 && z < Math.max(...zs) + 4;
    }) && !models.shells.some(s => s.walk && s.rings[0]!.some(q => Math.hypot(q[0] - x, q[1] - z) < 6));
  for (const e of all)
    if (e.type === 'way' && e.tags?.building && e.geometry)
      for (const g of e.geometry) {
        const x = (g.lon - real.centre.lon) * 111320 * Math.cos((real.centre.lat * Math.PI) / 180),
          z = -(g.lat - real.centre.lat) * 110950;
        if (Math.max(Math.abs(x), Math.abs(z)) > real.half || !kept(x, z)) continue;
        seen++;
        const d = Math.min(...corners.map(c => Math.hypot(c[0] - x, c[1] - z)));
        if (d > 0.05)
          assert.ok(
            real.solids.some(s =>
              s.rings.some(r =>
                r.some(([a, b], i) => {
                  const [c, f] = r[(i + 1) % r.length]!,
                    n = Math.hypot(c - a, f - b),
                    u = ((x - a) * (c - a) + (z - b) * (f - b)) / n;
                  return u > 0 && u < n && Math.abs((x - a) * (f - b) - (z - b) * (c - a)) / n < 0.05;
                }),
              ),
            ),
            `esquina a ${d.toFixed(2)} m`,
          );
      }
  assert.ok(seen > 80, String(seen));
});
