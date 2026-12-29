import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { around, covers } from '../sim/blocks.ts';
import { edgesOf, facades } from '../sim/facade.ts';
import { wall } from '../sim/game.ts';
import { BODY, TICK, blocked, makeBody, move } from '../sim/move.ts';
import { makeNav, nearest, reach, survey } from '../sim/nav.ts';
import { AWNING, SHADE, makePlace, plot, tablesOf } from '../sim/place.ts';
import type { Place } from '../sim/place.ts';
import { levelAt, matrixOf } from '../view/valencia/herd.ts';
import { Vector3 } from 'three';

const real = JSON.parse(readFileSync(join(import.meta.dirname, '../assets/valencia.json'), 'utf8')) as Place,
  arena = makePlace(real),
  yard = real.yard!,
  guards = real.guards!,
  of = (model: string) => yard.filter(p => p.model === model),
  nav = makeNav(arena);
const near = (x: number, z: number, y = 0): number => nearest(nav, [x, y, z]),
  { cost: home } = survey(nav, near(-8, 24));
/** Los dos huecos de la verja del Palau, al norte y al sur, y su centro. */
const GATES = [
    [-57.72, -43.42],
    [-61.42, -22.41],
  ] as const,
  MIDDLE = [-58, -34] as const;
const glb = (file: string) => {
  const b = readFileSync(join(import.meta.dirname, '../assets', file));
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as {
    nodes: { name: string; mesh: number }[];
    meshes: { primitives: { indices: number }[] }[];
    accessors: { count: number }[];
  };
};

const inRing = (r: [number, number][], x: number, z: number): boolean => {
  let on = false;
  r.forEach(([a, b], i) => {
    const [c, e] = r[(i + 1) % r.length]!;
    if (b > z !== e > z && x < ((c - a) * (z - b)) / (e - b) + a) on = !on;
  });
  return on;
};

test('los jardines y los muebles del modelo están enteros', () => {
  for (const [model, n] of [
    ['Seto', 128],
    ['Verja', 31],
    ['Pilar', 33],
    ['Banco', 3],
    ['Pino', 1],
    ['Rosal', 24],
    ['Limonero', 8],
    ['Naranjo_CopaAncha', 14],
    ['Naranjo_Alto', 11],
    ['Farola_CincoBrazos', 13],
    ['Terraza_Mesa', 30],
    ['Terraza_Sombrilla', 15],
    ['Jardinera_Madera_0', 15],
    ['Jardinera_Madera_1', 5],
  ] as const)
    assert.equal(of(model).length, n, model);
  assert.equal(yard.filter(p => p.model.startsWith('Palmera')).length, 16);
  assert.equal(yard.filter(p => p.model.startsWith('Terraza_Silla')).length, 60);
  assert.equal(guards.filter(g => g.kind === 'bars' && g.high < 0.8).length, 8, 'aparcabicis');
  assert.equal(guards.filter(g => g.kind === 'trunk').length, 4, 'el tronco del pino');
  assert.ok(
    real.solids.every(s => !['hedge', 'fence'].includes(s.kind) || s.high > 2.4 || !s.play),
    'ya no están los setos ni las vallas bajas de antes',
  );
});

test('el seto de la catedral sigue en la calle del Micalet, y por encima se ve y se dispara', () => {
  const row = of('Seto').filter(p => p.at[2] > 44 && p.at[0] < -5);
  assert.equal(row.length, 19);
  for (const [i, p] of row.entries())
    if (i > 1 && i < 14) {
      const [x, , z] = p.at,
        n = [-Math.sin(p.yaw), Math.cos(p.yaw)] as const,
        from: [number, number, number] = [x + n[0] * 1.2, 1.4, z + n[1] * 1.2],
        d: [number, number, number] = [-n[0], 0, -n[1]];
      assert.ok(wall(from, d, [], 1.6, arena.blocks).t >= 1.6, `tapa la vista en ${x},${z}`);
      assert.ok(wall([from[0], 0.4, from[2]], d, [], 1.6, arena.blocks).t < 1.6, `no choca en ${x},${z}`);
    }
});

test('por la verja no se pasa, pero se ve y se dispara', () => {
  for (const p of of('Verja')) {
    const [x, , z] = p.at,
      n = [-Math.sin(p.yaw), Math.cos(p.yaw)] as const,
      from: [number, number, number] = [x - n[0] * 0.9, 1.2, z - n[1] * 0.9],
      d: [number, number, number] = [n[0], 0, n[1]];
    assert.ok(wall(from, d, [], 1.8, arena.blocks).t >= 1.8, `un tiro se para en la verja de ${x},${z}`);
    assert.ok(wall([from[0], 0.2, from[2]], d, [], 1.8, arena.blocks).t < 1, 'el zócalo sí para');
    const start: [number, number, number] = [from[0], 0.001, from[2]];
    if (blocked(start, arena.boxes, arena.blocks)) continue;
    const b = makeBody(start),
      yaw = Math.atan2(-n[0], -n[1]);
    for (let k = 0; k < 2 / TICK; k++) move(b, { forward: 1, side: 0, jump: k % 60 < 5, yaw }, arena);
    const far = (b.pos[0] - x) * n[0] + (b.pos[2] - z) * n[1],
      along = Math.abs((b.pos[0] - x) * Math.cos(p.yaw) + (b.pos[2] - z) * Math.sin(p.yaw));
    assert.ok(far < 0 || along > 1.2 * p.size[0], `se salta la verja de ${x},${z}`);
  }
});

test('al jardín del Palau se entra andando por sus dos puertas', () => {
  const { cost } = survey({ at: nav.at, links: nav.links.map(l => l.filter(k => !k.jump)) }, near(-57.7, -46));
  assert.ok(Number.isFinite(cost[near(...MIDDLE)]!));
  for (const [x, z] of GATES) {
    assert.ok(
      !around(arena.blocks!, x, z).some(b => b.high > 0.15 && b.low < 1.9 && covers(b, x, z, BODY.half)),
      `la puerta ${x},${z} está tapada`,
    );
    for (const side of [-1.6, 1.6]) assert.ok(Number.isFinite(cost[near(x, z + side)]!), `no se pasa por ${x},${z}`);
  }
});

test('de los jardines, de los parterres y del agua se sale siempre', () => {
  const back: number[][] = nav.at.map(() => []);
  nav.links.forEach((l, i) => {
    for (const k of l) back[k.to]!.push(i);
  });
  const seen = new Set([near(-8, 24)]),
    next = [...seen];
  while (next.length)
    for (const k of back[next.pop()!]!)
      if (!seen.has(k)) {
        seen.add(k);
        next.push(k);
      }
  const lost = nav.at.filter((_, i) => Number.isFinite(home[i]!) && !seen.has(i));
  assert.deepEqual(lost, []);
  for (const p of of('Rosal')) assert.ok(Number.isFinite(home[near(p.at[0], p.at[2])]!));
});

test('al corro de bancos de la Escolanía se entra andando, y por su verja baja se dispara', () => {
  const { cost } = survey({ at: nav.at, links: nav.links.map(l => l.filter(k => !k.jump)) }, near(16, -26));
  assert.ok(Number.isFinite(cost[near(30, -26.3)]!));
  const low = guards.filter(g => g.kind === 'bars' && g.high > 0.8);
  assert.equal(low.length, 23);
  assert.ok(wall([20, 0.6, -22], [1, 0, 0], [], 3.5, arena.blocks).t >= 3.5, 'la verja para un tiro');
  const b = makeBody([20.6, 0.001, -22]);
  for (let k = 0; k < 1 / TICK; k++) move(b, { forward: 1, side: 0, jump: false, yaw: -Math.PI / 2 }, arena);
  assert.ok(b.pos[0] < 22.4, `atraviesa la verja: ${b.pos}`);
});

test('los maceteros de las palmeras cubren a quien se agacha tras ellos, y entre ellos se pasa', () => {
  for (const p of yard.filter(q => q.model.startsWith('Palmera'))) {
    const [x, y, z] = p.at;
    assert.ok(wall([x - 2, y + 0.5, z], [1, 0, 0], [], 3, arena.blocks).t < 1.7, `no para nada en ${x},${z}`);
  }
  assert.ok(Number.isFinite(home[near(-8, -44.5)]!));
});

test('nada de lo que se anda queda tapado: puertas y locales de la plaza', () => {
  for (const s of real.stalls ?? []) {
    const x = s.at[0] + s.out[0] * 1.2,
      z = s.at[1] + s.out[1] * 1.2;
    if (Math.max(Math.abs(x), Math.abs(z)) > 70) continue;
    assert.ok(
      !guards.some(g => g.low < 1.8 && g.high > 0.2 && inRing(g.rings[0]!, x, z)),
      `un mueble delante del local de ${s.at}`,
    );
  }
});

test('los contenedores van en pocos grupos repartidos, contra paredes sin nada y lejos de los monumentos', () => {
  const bins = real.props.filter(p => ['organic', 'plastic', 'paper', 'glass'].includes(p.kind));
  assert.equal(new Set(bins.map(b => b.kind)).size, 4);
  assert.ok(bins.length >= 9 && bins.length <= 20, `${bins.length}`);
  for (const a of bins)
    for (const b of bins) {
      const d = Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]);
      assert.ok(a === b || (d > 1.6 && (d < 8 || d > 25)), 'ni pisados ni grupos juntos');
    }
  const low = facades(real).filter(o => o.near && o.y < 3.4),
    marks = real.solids.filter(s => s.mark && s.low < 3).flatMap(edgesOf);
  for (const {
    at: [x, z],
    yaw,
    kind,
  } of bins) {
    for (const o of low) {
      const dx = x - o.at[0],
        dz = z - o.at[1],
        ahead = dx * o.out[0] + dz * o.out[1],
        side = Math.abs(dx * o.out[1] - dz * o.out[0]);
      assert.ok(ahead < -0.5 || ahead > 3 || side > o.w / 2 + 0.8, `${kind} de ${x},${z} delante de ${o.kind}`);
    }
    for (const e of marks) {
      const u = [(e.b[0] - e.a[0]) / e.long, (e.b[1] - e.a[1]) / e.long] as const,
        k = Math.max(0, Math.min(e.long, (x - e.a[0]) * u[0] + (z - e.a[1]) * u[1]));
      assert.ok(
        Math.hypot(x - e.a[0] - u[0] * k, z - e.a[1] - u[1] * k) > 5,
        `${kind} de ${x},${z} contra un monumento`,
      );
    }
    const ring = plot([x, z], yaw, 0.5, 1.6);
    assert.ok(
      ring.slice(2).every(([p, q]) => !blocked([p, 0.01, q], arena.boxes, arena.blocks)),
      `delante de ${x},${z}`,
    );
  }
});

test('por debajo de sombrillas y toldos se pasa', () => {
  assert.ok(tablesOf(real).length > 30);
  assert.ok(real.props.some(p => p.kind === 'awning'));
  assert.ok(SHADE.low > BODY.height + 0.2 && AWNING.steps.every(s => s[2] > BODY.height + 0.2));
  for (const p of of('Terraza_Sombrilla'))
    assert.ok(
      [
        [0.8, 0.9],
        [-0.8, 0.9],
        [0.9, -1.3],
        [-0.9, -1.3],
        [0, 1.1],
        [0, -1.1],
      ].some(([u, v]) => !blocked([p.at[0] + u!, 0.01, p.at[2] + v!], arena.boxes, arena.blocks)),
      `bajo la sombrilla de ${p.at}`,
    );
  for (const p of real.props)
    if (p.kind === 'awning') {
      const x = p.at[0] - Math.sin(p.yaw) * 1.4,
        z = p.at[1] + Math.cos(p.yaw) * 1.4;
      assert.ok(!blocked([x, 0.01, z], arena.boxes, arena.blocks), `bajo el toldo de ${p.at}`);
    }
});

test('de cerca, todo el detalle; de lejos o a la espalda, el mínimo', () => {
  assert.equal(levelAt(3, true, [14, 42, Infinity]), 0);
  assert.equal(levelAt(20, true, [14, 42, Infinity]), 1);
  assert.equal(levelAt(90, true, [14, 42, Infinity]), 2);
  assert.equal(levelAt(3, false, [14, 42, Infinity]), 2);
  const v = new Vector3(0, 0, 1).applyMatrix4(matrixOf({ at: [5, 0, 5], yaw: Math.PI / 2 }));
  assert.ok(Math.hypot(v.x - 4, v.z - 5) < 1e-6, 'gira como los choques');
});

test('los modelos de la calle están todos y son ligeros', () => {
  const s = glb('street.glb'),
    p = glb('plants.glb'),
    weigh = (g: typeof s, name: string): number => {
      const n = g.nodes.find(n => n.name === name);
      assert.ok(n, `falta ${name}`);
      return g.meshes[n.mesh]!.primitives.reduce((t, q) => t + g.accessors[q.indices]!.count / 3, 0);
    };
  for (const n of [
    'Envases',
    'Papel',
    'Organica',
    'Vidrio',
    'Mesa_Marmol',
    'Mesa_Teca',
    'Silla_Aluminio',
    'Silla_Trenzada',
    'Sombrilla',
    'Toldo',
    'Banco',
    'Pilar',
    'Verja',
  ])
    assert.ok(weigh(s, n) <= 9000, n);
  for (const n of ['Naranjo_Alto', 'Naranjo_CopaAncha', 'Limonero']) {
    assert.ok(weigh(p, `${n}_0`) < 36000);
    assert.ok(weigh(p, `${n}_1`) < 10500);
    assert.ok(weigh(p, `${n}_2`) < 2600);
  }
  for (const n of ['Seto', 'Rosal']) assert.ok(weigh(p, `${n}_0`) < 4000 && weigh(p, `${n}_1`) < 1400);
});

test('las plantas nuevas traen tres detalles, cada uno más ligero', () => {
  const y = glb('yard.glb'),
    weigh = (name: string, k: number): number =>
      y.nodes
        .filter(n => n.name.startsWith(`${name}__${k}__`))
        .reduce(
          (t, n) => t + y.meshes[n.mesh]!.primitives.reduce((s, q) => s + y.accessors[q.indices]!.count / 3, 0),
          0,
        );
  for (const n of ['Palmera_1', 'Palmera_2', 'Palmera_3', 'Jardinera_Madera_0', 'Jardinera_Madera_1', 'Pino']) {
    const [a, b, c] = [0, 1, 2].map(k => weigh(n, k)) as [number, number, number];
    assert.ok(c > 500 && c < b * 0.6 && b < a * 0.8, `${n}: ${a}, ${b}, ${c}`);
  }
  const known = [
    'losas',
    'mosaic',
    'pave',
    'setts',
    'earth',
    'bark',
    'leaf',
    'slab',
    'plaster',
    'ashlar',
    'stucco',
    'wood',
    'iron',
    'paint',
    'glass',
    'fall',
    'foam',
    'gleam',
  ];
  for (const n of y.nodes) assert.ok(known.includes(n.name.split('_').at(-1)!), n.name);
});

test('pegado a la verja por dentro, un bot encuentra cómo salir', () => {
  let tried = 0,
    wrong = 0;
  for (const p of of('Verja')) {
    const u = [-Math.sin(p.yaw), Math.cos(p.yaw)] as const,
      side = Math.sign((MIDDLE[0] - p.at[0]) * u[0] + (MIDDLE[1] - p.at[2]) * u[1]),
      at: [number, number, number] = [p.at[0] + u[0] * side * 0.75, 0.001, p.at[2] + u[1] * side * 0.75];
    if (blocked(at, arena.boxes, arena.blocks)) continue;
    tried++;
    // Anda hacia el punto que cree el bueno, como cuando un bot se ve parado; si al rato no ha llegado, vuelve a elegir.
    const b = makeBody(at);
    let there = false;
    const own = nav.at[reach(nav, arena, at)]!;
    if (((own[0] - p.at[0]) * u[0] + (own[2] - p.at[2]) * u[1]) * side < 0) wrong++;
    for (let n = 0; n < 6 && !there; n++) {
      const to = nav.at[reach(nav, arena, b.pos)]!;
      for (let k = 0; k < 0.8 / TICK && !there; k++) {
        const dx = to[0] - b.pos[0],
          dz = to[2] - b.pos[2];
        there = Math.hypot(dx, dz) < 0.5 && Math.abs(to[1] - b.pos[1]) < 0.3;
        move(b, { forward: 1, side: 0, jump: k < 6, yaw: Math.atan2(-dx, -dz) }, arena);
      }
    }
    assert.ok(there, `en la verja de ${p.at} se queda en ${b.pos}`);
  }
  assert.ok(tried > 20, String(tried));
  assert.ok(wrong < 2, `${wrong} eligen de primeras un punto de fuera`);
});
