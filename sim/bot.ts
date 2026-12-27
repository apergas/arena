/** Lo que decide un bot. Solo sabe lo que ve, lo que oye y quién le ha dado: nunca mira a través de las paredes. */
import { eyeOf, random, sees } from './game.ts';
import type { Fighter, Game, Intent } from './game.ts';
import type { Vec } from './map.ts';
import { TICK } from './move.ts';
import { nearest, route } from './nav.ts';
import type { Link } from './nav.ts';

export type Level = 'easy' | 'normal' | 'hard';
/** `react`: segundos en disparar desde que ve. `miss`: cuánto se desvía, en radianes. `pace`: entre disparos. `turn`: giro por segundo. `hop`: cuánto salta peleando. */
export const SKILL: Record<Level, { react: number; miss: number; pace: number; turn: number; hop: number }> = {
  easy: { react: .75, miss: .12, pace: .75, turn: 3.5, hop: .05 },
  normal: { react: .42, miss: .07, pace: .5, turn: 6, hop: .2 },
  hard: { react: .24, miss: .045, pace: .38, turn: 10, hop: .4 },
};
const VIEW = 1.05, HEARING = 32, MEMORY = 6;

export interface Mind { level: Level; path: Link[]; plan: number; /** Tiempo viendo sin parar al rival. */ seen: number; /** Dónde cree que está, y desde hace cuánto. */ last: Vec | null; age: number; off: [number, number]; aim: [number, number]; shift: number; side: number; swap: number; jump: number; rest: number; slow: number; /** Lo que lleva con el paso actual. */ spent: number }
export const makeMind = (level: Level): Mind => ({ level, path: [], plan: 0, seen: 0, last: null, age: 99, off: [0, 0], aim: [0, 0], shift: 0, side: 1, swap: 0, jump: 0, rest: 0, slow: 0, spent: 0 });

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const bell = (g: Game): number => Math.sqrt(-2 * Math.log(1 - random(g))) * Math.cos(2 * Math.PI * random(g));

/** Oye un disparo cercano o nota que le han dado, y sabe de dónde viene. */
export const hear = (me: Fighter, by: Fighter, hurt: boolean): void => {
  const m = me.mind!, d = Math.hypot(...me.body.pos.map((v, i) => v - by.body.pos[i]!)); if (m.seen || !hurt && d > HEARING) return;
  m.last = [...by.body.pos]; m.age = 0; m.plan = 0;
};

export const think = (g: Game, me: Fighter): Intent => {
  const m = me.mind!, skill = SKILL[m.level], eye = eyeOf(me), p = me.body.pos; let foe: Fighter | null = null, dist = Infinity;
  for (const f of g.fighters) if (f !== me && !f.dead) {
    const dx = f.body.pos[0] - p[0], dz = f.body.pos[2] - p[2], d = Math.hypot(dx, dz, f.body.pos[1] - p[1]); if (d >= dist) continue;
    if ((m.seen || Math.abs(wrap(Math.atan2(-dx, -dz) - me.look)) < VIEW) && sees(g, me, f)) { foe = f; dist = d; }
  }
  if (foe) { m.seen += TICK; m.last = [...foe.body.pos]; m.age = 0; } else { m.seen = 0; m.age += TICK; if (m.age > MEMORY) m.last = null; }
  m.rest -= TICK; m.jump -= TICK;

  // Por dónde va: de lado mientras pelea; si no, a donde lo vio u oyó, o de ronda.
  let x = 0, z = 0, jump = m.jump > 0;
  if (foe) {
    m.path = []; m.plan = 0; m.swap -= TICK; m.slow = Math.hypot(me.body.vel[0], me.body.vel[2]) < 2.5 ? m.slow + TICK : 0;
    if (m.swap <= 0 || m.slow > .25) { m.side = m.slow > .25 ? -m.side : random(g) < .7 ? -m.side : m.side; m.swap = .35 + random(g) * .8; m.slow = 0; if (random(g) < skill.hop) m.jump = .1; }
    const dx = (foe.body.pos[0] - p[0]) / dist, dz = (foe.body.pos[2] - p[2]) / dist, near = dist > 14 ? .9 : dist < 6 ? -.8 : 0; x = -dz * m.side + dx * near; z = dx * m.side + dz * near;
  } else {
    m.plan -= TICK;
    if (!m.path.length || m.plan <= 0) {
      // En el aire se sigue con lo que se llevaba.
      if (me.body.ground) {
        const here = nearest(g.nav, p); let to = m.last ? nearest(g.nav, m.last) : -1; if (to === here) { m.last = null; to = -1; }
        if (to < 0) to = nearest(g.nav, g.arena.spawns[Math.floor(random(g) * g.arena.spawns.length)]!.at);
        if (m.last || !m.path.length) { m.path = route(g.nav, here, to); m.spent = 0; }
        m.plan = m.last ? .8 : 4;
      }
    }
    const next = m.path[0]; if (next) {
      const q = g.nav.at[next.to]!, v = me.body.ground ? g.nav.at[next.via]! : q; x = v[0] - p[0]; z = v[2] - p[2]; m.spent += TICK;
      if (Math.hypot(q[0] - p[0], q[2] - p[2]) < .55 && Math.abs(q[1] - p[1]) < .7) { m.path.shift(); m.spent = 0; }
      // Un paso que no sale (lo han empujado, ha caído en otro sitio) se deja y se piensa otro camino.
      else if (m.spent > next.cost * TICK * 2 + 1) m.path = [];
      if (next.jump && q[1] - p[1] > .3) jump = true;
      m.slow = me.body.ground && Math.hypot(me.body.vel[0], me.body.vel[2]) < 2 ? m.slow + TICK : 0; if (m.slow > .6) { m.path = []; m.slow = 0; }
    }
  }

  // A dónde mira. Apunta con un error que va cambiando, y no gira de golpe.
  m.shift -= TICK; if (m.shift <= 0) { const wild = foe ? 1 + Math.hypot(foe.body.vel[0], foe.body.vel[2]) / 20 : 0; m.shift = .2 + random(g) * .25; m.aim = [bell(g) * skill.miss * wild, bell(g) * skill.miss * .6 * wild]; }
  for (const i of [0, 1] as const) m.off[i] += (m.aim[i] - m.off[i]) * 9 * TICK;
  let look = x || z ? Math.atan2(-x, -z) : me.look, pitch = 0;
  const at = foe?.body.pos ?? (m.last && m.age < 1.5 ? m.last : null);
  if (at) { const dx = at[0] - eye[0], dy = at[1] + 1.15 - eye[1], dz = at[2] - eye[2]; look = Math.atan2(-dx, -dz); pitch = Math.atan2(dy, Math.hypot(dx, dz)); }
  const lag = Math.hypot(wrap(look - me.look), pitch - me.pitch), top = skill.turn * TICK, ease = (d: number): number => Math.max(-top, Math.min(top, d * 14 * TICK));
  const turned = me.look + ease(wrap(look + (foe ? m.off[0] : 0) - me.look)), raised = me.pitch + ease(pitch + (foe ? m.off[1] : 0) - me.pitch);
  const fire = foe !== null && m.seen > skill.react && m.rest <= 0 && lag < .12 + skill.miss * 2; if (fire) m.rest = skill.pace * (.75 + random(g) * .6);
  return { forward: x || z ? 1 : 0, side: 0, jump, yaw: Math.atan2(-x, -z), look: wrap(turned), pitch: raised, hold: false, tap: fire };
};
