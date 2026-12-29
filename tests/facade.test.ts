import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { around, covers } from '../sim/blocks.ts';
import { BALCONY, GROUND, edgesOf, facades, floorsOf, ledge, seedOf, split } from '../sim/facade.ts';
import { BODY, blocked } from '../sim/move.ts';
import { PROP, makePlace, plot } from '../sim/place.ts';
import type { Place } from '../sim/place.ts';

const real = JSON.parse(readFileSync(join(import.meta.dirname, '../assets/valencia.json'), 'utf8')) as Place,
  arena = makePlace(real);

test('ningún hueco se sale de su fachada ni pisa a otro', () => {
  for (let seed = 1; seed < 60; seed++)
    for (const long of [1, 3.8, 7, 12.5, 40])
      for (const high of [2.5, 3, 4.5, 9, 12, 15, 24]) {
        const all = split(long, high, seed, seed % 5);
        for (const [i, a] of all.entries()) {
          assert.ok(
            a.s - a.w / 2 > 0.1 &&
              a.s + a.w / 2 < long - 0.1 &&
              a.y >= 0 &&
              a.y + a.h < high - 0.1 &&
              a.w > 0.5 &&
              a.h > 0.5,
            JSON.stringify([long, high, seed, a]),
          );
          for (const b of all.slice(i + 1))
            assert.ok(
              Math.abs(a.s - b.s) >= (a.w + b.w) / 2 + 0.2 || a.y + a.h < b.y || b.y + b.h < a.y,
              JSON.stringify([long, high, seed, a, b]),
            );
        }
      }
  assert.equal(floorsOf(24).count, 7);
  assert.equal(split(1, 12, 3, 0).length, 0);
});

test('la misma casa sale siempre igual y no todas son iguales', () => {
  assert.deepEqual(split(14, 15, 8, 1), split(14, 15, 8, 1));
  assert.notDeepEqual(split(14, 15, 8, 1), split(14, 15, 9, 1));
  assert.deepEqual(facades(real), facades(structuredClone(real)));
});

test('lo que sobresale de la pared choca, y por debajo de los balcones se pasa', () => {
  const hung = facades(real).filter(o => o.near && o.kind === 'balcony' && Math.max(...o.at.map(Math.abs)) < real.half);
  assert.ok(hung.length > 150, String(hung.length));
  for (const o of hung) {
    const [x, z] = ledge(o).reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]);
    assert.ok(
      around(arena.blocks!, x, z).some(b => covers(b, x, z, 0) && b.low <= o.y && b.high >= o.y + BALCONY.rail - 0.01),
      `el balcón de ${o.at} no choca`,
    );
    assert.ok(o.y - BALCONY.slab > BODY.height + 1.2 && o.y >= GROUND);
  }
  for (const p of real.props)
    if (p.kind !== 'awning')
      for (const [x, z] of plot(
        p.at,
        p.yaw,
        (PROP[p.kind].half[0] - 0.1) * (p.kind === 'glass' ? 0.7 : 1),
        (PROP[p.kind].half[1] - 0.1) * (p.kind === 'glass' ? 0.7 : 1),
      ))
        assert.ok(blocked([x, 0.1, z], arena.boxes, arena.blocks), `${p.kind} de ${p.at}`);
});

test('los monumentos no llevan ventanas de casa y nadie aparece dentro de nada', () => {
  assert.ok(real.solids.filter(s => s.plain).length > 20);
  for (const o of facades(real)) assert.ok(!real.solids[o.owner]!.plain);
  for (const s of real.spawns) assert.ok(!blocked([s.at[0], s.at[1] + 0.01, s.at[2]], arena.boxes, arena.blocks));
  for (const e of real.solids.flatMap(edgesOf)) assert.ok(Math.abs(Math.hypot(...e.out) - 1) < 1e-9);
});

test('las partes de un mismo edificio van del mismo color, con ventanas en los miradores y sin paredes ciegas', () => {
  const all = facades(real),
    parts = real.solids.map((s, owner) => ({ s, owner })).filter(({ s }) => s.home !== undefined && s.play);
  // Dos casas vecinas detrás de l'Almoina: una con cuatro miradores y otra con uno.
  const bays = parts.filter(
      ({ s }) => s.low > 0 && s.rings[0]!.every(([x, z]) => x > 70 && x < 74 && z > 49 && z < 69),
    ),
    homes = [...new Set(bays.map(({ s }) => seedOf(s)))];
  assert.equal(bays.length, 5);
  assert.deepEqual(homes.map(h => bays.filter(({ s }) => s.home === h).length).sort(), [1, 4]);
  for (const { owner } of bays)
    assert.ok(all.filter(o => o.owner === owner).length >= 2, `el mirador ${owner}, sin ventanas`);
  for (const h of homes)
    assert.ok(
      parts.some(({ s }) => s.home === h && s.low === 0 && s.high > 9),
      'cada mirador va con el cuerpo de su casa',
    );
  const front = all.filter(o => homes.includes(real.solids[o.owner]!.home!) && o.out[0] < -0.9);
  assert.ok(front.filter(o => o.y > 9).length >= 4, 'hay ventanas por encima de los miradores');
  assert.ok(front.filter(o => o.y < GROUND).length >= 5, 'y huecos en la planta baja');
  for (const a of front)
    for (const b of front)
      if (a !== b && real.solids[a.owner]!.home === real.solids[b.owner]!.home)
        assert.ok(
          Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) >= (a.w + b.w) / 2 - 0.01 ||
            a.y >= b.y + b.h ||
            b.y >= a.y + a.h,
          'dos huecos se pisan',
        );
});
