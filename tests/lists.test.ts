/** Que un arma, un mapa o un modo nuevos no se queden a medias: recorre las listas, no nombres sueltos. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Game } from '../sim/game.ts';
import { makeItems } from '../sim/items.ts';
import { makeArena } from '../sim/map.ts';
import { MAPS } from '../sim/maps.ts';
import { makeMatch, play, ranking, rulesOf } from '../sim/match.ts';
import type { Match } from '../sim/match.ts';
import { MODES } from '../sim/modes.ts';
import type { Mode } from '../sim/modes.ts';
import { TICK } from '../sim/move.ts';
import { makeNav, nearest, survey } from '../sim/nav.ts';
import { WEAPONS, isGun, makeArms } from '../sim/weapons.ts';
import type { Gun, Weapon } from '../sim/weapons.ts';
import { LOOK } from '../view/fight/armoury.ts';

const weapons = Object.keys(WEAPONS) as Weapon[],
  guns = weapons.filter(isGun),
  hall = makeArena(),
  nav = makeNav(hall);
/** Los nombres de los nodos de un `.glb`: van en su primer trozo, en JSON. */
const nodes = (file: string): Set<string> => {
  const b = readFileSync(join(import.meta.dirname, '../assets', file));
  return new Set(
    (JSON.parse(b.toString('utf8', 20, 20 + b.readUInt32LE(12))) as { nodes: { name: string }[] }).nodes.map(
      n => n.name,
    ),
  );
};
const run = (m: Match, secs: number): void => {
  for (let k = 0; k < secs / TICK; k++) play(m, null);
};
const start = (mode: Mode): Match => {
  const m = makeMatch(hall, nav, 'easy', 1, 'Tú', mode);
  for (const f of m.game.fighters) f.mind = null;
  run(m, rulesOf(mode).ready + 0.05);
  return m;
};
/** Uno elimina a otro de un tiro, cara a cara y con el resto lejos. */
const slay = (g: Game, by: number, victim: number): void => {
  const a = g.fighters[by]!,
    b = g.fighters[victim]!;
  for (const f of g.fighters) f.body.pos = [-14 + f.id, 0.01, 20];
  a.body.pos = [0, 3.01, 4];
  b.body.pos = [0, 3.01, 1];
  b.health = 1;
  b.armour = 0;
  b.dead = 0;
  a.arms.since = 9;
  a.arms.busy = 0;
  const m: Match = { game: g, phase: 'play', left: 60, rules: { ready: 0, time: 60, goal: Infinity }, winner: null },
    me = g.fighters[0]!;
  assert.equal(a, me);
  play(m, { forward: 0, side: 0, jump: false, yaw: 0, look: 0, pitch: -0.1, hold: true, tap: true });
};

test('cada arma tiene números con sentido y su modelo trae todas las piezas', () => {
  const files = { hands: nodes('hands.glb'), guns: nodes('guns.glb') };
  for (const w of weapons) {
    const s = WEAPONS[w],
      { model, prefix, moving, name } = LOOK[w],
      has = w === 'pistol' ? files.hands : files.guns;
    assert.ok(
      name &&
        s.body > 0 &&
        s.head >= s.body &&
        s.tap <= s.hold &&
        s.load <= s.most &&
        s.bots.stand[0] < s.bots.stand[1],
      w,
    );
    for (const n of [model, moving, ...['Muzzle', 'Eject', 'Grip', 'Trigger'].map(p => prefix + p)])
      assert.ok(has.has(n), `${w}: falta ${n}`);
  }
});

for (const [name, { title, make }] of Object.entries(MAPS))
  test(`en ${name} se aparece, están todas las armas y se llega a todo`, () => {
    const arena = make(),
      items = makeItems(arena.items),
      n = makeNav(arena);
    assert.ok(title);
    assert.ok(arena.spawns.length >= 4);
    for (const gun of guns)
      assert.ok(
        items.some(i => i.kind === gun),
        `no hay ${LOOK[gun].name}`,
      );
    const { cost } = survey(n, nearest(n, arena.spawns[0]!.at));
    for (const { at } of [...arena.spawns, ...items])
      assert.ok(Number.isFinite(cost[nearest(n, at)]), `no se llega a ${at}`);
  });

test('cada modo se explica y su partida empieza y sigue sin fallos', () => {
  for (const [name, mode] of Object.entries(MODES)) {
    const r = rulesOf(mode);
    assert.ok(mode.title && mode.unit && mode.text(r), name);
    const m = makeMatch(hall, nav, 'hard', 3, null, mode);
    run(m, r.ready + 20);
    assert.notEqual(m.phase, 'ready');
    assert.equal(ranking(m.game).length, 4);
  }
  assert.equal(
    MODES.deathmatch.text(rulesOf(MODES.deathmatch)),
    'Todos contra todos. Gana quien llegue a 15 bajas o vaya primero a los 5 minutos.',
  );
});

test('un modo puede dar el arma, cambiarla con cada baja y quitar objetos: carrera de armas', () => {
  const steps: (Gun | null)[] = ['smg', 'shotgun', null],
    hand = (kills: number) => {
      const gun = steps[Math.min(kills, 2)]!;
      return { ...makeArms(), gun, ammo: gun ? Infinity : 0, held: gun ?? ('pistol' as Weapon) };
    };
  const m = start({
      title: 'Carrera',
      text: () => 'x',
      score: f => f.kills,
      unit: 'Bajas',
      rules: { goal: 3 },
      has: k => !isGun(k),
      arms: f => hand(f.kills),
      killed: (_, by) => {
        by.arms = hand(by.kills);
      },
    }),
    g = m.game,
    me = g.fighters[0]!;
  assert.equal(
    g.items.some(i => isGun(i.kind)),
    false,
  );
  assert.equal(me.arms.held, 'smg');
  slay(g, 0, 1);
  assert.equal(me.kills, 1);
  assert.equal(me.arms.held, 'shotgun');
  slay(g, 0, 2);
  assert.equal(me.arms.held, 'pistol');
  assert.equal(m.phase, 'play');
  slay(g, 0, 3);
  run(m, 0.1);
  assert.equal(m.phase, 'end');
  assert.equal(m.winner, me);
});

test('último en pie: cinco vidas, quien las pierde no vuelve y gana quien queda', () => {
  const m = start(MODES.last),
    g = m.game,
    me = g.fighters[0]!;
  assert.equal(MODES.last.score(me), 5);
  for (let k = 0; k < 5; k++) {
    assert.equal(m.phase, 'play');
    slay(g, 0, 1);
  }
  assert.equal(g.fighters[1]!.dead, Infinity);
  run(m, 3);
  assert.equal(g.fighters[1]!.dead, Infinity);
  assert.equal(m.phase, 'play');
  slay(g, 0, 2);
  assert.ok(g.fighters[2]!.dead < 5);
  run(m, 3);
  assert.equal(g.fighters[2]!.dead, 0);
  g.fighters[2]!.deaths = g.fighters[3]!.deaths = 4;
  slay(g, 0, 2);
  run(m, 0.1);
  assert.equal(m.phase, 'play');
  slay(g, 0, 3);
  run(m, 0.1);
  assert.equal(m.phase, 'end');
  assert.equal(m.winner, me);
});

test('último en pie: sin el jugador se acaba, aunque los demás empaten, y gana el que más ha eliminado', () => {
  const m = start(MODES.last),
    g = m.game;
  g.fighters[2]!.kills = 3;
  g.fighters[0]!.deaths = 5;
  run(m, 0.1);
  assert.equal(m.phase, 'end');
  assert.equal(m.winner, g.fighters[2]);
});

test('último en pie: al acabar el tiempo gana quien conserva más vidas', () => {
  const m = start(MODES.last),
    g = m.game;
  g.fighters.forEach((f, i) => {
    f.deaths = i === 3 ? 1 : 2;
  });
  m.left = 0.05;
  run(m, 0.2);
  assert.equal(m.phase, 'end');
  assert.equal(m.winner, g.fighters[3]);
});
