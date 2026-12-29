import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BufferAttribute, BufferGeometry } from 'three';
import { around, covers } from '../sim/blocks.ts';
import { wall } from '../sim/game.ts';
import type { Vec } from '../sim/map.ts';
import { RUN, TICK, blocked, makeBody, move } from '../sim/move.ts';
import { makeNav, nearest, survey } from '../sim/nav.ts';
import { levelAt, makePlace, tablesOf } from '../sim/place.ts';
import type { Place } from '../sim/place.ts';
import { edgesOf } from '../sim/facade.ts';
import type { Solid } from '../sim/place.ts';
import { FOOD, booths, front, fronted, signs, stalls } from '../view/valencia/front.ts';
import { raise } from '../view/valencia/landmarks.ts';
import { makeProbe } from '../view/valencia/relief.ts';

const at = (file: string): string => join(import.meta.dirname, '../assets', file),
  real = JSON.parse(readFileSync(at('valencia.json'), 'utf8')) as Place,
  arena = makePlace(real),
  shells = real.shells ?? [];
interface Gltf {
  meshes: { name: string; primitives: { attributes: { POSITION: number }; indices: number }[] }[];
  accessors: { bufferView: number; count: number }[];
  bufferViews: { byteOffset?: number; byteStride?: number }[];
}
const file = readFileSync(at('plaza.glb')),
  size = file.readUInt32LE(12),
  glb = JSON.parse(file.subarray(20, 20 + size).toString()) as Gltf,
  bin = file.subarray(28 + size);
/** Los triángulos de una zona, tal y como se dibujan. */
const shape = (k: number): BufferGeometry => {
  const { attributes, indices } = glb.meshes[k]!.primitives[0]!,
    p = glb.bufferViews[glb.accessors[attributes.POSITION]!.bufferView]!.byteOffset ?? 0,
    q = glb.bufferViews[glb.accessors[indices]!.bufferView]!.byteOffset ?? 0,
    n = glb.accessors[indices]!.count,
    out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const v = bin.readUInt32LE(q + i * 4);
    for (let c = 0; c < 3; c++) out[i * 3 + c] = bin.readFloatLE(p + v * 12 + c * 4);
  }
  return new BufferGeometry().setAttribute('position', new BufferAttribute(out, 3));
};

/** Las tiendas de los locales, con sus cristales. */
const shops = booths(real).flatMap(l => [...l.faces.values()]);

test('a la plaza se baja y se sube corriendo, sin frenarse ni saltar', () => {
  for (const [from, yaw] of [
    [[-8, 0.001, 24], 0],
    [[-34, 0.001, -10], -Math.PI / 2],
    [[18, 0.001, -10], Math.PI / 2],
  ] as [Vec, number][]) {
    const b = makeBody([...from]);
    let low = 0,
      least = 99;
    for (let k = 0; k < 1.2 / TICK; k++) {
      move(b, { forward: 1, side: 0, jump: false, yaw }, arena);
      low = Math.min(low, b.pos[1]);
      if (k > 60) least = Math.min(least, Math.hypot(b.vel[0], b.vel[2]));
    }
    assert.ok(Math.abs(low + 0.45) < 0.02, `baja hasta ${low}`);
    assert.ok(least > RUN * 0.8, `al bajar frena hasta ${least}`);
    least = 99;
    for (let k = 0; k < 2 / TICK; k++) {
      move(b, { forward: 1, side: 0, jump: false, yaw: yaw + Math.PI }, arena);
      if (k > 60 && k < 1.2 / TICK) least = Math.min(least, Math.hypot(b.vel[0], b.vel[2]));
    }
    assert.ok(b.pos[1] > -0.02, `no sube: ${b.pos}`);
    assert.ok(least > RUN * 0.8, `al subir frena hasta ${least}`);
  }
});

test('Micalet y cimborrio están en su sitio real', () => {
  const mid = (r: [number, number][]) =>
    ([0, 1] as const).map(k => (Math.min(...r.map(p => p[k])) + Math.max(...r.map(p => p[k]))) / 2);
  for (const [zone, x, z] of [
    ['micalet', -36.65, 105.75],
    ['cimborrio', 21.85, 56.1],
  ] as const) {
    const [a, b] = mid(shells.filter(s => s.zone === zone).flatMap(s => s.rings[0]!));
    assert.ok(Math.hypot(a! - x, b! - z) < 0.5, `${zone}: ${a}, ${b}`);
  }
});

test('ningún edificio del modelo cierra una calle', () => {
  for (const [x, z] of [
    [78, -28],
    [69, -27],
    [55, 63],
    [51, 69],
    [60, -42],
    [-24, 62],
  ] as const)
    assert.ok(!blocked([x, 0.001, z], arena.boxes, arena.blocks), `${x}, ${z}`);
});

test('de la plaza de la Virgen a la de la Reina se va andando por la calle del Micalet, y también por las de los lados', () => {
  const nav = makeNav(arena),
    near = (x: number, z: number): number => nearest(nav, [x, 0, z]),
    { cost } = survey({ at: nav.at, links: nav.links.map(l => l.filter(k => !k.jump)) }, near(-8, 24));
  for (const [x, z] of [
    [-24, 62],
    [-38, 85],
    [-48, 105],
    [-30, 130],
    [-60, 135],
    [-50, 56],
    [-60, 92],
  ] as const) {
    const k = near(x, z),
      p = nav.at[k]!;
    assert.ok(Math.hypot(p[0] - x, p[2] - z) < 2.5 && Number.isFinite(cost[k]!), `no se llega a ${x}, ${z}`);
  }
  assert.ok(cost[near(-30, 130)]! < 120 * 20, `se da mucha vuelta: ${cost[near(-30, 130)]}`);
});

test('a la altura de una persona, nada del modelo sobresale 10 cm de lo que choca, ni se choca con el aire', () => {
  // Contra las paredes a las que se puede llegar. Lo que se ve puede estar más adentro, en el hueco de una puerta o de un escaparate.
  const probe = makeProbe(
      [...glb.meshes.flatMap((m, k) => (/^(square|cimborrio)_/.test(m.name) ? [] : [shape(k)])), ...shops],
      2,
    ),
    nav = makeNav(arena),
    bad: string[] = [],
    out = new Map<string, number>();
  let seen = 0;
  for (const s of shells)
    if (s.low === 0 && !s.walk)
      for (const r of s.rings)
        r.forEach((a, i) => {
          const b = r[(i + 1) % r.length]!,
            long = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (long < 0.3) return;
          const n = [(b[1] - a[1]) / long, -(b[0] - a[0]) / long] as const,
            parts = Math.max(1, Math.floor(long / 0.5));
          for (let k = 0; k < parts; k++)
            for (const y of [1, 1.7]) {
              const x = a[0] + ((b[0] - a[0]) * (k + 0.5)) / parts,
                z = a[1] + ((b[1] - a[1]) * (k + 0.5)) / parts,
                o: Vec = [x + n[0], y, z + n[1]],
                p = nav.at[nearest(nav, [o[0], 0, o[2]])]!;
              if (
                Math.hypot(p[0] - o[0], p[2] - o[2]) > 1.2 ||
                o[0] > 87 ||
                around(arena.blocks!, o[0], o[2]).some(q => q.low < y && q.high > y && covers(q, o[0], o[2], 0.05))
              )
                continue;
              const d: Vec = [-n[0], 0, -n[1]],
                hit = probe(o, d, 0, 3)?.t ?? 9,
                w = wall(o, d, arena.boxes, 3, arena.blocks).t;
              seen++;
              if (w - hit > 0.1 || hit - w > 0.6) {
                bad.push(
                  `${s.zone} ${x.toFixed(1)},${y},${z.toFixed(1)}: se ve a ${hit.toFixed(2)} y choca a ${w.toFixed(2)}`,
                );
                out.set(s.zone, (out.get(s.zone) ?? 0) + 1);
              }
            }
        });
  // Los poyos de los portales de la calle del Micalet chocan enteros: por encima, unos palmos de aire.
  assert.ok(seen > 1200, String(seen));
  assert.ok(
    bad.length < seen * 0.013,
    `${bad.length} de ${seen}, ${JSON.stringify([...out])}: ${bad.filter((_, i) => i % Math.ceil(bad.length / 25) === 0).join('\n')}`,
  );
});

test("a l'Almoina se sube por la rampa sin saltar, se pisa el agua y se sale", () => {
  const nav = makeNav(arena),
    near = (x: number, y: number, z: number): number => nearest(nav, [x, y, z]),
    top = near(63, 0.57, 0),
    pool = near(75, 0.79, 13);
  assert.ok(Math.abs(nav.at[top]![1] - 0.57) < 0.02 && Math.abs(nav.at[pool]![1] - 0.79) < 0.02);
  const walk = { at: nav.at, links: nav.links.map(l => l.filter(k => !k.jump)) },
    { cost } = survey(walk, near(-8, 0, 24));
  for (const k of [top, pool, near(85, 0.57, 5)]) assert.ok(Number.isFinite(cost[k]!), `no se llega a ${nav.at[k]}`);
  assert.ok(Number.isFinite(survey(walk, pool).cost[near(-8, 0, 24)]!));
});

test("a l'Almoina también se sube andando por sus tres escaleras", () => {
  for (const [x, z, yaw] of [
    [63, -10, Math.PI],
    [63, 28, 0],
    [52, -4, -Math.PI / 2],
  ] as const) {
    const b = makeBody([x, 0.001, z]);
    let up = false;
    for (let k = 0; k < 2 / TICK && !up; k++) {
      move(b, { forward: 1, side: 0, jump: false, yaw }, arena);
      up = b.ground && b.pos[1] > 0.55;
    }
    assert.ok(up, `por ${x},${z} se queda en ${b.pos}`);
  }
});

test('cada cosa está sobre su suelo', () => {
  for (const p of [...real.spawns, ...real.items])
    assert.ok(Math.abs(p.at[1] - levelAt(real, p.at[0], p.at[2])) < 0.011, p.at.join());
  assert.equal(levelAt(real, -8, -5), -0.45);
  assert.equal(levelAt(real, -8, 24), 0);
});

test('cada malla dice de qué es y trae color y dibujo', () => {
  const known = [
    'ashlar',
    'plaster',
    'stucco',
    'brick',
    'tile',
    'glaze',
    'slab',
    'wood',
    'iron',
    'glass',
    'pool',
    'paint',
    'floor',
    'mosaic',
    'pave',
  ];
  for (const m of glb.meshes) {
    assert.ok(known.includes(m.name.split('_').at(-1)!), m.name);
    for (const a of ['NORMAL', 'COLOR_0', 'TEXCOORD_0'])
      assert.ok(a in m.primitives[0]!.attributes, `${m.name} sin ${a}`);
  }
  assert.ok(glb.meshes.length < 170, String(glb.meshes.length));
});

test('los locales del modelo tienen interior, rótulo y nada que los tape', () => {
  const list = [...stalls(real)],
    words = signs(real),
    probe = makeProbe([...glb.meshes.map((_, k) => shape(k)), ...shops], 2),
    bad: string[] = [];
  let shut = 0;
  assert.ok(list.length > 60, String(list.length));
  for (const [o, { sign }] of list) {
    const word = words.get(o);
    if (word === undefined) shut++;
    else
      assert.ok(
        !tablesOf(real).some(
          p =>
            (p[0] - o.at[0]) * o.out[0] + (p[1] - o.at[1]) * o.out[1] > 0 &&
            Math.hypot(p[0] - o.at[0], p[1] - o.at[1]) < 6.5,
        ) || FOOD.includes(word),
        `local ${word} con terraza en ${o.at}`,
      );
    // Por la luna, a la altura de los ojos, lo primero que se ve está dentro del hueco. Y delante del rótulo no hay nada.
    const see = (y: number, d: number, far: number): number =>
      (probe([o.at[0] + o.out[0] * (d + far), y, o.at[1] + o.out[1] * (d + far)], [-o.out[0], 0, -o.out[1]], 0, far + 2)
        ?.t ?? 99) - far;
    const pane = see(1.75, 0, 0.5),
      board = see(sign.y + sign.h / 2, sign.d, 0.3);
    if (pane < -0.06 || pane > 0.2 || (word !== undefined && Math.abs(board) > 0.02))
      bad.push(`${o.at}: ${pane.toFixed(2)}, ${board.toFixed(2)}`);
  }
  assert.equal(bad.length, 0, bad.join(' | '));
  assert.ok(shut > 4 && shut < list.length / 3, `${shut} cerrados`);
});

test('donde se choca con una fachada se ve una fachada, también en las juntas con las casas', () => {
  const probe = makeProbe(
      [
        ...glb.meshes.map((_, k) => shape(k)),
        ...shops,
        ...[...front(real), ...raise(real)].flatMap(l => [...l.faces.values()]),
      ],
      2,
    ),
    bad: string[] = [];
  let seen = 0;
  for (const s of [
    ...shells.filter(
      s => s.low === 0 && !s.walk && Math.max(...s.rings[0]!.map(p => Math.max(Math.abs(p[1]), p[0]))) < 90,
    ),
    ...real.solids.filter(fronted),
  ])
    for (const e of edgesOf(s as Solid))
      if (e.long > 0.5)
        for (let k = 0.125; k < e.long; k += 0.25)
          for (const y of [1, 5, 10]) {
            const x = e.a[0] + ((e.b[0] - e.a[0]) * k) / e.long,
              z = e.a[1] + ((e.b[1] - e.a[1]) * k) / e.long,
              o: Vec = [x + e.out[0], y, z + e.out[1]];
            if (
              Math.max(Math.abs(x), Math.abs(z)) > 76 ||
              around(arena.blocks!, o[0], o[2]).some(q => q.low < y && q.high > y && covers(q, o[0], o[2], 0.05))
            )
              continue;
            const w = wall(o, [-e.out[0], 0, -e.out[1]], arena.boxes, 1.2, arena.blocks).t;
            if (w >= 1.2) continue;
            seen++;
            if (!probe(o, [-e.out[0], 0, -e.out[1]], 0, w + 3)) bad.push(`${x.toFixed(1)},${y},${z.toFixed(1)}`);
          }
  // Las basas de las jambas, que sobresalen un palmo, chocan como la jamba entera.
  assert.ok(seen > 5000, String(seen));
  assert.ok(
    bad.length < seen * 0.003,
    `${bad.length} de ${seen}: ${bad.filter((_, i) => i % Math.ceil(bad.length / 20) === 0).join(' ')}`,
  );
});

test('el patio de detrás del carrer dels Bordadors está cerrado, y la calle sigue abierta', () => {
  const nav = makeNav(arena),
    { cost } = survey(nav, nearest(nav, [0, levelAt(real, 0, 0), 0]));
  nav.at.forEach(([x, , z], i) =>
    assert.ok(!(x > -76 && x < -61 && z > 92 && z < 112) || !Number.isFinite(cost[i]!), `se llega a ${x}, ${z}`),
  );
  for (const [x, z] of [
    [-66, 88.5],
    [-72, 87],
    [-62.5, 45],
    [-69, 32],
  ] as const)
    assert.ok(Number.isFinite(cost[nearest(nav, [x, 0, z])]!), `no se llega a ${x}, ${z}`);
});
