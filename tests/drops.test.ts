import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MOST } from '../sim/drops.ts';
import { advance, makeGame } from '../sim/game.ts';
import type { Fighter, Game, Intent } from '../sim/game.ts';
import { makeArena } from '../sim/map.ts';
import type { Vec } from '../sim/map.ts';
import { TICK, makeBody } from '../sim/move.ts';
import { makeNav } from '../sim/nav.ts';
import { equip } from '../sim/weapons.ts';
import type { Gun } from '../sim/weapons.ts';

const arena = makeArena(),
  nav = makeNav(arena),
  idle: Intent = { forward: 0, side: 0, jump: false, yaw: 0, look: 0, pitch: 0, hold: false, tap: false };
const put = (f: Fighter, at: Vec): void => {
  f.body = makeBody(at);
  f.before = [...at];
};
const run = (g: Game, secs: number, i: Partial<Intent> = {}): void => {
  for (let k = 0; k < Math.round(secs / TICK); k++) advance(g, { ...idle, ...i });
};
/** El jugador en la losa, con el arma y esas balas, y un rival quieto en el otro extremo. */
const scene = (gun: Gun | null, ammo = 0): { g: Game; me: Fighter; it: Fighter } => {
  const g = makeGame(arena, nav, [{ name: 'B', level: 'easy' }], 1),
    [me, it] = g.fighters as [Fighter, Fighter];
  it.mind = null;
  put(it, [0, 3.01, -12]);
  put(me, [0, 3.01, 6]);
  if (gun) {
    equip(me.arms, gun);
    me.arms.ammo = ammo;
    me.arms.busy = 0;
  }
  run(g, 0.1);
  g.news = [];
  return { g, me, it };
};
const away = (f: Fighter, at: Vec): number => Math.hypot(f.body.pos[0] - at[0], f.body.pos[2] - at[2]);

test('la E suelta el arma delante, con sus balas, y deja la pistola', () => {
  const { g, me } = scene('smg', 37);
  run(g, TICK, { drop: true });
  assert.deepEqual([me.arms.gun, me.arms.ammo, me.arms.held], [null, 0, 'pistol']);
  run(g, 2);
  const [d] = g.drops;
  assert.deepEqual([g.drops.length, d!.kind, d!.ammo], [1, 'smg', 37]);
  assert.ok(d!.body.ground);
  assert.ok(d!.body.pos[2] < me.body.pos[2]);
  const far = away(me, d!.body.pos);
  assert.ok(far > 1 && far < 2.5, String(far));
  assert.equal(me.arms.gun, null);
});

test('se suelta también con la pistola en la mano, y sin arma la E no hace nada', () => {
  const { g, me } = scene('ak', 9);
  run(g, TICK, { swap: true });
  run(g, TICK, { drop: true });
  assert.deepEqual([me.arms.gun, g.drops.length], [null, 1]);
  run(g, TICK, { drop: true });
  assert.equal(g.drops.length, 1);
});

test('pegado a una pared, ni vuelve sola a la mano ni la atraviesa; al apartarse y volver, se coge', () => {
  const { g, me } = scene('smg', 5);
  put(me, [0, 0.01, arena.half - 0.5]);
  run(g, TICK, { drop: true, look: Math.PI });
  run(g, 3);
  assert.equal(me.arms.gun, null);
  const at: Vec = [...g.drops[0]!.body.pos];
  assert.ok(at[2] < arena.half);
  put(me, [0, 0.01, arena.half - 5]);
  run(g, TICK);
  put(me, at);
  run(g, TICK);
  assert.deepEqual([me.arms.gun, me.arms.ammo, g.drops.length], ['smg', 5, 0]);
  assert.deepEqual(g.news.at(-1), { type: 'take', who: 0, kind: 'smg', ammo: 5 });
});

test('encima de otra, la E suelta la propia y coge esa, y la soltada se queda', () => {
  const { g, me } = scene('smg', 21),
    other = g.items.find(i => i.kind === 'shotgun')!;
  put(me, [other.at[0], other.at[1] + 0.01, other.at[2]]);
  run(g, 0.2);
  assert.equal(me.arms.gun, 'smg');
  run(g, TICK, { drop: true });
  assert.deepEqual([me.arms.gun, me.arms.ammo, me.arms.held], ['shotgun', 8, 'shotgun']);
  run(g, 60);
  assert.deepEqual([g.drops.length, g.drops[0]!.kind, g.drops[0]!.ammo], [1, 'smg', 21]);
});

test('entre dos soltadas también se cambia, y cada una guarda sus balas', () => {
  const { g, me, it } = scene('ak', 11);
  run(g, TICK, { drop: true });
  run(g, 2);
  equip(me.arms, 'smg');
  me.arms.ammo = 40;
  put(me, g.drops[0]!.body.pos);
  run(g, TICK);
  assert.equal(me.arms.gun, 'smg');
  run(g, TICK, { drop: true });
  assert.deepEqual([me.arms.gun, me.arms.ammo], ['ak', 11]);
  assert.deepEqual([g.drops.length, g.drops[0]!.kind, g.drops[0]!.ammo], [1, 'smg', 40]);
  run(g, 2);
  put(it, g.drops[0]!.body.pos);
  run(g, TICK);
  assert.deepEqual([it.arms.gun, it.arms.ammo, g.drops.length], ['smg', 40, 0]);
});

test('una igual suma sus balas hasta el máximo', () => {
  const { g, me, it } = scene('smg', 30);
  run(g, TICK, { drop: true });
  run(g, 2);
  equip(it.arms, 'smg');
  it.arms.ammo = 100;
  put(it, g.drops[0]!.body.pos);
  run(g, TICK);
  assert.deepEqual([it.arms.ammo, g.drops.length, me.arms.gun], [120, 0, null]);
});

test('desde un borde cae abajo', () => {
  const { g, me } = scene('smg', 5);
  const edge = ([x, z]: [number, number]): boolean => {
    put(me, [x, 3.01, z]);
    run(g, 0.3);
    return Math.abs(me.body.pos[1] - 3) < 0.05;
  };
  // Por el costado de la losa hacia +x, el último sitio donde aún se está de pie.
  let x = 0;
  while (x < 20 && edge([x, 6])) x += 0.1;
  put(me, [x - 0.1, 3.01, 6]);
  g.drops = [];
  equip(me.arms, 'smg');
  run(g, TICK, { drop: true, look: -Math.PI / 2 });
  run(g, 3);
  assert.ok(g.drops[0]!.body.pos[1] < 0.5, String(g.drops[0]!.body.pos));
});

test('al morir no se suelta nada, y no se acumulan más de la cuenta', () => {
  const { g, me } = scene('smg', 5);
  me.health = 0;
  me.dead = 0.1;
  run(g, 0.3, { drop: true });
  assert.equal(g.drops.length, 0);
  for (let k = 1; k <= MOST + 3; k++) {
    put(me, [0, 3.01, 6]);
    equip(me.arms, 'smg');
    me.arms.ammo = k;
    run(g, TICK, { drop: true });
  }
  assert.equal(g.drops.length, MOST);
  assert.equal(g.drops[0]!.ammo, 4);
});
