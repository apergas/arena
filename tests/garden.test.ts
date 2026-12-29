import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { around, covers } from '../sim/blocks.ts';
import { edgesOf, facades } from '../sim/facade.ts';
import { wall } from '../sim/game.ts';
import { BODY, TICK, blocked, makeBody, move } from '../sim/move.ts';
import { makeNav, nearest, reach, survey } from '../sim/nav.ts';
import { AWNING, SHADE, makePlace, plot } from '../sim/place.ts';
import type { Place } from '../sim/place.ts';
import { levelAt, matrixOf } from '../view/herd.ts';
import { Vector3 } from 'three';

const real = JSON.parse(readFileSync(join(import.meta.dirname, '../assets/valencia.json'), 'utf8')) as Place, arena = makePlace(real), garden = real.garden!, of = (model: string) => garden.filter(p => p.model === model);
const glb = (file: string) => { const b = readFileSync(join(import.meta.dirname, '../assets', file)); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { nodes: { name: string; mesh: number }[]; meshes: { primitives: { indices: number }[] }[]; accessors: { count: number }[] }; };

const inRing = (r: [number, number][], x: number, z: number): boolean => { let on = false; r.forEach(([a, b], i) => { const [c, e] = r[(i + 1) % r.length]!; if (b > z !== e > z && x < (c - a) * (z - b) / (e - b) + a) on = !on; }); return on; };

test('el jardín está entero: cuatro parterres con su seto, ocho árboles, bancos, farolas y la verja', () => {
  for (const [model, n] of [['Parterre', 4], ['Seto', 56], ['Verja', 24], ['Pilar', 27], ['Banco', 8], ['Farola', 4], ['Limonero', 4], ['Naranjo_CopaAncha', 4], ['Rosal', 44], ['Flores', 62]] as const) assert.equal(of(model).length, n, model);
  assert.ok(real.solids.every(s => s.kind !== 'hedge' || !s.play), 'ya no están los setos de antes');
});

test('por la verja no se pasa, pero se ve y se dispara', () => {
  for (const p of of('Verja')) {
    const [x, , z] = p.at, n = [-Math.sin(p.yaw), Math.cos(p.yaw)] as const, from: [number, number, number] = [x - n[0] * .9, 1.2, z - n[1] * .9], d: [number, number, number] = [n[0], 0, n[1]];
    assert.ok(wall(from, d, [], 1.8, arena.blocks).t >= 1.8, `un tiro se para en la verja de ${x},${z}`); assert.ok(wall([from[0], .2, from[2]], d, [], 1.8, arena.blocks).t < 1, 'el zócalo sí para');
    const start: [number, number, number] = [from[0], .001, from[2]]; if (blocked(start, arena.boxes, arena.blocks)) continue;
    const b = makeBody(start), yaw = Math.atan2(-n[0], -n[1]); for (let k = 0; k < 2 / TICK; k++) move(b, { forward: 1, side: 0, jump: k % 60 < 5, yaw }, arena); const far = (b.pos[0] - x) * n[0] + (b.pos[2] - z) * n[1], along = Math.abs((b.pos[0] - x) * Math.cos(p.yaw) + (b.pos[2] - z) * Math.sin(p.yaw)); assert.ok(far < 0 || along > 1.2 * p.long, `se salta la verja de ${x},${z}`);
  }
});

test('al centro del jardín se entra andando por las tres puertas', () => {
  const nav = makeNav(arena), base = of('Camino')[0]!, [cx, , cz] = base.at, c = Math.cos(base.yaw), s = Math.sin(base.yaw), put = (u: number, v: number): [number, number, number] => [cx + u * c - v * s, 0, cz + u * s + v * c], { cost } = survey(nav, nearest(nav, put(0, 0)));
  for (const [u, v] of [[0, -12.5], [11.5, 0], [-11.5, 0]] as const) { const p = put(u, v), way = cost[nearest(nav, p)]!; assert.ok(Number.isFinite(way), `${u},${v}`); }
  for (const [u, v] of [[0, -10.5], [9, 0], [-9, 0]] as const) { const [x, , z] = put(u, v); assert.ok(!around(arena.blocks!, x, z).some(b => b.high > 0 && covers(b, x, z, BODY.half)), `la puerta ${u},${v} está tapada`); }
});

test('los contenedores van en pocos grupos repartidos, contra paredes sin nada y lejos de los monumentos', () => {
  const bins = real.props.filter(p => ['organic', 'plastic', 'paper', 'glass'].includes(p.kind)); assert.equal(new Set(bins.map(b => b.kind)).size, 4); assert.ok(bins.length >= 9 && bins.length <= 20, `${bins.length}`); for (const a of bins) for (const b of bins) { const d = Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]); assert.ok(a === b || d > 1.6 && (d < 8 || d > 25), 'ni pisados ni grupos juntos'); }
  const low = facades(real).filter(o => o.near && o.y < 3.4), marks = real.solids.filter(s => s.mark && s.low < 3).flatMap(edgesOf);
  for (const { at: [x, z], yaw, kind } of bins) {
    for (const o of low) { const dx = x - o.at[0], dz = z - o.at[1], ahead = dx * o.out[0] + dz * o.out[1], side = Math.abs(dx * o.out[1] - dz * o.out[0]); assert.ok(ahead < -.5 || ahead > 3 || side > o.w / 2 + .8, `${kind} de ${x},${z} delante de ${o.kind}`); }
    for (const e of marks) { const u = [(e.b[0] - e.a[0]) / e.long, (e.b[1] - e.a[1]) / e.long] as const, k = Math.max(0, Math.min(e.long, (x - e.a[0]) * u[0] + (z - e.a[1]) * u[1])); assert.ok(Math.hypot(x - e.a[0] - u[0] * k, z - e.a[1] - u[1] * k) > 5, `${kind} de ${x},${z} contra un monumento`); }
    const ring = plot([x, z], yaw, .5, 1.6); assert.ok(ring.slice(2).every(([p, q]) => !blocked([p, .01, q], arena.boxes, arena.blocks)), `delante de ${x},${z}`);
  }
});

test('hay terrazas de los dos estilos, y por debajo de sombrillas y toldos se pasa', () => {
  assert.equal(new Set(real.props.filter(p => p.kind === 'table').map(p => p.style)).size, 2); assert.ok(real.props.some(p => p.kind === 'awning')); assert.ok(SHADE.low > BODY.height + .2 && AWNING.steps.every(s => s[2] > BODY.height + .2));
  for (const p of real.props) if (p.kind === 'awning') { const x = p.at[0] - Math.sin(p.yaw) * 1.4, z = p.at[1] + Math.cos(p.yaw) * 1.4; assert.ok(!blocked([x, .01, z], arena.boxes, arena.blocks), `bajo el toldo de ${p.at}`); }
});

test('de cerca, todo el detalle; de lejos o a la espalda, el mínimo', () => {
  assert.equal(levelAt(3, true, [14, 42, Infinity]), 0); assert.equal(levelAt(20, true, [14, 42, Infinity]), 1); assert.equal(levelAt(90, true, [14, 42, Infinity]), 2); assert.equal(levelAt(3, false, [14, 42, Infinity]), 2);
  const v = new Vector3(0, 0, 1).applyMatrix4(matrixOf({ at: [5, 0, 5], yaw: Math.PI / 2 })); assert.ok(Math.hypot(v.x - 4, v.z - 5) < 1e-6, 'gira como los choques');
});

test('los modelos de la calle están todos y son ligeros', () => {
  const s = glb('street.glb'), p = glb('plants.glb'), weigh = (g: typeof s, name: string): number => { const n = g.nodes.find(n => n.name === name); assert.ok(n, `falta ${name}`); return g.meshes[n.mesh]!.primitives.reduce((t, q) => t + g.accessors[q.indices]!.count / 3, 0); };
  for (const n of ['Envases', 'Papel', 'Organica', 'Vidrio', 'Mesa_Marmol', 'Mesa_Teca', 'Silla_Aluminio', 'Silla_Trenzada', 'Sombrilla', 'Toldo', 'Banco', 'Farola', 'Pilar', 'Verja', 'Albero', 'Bordillo', 'Tierra']) assert.ok(weigh(s, n) <= 9000, n);
  for (const n of ['Naranjo_Alto', 'Naranjo_CopaAncha', 'Limonero']) { assert.ok(weigh(p, `${n}_0`) < 36000); assert.ok(weigh(p, `${n}_1`) < 10500); assert.ok(weigh(p, `${n}_2`) < 2600); } for (const n of ['Seto', 'Rosal', 'Flores']) assert.ok(weigh(p, `${n}_0`) < 4000 && weigh(p, `${n}_1`) < 1400);
});

test('los setos de junto a la catedral son los del jardín, seguidos y a su altura', () => {
  const list = real.hedges!; assert.ok(list.length > 15); assert.ok(real.solids.every(s => s.kind !== 'fence' || s.high > 2.4 || !s.play));
  for (const h of list) { assert.equal(h.model, 'Seto'); assert.ok(h.long > .4 && h.long <= 1.01, String(h.long)); const [x, , z] = h.at; assert.ok(around(arena.blocks!, x, z).some(b => b.kind === 'hedge' && b.high < .9 && covers(b, x, z, 0)), `sin choque en ${x},${z}`); }
  for (const i of [...real.items, ...real.spawns]) for (const h of list) { const x = i.at[0] - h.at[0], z = i.at[2] - h.at[2]; assert.ok(Math.hypot(x, z) > 1, `encima del seto en ${i.at}`); }
  assert.deepEqual(real.items.filter(i => real.areas.some(l => l.kind === 'garden' && inRing(l.rings[0]!, i.at[0], i.at[2]) && list.some(h => inRing(l.rings[0]!, h.at[0], h.at[2])))), [], 'objetos escondidos tras el seto');
});

test('pegado a la verja por dentro, un bot no toma como salida un punto de fuera', () => {
  const nav = makeNav(arena), at: [number, number, number] = [-43.91, .001, -36.08], out = nav.at[nearest(nav, at)]!, own = nav.at[reach(nav, arena, at)]!, base = of('Camino')[0]!, deep = (p: readonly number[]) => -(p[0]! - base.at[0]) * Math.sin(base.yaw) + (p[2]! - base.at[2]) * Math.cos(base.yaw);
  assert.ok(deep(out) > 10.5, 'el más cercano a secas está fuera'); assert.ok(deep(own) < 10.5, 'el bueno está dentro');
});
