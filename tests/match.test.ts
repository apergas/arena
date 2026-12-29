import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Intent } from '../sim/game.ts';
import { makeArena } from '../sim/map.ts';
import { RULES, accuracy, makeMatch, play, ranking } from '../sim/match.ts';
import type { Match } from '../sim/match.ts';
import { MODES } from '../sim/modes.ts';
import { TICK } from '../sim/move.ts';
import { makeNav } from '../sim/nav.ts';

const arena = makeArena(),
  nav = makeNav(arena),
  go: Intent = { forward: 1, side: 0, jump: false, yaw: 0, look: 0.7, pitch: 0.2, hold: true, tap: true };
const run = (m: Match, secs: number, i: Intent = { ...go, forward: 0, hold: false, tap: false }): void => {
  for (let k = 0; k < Math.round(secs / TICK); k++) play(m, i);
};
/** Sin bots que decidan: las bajas las pone la prueba. */
const calm = (): Match => {
  const m = makeMatch(arena, nav, 'easy', 1);
  for (const f of m.game.fighters) f.mind = null;
  run(m, RULES.ready + 0.05);
  assert.equal(m.phase, 'play');
  return m;
};

test('son cuatro y en la salida se mira, pero ni se anda ni se dispara', () => {
  const m = makeMatch(arena, nav, 'normal', 1),
    me = m.game.fighters[0]!,
    at = m.game.fighters.map(f => [...f.body.pos]);
  assert.deepEqual(
    m.game.fighters.map(f => f.name),
    ['Tú', 'Nova', 'Kilo', 'Brasa'],
  );
  run(m, RULES.ready - 0.1, go);
  assert.equal(m.phase, 'ready');
  assert.deepEqual(
    m.game.fighters.map(f => [...f.body.pos]),
    at,
  );
  assert.equal(me.look, 0.7);
  assert.equal(me.shots, 0);
  run(m, 0.3, go);
  assert.equal(m.phase, 'play');
  assert.ok(me.shots > 0);
  assert.ok(Math.abs(m.left - RULES.time) < 0.5);
});

test('acaba a las 15 bajas y ya no se mueve nada', () => {
  const m = calm();
  m.game.fighters[2]!.kills = 14;
  run(m, 0.1);
  assert.equal(m.phase, 'play');
  m.game.fighters[2]!.kills = 15;
  run(m, 0.1);
  assert.equal(m.phase, 'end');
  assert.equal(m.winner, m.game.fighters[2]);
  const at = [...m.game.fighters[0]!.body.pos],
    left = m.left;
  run(m, 1, go);
  assert.deepEqual(m.game.fighters[0]!.body.pos, at);
  assert.equal(m.left, left);
});

test('acaba a los cinco minutos con quien va primero', () => {
  const m = calm();
  m.game.fighters[1]!.kills = 3;
  run(m, RULES.time - 1);
  assert.equal(m.phase, 'play');
  run(m, 1.1);
  assert.equal(m.phase, 'end');
  assert.equal(m.winner!.name, 'Nova');
  assert.equal(m.left, 0);
});

test('con empate en cabeza sigue hasta que alguien se adelanta', () => {
  for (const tie of [0, 4]) {
    const m = calm();
    m.game.fighters[1]!.kills = m.game.fighters[3]!.kills = tie;
    m.left = 0.05;
    run(m, 0.2);
    assert.equal(m.phase, 'extra');
    run(m, 20);
    assert.equal(m.phase, 'extra');
    assert.equal(m.winner, null);
    m.game.fighters[3]!.kills++;
    run(m, 0.1);
    assert.equal(m.phase, 'end');
    assert.equal(m.winner!.name, 'Brasa');
  }
  const both = calm();
  both.game.fighters[0]!.kills = both.game.fighters[1]!.kills = 15;
  run(both, 0.1);
  assert.equal(both.phase, 'extra');
});

test('la clasificación va por bajas y, a igualdad, por menos muertes', () => {
  const m = calm(),
    [a, b, c, d] = m.game.fighters;
  Object.assign(a!, { kills: 2, deaths: 5 });
  Object.assign(b!, { kills: 2, deaths: 1 });
  Object.assign(c!, { kills: 7, deaths: 9 });
  d!.deaths = 1;
  assert.deepEqual(ranking(m.game), [c, b, a, d]);
  assert.equal(accuracy(a!), 0);
  Object.assign(a!, { shots: 3, hits: 2 });
  assert.equal(accuracy(a!), 67);
});

test('sin bots está solo el jugador y la partida no se acaba', () => {
  const m = makeMatch(arena, nav, 'none', 1);
  assert.deepEqual(
    m.game.fighters.map(f => f.name),
    ['Tú'],
  );
  run(m, RULES.ready + RULES.time + 5);
  assert.equal(m.phase, 'play');
  assert.equal(m.winner, null);
});

test('sin bots, último en pie tampoco se acaba', () => {
  const m = makeMatch(arena, nav, 'none', 1, 'Tú', MODES.last);
  run(m, RULES.ready + 5);
  assert.equal(m.phase, 'play');
});
