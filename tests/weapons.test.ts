import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SKILL, makeMind } from '../sim/bot.ts';
import { advance, makeGame } from '../sim/game.ts';
import type { Fighter, Game, Happening, Intent } from '../sim/game.ts';
import { GUN_BACK, makeItems, offer } from '../sim/items.ts';
import { makeArena } from '../sim/map.ts';
import type { Vec } from '../sim/map.ts';
import { TICK, makeBody } from '../sim/move.ts';
import { makeNav } from '../sim/nav.ts';
import { SWAP, WEAPONS, equip, makeArms, spend, stray } from '../sim/weapons.ts';
import type { Gun } from '../sim/weapons.ts';

const arena = makeArena(),
  nav = makeNav(arena),
  idle: Intent = { forward: 0, side: 0, jump: false, yaw: 0, look: 0, pitch: 0, hold: false, tap: false };
const put = (f: Fighter, at: Vec, look = 0): void => {
  f.body = makeBody(at);
  f.before = [...at];
  f.look = look;
  f.pitch = 0;
};
const run = (g: Game, secs: number, i: Partial<Intent> = {}, until: () => boolean = () => false): number => {
  let k = 0;
  for (; k < Math.round(secs / TICK) && !until(); k++) advance(g, { ...idle, ...i });
  return k * TICK;
};
/** El jugador, ya con el arma en la mano, y tantos rivales sin cabeza como sitios. */
const range = (gun: Gun | null, ...at: Vec[]): { g: Game; me: Fighter; them: Fighter[] } => {
  const g = makeGame(
      arena,
      nav,
      at.map((_, i) => ({ name: `B${i}`, level: 'easy' as const })),
      1,
    ),
    [me, ...them] = g.fighters as [Fighter, ...Fighter[]];
  put(me, [0, 3.01, 4]);
  them.forEach((f, i) => {
    f.mind = null;
    f.health = 1e6;
    put(f, at[i]!);
  });
  if (gun) {
    equip(me.arms, gun);
    me.arms.busy = 0;
  }
  g.news = [];
  return { g, me, them };
};
type Shot = Extract<Happening, { type: 'shot' }>;
const shots = (g: Game): Shot[] => g.news.filter(n => n.type === 'shot');
const item = (g: Game, kind: Gun) => g.items.find(i => i.kind === kind)!;
/** Encima de un objeto. */
const over = (f: Fighter, at: Vec): void => put(f, [at[0], at[1] + 0.01, at[2]]);

test('cada arma dispara a su ritmo, se pulse o se mantenga', () => {
  for (const gun of ['smg', 'shotgun'] as const)
    for (const how of [{ tap: true }, { hold: true }]) {
      const { g, me } = range(gun);
      me.arms.ammo = 1000;
      run(g, 3, how);
      const n = shots(g).length,
        want = 3 / WEAPONS[gun].hold;
      assert.ok(n > want * 0.85 && n <= want + 1, `${gun}: ${n} de ${want}`);
    }
});

test('la ametralladora quita 14 al cuerpo y 21 a la cabeza', () => {
  for (const [pitch, damage] of [
    [-0.1, 14],
    [0, 21],
  ] as const) {
    const {
      g,
      them: [it],
    } = range('smg', [0, 3.01, 1]);
    it!.health = 100;
    run(g, TICK, { pitch, tap: true });
    assert.equal(it!.health, 100 - damage);
  }
});

test('la escopeta suma los perdigones antes de repartir con la armadura', () => {
  const {
    g,
    me,
    them: [it],
  } = range('shotgun', [0, 3.01, 2]);
  it!.health = 100;
  it!.armour = 50;
  run(g, TICK, { pitch: -0.25, tap: true });
  // 10 perdigones son 110: la armadura para 50 y no 73, que es más de lo que tiene.
  assert.deepEqual([it!.health, it!.armour], [40, 0]);
  assert.deepEqual([me.shots, me.hits, me.arms.ammo], [1, 1, 7]);
  const [s] = shots(g);
  assert.equal(s!.rays.length, 10);
  assert.ok(s!.rays.every(r => !r.head));
});

test('un disparo de escopeta puede dar a dos y ser dos bajas, ninguna de cabeza', () => {
  const { g, me, them } = range('shotgun', [-0.5, 3.01, 1], [0.5, 3.01, 1]);
  for (const f of them) f.health = 1;
  run(g, TICK, { tap: true, pitch: 0 });
  assert.equal(me.kills, 2);
  assert.equal(me.hits, 1);
  assert.deepEqual(
    g.news.filter(n => n.type === 'kill').map(n => n.type === 'kill' && n.head),
    [false, false],
  );
});

test('la dispersión crece hasta su máximo, no lo pasa y se recupera; la pistola va recta', () => {
  let seed = 1;
  const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647,
    d: Vec = [0, Math.SQRT1_2, -Math.SQRT1_2];
  let far = 0;
  for (let k = 0; k < 5000; k++) {
    const s = stray(d, 0.05, random);
    assert.ok(Math.abs(Math.hypot(...s) - 1) < 1e-9);
    far = Math.max(far, Math.acos(Math.min(1, s[0] * d[0] + s[1] * d[1] + s[2] * d[2])));
  }
  assert.ok(far <= 0.05 + 1e-6 && far > 0.049);
  assert.equal(stray(d, 0, random), d);
  const { g, me } = range('smg'),
    [from, to] = WEAPONS.smg.spread,
    wide = Array.from({ length: 13 }, () => spend(me.arms));
  assert.equal(wide[0], from);
  assert.ok(wide.every((v, i) => !i || v >= wide[i - 1]!));
  assert.ok(Math.abs(wide.at(-1)! - to) < 1e-9);
  run(g, 0.29);
  assert.ok(me.arms.heat > 0);
  run(g, 0.02);
  assert.equal(me.arms.heat, 0);
  assert.equal(spend(makeArms()), 0);
});

test('al pasar se coge y se empuña con el hueco vacío, y vuelve a su hora', () => {
  const { g, me } = range(null),
    it = item(g, 'smg');
  over(me, it.at);
  run(g, TICK);
  assert.deepEqual([me.arms.gun, me.arms.ammo, me.arms.held], ['smg', 60, 'smg']);
  assert.deepEqual(g.news, [{ type: 'take', who: 0, kind: 'smg' }]);
  put(me, [0, 3.01, 4]);
  run(g, GUN_BACK - 0.1);
  assert.ok(it.wait > 0);
  run(g, 0.2);
  assert.equal(it.wait, 0);
});

test('la misma arma suma balas hasta el máximo, y con el máximo se queda', () => {
  const { g, me } = range('shotgun'),
    it = item(g, 'shotgun');
  me.arms.ammo = 12;
  me.arms.held = 'pistol';
  over(me, it.at);
  run(g, TICK);
  assert.deepEqual([me.arms.ammo, me.arms.held], [16, 'pistol']);
  it.wait = 0;
  run(g, 0.1);
  assert.equal(it.wait, 0);
});

test('una distinta solo se coge pidiéndola, y la de antes desaparece', () => {
  const { g, me } = range('smg'),
    it = item(g, 'shotgun'),
    many = g.items.length;
  over(me, it.at);
  run(g, 0.2);
  assert.equal(me.arms.gun, 'smg');
  assert.equal(offer(g.items, me), it);
  run(g, TICK, { take: true });
  assert.deepEqual([me.arms.gun, me.arms.ammo, me.arms.held], ['shotgun', 8, 'shotgun']);
  assert.equal(offer(g.items, me), null);
  assert.ok(it.wait > 0);
  assert.equal(g.items.length, many);
  put(me, [0, 3.01, 4]);
  run(g, TICK, { take: true });
  assert.equal(me.arms.gun, 'shotgun');
});

test('alternar tarda lo suyo y no salta la espera del último tiro', () => {
  const { g, me } = range('smg');
  run(g, TICK, { swap: true });
  assert.equal(me.arms.held, 'pistol');
  const t = run(g, 2, { tap: true }, () => shots(g).length > 0);
  assert.ok(Math.abs(t - SWAP) < 0.03, String(t));
  const o = range('shotgun');
  run(o.g, TICK, { tap: true });
  run(o.g, TICK, { swap: true });
  const u = run(o.g, 2, { tap: true }, () => shots(o.g).length > 1);
  assert.ok(Math.abs(u - WEAPONS.shotgun.tap) < 0.03, String(u));
  const e = range(null);
  run(e.g, TICK, { swap: true });
  assert.equal(e.me.arms.held, 'pistol');
  assert.equal(e.me.arms.busy, 0);
});

test('sin balas vuelve a la pistola y deja el hueco libre', () => {
  const { g, me } = range('shotgun');
  me.arms.ammo = 1;
  run(g, TICK, { tap: true });
  assert.deepEqual([me.arms.gun, me.arms.ammo, me.arms.held], [null, 0, 'pistol']);
  run(g, 2, { tap: true });
  assert.equal(shots(g)[1]!.weapon, 'pistol');
});

test('al morir se pierde el arma', () => {
  const { g, me } = range('smg');
  me.health = 0;
  me.dead = 0.1;
  run(g, 0.2);
  assert.equal(me.dead, 0);
  assert.deepEqual(me.arms, { ...makeArms(), since: me.arms.since });
});

test('las armas están a seis metros o más de donde se aparece', () => {
  for (const i of makeItems())
    if (i.kind === 'smg' || i.kind === 'shotgun')
      for (const s of arena.spawns)
        assert.ok(Math.hypot(...i.at.map((v, k) => v - s.at[k]!)) >= 6, `${i.at} y ${s.at}`);
});

test('un bot de ronda acaba yendo a por un arma y la coge', () => {
  let got = 0;
  for (let seed = 1; seed <= 8; seed++) {
    const g = makeGame(arena, nav, [{ name: 'A', level: 'normal' }], seed, null),
      it = g.fighters[0]!;
    if (run(g, 60, {}, () => it.arms.gun !== null) < 59) got++;
  }
  assert.ok(got >= 7, `${got} de 8`);
});

test('el bot saca la escopeta de cerca, la guarda de lejos y en medio no cambia', () => {
  const g = makeGame(
      arena,
      nav,
      [
        { name: 'A', level: 'normal' },
        { name: 'B', level: 'normal' },
      ],
      2,
      null,
    ),
    [a, b] = g.fighters as [Fighter, Fighter];
  b.mind = null;
  b.health = 1e6;
  a.mind = makeMind('normal');
  equip(a.arms, 'shotgun');
  const at = (z: number) => {
    put(a, [0, 3.01, 14], 0);
    put(b, [0, 3.01, 14 - z]);
    a.arms.busy = 0;
    advance(g, null);
    return a.arms.held;
  };
  assert.equal(at(12), 'pistol');
  assert.equal(at(9), 'pistol');
  assert.equal(at(7), 'shotgun');
  assert.equal(at(9), 'shotgun');
  assert.equal(at(12), 'pistol');
});

test('el bot dispara la ametralladora a ráfagas de cuatro a ocho', () => {
  const g = makeGame(
      arena,
      nav,
      [
        { name: 'A', level: 'normal' },
        { name: 'B', level: 'normal' },
      ],
      2,
      null,
    ),
    [a, b] = g.fighters as [Fighter, Fighter];
  b.mind = null;
  b.health = 1e6;
  equip(a.arms, 'smg');
  a.arms.ammo = 1000;
  put(a, [0, 3.01, 4]);
  put(b, [0, 3.01, -4]);
  const times: number[] = [];
  for (let k = 0; k < 20 / TICK; k++) {
    advance(g, null);
    a.health = 100;
    for (const n of g.news.splice(0)) if (n.type === 'shot') times.push(k * TICK);
  }
  // Un giro brusco del rival puede partir una ráfaga: se mira la mayoría.
  const bursts: number[] = [1];
  for (let i = 1; i < times.length; i++)
    if (times[i]! - times[i - 1]! > SKILL.normal.pace * 0.7) bursts.push(1);
    else bursts[bursts.length - 1]!++;
  const good = bursts.filter(n => n >= 4 && n <= 8).length;
  assert.ok(bursts.length > 8 && good >= bursts.length * 0.7, bursts.join(' '));
});
