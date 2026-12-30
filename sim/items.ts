/** Lo que se recoge por el mapa: dónde está, qué da y cuándo vuelve. */
import type { Vec } from './map.ts';
import { equip, fits, isGun } from './weapons.ts';
import type { Arms, Gun } from './weapons.ts';

/** Lo que cura o protege. */
export type Aid = 'small' | 'big' | 'armour';
export type ItemKind = Aid | Gun;
/** `wait`: segundos que le faltan para volver; 0 si está. */
export interface Item {
  kind: ItemKind;
  at: Vec;
  wait: number;
}
export const FULL = 100,
  ARMOUR = 50,
  /** Segundos que tarda en volver un arma. */ GUN_BACK = 25;
export const GIVES: Record<Aid, { health: number; armour: number; back: number }> = {
  small: { health: 25, armour: 0, back: 20 },
  big: { health: 50, armour: 0, back: 30 },
  armour: { health: 0, armour: 50, back: 30 },
};
const REACH = 0.9,
  TALL = 1.2;

/** Los pequeños van por parejas, a los dos lados del mapa: suelo, balcón bajo y balcón alto. */
export const makeItems = (spots?: { kind: ItemKind; at: Vec }[]): Item[] =>
  spots
    ? spots.map(s => ({ ...s, wait: 0 }))
    : [
        ...(
          [
            [15, 0, -6],
            [6, 3, -19.5],
            [19.5, 6, -12],
          ] as Vec[]
        ).flatMap(([x, y, z]): Item[] => [
          { kind: 'small', at: [x, y, z], wait: 0 },
          { kind: 'small', at: [-x, y, -z], wait: 0 },
        ]),
        { kind: 'big', at: [0, 0, 0], wait: 0 },
        // En la losa del centro, a la misma distancia de las dos mitades. Son las únicas sin gemela.
        { kind: 'armour', at: [-1.5, 3, 0], wait: 0 },
        { kind: 'ak', at: [1.5, 3, 0], wait: 0 },
        // Ametralladoras en los balcones bajos y escopetas en el suelo.
        { kind: 'smg', at: [0, 3, -16.5], wait: 0 },
        { kind: 'smg', at: [0, 3, 16.5], wait: 0 },
        { kind: 'shotgun', at: [16.5, 0, 6], wait: 0 },
        { kind: 'shotgun', at: [-16.5, 0, -6], wait: 0 },
      ];

interface Taker {
  health: number;
  armour: number;
  dead: number;
  body: { pos: Vec };
  arms: Arms;
}
/** Si le sirve de algo y se coge al pasar. */
export const wants = (kind: ItemKind, who: { health: number; armour: number; arms: Arms }): boolean =>
  isGun(kind) ? fits(who.arms, kind) : kind === 'armour' ? who.armour < ARMOUR : who.health < FULL;
export const near = (i: Item, p: Vec): boolean =>
  Math.hypot(i.at[0] - p[0], i.at[2] - p[2]) < REACH && Math.abs(i.at[1] - p[1]) < TALL;
/** Pasa el tiempo de los que faltan. */
export const restock = (items: Item[], dt: number): void => {
  for (const i of items) if (i.wait) i.wait = Math.max(0, i.wait - dt);
};
/** El arma que tiene a los pies y solo se coge pidiéndolo, porque lleva otra distinta. */
export const offer = (items: Item[], who: Taker): Item | null =>
  who.dead || !who.arms.gun
    ? null
    : (items.find(i => !i.wait && isGun(i.kind) && i.kind !== who.arms.gun && near(i, who.body.pos)) ?? null);
/** Coge lo que tenga a los pies y le sirva. Con `ask`, también cambia su arma por la que haya. */
export const collect = (items: Item[], who: Taker, ask = false): ItemKind[] => {
  const got: ItemKind[] = [];
  if (who.dead) return got;
  const other = ask ? offer(items, who) : null;
  for (const i of items)
    if (!i.wait && near(i, who.body.pos) && (i === other || wants(i.kind, who))) {
      if (isGun(i.kind)) {
        equip(who.arms, i.kind);
        i.wait = GUN_BACK;
        got.push(i.kind);
        continue;
      }
      const g = GIVES[i.kind];
      who.health = Math.min(FULL, who.health + g.health);
      who.armour = Math.min(ARMOUR, who.armour + g.armour);
      i.wait = g.back;
      got.push(i.kind);
    }
  return got;
};
