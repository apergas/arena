/** El motor de las misiones: el objetivo actual, quién sale y dónde, y cuándo se cumple o se falla. */
import { HEALTH, RESPAWN, place, random, sees } from './game.ts';
import type { Fighter, Game } from './game.ts';
import type { Spawn, Vec } from './map.ts';
import type { Foes, Mission } from './missions.ts';
import type { Mode } from './modes.ts';
import { TICK, makeBody } from './move.ts';
import { equip } from './weapons.ts';

/** Los puestos: nunca hay más enemigos vivos a la vez. Van detrás del jugador, del 1 al 5. */
export const MOST = 5;
const POSTS = ['Nova', 'Kilo', 'Brasa'];
const PLAYER = 0,
  THEM = 1;
/** Un enemigo sale al menos a FAR metros del jugador; un guardia, a entre NEAR y WIDE de su puesto. */
const FAR = 15,
  NEAR = 4,
  WIDE = 10;
/** Segundos entre dos de la misma oleada: así se reparten por los sitios que el jugador no ve. */
const APART = 1;
/** Cuánto más arriba o más abajo vale como haber llegado. */
const TALL = 1.2;

export interface MissionState {
  mission: Mission;
  /** El objetivo actual. Al cumplir el último, cuántos hay. */ goal: number;
  /** Segundos jugados. */ time: number;
  result: 'won' | 'lost' | null;
  /** Ya se ha anunciado el objetivo actual. */ open: boolean;
  /** La oleada actual, desde 0, y lo que falta para la siguiente si ya han caído todos. */
  wave: number;
  pause: number;
  /** De cada grupo del objetivo o de la oleada, los que faltan por salir y cuánto espera el siguiente. */
  groups: { foes: Foes; left: number; wait: number; /** Refuerzos que aún no han llamado. */ held: boolean }[];
  /** Los de esos grupos que han caído, y si ya ha caído a quien había que eliminar. */
  down: number;
  slain: boolean;
  /** Cada puesto: de qué grupo es quien lo ocupa, lo que le falta para poder usarse otra vez y si es solo para su jefe. */
  posts: { group: MissionState['groups'][number] | null; rest: number; kept: boolean }[];
}

const gap = (a: Vec, b: Vec): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Lo que falta por eliminar en el objetivo actual, o en la oleada. */
export const remaining = (s: MissionState): number => s.groups.reduce((n, g) => n + g.foes.count, 0) - s.down;

/** Dónde está el maletín, si ahora hay que cogerlo. */
export const bagAt = (s: MissionState): Vec | null => {
  const goal = s.mission.goals[s.goal];
  return goal?.kind === 'reach' && goal.carry === 'take' ? goal.at : null;
};
/** A dónde hay que ir: al sitio, o a la zona de los guardias. */
export const headTo = (s: MissionState): Vec | null => {
  const goal = s.mission.goals[s.goal];
  if (goal?.kind === 'reach') return goal.at;
  const order = goal?.foes?.[0]?.order;
  return order?.kind === 'guard' ? order.at : null;
};

/** Los sitios donde puede salir uno de ese grupo. */
const spots = (g: Game, { order }: Foes): Spawn[] => {
  if (order.kind === 'hunt') return g.arena.spawns;
  const near = g.nav.at.filter(p => gap(p, order.at) >= NEAR && gap(p, order.at) <= WIDE);
  return (near.length ? near : [order.at]).map(at => ({ at, yaw: random(g) * 2 * Math.PI }));
};
/** De ellos, uno sin nadie encima: al azar si está lejos del jugador y no lo ve; si no hay, el más lejano. */
const choose = (g: Game, foes: Foes, it: Fighter): Spawn => {
  const me = g.fighters[PLAYER]!,
    far = (s: Spawn): number => gap(s.at, me.body.pos),
    every = spots(g, foes),
    empty = every.filter(s => !g.fighters.some(f => !f.dead && gap(f.body.pos, s.at) < 1.5)),
    all = empty.length ? empty : every,
    good = all.filter(s => far(s) > FAR && !sees(g, me, { ...it, body: makeBody(s.at) }));
  return good.length
    ? good[Math.floor(random(g) * good.length)]!
    : all.reduce((best, s) => (far(s) > far(best) ? s : best));
};

/** Saca a los que quepan. */
const muster = (g: Game, s: MissionState): void => {
  for (const p of s.posts) p.rest = Math.max(0, p.rest - TICK);
  for (const f of g.fighters)
    if (!f.dead && f.order?.kind === 'guard' && f.order.alert && f.mind!.foe !== null) f.order = { kind: 'hunt' };
  for (const group of s.groups) {
    const { foes } = group;
    if (group.held) {
      const i = POSTS.indexOf(foes.when!.name);
      if (!s.posts[i]!.group || g.fighters[i + 1]!.health >= foes.when!.below) continue;
      group.held = false;
    }
    group.wait = Math.max(0, group.wait - TICK);
    while (group.left && !group.wait) {
      if (s.posts.filter(p => p.group === group).length >= (foes.most ?? MOST)) break;
      const free = s.posts
        .map((p, i) => ({ ...p, i }))
        .filter(p => !p.group && !p.rest && (foes.name ? p.i === POSTS.indexOf(foes.name) : !p.kept));
      if (!free.length) break;
      const { i } = free[Math.floor(random(g) * free.length)]!,
        it = g.fighters[i + 1]!;
      it.name = foes.name ?? 'un guardia';
      it.boss = !!foes.name;
      it.full = foes.health ?? HEALTH;
      it.order = foes.order;
      place(g, it, choose(g, foes, it));
      it.armour = foes.armour ?? 0;
      if (foes.gun) equip(it.arms, foes.gun);
      s.posts[i]!.group = group;
      group.left--;
      group.wait = foes.every ?? 0;
    }
  }
};

const met = (g: Game, s: MissionState): boolean => {
  const goal = s.mission.goals[s.goal]!;
  if (goal.kind === 'clear') return goal.target ? s.slain : remaining(s) <= 0;
  if (goal.kind === 'waves') return remaining(s) <= 0 && s.wave === goal.waves.length - 1;
  const [x, y, z] = g.fighters[PLAYER]!.body.pos;
  return Math.hypot(x - goal.at[0], z - goal.at[2]) < goal.radius && Math.abs(y - goal.at[1]) < TALL;
};

/** Los que salen al empezar un objetivo o una oleada. */
const call = (s: MissionState): void => {
  const goal = s.mission.goals[s.goal]!,
    foes: Foes[] =
      goal.kind === 'waves'
        ? [{ count: goal.waves[s.wave]!, order: { kind: 'hunt' }, every: APART }]
        : (goal.foes ?? []);
  s.down = 0;
  s.slain = false;
  s.groups = foes.map(f => ({ foes: f, left: f.count, wait: 0, held: !!f.when }));
};

const step = (g: Game): void => {
  const s = g.mission!;
  if (s.result) return;
  s.time += TICK;
  if (s.open && met(g, s)) {
    g.news.push({ type: 'goal', goal: s.goal });
    s.goal++;
    s.open = false;
    if (s.goal === s.mission.goals.length) {
      s.result = 'won';
      return;
    }
  }
  if (!s.open) {
    const { radio } = s.mission.goals[s.goal]!;
    s.open = true;
    s.wave = s.pause = 0;
    call(s);
    if (radio) g.news.push({ type: 'radio', text: radio });
  }
  const goal = s.mission.goals[s.goal]!;
  if (goal.kind === 'waves' && remaining(s) <= 0) {
    s.pause = Math.max(0, (s.pause || goal.rest) - TICK);
    if (!s.pause) {
      s.wave++;
      call(s);
    }
  }
  muster(g, s);
};

export const missionMode = (m: Mission): Mode => {
  // Las oleadas ponen a los suyos: mejor que no empiece a que falte gente.
  if (m.goals.some(o => o.kind === 'waves' && o.foes))
    throw new Error(`${m.title}: una oleada no lleva otros enemigos`);
  return {
    title: m.title,
    text: () => '',
    rules: { time: Infinity, goal: Infinity },
    score: f => f.kills,
    unit: 'Bajas',
    // Los puestos no vuelven solos: los ocupa `muster`.
    out: () => true,
    killed: (g, _, victim) => {
      const s = g.mission!;
      if (victim.id === PLAYER) {
        s.result ??= 'lost';
        return;
      }
      const post = s.posts[victim.id - 1]!;
      if (post.group && s.groups.includes(post.group)) {
        const goal = s.mission.goals[s.goal]!;
        s.down++;
        if (goal.kind === 'clear' && goal.target && post.group.foes.name === goal.target) s.slain = true;
      }
      post.group = null;
      post.rest = RESPAWN;
    },
    step,
  };
};

/** Prepara la partida recién hecha: el jugador en su salida y los cinco puestos vacíos. */
export const enlist = (g: Game, mission: Mission): void => {
  const bosses = mission.goals.flatMap(o => o.foes ?? []).map((f): string | undefined => f.name);
  g.mission = {
    mission,
    goal: 0,
    time: 0,
    result: null,
    open: false,
    wave: 0,
    pause: 0,
    groups: [],
    down: 0,
    slain: false,
    posts: Array.from({ length: MOST }, (_, i) => ({ group: null, rest: 0, kept: bosses.includes(POSTS[i] ?? '') })),
  };
  for (const f of g.fighters)
    if (f.id !== PLAYER) {
      f.side = THEM;
      f.dead = Infinity;
    }
  g.news.length = 0;
  place(g, g.fighters[PLAYER]!, mission.start);
};
