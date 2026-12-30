import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HEALTH, advance, hurt, makeGame } from '../sim/game.ts';
import type { Fighter, Game } from '../sim/game.ts';
import { ARMOUR, GIVES, makeItems } from '../sim/items.ts';
import { makeArena } from '../sim/map.ts';
import { TICK, blocked, makeBody } from '../sim/move.ts';
import { makeNav } from '../sim/nav.ts';

const arena = makeArena(),
  nav = makeNav(arena);
const alone = (): { g: Game; me: Fighter } => {
  const g = makeGame(arena, nav, [], 1);
  return { g, me: g.fighters[0]! };
};
const run = (g: Game, secs: number): void => {
  for (let k = 0; k < secs / TICK; k++) advance(g, null);
};
const stand = (f: Fighter, at: readonly number[]): void => {
  f.body = makeBody([at[0]!, at[1]! + 0.01, at[2]!]);
};

test('hay ocho objetos y cinco armas, con suelo y fuera de las cajas', () => {
  const items = makeItems(),
    count = (k: string): number => items.filter(i => i.kind === k).length;
  assert.deepEqual(
    [count('small'), count('big'), count('armour'), count('smg'), count('shotgun'), count('ak')],
    [6, 1, 1, 2, 2, 1],
  );
  for (const i of items) {
    // La AK y la armadura son una y una: cada una es la gemela de la otra.
    const twin = i.kind === 'ak' ? 'armour' : i.kind === 'armour' ? 'ak' : i.kind;
    assert.ok(
      items.some(o => o.kind === twin && o.at[0] === -i.at[0] + 0 && o.at[1] === i.at[1] && o.at[2] === -i.at[2] + 0),
      `sin gemelo ${i.at}`,
    );
    assert.equal(blocked([i.at[0], i.at[1] + 0.01, i.at[2]], arena.boxes), false, `${i.at}`);
    assert.ok(blocked([i.at[0], i.at[1] - 0.05, i.at[2]], arena.boxes), `en el aire ${i.at}`);
  }
});

test('cada objeto da lo suyo, desaparece y vuelve a su hora', () => {
  for (const kind of ['small', 'big', 'armour'] as const) {
    const { g, me } = alone(),
      item = g.items.find(i => i.kind === kind)!;
    me.health = 10;
    stand(me, item.at);
    g.news = [];
    run(g, 0.1);
    assert.equal(me.health, 10 + GIVES[kind].health);
    assert.equal(me.armour, GIVES[kind].armour);
    assert.ok(item.wait > 0);
    assert.deepEqual(g.news, [{ type: 'take', who: 0, kind }]);
    stand(me, [-14, 0, 9]);
    run(g, GIVES[kind].back - 0.3);
    assert.ok(item.wait > 0);
    run(g, 0.4);
    assert.equal(item.wait, 0);
  }
});

test('no pasa del máximo, y si no hace falta no se gasta', () => {
  const { g, me } = alone(),
    item = g.items.find(i => i.kind === 'big')!;
  stand(me, item.at);
  run(g, 0.1);
  assert.equal(item.wait, 0);
  me.health = 80;
  run(g, 0.1);
  assert.equal(me.health, HEALTH);
  assert.ok(item.wait > 0);
  const vest = g.items.find(i => i.kind === 'armour')!;
  me.armour = ARMOUR;
  stand(me, vest.at);
  run(g, 0.1);
  assert.equal(vest.wait, 0);
});

test('la armadura para dos tercios hasta gastarse, siempre en enteros', () => {
  const { me } = alone();
  me.armour = 50;
  hurt(me, 25);
  assert.deepEqual([me.health, me.armour], [92, 33]);
  hurt(me, 50);
  assert.deepEqual([me.health, me.armour], [75, 0]);
  hurt(me, 25);
  assert.deepEqual([me.health, me.armour], [50, 0]);
});

test('un muerto no recoge nada', () => {
  const { g, me } = alone(),
    item = g.items[0]!;
  stand(me, item.at);
  me.health = 0;
  me.dead = 1;
  run(g, 0.5);
  assert.equal(item.wait, 0);
});
