import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crowd, makeMind } from '../sim/bot.ts';
import { HEALTH, RESPAWN, advance, makeGame, sees } from '../sim/game.ts';
import type { Fighter, Game, Intent } from '../sim/game.ts';
import { makeArena } from '../sim/map.ts';
import type { Vec } from '../sim/map.ts';
import { MAPS, navOf } from '../sim/maps.ts';
import { makeMission, play } from '../sim/match.ts';
import type { Match } from '../sim/match.ts';
import { MOST, bagAt } from '../sim/mission.ts';
import { MISSIONS } from '../sim/missions.ts';
import type { Foes, Mission } from '../sim/missions.ts';
import { TICK, makeBody } from '../sim/move.ts';
import { makeNav, nearest, survey } from '../sim/nav.ts';

const arena = makeArena(),
  nav = makeNav(arena),
  idle: Intent = { forward: 0, side: 0, jump: false, yaw: 0, look: 0, pitch: 0, hold: false, tap: false };
const put = (f: Fighter, at: Vec, look = 0): void => {
  f.body = makeBody(at);
  f.before = [...at];
  f.look = look;
  f.pitch = 0;
};
const gap = (a: Vec, b: Vec): number => Math.hypot(...a.map((v, i) => v - b[i]!));
const squad = (n: number, seed = 1): Game =>
  makeGame(
    arena,
    nav,
    Array.from({ length: n }, (_, i) => ({ name: `B${i}`, level: 'normal' as const })),
    seed,
  );
/** Una misión de prueba en la nave, ya pasada la salida. */
const begin = (goals: Mission['goals'], seed = 1): Match => {
  const m = makeMission(arena, nav, 'normal', seed, {
    title: 'Prueba',
    map: 'hall',
    start: { at: [-14, 0, 9], yaw: 0 },
    goals,
  });
  while (m.phase === 'ready') play(m, idle);
  return m;
};
const run = (m: Match, secs: number, each: () => void = () => {}): void => {
  for (let k = 0; k < secs / TICK; k++) {
    play(m, idle);
    each();
  }
};
const hunters = (count: number, more: Partial<Foes> = {}): Foes => ({ count, order: { kind: 'hunt' }, ...more });
const alive = (g: Game): Fighter[] => g.fighters.slice(1).filter(f => !f.dead);
/** El jugador elimina a uno de un tiro, y todo vuelve a su sitio. */
const slay = (m: Match, it: Fighter): void => {
  const me = m.game.fighters[0]!,
    home = [...me.body.pos] as Vec;
  put(me, [0, 3.01, 4]);
  put(it, [0, 3.01, 1]);
  it.health = 1;
  it.armour = 0;
  me.arms.since = 9;
  play(m, { ...idle, pitch: -0.1, tap: true });
  assert.ok(it.dead);
  put(me, home);
};

test('un tiro atraviesa a un compañero sin herirlo y da a quien está detrás', () => {
  const g = squad(2),
    [me, mate, foe] = g.fighters as [Fighter, Fighter, Fighter];
  const fire = (): number | null => {
    put(me, [0, 3.01, 4]);
    put(mate, [0, 3.01, 1]);
    put(foe, [0, 3.01, -2]);
    me.arms.since = 9;
    g.news = [];
    advance(g, { ...idle, pitch: -0.05, tap: true });
    const s = g.news.find(n => n.type === 'shot');
    assert.ok(s?.type === 'shot');
    return s.rays[0]!.hit;
  };
  assert.equal(fire(), mate.id);
  mate.health = foe.health = HEALTH;
  mate.side = me.side;
  assert.equal(fire(), foe.id);
  assert.equal(mate.health, HEALTH);
  assert.ok(foe.health < HEALTH);
});

test('un bot no elige ni oye a un compañero', () => {
  for (const same of [false, true]) {
    const g = squad(1),
      [me, it] = g.fighters as [Fighter, Fighter];
    if (same) it.side = me.side;
    put(me, [0, 3.01, 4]);
    put(it, [0, 3.01, -4], Math.PI);
    advance(g, idle);
    assert.equal(it.mind!.foe, same ? null : me.id);
    // De espaldas solo puede enterarse por el ruido.
    it.mind = makeMind('normal');
    put(it, [0, 3.01, -4]);
    me.arms.since = 9;
    advance(g, { ...idle, look: 1.5, tap: true });
    assert.equal(it.mind.last === null, same);
  }
});

test('en la campaña, cuantos más pelean más se reparten los tiros; sin órdenes, no', () => {
  const g = squad(5),
    [me, ...them] = g.fighters as [Fighter, ...Fighter[]],
    one = them[0]!;
  for (const f of them) {
    f.side = 1;
    f.order = { kind: 'hunt' };
  }
  one.mind!.foe = me.id;
  assert.equal(crowd(g, one), 1);
  let last = 1;
  for (const f of them.slice(1)) {
    f.mind!.foe = me.id;
    assert.ok(crowd(g, one) > last);
    last = crowd(g, one);
  }
  // Los caídos no cuentan, y en los otros modos nadie espera por los demás.
  them[4]!.dead = Infinity;
  assert.ok(crowd(g, one) < last);
  one.order = undefined;
  assert.equal(crowd(g, one), 1);
});

test('un guardia se queda cerca de su puesto; si oye un tiro va, y luego vuelve', () => {
  for (const [seed, at] of [
    [1, [0, 3, 0]],
    [2, [-14, 0, 9]],
    [3, [0, 3, -16.5]],
    [4, [20, 6, 5]],
  ] as [number, Vec][]) {
    const g = squad(1, seed),
      [me, it] = g.fighters as [Fighter, Fighter];
    me.dead = Infinity;
    it.order = { kind: 'guard', at };
    put(it, [...at]);
    const far = (): number => gap(it.body.pos, at);
    let top = 0,
      walked = 0;
    for (let k = 0; k < 60 / TICK; k++) {
      advance(g, null);
      top = Math.max(top, far());
      walked += Math.hypot(it.body.vel[0], it.body.vel[2]) * TICK;
    }
    assert.ok(top < 12, `semilla ${seed}: se aleja ${top.toFixed(1)} m`);
    assert.ok(walked > 60, `semilla ${seed}: solo anda ${walked.toFixed(0)} m`);
    // Un tiro a 20 m, de alguien que ya no está cuando llega.
    const noise = arena.spawns.map(s => s.at).find(s => gap(s, at) > 15 && gap(s, it.body.pos) < 31)!;
    put(me, [...noise]);
    me.dead = 0;
    it.mind = makeMind('normal');
    it.look = Math.atan2(noise[0] - it.body.pos[0], noise[2] - it.body.pos[2]);
    me.arms.since = 9;
    advance(g, { ...idle, pitch: 1.4, tap: true });
    me.dead = Infinity;
    assert.ok(it.mind.last, `semilla ${seed}: no lo oye`);
    top = 0;
    for (let k = 0; k < 40 / TICK; k++) {
      advance(g, null);
      top = Math.max(top, far());
    }
    assert.ok(top > 12, `semilla ${seed}: no va a mirar`);
    assert.ok(far() < 12, `semilla ${seed}: no vuelve, está a ${far().toFixed(1)} m`);
  }
});

test('un perseguidor en la otra punta de la nave llega hasta un jugador quieto', () => {
  let far = 0;
  for (const a of arena.spawns)
    for (const b of arena.spawns) {
      const g = squad(1, 3),
        [me, it] = g.fighters as [Fighter, Fighter];
      put(me, [...a.at]);
      put(it, [...b.at]);
      // Desde muchos sitios se ve media nave: solo cuentan los que obligan a buscar.
      if (gap(a.at, b.at) < 30 || sees(g, it, me)) continue;
      far++;
      it.order = { kind: 'hunt' };
      me.health = 1e9;
      let t = 0;
      for (; t < 30 && gap(it.body.pos, me.body.pos) > 15; t += TICK) advance(g, idle);
      assert.ok(t < 30, `de ${b.at} no llega a ${a.at}`);
    }
  assert.ok(far >= 4);
});

test('un perseguidor no apunta a través de la pared cuando le dicen dónde está', () => {
  const g = squad(1),
    [me, it] = g.fighters as [Fighter, Fighter];
  it.order = { kind: 'hunt' };
  put(me, [-14, 0.01, 20]);
  put(it, [-13, 3.01, -19]);
  advance(g, idle);
  assert.deepEqual(it.mind!.last, me.body.pos);
  assert.ok(it.mind!.age >= 1.5);
  assert.equal(it.mind!.foe, null);
});

test('los objetivos se cumplen en orden, y llegar antes al siguiente no cuenta', () => {
  const a: Vec = [0, 3, 0],
    b: Vec = [0, 3, -16.5],
    m = begin([
      { text: 'A', radio: 'Ve', kind: 'reach', at: a, radius: 2 },
      { text: 'B', kind: 'reach', at: b, radius: 2 },
      { text: 'C', kind: 'clear', foes: [hunters(1)] },
    ]),
    g = m.game,
    me = g.fighters[0]!,
    s = g.mission!;
  run(m, 0.1);
  assert.deepEqual(
    g.news.filter(n => n.type === 'radio'),
    [{ type: 'radio', text: 'Ve' }],
  );
  put(me, [...b]);
  run(m, 0.1);
  assert.equal(s.goal, 0);
  // Justo debajo tampoco es haber llegado.
  put(me, [0, 0.01, 0]);
  run(m, 0.05);
  assert.equal(s.goal, 0);
  put(me, [...a]);
  run(m, 0.1);
  assert.equal(s.goal, 1);
  put(me, [...b]);
  run(m, 0.1);
  assert.equal(s.goal, 2);
  assert.equal(alive(g).length, 1);
  slay(m, alive(g)[0]!);
  assert.equal(s.result, 'won');
  assert.equal(m.phase, 'end');
  assert.equal(m.winner, me);
  assert.deepEqual(
    g.news.filter(n => n.type === 'goal').map(n => n.goal),
    [0, 1, 2],
  );
});

test('salen de uno en uno, lejos y sin que se les vea, y el puesto descansa antes de volver a usarse', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const m = begin([{ text: '', kind: 'clear', foes: [hunters(3, { most: 1, every: 1 })] }], seed),
      g = m.game,
      me = g.fighters[0]!,
      left = new Map<number, number>();
    for (let k = 0; k < 3; k++) {
      g.news = [];
      for (let t = 0; t < 5 && !alive(g).length; t += TICK) play(m, idle);
      const [it, ...others] = alive(g);
      assert.ok(it && !others.length);
      assert.ok(gap(it.body.pos, me.body.pos) > 15);
      assert.equal(sees(g, me, it), false);
      if (left.has(it.id)) assert.ok(g.mission!.time - left.get(it.id)! >= RESPAWN);
      slay(m, it);
      left.set(it.id, g.mission!.time);
    }
    assert.equal(m.phase, 'end');
  }
});

test('nunca hay más de cinco vivos, y los demás esperan su hueco', () => {
  const m = begin([{ text: '', kind: 'clear', foes: [hunters(8)] }]),
    g = m.game,
    me = g.fighters[0]!;
  me.health = 1e9;
  let fallen = 0;
  for (let t = 0; t < 60 && m.phase !== 'end'; t += TICK) {
    play(m, idle);
    assert.ok(alive(g).length <= MOST);
    if (t > 0.5 && alive(g).length && fallen < 8) {
      slay(m, alive(g)[0]!);
      fallen++;
    }
  }
  assert.equal(fallen, 8);
  assert.equal(g.mission!.result, 'won');
});

test('las oleadas salen de 3, 4, 5 y 5, y la siguiente espera a que caiga el último y 10 segundos más', () => {
  const waves = [3, 4, 5, 5],
    m = begin([{ text: '', kind: 'waves', waves, rest: 10 }]),
    g = m.game,
    s = g.mission!,
    me = g.fighters[0]!;
  for (const [k, size] of waves.entries()) {
    g.news = [];
    // Salen todos, y ninguno encima de otro ni cerca.
    for (let t = 0; t < 12 && g.news.filter(n => n.type === 'spawn').length < size; t += TICK) {
      const before = alive(g);
      me.health = 1e9;
      play(m, idle);
      for (const f of alive(g))
        if (!before.includes(f)) {
          assert.ok(gap(f.body.pos, me.body.pos) > 15);
          for (const o of before) assert.ok(gap(f.body.pos, o.body.pos) > 1, 'uno encima de otro');
        }
    }
    me.health = 1e9;
    assert.equal(s.wave, k);
    assert.equal(alive(g).length, size);
    assert.ok(size <= MOST);
    run(m, 2, () => (me.health = 1e9));
    assert.equal(alive(g).length, size, 'no sale nadie de más');
    while (alive(g).length > 1) slay(m, alive(g)[0]!);
    run(m, 11, () => (me.health = 1e9));
    assert.equal(alive(g).length, 1, 'con uno vivo no empieza la siguiente');
    slay(m, alive(g)[0]!);
    if (k === waves.length - 1) break;
    assert.equal(s.result, null);
    run(m, 9.9);
    assert.equal(alive(g).length, 0);
    assert.ok(s.pause > 0 && s.pause < 0.2);
  }
  assert.equal(s.result, 'won');
  assert.equal(me.kills, 17);
});

test('los guardias salen a entre 4 y 10 m de su puesto', () => {
  const at: Vec = [0, 3, -16.5],
    m = begin([{ text: '', kind: 'clear', foes: [{ count: 4, order: { kind: 'guard', at } }] }]);
  assert.equal(alive(m.game).length, 0);
  run(m, TICK);
  const all = alive(m.game);
  assert.equal(all.length, 4);
  for (const f of all) {
    const d = gap(f.body.pos, at);
    assert.ok(d > 3.8 && d < 10.2, `a ${d.toFixed(1)} m`);
  }
});

test('al caer el jugador se pierde, una sola vez, y nada se mueve después', () => {
  const m = begin([{ text: '', kind: 'clear', foes: [hunters(5)] }]),
    g = m.game,
    me = g.fighters[0]!;
  let ends = 0;
  for (let t = 0; t < 120 && m.phase !== 'end'; t += TICK) {
    play(m, idle);
    if (g.mission!.result) ends++;
  }
  assert.equal(g.mission!.result, 'lost');
  assert.equal(ends, 1);
  assert.equal(me.deaths, 1);
  assert.equal(m.phase, 'end');
  assert.equal(m.winner, null);
  const now = JSON.stringify(g.fighters),
    { time } = g.mission!;
  run(m, 3);
  assert.equal(JSON.stringify(g.fighters), now);
  assert.equal(g.mission!.time, time);
});

test('la misma semilla da la misma misión', () => {
  const tale = (seed: number): string => {
    const m = begin([{ text: '', kind: 'clear', foes: [hunters(9)] }], seed);
    m.game.fighters[0]!.health = 1e9;
    run(m, 30);
    return JSON.stringify([m.game.fighters.map(f => [f.body.pos, f.look, f.shots, f.hits]), m.game.seed]);
  };
  assert.equal(tale(5), tale(5));
  assert.notEqual(tale(5), tale(6));
});

test('desde la salida de cada misión se llega a todos sus objetivos y puestos', () => {
  for (const { title, map, start, goals } of MISSIONS) {
    const place = MAPS[map].make(),
      ways = navOf(map, place),
      from = nearest(ways, start.at),
      { cost } = survey(ways, from);
    assert.ok(gap(ways.at[from]!, start.at) < 1.5, `${title}: la salida`);
    for (const goal of goals) {
      const spots: [Vec, number][] = goal.kind === 'reach' ? [[goal.at, goal.radius]] : [];
      for (const f of goal.foes ?? []) if (f.order.kind === 'guard') spots.push([f.order.at, 1.5]);
      for (const [at, radius] of spots) {
        const to = nearest(ways, at);
        assert.ok(Number.isFinite(cost[to]!), `${title}: no se llega a ${at}`);
        assert.ok(gap(ways.at[to]!, at) < radius, `${title}: ${at} no está en ningún camino`);
      }
    }
  }
});

const guards = (count: number, at: Vec, more: Partial<Foes> = {}): Foes => ({
  count,
  order: { kind: 'guard', at },
  ...more,
});
const boss = (g: Game, name: string): Fighter => g.fighters.find(f => f.name === name && !f.dead)!;

test('un jefe sale con su vida, su armadura y su arma, y la armadura del suelo no se la recorta', () => {
  const m = begin([
      { text: '', kind: 'clear', foes: [{ ...hunters(1), name: 'Brasa', health: 300, armour: 30, gun: 'ak' }] },
    ]),
    g = m.game;
  run(m, TICK);
  const it = boss(g, 'Brasa');
  assert.equal(it.id, 3);
  assert.deepEqual([it.health, it.full, it.armour, it.arms.gun], [300, 300, 30, 'ak']);
  put(it, [-1.5, 3, 0]);
  run(m, TICK);
  assert.deepEqual([it.health, it.armour], [300, 50]);
});

test('un jefe herido no busca botiquín, y un guardia sí', () => {
  for (const name of [undefined, 'Nova'] as const) {
    const m = begin([{ text: '', kind: 'clear', foes: [guards(1, [0, 3, -16.5], name && { name, health: 150 })] }]),
      g = m.game;
    run(m, TICK);
    const it = alive(g)[0]!;
    put(g.fighters[0]!, [-14, 0.01, 20]);
    it.health = 20;
    run(m, 0.2);
    assert.equal(it.mind!.fetch >= 0, !name);
  }
});

test('un guardia alerta pasa a perseguir en cuanto ve al jugador', () => {
  const at: Vec = [0, 3, 0],
    m = begin([
      { text: '', kind: 'clear', foes: [{ count: 1, name: 'Nova', order: { kind: 'guard', at, alert: true } }] },
    ]),
    g = m.game,
    me = g.fighters[0]!;
  put(me, [20, 6, 14]);
  run(m, TICK);
  const it = boss(g, 'Nova');
  put(it, [0, 3.01, -4], Math.PI);
  put(me, [-14, 0.01, 20]);
  run(m, TICK);
  assert.equal(it.order!.kind, 'guard');
  put(it, [0, 3.01, -4], Math.PI);
  put(me, [0, 3.01, 4]);
  run(m, 2 * TICK);
  assert.equal(it.order!.kind, 'hunt');
});

test('el maletín se coge y se entrega, y los guardias que queden siguen ahí', () => {
  const a: Vec = [0, 3, 0],
    b: Vec = [0, 3, -16.5],
    m = begin([
      { text: '', kind: 'reach', at: a, radius: 1.2, carry: 'take', foes: [guards(3, a)] },
      {
        text: '',
        kind: 'reach',
        at: b,
        radius: 2,
        carry: 'leave',
        foes: [{ ...hunters(1), name: 'Kilo', health: 150 }, hunters(9, { most: 4, every: 12 })],
      },
    ]),
    g = m.game,
    s = g.mission!,
    me = g.fighters[0]!;
  run(m, TICK);
  assert.deepEqual(bagAt(s), a);
  assert.equal(alive(g).length, 3);
  assert.ok(
    alive(g).every(f => f.id !== 2),
    'el puesto de Kilo está reservado',
  );
  me.health = 1e9;
  put(me, [...a]);
  run(m, 2 * TICK);
  assert.equal(s.goal, 1);
  assert.equal(bagAt(s), null);
  assert.equal(boss(g, 'Kilo').id, 2);
  assert.equal(alive(g).length, 5);
  put(me, [...b]);
  run(m, 2 * TICK);
  assert.equal(s.result, 'won');
});

test('los refuerzos llegan al bajar de 200 y de 100, una vez cada uno, y al caer el jefe se acaba', () => {
  for (const jump of [false, true]) {
    const at: Vec = [0, 3, -16.5],
      m = begin([
        {
          text: '',
          kind: 'clear',
          target: 'Brasa',
          foes: [
            guards(1, at, { name: 'Brasa', health: 300 }),
            hunters(2, { when: { name: 'Brasa', below: 200 } }),
            hunters(2, { when: { name: 'Brasa', below: 100 } }),
          ],
        },
      ]),
      g = m.game,
      me = g.fighters[0]!;
    const wait = (): number => {
      run(m, 1, () => (me.health = 1e9));
      return alive(g).length;
    };
    assert.equal(wait(), 1);
    const it = boss(g, 'Brasa');
    it.health = 200;
    assert.equal(wait(), 1);
    if (!jump) {
      it.health = 199;
      assert.equal(wait(), 3);
      // Aunque se cure y vuelva a bajar.
      it.health = 250;
      wait();
      it.health = 150;
      assert.equal(wait(), 3);
    }
    it.health = 60;
    assert.equal(wait(), 5);
    slay(
      m,
      alive(g).find(f => f !== it)!,
    );
    assert.equal(g.mission!.result, null);
    assert.equal(wait(), 4, 'no vuelven a llamar');
    slay(m, it);
    assert.equal(g.mission!.result, 'won');
  }
});

test('hay cinco misiones, y ningún jefe se queda sin puesto', () => {
  assert.equal(MISSIONS.length, 5);
  for (const m of MISSIONS)
    for (const goal of m.goals) {
      const names = (goal.foes ?? []).flatMap(f => f.name ?? []);
      assert.equal(new Set(names).size, names.length);
      if (goal.kind === 'clear' && goal.target) assert.ok(names.includes(goal.target));
      for (const f of goal.foes ?? []) if (f.when) assert.ok(names.includes(f.when.name));
    }
});
