/** Las armas: sus números, las balas, el cambio de una a otra y cuánto se abren los tiros. */
import type { Vec } from './map.ts';
import { TICK } from './move.ts';

/** `tap` y `hold`: segundos entre disparos al pulsar y al mantener. `spread`: desvío máximo en radianes, del primer tiro al que hace RAMP. `load`: balas al cogerla. `bots`: cómo la usan ellos. */
export interface Spec {
  body: number;
  head: number;
  pellets: number;
  tap: number;
  hold: number;
  spread: [number, number];
  load: number;
  most: number;
  bots: Handling;
}
/** `stand`: a qué distancia del rival se quedan, en metros. `close`: si es de cerca, a menos de cuánto la empuñan y a más de cuánto la guardan. `burst`: tiros de cada ráfaga, de menos a más. */
export interface Handling {
  stand: [number, number];
  close?: [number, number];
  burst?: [number, number];
}
const deg = Math.PI / 180;
const LIST = {
  pistol: {
    body: 25,
    head: 50,
    pellets: 1,
    tap: 0.15,
    hold: 0.28,
    spread: [0, 0],
    load: Infinity,
    most: Infinity,
    bots: { stand: [6, 14] },
  },
  smg: {
    body: 14,
    head: 21,
    pellets: 1,
    tap: 0.07,
    hold: 0.07,
    spread: [0.5 * deg, 2 * deg],
    load: 60,
    most: 120,
    bots: { stand: [6, 14], burst: [4, 8] },
  },
  shotgun: {
    body: 11,
    head: 11,
    pellets: 10,
    tap: 0.85,
    hold: 0.85,
    spread: [3.5 * deg, 3.5 * deg],
    load: 8,
    most: 16,
    bots: { stand: [2.5, 5], close: [8, 10] },
  },
} satisfies Record<string, Spec>;
export type Weapon = keyof typeof LIST;
/** Las que se recogen del mapa. La pistola se lleva siempre. */
export type Gun = Exclude<Weapon, 'pistol'>;
export const WEAPONS: Record<Weapon, Spec> = LIST;
/** Una cosa por arma. */
export const eachWeapon = <V>(make: (w: Weapon) => V): Record<Weapon, V> =>
  Object.fromEntries((Object.keys(WEAPONS) as Weapon[]).map(w => [w, make(w)])) as Record<Weapon, V>;
/** Segundos que tarda el cambio de arma y en los que no se dispara. */
export const SWAP = 0.35;
/** Tiros seguidos hasta el desvío máximo, y segundos sin disparar para volver al mínimo. */
const RAMP = 10,
  CALM = 0.3;

/** `gun` y `ammo`: la que ocupa el hueco. `held`: la que empuña. `last`: con la que hizo el último tiro, hace `since` segundos. `heat`: tiros seguidos. */
export interface Arms {
  gun: Gun | null;
  ammo: number;
  held: Weapon;
  busy: number;
  last: Weapon;
  since: number;
  heat: number;
}
export const makeArms = (): Arms => ({
  gun: null,
  ammo: 0,
  held: 'pistol',
  busy: 0,
  last: 'pistol',
  since: 1,
  heat: 0,
});

export const isGun = (kind: string): kind is Gun => kind !== 'pistol' && Object.hasOwn(WEAPONS, kind);
/** Si al pasar por encima se coge: con el hueco vacío, o la misma si le caben balas. */
export const fits = (a: { gun: Gun | null; ammo: number }, gun: Gun): boolean =>
  a.gun === null || (a.gun === gun && a.ammo < WEAPONS[gun].most);
const hold = (a: Arms, w: Weapon): void => {
  if (a.held === w) return;
  a.held = w;
  a.busy = SWAP;
  a.heat = 0;
};
/** La coge: suma balas a la misma; si no, ocupa el hueco y la empuña. */
export const equip = (a: Arms, gun: Gun): void => {
  if (a.gun === gun) {
    a.ammo = Math.min(WEAPONS[gun].most, a.ammo + WEAPONS[gun].load);
    return;
  }
  a.gun = gun;
  a.ammo = WEAPONS[gun].load;
  hold(a, gun);
};
/** Alterna entre la pistola y la otra. A mitad de un cambio no hace nada. */
export const toggle = (a: Arms): void => {
  if (a.gun && !a.busy) hold(a, a.held === 'pistol' ? a.gun : 'pistol');
};
export const rest = (a: Arms): void => {
  a.since += TICK;
  a.busy = Math.max(0, a.busy - TICK);
  if (a.since >= CALM) a.heat = 0;
};
/** Si puede disparar ya. La espera es la del arma con la que se hizo el último tiro: cambiar no la salta. */
export const ready = (a: Arms, i: { tap: boolean; hold: boolean }): boolean =>
  !a.busy && ((i.tap && a.since >= WEAPONS[a.last].tap) || (i.hold && a.since >= WEAPONS[a.last].hold));
/** Gasta un tiro y dice cuánto se puede desviar. Con la última bala se queda sin el arma y vuelve a la pistola. */
export const spend = (a: Arms): number => {
  const [from, to] = WEAPONS[a.held].spread,
    wide = from + ((to - from) * a.heat) / RAMP;
  a.heat = Math.min(RAMP, a.heat + 1);
  a.since = 0;
  a.last = a.held;
  if (a.held !== 'pistol' && !--a.ammo) {
    a.gun = null;
    hold(a, 'pistol');
  }
  return wide;
};
/** Una dirección al azar a menos de `wide` radianes de `d`. */
export const stray = (d: Vec, wide: number, random: () => number): Vec => {
  if (!wide) return d;
  const off = wide * Math.sqrt(random()),
    turn = random() * 2 * Math.PI,
    flat = Math.hypot(d[0], d[2]) || 1e-9,
    right: Vec = [-d[2] / flat, 0, d[0] / flat];
  const up: Vec = [
      right[1] * d[2] - right[2] * d[1],
      right[2] * d[0] - right[0] * d[2],
      right[0] * d[1] - right[1] * d[0],
    ],
    x = Math.sin(off) * Math.cos(turn),
    y = Math.sin(off) * Math.sin(turn),
    z = Math.cos(off);
  return d.map((v, i) => v * z + right[i]! * x + up[i]! * y) as Vec;
};
