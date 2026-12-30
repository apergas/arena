import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeMind } from '../sim/bot.ts';
import type { Level } from '../sim/bot.ts';
import { advance, makeGame } from '../sim/game.ts';
import type { Fighter, Game } from '../sim/game.ts';
import { makeArena } from '../sim/map.ts';
import type { Vec } from '../sim/map.ts';
import { makeMatch, play } from '../sim/match.ts';
import { RUN, TICK, makeBody } from '../sim/move.ts';
import { makeNav, survey } from '../sim/nav.ts';

const arena = makeArena(),
  nav = makeNav(arena);
const put = (f: Fighter, at: Vec, look = 0): void => {
  f.body = makeBody(at);
  f.before = [...at];
  f.look = look;
};
const run = (g: Game, secs: number, until: () => boolean = () => false): number => {
  let k = 0;
  for (; k < secs / TICK && !until(); k++) advance(g, null);
  return k * TICK;
};
const bots = (n: number, seed = 1): Game =>
  makeGame(
    arena,
    nav,
    Array.from({ length: n }, (_, i) => ({ name: `B${i}`, level: 'normal' as const })),
    seed,
    null,
  );

test('se llega andando a todos los objetos desde cualquier sitio donde se aparece', () => {
  const g = bots(1);
  for (const s of arena.spawns) {
    const from = nav.at.findIndex(p => Math.hypot(...p.map((v, i) => v - s.at[i]!)) < 1.2);
    assert.ok(from >= 0);
    const { cost } = survey(nav, from);
    for (const i of g.items)
      assert.ok(
        cost[nav.at.findIndex(p => Math.hypot(...p.map((v, k) => v - i.at[k]!)) < 0.1)]! < 1500,
        `${s.at} a ${i.at}`,
      );
  }
});

test('herido y a solas va a por un botiquín, y sano no lo busca', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const g = bots(1, seed),
      it = g.fighters[0]!;
    it.health = 40;
    const t = run(g, 15, () => it.health > 40);
    assert.ok(t < 14, `semilla ${seed}: ${t} s`);
  }
  const g = bots(1),
    it = g.fighters[0]!;
  run(g, 3);
  assert.equal(it.health, 100);
  assert.ok(it.mind!.fetch < 0 || !['small', 'big'].includes(g.items[it.mind!.fetch]!.kind));
});

test('si llega y no está, prueba con otro', () => {
  const g = bots(1, 2),
    it = g.fighters[0]!;
  it.health = 40;
  advance(g, null);
  const first = it.mind!.fetch;
  assert.ok(first >= 0);
  g.items[first]!.wait = 999;
  run(g, 30, () => it.health > 40);
  assert.ok(it.health > 40);
  assert.notEqual(it.mind!.fetch, first);
});

test('muy herido deja la pelea, pero sigue disparando', () => {
  const g = bots(2, 4),
    [a, b] = g.fighters as [Fighter, Fighter];
  put(a, [0, 3.01, -12], Math.PI);
  put(b, [0, 3.01, 4], 0);
  b.mind = null;
  b.health = 1e6;
  a.health = 30;
  run(g, 0.6);
  assert.ok(a.mind!.foe !== null);
  assert.ok(a.mind!.fetch >= 0);
  run(g, 1.5);
  assert.ok(a.shots > 0);
});

test('sigue con su rival salvo que otro esté a menos de la mitad', () => {
  const g = bots(3, 3),
    [a, b, c] = g.fighters as [Fighter, Fighter, Fighter];
  for (const f of [b, c]) {
    f.mind = null;
    f.health = 1e6;
  }
  const pose = (z: number): void => {
    put(a, [0, 3.01, 14], 0);
    put(b, [0, 3.01, 2], 0);
    put(c, [0.9, 3.01, z], 0);
  };
  a.mind = makeMind('normal');
  pose(-10);
  advance(g, null);
  assert.equal(a.mind.foe, b.id);
  pose(6);
  advance(g, null);
  assert.equal(a.mind.foe, b.id);
  pose(9.5);
  advance(g, null);
  assert.equal(a.mind.foe, c.id);
});

test('con el jugador quieto, los bots también se matan entre ellos', () => {
  const m = makeMatch(arena, nav, 'normal', 8);
  for (let k = 0; k < 120 / TICK; k++) play(m, null);
  const [me, ...rest] = m.game.fighters;
  const between = rest.reduce((s, f) => s + f.kills, 0) - me!.deaths;
  console.log(`entre bots, ${between} bajas; al jugador quieto, ${me!.deaths}`);
  assert.ok(between >= 3);
});

test('los bots van más despacio que el jugador, y más cuanto más fácil', () => {
  const pace = (level: Level): { round: number; fight: number } => {
    const g = makeGame(arena, nav, [{ name: 'A', level }], 3, null),
      it = g.fighters[0]!;
    const all: number[] = [];
    run(g, 40, () => {
      if (it.body.ground) all.push(Math.hypot(it.body.vel[0], it.body.vel[2]));
      return false;
    });
    const h = makeGame(
        arena,
        nav,
        [
          { name: 'A', level },
          { name: 'B', level },
        ],
        3,
        null,
      ),
      [a, b] = h.fighters as [Fighter, Fighter];
    b.mind = null;
    b.health = 1e9;
    put(a, [0, 3.01, 4]);
    put(b, [0, 3.01, -4]);
    const close: number[] = [];
    run(h, 6, () => {
      if (a.body.ground && a.mind!.foe !== null) close.push(Math.hypot(a.body.vel[0], a.body.vel[2]));
      return false;
    });
    const mid = (v: number[]): number => v.sort((x, y) => x - y)[v.length >> 1]!;
    return { round: mid(all), fight: mid(close) };
  };
  const [e, n, h] = (['easy', 'normal', 'hard'] as const).map(pace) as [
    ReturnType<typeof pace>,
    ReturnType<typeof pace>,
    ReturnType<typeof pace>,
  ];
  console.log('m/s de ronda y peleando:', [e, n, h].map(p => `${p.round.toFixed(1)}/${p.fight.toFixed(1)}`).join(' '));
  assert.ok(e.round < 6 && e.round < n.round && n.round < h.round && h.round < RUN * 0.85);
  assert.ok(e.fight < 4 && e.fight < n.fight && n.fight < h.fight && h.fight < 7);
});

test('a los bots se les acierta más ancho que al jugador', () => {
  const hit = (big: boolean, side: number): boolean => {
    const g = makeGame(arena, nav, [{ name: 'A', level: 'easy' }], 1),
      [me, it] = g.fighters as [Fighter, Fighter];
    assert.ok(it.big && !me.big);
    it.mind = null;
    it.big = big;
    put(me, [0, 3.01, 4]);
    put(it, [0, 3.01, -1]);
    g.news = [];
    advance(g, {
      forward: 0,
      side: 0,
      jump: false,
      yaw: 0,
      look: Math.atan2(-side, 4.6),
      pitch: -0.1,
      hold: false,
      tap: true,
    });
    const s = g.news.find(n => n.type === 'shot');
    return s?.type === 'shot' && s.rays[0]!.hit !== null;
  };
  assert.ok(hit(true, 0.46));
  assert.ok(!hit(false, 0.46));
  assert.ok(!hit(true, 0.6));
});

test('solo en la nave, un bot nunca se queda enganchado en la esquina de una caja', () => {
  // Con estas semillas pasaba rozando las cajas de la losa y se quedaba empujándolas, en cuatro de ellas más de cien segundos.
  for (const seed of [2, 13, 20, 25, 39, 49, 50, 60]) {
    const g = makeGame(arena, nav, [{ name: 'Bot', level: 'normal' }], seed),
      [me, it] = g.fighters as [Fighter, Fighter];
    me.dead = Infinity;
    let still = 0;
    for (let k = 0; k < 120 / TICK; k++) {
      advance(g, null);
      still = Math.hypot(it.body.vel[0], it.body.vel[2]) < 1 ? still + TICK : 0;
      assert.ok(still < 1.5, `semilla ${seed}: parado en ${it.body.pos.map(v => v.toFixed(1))}`);
    }
  }
});
