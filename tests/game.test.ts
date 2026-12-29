import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SKILL, makeMind } from '../sim/bot.ts';
import type { Level } from '../sim/bot.ts';
import { HEALTH, RESPAWN, advance, eyeOf, makeGame, sees } from '../sim/game.ts';
import type { Fighter, Game, Intent } from '../sim/game.ts';
import { makeArena } from '../sim/map.ts';
import type { Vec } from '../sim/map.ts';
import { TICK, makeBody } from '../sim/move.ts';
import { makeNav, nearest, route } from '../sim/nav.ts';
import { WEAPONS } from '../sim/weapons.ts';

const arena = makeArena(),
  nav = makeNav(arena),
  idle: Intent = { forward: 0, side: 0, jump: false, yaw: 0, look: 0, pitch: 0, hold: false, tap: false };
const put = (f: Fighter, at: Vec, look = 0): void => {
  f.body = makeBody(at);
  f.before = [...at];
  f.look = look;
  f.pitch = 0;
};
const run = (
  g: Game,
  secs: number,
  i: (k: number) => Partial<Intent> = () => ({}),
  until: () => boolean = () => false,
): number => {
  let k = 0;
  for (; k < secs / TICK && !until(); k++) advance(g, { ...idle, ...i(k) });
  return k * TICK;
};
/** El jugador en el centro mirando a un bot sin cabeza propia, a cinco metros. */
const range = (): { g: Game; me: Fighter; it: Fighter } => {
  const g = makeGame(arena, nav, [{ name: 'Bot', level: 'easy' }], 1),
    [me, it] = g.fighters as [Fighter, Fighter];
  it.mind = null;
  put(me, [0, 3.01, 4]);
  put(it, [0, 3.01, -1]);
  g.news = [];
  return { g, me, it };
};
const shots = (g: Game) => g.news.filter(n => n.type === 'shot');

test('cuatro tiros al cuerpo o dos a la cabeza', () => {
  for (const [pitch, times, head] of [
    [-0.1, 4, false],
    [0, 2, true],
  ] as const) {
    const { g, me, it } = range();
    let fired = 0;
    // El rival no juega: solo el primero recibe lo que se pulsa.
    const alone = (i: Intent): void => {
      const keep = it.body;
      advance(g, i);
      if (!it.dead) ((it.body = keep), put(it, [0, 3.01, -1]));
    };
    while (!it.dead && fired < 9) {
      alone({ ...idle, pitch, tap: true });
      fired++;
      for (let k = 0; k < 24; k++) alone({ ...idle, pitch });
    }
    assert.equal(fired, times);
    assert.equal(me.kills, 1);
    assert.equal(it.deaths, 1);
    const s = shots(g).at(-1);
    assert.ok(s?.type === 'shot' && s.rays[0]!.head === head);
  }
});

test('manteniendo se dispara más despacio que pulsando, y nunca más rápido que la pistola', () => {
  const count = (i: Partial<Intent>): number => {
    const { g } = range();
    g.fighters.pop();
    run(g, 3, () => i);
    return shots(g).length;
  };
  assert.ok(Math.abs(count({ hold: true }) - 3 / WEAPONS.pistol.hold) <= 1);
  assert.ok(Math.abs(count({ tap: true }) - 3 / WEAPONS.pistol.tap) <= 2);
});

test('las paredes paran las balas y la vista', () => {
  const { g, me, it } = range();
  put(me, [-4.1, 0.01, -8]);
  put(it, [-4.1, 0.01, 0]);
  assert.equal(sees(g, me, it), false);
  run(g, 0.1, () => ({ look: Math.PI, tap: true }));
  const s = shots(g)[0];
  assert.ok(s?.type === 'shot' && s.rays[0]!.hit === null && s.rays[0]!.normal?.[2] === -1);
  assert.equal(it.health, HEALTH);
  put(me, [0, 0.01, -8]);
  put(it, [0, 0.01, 0]);
  assert.equal(sees(g, me, it), true);
});

test('quien muere vuelve enseguida, entero y lejos', () => {
  const { g, me, it } = range();
  it.health = 1;
  run(g, 0.05, () => ({ pitch: -0.1, tap: true }));
  assert.ok(it.dead > 0);
  run(g, RESPAWN + 0.1, () => ({}));
  assert.equal(it.dead, 0);
  assert.equal(it.health, HEALTH);
  assert.ok(Math.hypot(...it.body.pos.map((v, i) => v - me.body.pos[i]!)) > 12);
});

test('se puede ir andando de cualquier sitio donde se aparece a cualquier otro', () => {
  assert.ok(nav.at.length > 600, String(nav.at.length));
  for (const a of arena.spawns)
    for (const b of arena.spawns)
      if (a !== b) assert.ok(route(nav, nearest(nav, a.at), nearest(nav, b.at)).length, `${a.at} a ${b.at}`);
});

test('el bot no sabe dónde está quien no ha visto ni oído', () => {
  const g = makeGame(arena, nav, [{ name: 'Bot', level: 'hard' }], 3),
    [me, it] = g.fighters as [Fighter, Fighter];
  put(me, [-14, 0.01, 20]);
  put(it, [-13, 3.01, -19], 0);
  run(g, 0.05);
  assert.equal(it.mind!.last, null);
  assert.equal(it.mind!.seen, 0);
  // De espaldas tampoco lo ve, pero si dispara lo oye y se gira.
  put(me, [0, 3.01, 4]);
  put(it, [0, 3.01, -4], 0);
  it.mind = makeMind('hard');
  advance(g, idle);
  assert.equal(it.mind!.seen, 0);
  run(g, 0.05, () => ({ look: 1.5, tap: true }));
  assert.ok(it.mind!.last);
  run(
    g,
    1,
    () => ({}),
    () => it.mind!.seen > 0,
  );
  assert.ok(it.mind!.seen > 0);
});

test('el bot tarda en reaccionar y mata a quien se queda quieto, antes cuanto más difícil', () => {
  const time = (level: Level): number => {
    let sum = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const g = makeGame(arena, nav, [{ name: 'Bot', level }], seed),
        [me, it] = g.fighters as [Fighter, Fighter];
      put(me, [0, 3.01, 4]);
      put(it, [0, 3.01, -12], Math.PI);
      g.news = [];
      const first = run(
        g,
        5,
        () => ({}),
        () => shots(g).length > 0,
      );
      assert.ok(first >= SKILL[level].react, `${level} dispara a los ${first}`);
      sum +=
        first +
        run(
          g,
          60,
          () => ({}),
          () => me.deaths > 0,
        );
      assert.equal(me.deaths, 1);
    }
    return sum / 12;
  };
  const t = (['easy', 'normal', 'hard'] as const).map(time);
  console.log('segundos en matar a alguien quieto:', t.map(v => v.toFixed(1)).join(', '));
  assert.ok(t[0]! > t[1]! && t[1]! > t[2]!);
  assert.ok(t[2]! > 1);
});

test('el bot recorre el mapa entero y encuentra a quien se esconde', () => {
  const g = makeGame(arena, nav, [{ name: 'Bot', level: 'normal' }], 5),
    [me, it] = g.fighters as [Fighter, Fighter];
  me.dead = 1e9;
  const cells = new Set<string>(),
    floors = new Set<number>();
  let still = 0,
    worst = 0;
  run(g, 120, () => {
    const [x, y, z] = it.body.pos;
    cells.add(`${Math.round(x / 6)},${Math.round(z / 6)}`);
    if (it.body.ground) floors.add(Math.round(y));
    still = Math.hypot(it.body.vel[0], it.body.vel[2]) < 1 ? still + TICK : 0;
    worst = Math.max(worst, still);
    return {};
  });
  assert.ok(
    [0, 3, 6].every(h => floors.has(h)),
    `${[...floors]}`,
  );
  assert.ok(cells.size > 25, String(cells.size));
  assert.ok(worst < 1.5, `parado ${worst} s`);
  me.dead = 0;
  let slow = 0;
  for (const s of arena.spawns) {
    me.health = 1e9;
    put(me, [...s.at]);
    put(it, [-s.at[0], s.at[1] + 0.01, -s.at[2]]);
    it.mind = makeMind('normal');
    slow = Math.max(
      slow,
      run(
        g,
        90,
        () => ({}),
        () => it.mind!.seen > 0,
      ),
    );
    assert.ok(it.mind!.seen > 0, `no lo encuentra en ${s.at}`);
  }
  console.log(`lo que más tarda en encontrar: ${slow.toFixed(0)} s`);
});

test('entre bots gana el más difícil', () => {
  for (const [a, b] of [
    ['hard', 'normal'],
    ['normal', 'easy'],
  ] as const) {
    const g = makeGame(
      arena,
      nav,
      [
        { name: 'A', level: a },
        { name: 'B', level: b },
      ],
      9,
      null,
    );
    run(g, 400);
    const [x, y] = g.fighters as [Fighter, Fighter];
    console.log(`${a} ${x.kills} - ${y.kills} ${b}`);
    assert.ok(x.kills > y.kills && x.kills + y.kills >= 10);
  }
});

test('agachado baja la vista, un tiro a la altura de la cabeza pasa por encima y una caja baja lo tapa', () => {
  const { g, me, it } = range();
  it.big = false;
  it.look = Math.PI;
  run(g, 0.1);
  const high = eyeOf(it)[1];
  it.body.low = true;
  assert.ok(Math.abs(high - eyeOf(it)[1] - 0.6) < 1e-9);
  run(g, 0.02, () => ({ tap: true }));
  assert.equal(it.health, HEALTH);
  it.body.low = false;
  run(g, 0.5);
  it.body.low = false;
  run(g, 0.02, () => ({ tap: true }));
  assert.ok(it.health < HEALTH);
  const cover = {
    ...g,
    arena: {
      ...arena,
      boxes: [
        ...arena.boxes,
        {
          kind: 'low' as const,
          min: [-1, 3, 3] as [number, number, number],
          max: [1, 4.2, 3.5] as [number, number, number],
        },
      ],
    },
  };
  it.health = HEALTH;
  assert.equal(sees(cover, it, me), true);
  me.body.low = true;
  assert.equal(sees(cover, it, me), false);
});
