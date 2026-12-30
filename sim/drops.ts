/** Las armas que alguien ha soltado: caen al suelo con sus balas y ahí se quedan hasta que otro las coja. */
import { near } from './items.ts';
import type { Arena, Vec } from './map.ts';
import { TICK, makeBody, move } from './move.ts';
import type { Body, Input } from './move.ts';
import { equip, fits, leave } from './weapons.ts';
import type { Arms, Gun } from './weapons.ts';

export interface Drop {
  kind: Gun;
  ammo: number;
  /** Cae y choca como una persona agachada. */ body: Body;
  /** Hacia dónde miraba quien la soltó. */ look: number;
  /** Quien la soltó, mientras no pueda volver a cogerla. */ by: number | null;
  age: number;
}
/** Las que caben a la vez en el suelo. */
export const MOST = 12;
/** Velocidad con la que sale, hacia delante y hacia arriba, y segundos que quien la suelta no puede cogerla. */
const OUT = 4,
  UP = 3,
  KEEP = 1;
const still: Input = { forward: 0, side: 0, jump: false, yaw: 0, duck: true };

interface Dropper {
  id: number;
  dead: number;
  look: number;
  body: { pos: Vec };
  arms: Arms;
}
/** Suelta el arma que lleva, si lleva alguna además de la pistola. */
export const drop = (drops: Drop[], who: Dropper): void => {
  const { gun: kind, ammo } = who.arms;
  if (!kind) return;
  const body = makeBody(who.body.pos);
  body.low = true;
  body.vel = [-Math.sin(who.look) * OUT, UP, -Math.cos(who.look) * OUT];
  drops.push({ kind, ammo, body, look: who.look, by: who.id, age: 0 });
  if (drops.length > MOST) drops.shift();
  leave(who.arms);
};
/** Caen, y quien las soltó puede volver a cogerlas cuando se ha apartado. */
export const settle = (drops: Drop[], arena: Arena, fighters: Dropper[]): void => {
  if (!drops.length) return;
  const flat = { ...arena, pads: [] };
  for (const d of drops) {
    d.age += TICK;
    if (!d.body.ground || d.body.vel[0] || d.body.vel[2]) move(d.body, still, flat);
    const by = fighters.find(f => f.id === d.by);
    if (d.age > KEEP && by && !near(d.body.pos, by.body.pos)) d.by = null;
  }
};
/** Coge las que tenga a los pies y le sirvan, y las quita del suelo. */
export const gather = (drops: Drop[], who: Dropper): { kind: Gun; ammo: number }[] => {
  if (who.dead) return [];
  const got: Drop[] = [];
  for (const d of drops)
    if (d.by !== who.id && near(d.body.pos, who.body.pos) && fits(who.arms, d.kind)) {
      equip(who.arms, d.kind, d.ammo);
      got.push(d);
    }
  for (const d of got) drops.splice(drops.indexOf(d), 1);
  return got.map(({ kind, ammo }) => ({ kind, ammo }));
};
