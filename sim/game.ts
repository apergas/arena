/** La pelea: quién está vivo, disparos, daño, muertes y apariciones. No sabe nada de la pantalla. */
import { along } from './blocks.ts';
import { hear, makeMind, think } from './bot.ts';
import type { Level, Mind } from './bot.ts';
import { drop, gather, settle } from './drops.ts';
import type { Drop } from './drops.ts';
import { FULL, collect, makeItems, restock } from './items.ts';
import type { Item, ItemKind } from './items.ts';
import type { Arena, Block, Box, Spawn, Vec } from './map.ts';
import type { MissionState } from './mission.ts';
import type { Order } from './missions.ts';
import { BODY, TICK, makeBody, move } from './move.ts';
import type { Body, Input } from './move.ts';
import { MODES } from './modes.ts';
import type { Mode } from './modes.ts';
import type { Nav } from './nav.ts';
import { WEAPONS, kicked, makeArms, ready, rest, spend, steady, stray, toggle } from './weapons.ts';
import type { Arms, Weapon } from './weapons.ts';

export const HEALTH = FULL,
  RESPAWN = 1.5;
/** Hasta dónde llega un tiro, en metros. */
const REACH = 120;
const NECK = 1.42,
  FACE = 0.24;
/** Los bots son más altos y anchos que el jugador, dibujados y para los tiros: así se les ve y se les acierta mejor. Para chocar miden lo mismo. */
export const BIG = {
  tall: 1.12,
  wide: 1.25,
  /** Donde empieza la cabeza, con sitio para el balanceo de la carrera. */ neck: 1.56,
};

export interface Intent extends Input {
  /** Hacia dónde mira; `yaw` es hacia dónde anda. */ look: number;
  pitch: number;
  hold: boolean;
  tap: boolean;
  /** Alternar de arma y soltar la que lleva: valen un solo paso. */ swap?: boolean;
  drop?: boolean;
}
export interface Fighter {
  id: number;
  name: string;
  mind: Mind | null;
  /** Los del mismo bando no se atacan ni se oyen, y las balas los atraviesan. Fuera de la campaña, cada uno es el suyo. */
  side: number;
  /** Con el tamaño de BIG. */ big: boolean;
  body: Body;
  before: Vec;
  look: number;
  pitch: number;
  health: number;
  /** Con cuánta vida aparece. */ full: number;
  armour: number;
  /** Tiros hechos y acertados, para la puntería. */ shots: number;
  hits: number;
  arms: Arms;
  /** Lo que falta para volver; 0 si vive, infinito si ya no vuelve. */ dead: number;
  kills: number;
  deaths: number;
  /** Nova, Kilo o Brasa en la campaña: no buscan botiquines. */ boss?: boolean;
  /** Lo que le han mandado, en la campaña. Sin orden va por su cuenta. */ order?: Order;
}
/** Dónde acaba un tiro y a quién da. */
export interface Ray {
  to: Vec;
  normal: Vec | null;
  hit: number | null;
  head: boolean;
}
export type Happening =
  /** Un disparo, aunque lance varios perdigones. */
  | { type: 'shot'; who: number; weapon: Weapon; from: Vec; rays: Ray[] }
  | { type: 'kill'; who: number; victim: number; head: boolean }
  | { type: 'take'; who: number; kind: ItemKind; /** Las balas, si estaba soltada. */ ammo?: number }
  | { type: 'spawn'; who: number }
  /** En la campaña: se ha cumplido un objetivo, o hablan por radio. */
  | { type: 'goal'; goal: number }
  | { type: 'radio'; text: string };
export interface Game {
  mode: Mode;
  arena: Arena;
  nav: Nav;
  fighters: Fighter[];
  items: Item[];
  drops: Drop[];
  news: Happening[];
  seed: number;
  /** Solo en la campaña. */ mission?: MissionState;
}

export const random = (g: { seed: number }): number => {
  g.seed = (g.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(g.seed ^ (g.seed >>> 15), 1 | g.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** Lo que ha bajado por agacharse. */
export const dropOf = (f: Fighter): number => (f.body.low ? BODY.duck : 0);
export const eyeOf = (f: Fighter): Vec => [f.body.pos[0], f.body.pos[1] + BODY.eye - dropOf(f), f.body.pos[2]];
export const facing = (yaw: number, pitch: number): Vec => [
  -Math.sin(yaw) * Math.cos(pitch),
  Math.sin(pitch),
  -Math.cos(yaw) * Math.cos(pitch),
];

/** Distancia a la que un rayo entra en una caja, y por qué cara. */
const enter = (o: Vec, d: Vec, min: Vec, max: Vec): { t: number; axis: number } | null => {
  let t = 0,
    end = Infinity,
    axis = -1;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]!) < 1e-9) {
      if (o[i]! < min[i]! || o[i]! > max[i]!) return null;
      continue;
    }
    let a = (min[i]! - o[i]!) / d[i]!,
      b = (max[i]! - o[i]!) / d[i]!;
    if (a > b) [a, b] = [b, a];
    if (a > t) {
      t = a;
      axis = i;
    }
    end = Math.min(end, b);
    if (t > end) return null;
  }
  return { t, axis };
};
/** Lo mismo con un muro torcido: el último lado que cruza al entrar es la cara en la que da. */
const pierce = (o: Vec, d: Vec, b: Block, reach: number): { t: number; normal: Vec } | null => {
  // Casi todo lo que hay en alto queda por encima del tiro: se descarta con una cuenta.
  if (o[1] < b.low && o[1] + d[1] * reach < b.low) return null;
  const e = enter(o, d, b.min, b.max);
  if (!e || e.t > reach) return null;
  let t = 0,
    end = Infinity,
    normal: Vec = [0, 0, 0];
  const cut = (into: number, room: number, x: number, y: number, z: number): boolean => {
    if (Math.abs(into) < 1e-9) return room >= 0;
    const k = room / into;
    if (into < 0) {
      if (k > t) {
        t = k;
        normal = [x, y, z];
      }
    } else end = Math.min(end, k);
    return t <= end;
  };
  if (!cut(d[1], b.high - o[1], 0, 1, 0) || !cut(-d[1], o[1] - b.low, 0, -1, 0)) return null;
  for (const s of b.sides) if (!cut(d[0] * s.x + d[2] * s.z, s.at - o[0] * s.x - o[2] * s.z, s.x, 0, s.z)) return null;
  return { t, normal };
};
export const wall = (
  o: Vec,
  d: Vec,
  boxes: Box[],
  reach: number,
  blocks: Block[] = [],
): { t: number; normal: Vec | null } => {
  let t = reach,
    normal: Vec | null = null;
  for (const b of boxes) {
    const e = enter(o, d, b.min, b.max);
    if (e && e.t < t) {
      t = e.t;
      normal = [0, 0, 0];
      if (e.axis >= 0) normal[e.axis] = -Math.sign(d[e.axis]!);
    }
  }
  if (blocks.length)
    along(blocks, o, d, t, b => {
      if (b.kind === 'bars') return t;
      const e = pierce(o, d, b, t);
      if (e && e.t < t) {
        t = e.t;
        normal = e.normal;
      }
      return t;
    });
  return { t, normal };
};
const clear = (a: Vec, b: Vec, { boxes, blocks }: Arena): boolean => {
  const d = b.map((v, i) => v - a[i]!) as Vec,
    n = Math.hypot(...d);
  if (n < 1e-6) return true;
  const u = d.map(v => v / n) as Vec;
  // Basta con encontrar un muro en medio, no el más cercano.
  if (
    boxes.some(b => {
      const e = enter(a, u, b.min, b.max);
      return e !== null && e.t < n;
    })
  )
    return false;
  let free = true;
  if (blocks?.length)
    along(blocks, a, u, n, b => {
      if (b.kind === 'bars') return n;
      const e = pierce(a, u, b, n);
      if (!e || e.t >= n) return n;
      free = false;
      return -1;
    });
  return free;
};
/** Si de los ojos de uno al pecho o a la cabeza del otro no hay nada en medio. */
export const sees = (g: Game, a: Fighter, b: Fighter): boolean => {
  const [x, y, z] = b.body.pos,
    o = eyeOf(a),
    top = y - dropOf(b);
  return clear(o, [x, top + 1.1, z], g.arena) || clear(o, [x, top + 1.65, z], g.arena);
};

/** Lo pone en un sitio, vivo y como nuevo. */
export const place = (g: Game, f: Fighter, { at, yaw }: Spawn): void => {
  f.body = makeBody(at);
  f.before = [...at];
  f.look = yaw;
  f.pitch = 0;
  f.health = f.full;
  f.armour = 0;
  f.dead = 0;
  f.arms = g.mode.arms?.(f) ?? makeArms();
  if (f.mind) f.mind = makeMind(f.mind.level);
  g.news.push({ type: 'spawn', who: f.id });
};
const appear = (g: Game, f: Fighter): void => {
  // Lo más lejos posible de los demás, con algo de azar para que no sea siempre el mismo sitio.
  let best = g.arena.spawns[0]!,
    top = -1;
  for (const s of g.arena.spawns) {
    let d = 60;
    for (const o of g.fighters)
      if (o !== f && !o.dead) d = Math.min(d, Math.hypot(...s.at.map((v, i) => v - o.body.pos[i]!)));
    d += random(g) * 14;
    if (d > top) {
      top = d;
      best = s;
    }
  }
  place(g, f, best);
};
export const makeGame = (
  arena: Arena,
  nav: Nav,
  bots: { name: string; level: Level }[],
  seed: number,
  player: string | null = 'Tú',
  mode: Mode = MODES.deathmatch,
): Game => {
  const g: Game = {
    mode,
    arena,
    nav,
    fighters: [],
    items: makeItems(arena.items).filter(i => mode.has?.(i.kind) ?? true),
    drops: [],
    news: [],
    seed,
  };
  const add = (name: string, mind: Mind | null): void => {
    const f: Fighter = {
      id: g.fighters.length,
      name,
      mind,
      side: g.fighters.length,
      big: mind !== null,
      body: makeBody([0, 0, 0]),
      before: [0, 0, 0],
      look: 0,
      pitch: 0,
      health: HEALTH,
      full: HEALTH,
      armour: 0,
      shots: 0,
      hits: 0,
      arms: makeArms(),
      dead: 1,
      kills: 0,
      deaths: 0,
    };
    appear(g, f);
    g.fighters.push(f);
  };
  if (player !== null) add(player, null);
  for (const b of bots) add(b.name, makeMind(b.level));
  return g;
};

/** La armadura se lleva dos tercios del golpe mientras quede. */
export const hurt = (f: Fighter, damage: number): void => {
  const soak = Math.min(f.armour, Math.round((damage * 2) / 3));
  f.armour -= soak;
  f.health -= damage - soak;
};

/** Hasta dónde llega un tiro desde `o` hacia `d`. */
const trace = (g: Game, f: Fighter, o: Vec, d: Vec): Ray => {
  const stop = wall(o, d, g.arena.boxes, REACH, g.arena.blocks);
  let t = stop.t,
    hit: Fighter | null = null,
    head = false;
  for (const e of g.fighters)
    if (e.side !== f.side && !e.dead) {
      const [x, y, z] = e.body.pos,
        tall = e.big ? BIG.tall : 1,
        wide = e.big ? BIG.wide : 1,
        w = BODY.half * wide,
        face = FACE * wide,
        top = y - dropOf(e),
        neck = top + (e.big ? BIG.neck : NECK);
      const a = enter(o, d, [x - w, y, z - w], [x + w, neck, z + w]),
        b = enter(o, d, [x - face, neck, z - face], [x + face, top + (BODY.height + 0.04) * tall, z + face]);
      if (a && a.t < t) {
        t = a.t;
        hit = e;
        head = false;
      }
      if (b && b.t < t) {
        t = b.t;
        hit = e;
        head = true;
      }
    }
  return { to: o.map((v, i) => v + d[i]! * t) as Vec, normal: hit ? null : stop.normal, hit: hit?.id ?? null, head };
};
const shoot = (g: Game, f: Fighter): void => {
  const weapon = f.arms.held,
    { body, head, pellets } = WEAPONS[weapon],
    o = eyeOf(f),
    d = facing(...kicked(f.arms.kick, f.look, f.pitch)),
    wide = spend(f.arms),
    harm = new Map<number, number>();
  const rays = Array.from({ length: pellets }, () =>
    trace(
      g,
      f,
      o,
      stray(d, wide, () => random(g)),
    ),
  );
  let skull = false;
  for (const r of rays) {
    if (pellets > 1) r.head = false;
    if (r.hit !== null) {
      harm.set(r.hit, (harm.get(r.hit) ?? 0) + (r.head ? head : body));
      skull ||= r.head;
    }
  }
  f.shots++;
  if (harm.size) f.hits++;
  g.news.push({ type: 'shot', who: f.id, weapon, from: o, rays });
  for (const e of g.fighters) if (e.side !== f.side && !e.dead && e.mind) hear(e, f, harm.has(e.id));
  // Los perdigones se suman: la armadura para dos tercios del golpe entero, no de cada uno.
  for (const [id, damage] of harm) {
    const e = g.fighters[id]!;
    hurt(e, damage);
    if (e.health > 0) continue;
    e.health = 0;
    steady(e.arms);
    e.deaths++;
    f.kills++;
    e.dead = g.mode.out?.(e) ? Infinity : RESPAWN;
    g.news.push({ type: 'kill', who: f.id, victim: id, head: skull });
    g.mode.killed?.(g, f, e);
  }
};

/** Coge lo que tenga a los pies, sea del mapa o soltado. */
const pick = (g: Game, f: Fighter): void => {
  for (const kind of collect(g.items, f)) g.news.push({ type: 'take', who: f.id, kind });
  for (const got of gather(g.drops, f)) g.news.push({ type: 'take', who: f.id, ...got });
};
/** Un paso de 1/120 s. `player` es lo que hace la persona; los bots lo deciden solos. */
export const advance = (g: Game, player: Intent | null): void => {
  restock(g.items, TICK);
  settle(g.drops, g.arena, g.fighters);
  for (const f of g.fighters) {
    f.before = [...f.body.pos];
    if (f.dead) {
      f.dead = Math.max(0, f.dead - TICK);
      if (!f.dead) appear(g, f);
      continue;
    }
    const want = f.mind ? think(g, f) : player;
    if (!want) {
      pick(g, f);
      continue;
    }
    f.look = want.look;
    f.pitch = want.pitch;
    rest(f.arms);
    if (want.swap) toggle(f.arms);
    move(f.body, want, g.arena);
    if (want.drop) drop(g.drops, f);
    pick(g, f);
    if (ready(f.arms, want)) shoot(g, f);
  }
  g.mode.step?.(g);
};
