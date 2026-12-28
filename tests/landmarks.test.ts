import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { around, covers } from '../sim/blocks.ts';
import { wall } from '../sim/game.ts';
import type { Vec } from '../sim/map.ts';
import { blocked } from '../sim/move.ts';
import { makePlace } from '../sim/place.ts';
import type { Place } from '../sim/place.ts';
import { makeSettle, raise } from '../view/landmarks.ts';
import { arch, makeClay, makeProbe, rect } from '../view/relief.ts';

const real = JSON.parse(readFileSync(join(import.meta.dirname, '../assets/valencia.json'), 'utf8')) as Place, arena = makePlace(real), all = raise(real), probe = makeProbe(all.flatMap(l => [...l.faces.values()]));
/** Sitios libres de la plaza y las calles, desde donde se mira a la redonda. */
const spots: Vec[] = []; for (let x = -70; x <= 70; x += 7) for (let z = -70; z <= 70; z += 7) if (!blocked([x, .01, z], arena.boxes, arena.blocks)) spots.push([x, 0, z]);
const rays = function* (y: number, pitch: number, n = 48): Generator<[Vec, Vec]> { for (const [x, , z] of spots) for (let k = 0; k < n; k++) { const a = (k + .37) * 2 * Math.PI / n; yield [[x, y, z], [Math.cos(a) * Math.cos(pitch), Math.sin(pitch), Math.sin(a) * Math.cos(pitch)]]; } };

test('están todos los monumentos, bien formados y sin pasarse de triángulos', () => {
  assert.deepEqual(all.map(l => l.name), ['catedral', 'capillas', 'micalet', 'basílica', 'palau', 'fuente']); let n = 0;
  for (const l of all) for (const g of l.faces.values()) for (const name of ['position', 'normal', 'uv', 'color']) { const a = g.attributes[name]!; if (name === 'position') n += a.count / 3; assert.ok((a.array as Float32Array).every(Number.isFinite), `${l.name} ${name}`); }
  assert.ok(n > 20000 && n < 260000, String(n));
});

test('a la altura de una persona, lo que se ve y lo que choca están en el mismo sitio', () => {
  let seen = 0; for (const y of [.3, 1.1, 1.75]) for (const [o, d] of rays(y, 0)) {
    const w = wall(o, d, arena.boxes, 120, arena.blocks), hit = probe(o, d, 0, w.t + 2.5); if (!hit) continue; const face = Math.abs(hit.normal[0] * d[0] + hit.normal[2] * d[2]), gap = (w.t - hit.t) * face, x = o[0] + d[0] * hit.t, z = o[2] + d[2] * hit.t; if (hit.t < w.t + .5) seen++;
    assert.ok(gap < .02 || around(arena.blocks!, x, z).some(b => b.high > y && covers(b, x, z, .13)), `sobresale ${gap.toFixed(2)} m sin chocar en ${o.map((v, i) => (v + d[i]! * hit.t).toFixed(1))}, visto desde ${o}`);
  }
  assert.ok(seen > 1500, String(seen));
});

test('un tiro a un monumento deja la marca en algo que se ve', () => {
  const settle = makeSettle(real, all), marked = real.solids.filter(s => s.mark && s.play), inside = (r: [number, number][], x: number, z: number): boolean => { let on = false; r.forEach(([a, b], i) => { const [c, e] = r[(i + 1) % r.length]!; if (b > z !== e > z && x < (c - a) * (z - b) / (e - b) + a) on = !on; }); return on; };
  let hits = 0, bare = 0; const where = new Map<string, number>(); for (const pitch of [0, .12, .3, .5]) for (const [o, d] of rays(1.6, pitch)) {
    const w = wall(o, d, arena.boxes, 120, arena.blocks); if (w.t >= 120) continue; const p = o.map((v, i) => v + d[i]! * w.t) as Vec, solid = marked.find(s => p[1] > s.low + .01 && p[1] < s.high - .05 && s.mark !== 'plinth' && inside(s.rings[0]!, p[0] + d[0] * .02, p[2] + d[2] * .02)); if (!solid) continue;
    hits++; const at = settle(o, p, [0, 0, 0]), shown = probe(o, d, Math.max(0, w.t - 6), w.t + 4); if (at && shown) { assert.ok(Math.abs(at.at[1] - (o[1] + d[1] * shown.t)) < 1e-6); continue; }
    // Entre las columnas de la galería alta de la catedral se ve el cielo, y junto a las cúpulas y las agujas también: ahí no queda marca.
    if (solid.mark === 'girola' && p[1] > 10 || ['dome', 'lantern', 'turret'].includes(solid.mark!) && p[1] > 17) continue; bare++; const k = `${solid.mark} ${p.map(v => v.toFixed(0))}`; where.set(k, (where.get(k) ?? 0) + 1);
  }
  assert.ok(hits > 1500, String(hits)); assert.equal(bare, 0, [...where].slice(0, 12).join(' | '));
});

test('por la puerta de los Apóstoles se entra hasta la hoja, y por encima del arco hay muro', () => {
  const [a, b] = real.solids.filter(s => s.mark === 'portal'), top = real.solids.find(s => s.mark === 'lintel')!; assert.ok(a && b); const r = top.rings[0]!, mid = [0, 1].map(k => r.reduce((s, p) => s + p[k]!, 0) / r.length) as [number, number];
  assert.ok(!blocked([mid[0], .01, mid[1]], arena.boxes, arena.blocks)); const up = wall([mid[0], 1, mid[1]], [0, 1, 0], arena.boxes, 30, arena.blocks); assert.ok(Math.abs(up.t - (top.low - 1)) < .01, String(up.t));
});

test('una pared con un hueco deja pasar la vista solo por el hueco', () => {
  const c = makeClay(), look = { skin: 'ashlar', tone: 0xffffff } as const, f = { at: [0, 0], out: [0, 1] } as { at: [number, number]; out: [number, number] }, path = arch(0, 1, 1, 3, 1.5); c.face(look, f, rect(-3, 3, 0, 6), [path]); c.reveal(look, f, path, 0, -.5);
  const see = makeProbe([...c.build().values()]), at = (x: number, y: number) => see([x, y, 5], [0, 0, -1], 0, 20); assert.equal(at(0, 2), null); assert.equal(at(.9, 2.5), null); assert.ok(Math.abs(at(2, 2)!.t - 5) < 1e-6); assert.ok(at(.95, 4.4)); assert.ok(at(2, 2)!.normal[2] > .99); assert.equal(see([2, 2, -5], [0, 0, 1], 0, 20), null);
});
