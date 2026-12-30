/** Lo que decide un bot. Solo sabe lo que ve, lo que oye y quién le ha dado: nunca mira a través de las paredes. En la campaña, a quien persigue le dicen cada poco dónde está el jugador. */
import { dropOf, eyeOf, random, sees } from './game.ts';
import type { Fighter, Game, Intent } from './game.ts';
import { ARMOUR, near, wants } from './items.ts';
import type { ItemKind } from './items.ts';
import type { Vec } from './map.ts';
import { TICK, blocked } from './move.ts';
import { nearest, reach, route, survey } from './nav.ts';
import type { Link } from './nav.ts';
import { WEAPONS, isGun } from './weapons.ts';

export type Level = 'easy' | 'normal' | 'hard';
/** `react`: segundos en disparar desde que ve. `miss`: cuánto se desvía, en radianes. `pace`: entre disparos. `turn`: giro por segundo. `hop`: cuánto salta peleando.
 * `run` y `fight`: a qué parte de la carrera del jugador va de ronda y peleando. `swap`: segundos entre cambios de lado. `still`: cuántas veces se para a disparar. */
export const SKILL: Record<
  Level,
  {
    react: number;
    miss: number;
    pace: number;
    turn: number;
    hop: number;
    run: number;
    fight: number;
    swap: number;
    still: number;
  }
> = {
  easy: { react: 0.75, miss: 0.12, pace: 0.75, turn: 3.5, hop: 0.05, run: 0.54, fight: 0.34, swap: 1.4, still: 0.2 },
  normal: { react: 0.42, miss: 0.07, pace: 0.5, turn: 6, hop: 0.2, run: 0.66, fight: 0.48, swap: 0.9, still: 0.1 },
  hard: { react: 0.24, miss: 0.045, pace: 0.38, turn: 10, hop: 0.4, run: 0.78, fight: 0.62, swap: 0.6, still: 0 },
};
/** En la campaña, cuántos disparan a su ritmo a la vez. Si son más los que ven al jugador, se reparten los tiros: cada uno espera más y apunta peor. */
const SHARE: Record<Level, number> = { easy: 0.7, normal: 1, hard: 2 };
const VIEW = 1.05,
  HEARING = 32,
  MEMORY = 6;
/** Con menos vida que HUNGRY busca un botiquín si está a solas; con menos que WEAK, aunque esté peleando. */
const HUNGRY = 60,
  WEAK = 35,
  FORGET = 10;
/** Hasta dónde llega la ronda de un guardia, en metros, y cada cuántos segundos avisan a un perseguidor. */
const BEAT = 10,
  CALL = 5;

export interface Mind {
  level: Level;
  path: Link[];
  plan: number;
  /** Tiempo viendo sin parar al rival. */ seen: number;
  /** Dónde cree que está, y desde hace cuánto. */ last: Vec | null;
  age: number;
  off: [number, number];
  aim: [number, number];
  shift: number;
  side: number;
  swap: number;
  jump: number;
  rest: number;
  slow: number;
  /** Por qué lado sale cuando se engancha en la calle; 0, por el centro de su punto. */ dodge: -1 | 0 | 1;
  /** Lo que lleva con el paso actual. */ spent: number;
  /** Con quién pelea. */ foe: number | null;
  /** Objeto al que va; -1 si a ninguno. */ fetch: number;
  /** Objetos que encontró vacíos, y cuánto falta para volver a probar. */ gone: Map<number, number>;
  pick: number;
  /** Tiros que le quedan a la ráfaga. */ burst: number;
  /** Lo que falta para que le digan por radio dónde está el jugador. */ call: number;
}
export const makeMind = (level: Level): Mind => ({
  level,
  path: [],
  plan: 0,
  seen: 0,
  last: null,
  age: 99,
  off: [0, 0],
  aim: [0, 0],
  shift: 0,
  side: 1,
  swap: 0,
  jump: 0,
  rest: 0,
  slow: 0,
  dodge: 0,
  spent: 0,
  foe: null,
  fetch: -1,
  gone: new Map(),
  pick: 0,
  burst: 0,
  call: 0,
});

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const bell = (g: Game): number => Math.sqrt(-2 * Math.log(1 - random(g))) * Math.cos(2 * Math.PI * random(g));

/** Oye un disparo cercano o nota que le han dado, y sabe de dónde viene. */
export const hear = (me: Fighter, by: Fighter, hurt: boolean): void => {
  const m = me.mind!,
    d = Math.hypot(...me.body.pos.map((v, i) => v - by.body.pos[i]!));
  if (m.seen || (!hurt && d > HEARING)) return;
  m.last = [...by.body.pos];
  m.age = 0;
  m.plan = 0;
};

const heals = (kind: ItemKind): boolean => kind === 'small' || kind === 'big',
  isVest = (kind: ItemKind): boolean => kind === 'armour';
/** El objeto útil de esa clase al que antes se llega, sin contar los que encontró vacíos. */
const choose = (g: Game, me: Fighter, sort: (kind: ItemKind) => boolean): number => {
  const { cost } = survey(g.nav, nearest(g.nav, me.body.pos));
  let best = -1,
    least = Infinity;
  g.items.forEach((i, k) => {
    if (!sort(i.kind) || me.mind!.gone.has(k) || !wants(i.kind, me)) return;
    const c = cost[nearest(g.nav, i.at)]!;
    if (c < least) {
      least = c;
      best = k;
    }
  });
  return best;
};

/** El siguiente punto de la ronda de un guardia. Todo el camino queda cerca del puesto; si se ha alejado, vuelve. */
const beat = (g: Game, here: number, post: Vec): number => {
  const far = (k: number): number => Math.hypot(...g.nav.at[k]!.map((v, i) => v - post[i]!));
  if (far(here) < BEAT) {
    const { path } = survey(g.nav, here),
      near = g.nav.at.map((_, k) => k).filter(k => k !== here && far(k) < BEAT);
    for (let k = 0; k < 8 && near.length; k++) {
      const to = near[Math.floor(random(g) * near.length)]!,
        way = path(to);
      if (way.length && way.every(l => far(l.to) < BEAT + 1)) return to;
    }
  }
  return nearest(g.nav, post);
};

/** Por cuánto se multiplica la espera entre tiros de quien tiene órdenes, según cuántos de los suyos están peleando. */
export const crowd = (g: Game, me: Fighter): number =>
  me.order
    ? Math.max(
        1,
        g.fighters.filter(f => f.side === me.side && !f.dead && (f.mind?.foe ?? null) !== null).length /
          SHARE[me.mind!.level],
      )
    : 1;

export const think = (g: Game, me: Fighter): Intent => {
  const m = me.mind!,
    skill = SKILL[m.level],
    eye = eyeOf(me),
    p = me.body.pos;
  let foe: Fighter | null = null,
    dist = Infinity,
    kept: Fighter | null = null,
    far = 0;
  for (const f of g.fighters)
    if (f.side !== me.side && !f.dead) {
      const dx = f.body.pos[0] - p[0],
        dz = f.body.pos[2] - p[2],
        d = Math.hypot(dx, dz, f.body.pos[1] - p[1]),
        mine = f.id === m.foe;
      if (d >= dist && !mine) continue;
      if ((mine || Math.abs(wrap(Math.atan2(-dx, -dz) - me.look)) < VIEW) && sees(g, me, f)) {
        if (mine) {
          kept = f;
          far = d;
        }
        if (d < dist) {
          foe = f;
          dist = d;
        }
      }
    }
  if (kept && dist >= far / 2) {
    foe = kept;
    dist = far;
  }
  // Con un rival nuevo hay que volver a reaccionar.
  if ((foe?.id ?? null) !== m.foe) {
    m.foe = foe?.id ?? null;
    m.seen = 0;
  }
  if (foe) {
    m.seen += TICK;
    m.last = [...foe.body.pos];
    m.age = 0;
  } else {
    m.seen = 0;
    m.age += TICK;
    if (m.age > MEMORY) m.last = null;
  }
  if (me.order?.kind === 'hunt' && (m.call -= TICK) <= 0) {
    m.call = CALL;
    const prey = foe ? null : g.fighters.find(f => f.side !== me.side && !f.dead);
    if (prey) {
      m.last = [...prey.body.pos];
      // Sabe dónde buscar, pero no lo ha visto: con menos apuntaría a través de la pared.
      m.age = 2;
      m.plan = 0;
    }
  }
  m.rest -= TICK;
  m.jump -= TICK;
  m.pick -= TICK;
  for (const [k, t] of m.gone)
    if (t > TICK) m.gone.set(k, t - TICK);
    else m.gone.delete(k);

  // Objetos: si ya no le sirve lo olvida; si llega y no está, lo apunta y prueba con otro.
  const goal = g.items[m.fetch];
  if (goal) {
    if (!wants(goal.kind, me)) m.fetch = -1;
    else if (goal.wait && near(goal.at, p)) {
      m.gone.set(m.fetch, FORGET);
      m.fetch = -1;
    }
    if (m.fetch < 0) m.path = [];
  }
  if (!me.boss && me.health < (foe ? WEAK : HUNGRY) && m.pick <= 0 && (m.fetch < 0 || !heals(g.items[m.fetch]!.kind))) {
    const k = choose(g, me, heals);
    m.pick = 0.5;
    if (k >= 0) {
      m.fetch = k;
      m.path = [];
    }
  }
  const flee = foe !== null && me.health < WEAK && m.fetch >= 0;

  // Qué empuña: lo que haya cogido; si es de cerca, solo de cerca, y entre las dos distancias sigue con lo que lleve.
  const { arms } = me,
    close = arms.gun && WEAPONS[arms.gun].bots.close,
    held = close
      ? !foe
        ? arms.held
        : dist < close[0]
          ? arms.gun!
          : dist > close[1]
            ? 'pistol'
            : arms.held
      : (arms.gun ?? 'pistol'),
    swap = held !== arms.held && !arms.busy;

  // Por dónde va: de lado mientras pelea; si no, a donde lo vio u oyó, o de ronda.
  let x = 0,
    z = 0,
    jump = m.jump > 0,
    pace = foe && !flee ? skill.fight : skill.run;
  if (foe && !flee) {
    m.path = [];
    m.plan = 0;
    m.swap -= TICK;
    m.slow = m.side && Math.hypot(me.body.vel[0], me.body.vel[2]) < 2.5 * pace ? m.slow + TICK : 0;
    if (m.swap <= 0 || m.slow > 0.25) {
      m.side =
        m.slow > 0.25
          ? -m.side
          : random(g) < skill.still
            ? 0
            : m.side
              ? random(g) < 0.7
                ? -m.side
                : m.side
              : random(g) < 0.5
                ? 1
                : -1;
      m.swap = skill.swap * (0.6 + random(g) * 1.2);
      m.slow = 0;
      if (random(g) < skill.hop) m.jump = 0.1;
    }
    const dx = (foe.body.pos[0] - p[0]) / dist,
      dz = (foe.body.pos[2] - p[2]) / dist,
      [least, most] = WEAPONS[arms.held].bots.stand,
      near = dist > most ? 0.9 : dist < least ? -0.8 : 0;
    x = -dz * m.side + dx * near;
    z = dx * m.side + dz * near;
  } else {
    m.plan -= TICK;
    if (!m.path.length || m.plan <= 0) {
      // En el aire se sigue con lo que se llevaba.
      if (me.body.ground) {
        const here = reach(g.nav, g.arena, p);
        let to = m.fetch >= 0 ? nearest(g.nav, g.items[m.fetch]!.at) : m.last ? nearest(g.nav, m.last) : -1;
        if (to === here && m.fetch < 0) {
          m.last = null;
          to = -1;
        }
        if (to < 0 && me.order?.kind === 'guard') {
          if (!m.path.length) to = beat(g, here, me.order.at);
        } else if (to < 0) {
          // De ronda: una de cada tres veces, a por un arma si no lleva otra; y si no, una de cada tres a por la armadura.
          if (!m.path.length && !arms.gun && random(g) < 1 / 3) m.fetch = choose(g, me, isGun);
          if (!m.path.length && m.fetch < 0 && me.armour < ARMOUR && random(g) < 1 / 3) m.fetch = choose(g, me, isVest);
          to = nearest(
            g.nav,
            m.fetch >= 0 ? g.items[m.fetch]!.at : g.arena.spawns[Math.floor(random(g) * g.arena.spawns.length)]!.at,
          );
        }
        if (m.last || m.fetch >= 0 || !m.path.length) {
          m.path = route(g.nav, here, to);
          m.spent = 0;
        }
        m.plan = m.fetch < 0 && m.last ? 0.8 : 4;
      }
    }
    const next = m.path[0];
    if (next) {
      const q = g.nav.at[next.to]!,
        v = me.body.ground ? g.nav.at[next.via]! : q;
      x = v[0] - p[0];
      z = v[2] - p[2];
      m.spent += TICK;
      // Tirarse de un sitio alto se calculó a toda carrera: más despacio caería en otro lado.
      if (q[1] - p[1] < -0.8) pace = 1;
      if (Math.hypot(q[0] - p[0], q[2] - p[2]) < 0.55 && Math.abs(q[1] - p[1]) < 0.7) {
        m.path.shift();
        m.spent = 0;
      }
      // Un paso que no sale (lo han empujado, ha caído en otro sitio) se deja y se piensa otro camino.
      else if (m.spent > (next.cost * TICK * 2) / pace + 1) m.path = [];
      // En la calle también se salta de un punto a otro igual de alto, por encima de un seto: el salto es al arrancar.
      if (next.jump && (q[1] - p[1] > 0.3 || (g.arena.blocks?.length && m.spent < 0.25))) jump = true;
      m.slow =
        m.slow < 0 || (me.body.ground && Math.hypot(me.body.vel[0], me.body.vel[2]) < 2 * pace) ? m.slow + TICK : 0;
      // Enganchado en un canto: antes de pensar otro camino vuelve al centro del punto en el que está.
      if (m.slow > 0.6) {
        m.path = [];
        m.slow = -0.3;
        if (g.arena.blocks?.length) m.dodge = ([0, 1, -1] as const)[Math.floor(random(g) * 3)]!;
        // Rozando una cara casi de frente apenas se desliza, y el centro del punto queda detrás: sale por el lado que esté libre.
        else {
          const far = Math.hypot(x, z) || 1,
            free = (side: number): boolean =>
              !blocked(
                [p[0] + ((x - z * side) / far) * 0.3, p[1] + 0.01, p[2] + ((z + x * side) / far) * 0.3],
                g.arena.boxes,
              ),
            left = free(-1);
          m.dodge = left === free(1) ? 0 : left ? -1 : 1;
        }
      }
      // Entre sillas y maceteros eso puede no bastar: a veces sale de lado, por donde no iba.
      if (m.slow < 0) {
        if (m.dodge) [x, z] = [-z * m.dodge, x * m.dodge];
        else {
          const c = g.nav.at[reach(g.nav, g.arena, p)]!;
          x = c[0] - p[0];
          z = c[2] - p[2];
        }
      }
    }
  }

  // El último trecho hasta el objeto, ya sin camino.
  if (!x && !z && m.fetch >= 0 && !m.path.length) {
    const q = g.items[m.fetch]!.at;
    x = q[0] - p[0];
    z = q[2] - p[2];
  }

  // A dónde mira. Apunta con un error que va cambiando, y no gira de golpe.
  m.shift -= TICK;
  if (m.shift <= 0) {
    const wild = foe ? (1 + Math.hypot(foe.body.vel[0], foe.body.vel[2]) / 20) * Math.sqrt(crowd(g, me)) : 0;
    m.shift = 0.2 + random(g) * 0.25;
    m.aim = [bell(g) * skill.miss * wild, bell(g) * skill.miss * 0.6 * wild];
  }
  for (const i of [0, 1] as const) m.off[i] += (m.aim[i] - m.off[i]) * 9 * TICK;
  let look = x || z ? Math.atan2(-x, -z) : me.look,
    pitch = 0;
  const at = foe?.body.pos ?? (m.last && m.age < 1.5 ? m.last : null);
  if (at) {
    const dx = at[0] - eye[0],
      dy = at[1] + 1.15 - (foe ? dropOf(foe) : 0) - eye[1],
      dz = at[2] - eye[2];
    look = Math.atan2(-dx, -dz);
    pitch = Math.atan2(dy, Math.hypot(dx, dz));
  }
  const lag = Math.hypot(wrap(look - me.look), pitch - me.pitch),
    top = skill.turn * TICK,
    ease = (d: number): number => Math.max(-top, Math.min(top, d * 14 * TICK));
  const turned = me.look + ease(wrap(look + (foe ? m.off[0] : 0) - me.look)),
    raised = me.pitch + ease(pitch + (foe ? m.off[1] : 0) - me.pitch);
  const fire =
    foe !== null &&
    m.seen > skill.react &&
    m.rest <= 0 &&
    !swap &&
    !arms.busy &&
    arms.since >= WEAPONS[arms.last].tap &&
    lag < 0.12 + skill.miss * 2;
  // Con las de ráfaga, entre una y otra espera lo que con la pistola entre tiros.
  if (fire) {
    const burst = WEAPONS[arms.held].bots.burst;
    if (burst) {
      if (m.burst <= 0) m.burst = burst[0] + Math.floor(random(g) * (burst[1] - burst[0] + 1));
      m.burst--;
    } else m.burst = 0;
    m.rest = m.burst > 0 ? 0 : skill.pace * (0.75 + random(g) * 0.6) * crowd(g, me);
  }
  return {
    forward: x || z ? 1 : 0,
    side: 0,
    jump,
    pace,
    yaw: Math.atan2(-x, -z),
    look: wrap(turned),
    pitch: raised,
    hold: false,
    tap: fire,
    swap,
  };
};
