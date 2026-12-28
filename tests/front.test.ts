import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Matrix4, Vector3 } from 'three';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { around, covers } from '../sim/blocks.ts';
import { facades } from '../sim/facade.ts';
import { wall } from '../sim/game.ts';
import type { Vec } from '../sim/map.ts';
import { blocked } from '../sim/move.ts';
import { makePlace } from '../sim/place.ts';
import type { Place } from '../sim/place.ts';
import { front, fronted } from '../view/front.ts';
import { placed, sprig, sprigs, trimmed } from '../view/green.ts';
import { makeSettle } from '../view/landmarks.ts';
import { makeProbe } from '../view/relief.ts';

const real = JSON.parse(readFileSync(join(import.meta.dirname, '../assets/valencia.json'), 'utf8')) as Place, arena = makePlace(real), all = front(real), solid = all.flatMap(l => [...l.faces].filter(([skin]) => skin !== 'glass').map(([, g]) => g)), probe = makeProbe(solid);
const spots: Vec[] = []; for (let x = -70; x <= 70; x += 7) for (let z = -70; z <= 70; z += 7) if (!blocked([x, .01, z], arena.boxes, arena.blocks)) spots.push([x, 0, z]);
const rays = function* (y: number, pitch: number, n = 40): Generator<[Vec, Vec]> { for (const [x, , z] of spots) for (let k = 0; k < n; k++) { const a = (k + .37) * 2 * Math.PI / n; yield [[x, y, z], [Math.cos(a) * Math.cos(pitch), Math.sin(pitch), Math.sin(a) * Math.cos(pitch)]]; } };

test('las fachadas de cerca salen bien formadas y sin pasarse de triángulos', () => {
  let n = 0; for (const l of all) for (const [skin, g] of l.faces) for (const name of ['position', 'normal', 'uv', 'color']) { const a = g.attributes[name]!; if (name === 'position') n += a.count / 3; assert.ok((a.array as Float32Array).every(Number.isFinite), `${l.name} ${skin} ${name}`); } assert.ok(n > 80000 && n < 700000, String(n));
});

test('todos los huecos están hundidos en la pared: ninguno queda tapado', () => {
  const lost: string[] = []; for (const o of facades(real)) if (o.near) { const y = o.y + o.h * .5, from: Vec = [o.at[0] + o.out[0] * .3, y, o.at[1] + o.out[1] * .3], hit = probe(from, [-o.out[0], 0, -o.out[1]], 0, 3), deep = hit ? hit.t - .3 : 9; if (deep < .02 && deep > -.04 && o.kind !== 'grille' || deep > 1.2) lost.push(`${o.owner} ${o.kind} ${o.at.map(v => v.toFixed(1))} ${o.y.toFixed(1)}: ${deep.toFixed(2)}`); }
  assert.equal(lost.length, 0, `${lost.length}: ${lost.slice(0, 8).join(' | ')}`);
});

test('a la altura de una persona, nada de una fachada sobresale más de 10 cm de lo que choca', () => {
  let seen = 0; for (const y of [.3, 1.1, 1.75]) for (const [o, d] of rays(y, 0)) { const w = wall(o, d, arena.boxes, 120, arena.blocks), hit = probe(o, d, 0, w.t + .1); if (!hit) continue; seen++; const face = Math.abs(hit.normal[0] * d[0] + hit.normal[2] * d[2]), gap = (w.t - hit.t) * face, x = o[0] + d[0] * hit.t, z = o[2] + d[2] * hit.t; assert.ok(gap < .02 || around(arena.blocks!, x, z).some(b => b.high > y && covers(b, x, z, .13)), `sobresale ${gap.toFixed(2)} en ${x.toFixed(1)},${y},${z.toFixed(1)}`); } assert.ok(seen > 800, String(seen));
});

test('un tiro a una casa deja la marca donde se ve, también dentro de un hueco, y en un balcón se queda en el balcón', () => {
  const settle = makeSettle(real, [], all), homes = real.solids.filter(fronted), see = makeProbe(all.flatMap(l => [...l.faces.values()])), inside = (r: [number, number][], x: number, z: number): boolean => { let on = false; r.forEach(([a, b], i) => { const [c, e] = r[(i + 1) % r.length]!; if (b > z !== e > z && x < (c - a) * (z - b) / (e - b) + a) on = !on; }); return on; };
  let hits = 0, away = 0, deep = 0; for (const pitch of [0, .15, .35]) for (const [o, d] of rays(1.6, pitch)) { const w = wall(o, d, arena.boxes, 120, arena.blocks); if (w.t >= 120) continue; const p = o.map((v, i) => v + d[i]! * w.t) as Vec, on = homes.some(s => p[1] > s.low + .02 && p[1] < s.high - .05 && inside(s.rings[0]!, p[0] + d[0] * .03, p[2] + d[2] * .03)), at = settle(o, p, [0, 0, 0])!; if (!on || real.solids.some(s => s.mark && Math.hypot(...[0, 1].map(k => Math.max(Math.min(...s.rings[0]!.map(q => q[k]!)) - .9 - p[k * 2]!, 0, p[k * 2]! - Math.max(...s.rings[0]!.map(q => q[k]!)) - .9))) === 0)) continue; hits++; const shown = see(o, d, Math.max(0, w.t - .8), w.t + 2.5); if (!shown) { away++; continue; } const t = Math.hypot(at.at[0] - o[0], at.at[1] - o[1], at.at[2] - o[2]); if (Math.abs(t - shown.t) > .01) away++; if (t > w.t + .05) deep++; }
  assert.ok(hits > 1000, String(hits)); assert.ok(deep > 100, String(deep)); assert.ok(away < hits * .01, `${away} de ${hits}`);
});

test('las ramitas de los setos no asoman más de 10 cm del seto', () => {
  const list = sprigs(real, real.half + 4), beds = real.solids.filter(trimmed), p = sprig().attributes.position!, v = new Vector3(), m = new Matrix4(); assert.ok(beds.length > 1); assert.ok(list.length > 1000 && list.length < 60000, String(list.length));
  let worst = 0; list.forEach((s, i) => {
    placed(s, i, m); const far = Math.hypot(s.out[0], s.out[2]) > .9; for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k).applyMatrix4(m); worst = Math.max(worst, far ? (v.x - s.at[0]) * s.out[0] + (v.z - s.at[2]) * s.out[2] - .105 : 0); } }); assert.ok(worst > 0 && worst <= .1, worst.toFixed(3));
});
