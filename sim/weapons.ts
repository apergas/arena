/** Las armas: sus números, las balas, el cambio de una a otra y cuánto se abren los tiros. */
import type { Vec } from './map.ts';
import { TICK } from './move.ts';

/** `tap` y `hold`: segundos entre disparos al pulsar y al mantener. `spread`: desvío máximo en radianes, del primer tiro al que hace RAMP. `kick`: el retroceso, si tiene. `load`: balas al cogerla. `bots`: cómo la usan ellos. */
export interface Spec {
  body: number;
  head: number;
  pellets: number;
  tap: number;
  hold: number;
  spread: [number, number];
  kick?: Kick[];
  load: number;
  most: number;
  bots: Handling;
}
/** A partir de qué tiro seguido, cuántos grados se ha ido la mira hacia arriba y hacia la derecha. Entre dos puntos va en línea recta. */
export type Kick = [shot: number, up: number, right: number];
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
  ak: {
    body: 50,
    // Con 100 no bastaría: la armadura entera para 50.
    head: 150,
    pellets: 1,
    tap: 0.12,
    hold: 0.12,
    spread: [0, 0.5 * deg],
    // Del tiro 15 al 25, un vaivén que se repite: por eso acaban en el mismo sitio.
    kick: [
      [1, 0, 0],
      [2, 0.5, 0],
      [3, 1.3, 0.1],
      [4, 2.3, 0.2],
      [5, 3.4, 0.1],
      [7, 5.2, -0.6],
      [10, 7, -1.5],
      [15, 7.5, 2],
      [20, 7.5, -2],
      [25, 7.5, 2],
    ],
    load: 30,
    most: 60,
    bots: { stand: [8, 18], burst: [2, 4] },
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
  CALM = 0.3,
  /** Con retroceso: segundos sin disparar para que la mira vuelva a su sitio, y tiros con los que cuenta como mucho al empezar a volver. */ BACK = 0.4,
  FAR = 10;
/** Tiros entre los que va y viene la mira, una y otra vez, si no se suelta. */
const LOOP = [15, 25] as const;

/** `gun` y `ammo`: la que ocupa el hueco. `held`: la que empuña. `last`: con la que hizo el último tiro, hace `since` segundos. `heat`: tiros seguidos. `kick`: lo que el retroceso ha desviado la mira, en radianes, hacia arriba y hacia la derecha. */
export interface Arms {
  gun: Gun | null;
  ammo: number;
  held: Weapon;
  busy: number;
  last: Weapon;
  since: number;
  heat: number;
  kick: [up: number, right: number];
}
export const makeArms = (): Arms => ({
  gun: null,
  ammo: 0,
  held: 'pistol',
  busy: 0,
  last: 'pistol',
  since: 1,
  heat: 0,
  kick: [0, 0],
});

export const isGun = (kind: string): kind is Gun => kind !== 'pistol' && Object.hasOwn(WEAPONS, kind);
/** Si al pasar por encima se coge: con el hueco vacío, o la misma si le caben balas. */
export const fits = (a: { gun: Gun | null; ammo: number }, gun: Gun): boolean =>
  a.gun === null || (a.gun === gun && a.ammo < WEAPONS[gun].most);
/** Quita el retroceso y olvida los tiros seguidos. */
export const steady = (a: Arms): void => {
  a.heat = 0;
  a.kick = [0, 0];
};
/** Adónde lleva el patrón la mira en el tiro seguido número `shot`. */
export const kickAt = (path: Kick[], shot: number): [up: number, right: number] => {
  const [from, to] = LOOP,
    n = shot > to ? from + ((shot - from) % (to - from)) : shot,
    k = Math.max(
      1,
      path.findIndex(p => p[0] >= n),
    ),
    a = path[k - 1]!,
    b = path[k]!,
    t = (n - a[0]) / (b[0] - a[0]);
  return [(a[1] + (b[1] - a[1]) * t) * deg, (a[2] + (b[2] - a[2]) * t) * deg];
};
/** Hacia dónde apunta quien mira a `look` y `pitch`, con el retroceso. */
export const kicked = ([up, right]: Arms['kick'], look: number, pitch: number): [look: number, pitch: number] => [
  look - right,
  Math.min(1.55, pitch + up),
];
const hold = (a: Arms, w: Weapon): void => {
  if (a.held === w) return;
  a.held = w;
  a.busy = SWAP;
  steady(a);
};
/** La coge con esas balas: las suma a la misma; si no, ocupa el hueco y la empuña. */
export const equip = (a: Arms, gun: Gun, ammo = WEAPONS[gun].load): void => {
  if (a.gun === gun) {
    a.ammo = Math.min(WEAPONS[gun].most, a.ammo + ammo);
    return;
  }
  a.gun = gun;
  a.ammo = ammo;
  hold(a, gun);
};
/** Se queda sin ella y empuña la pistola. */
export const leave = (a: Arms): void => {
  a.gun = null;
  a.ammo = 0;
  hold(a, 'pistol');
};
/** Alterna entre la pistola y la otra. A mitad de un cambio no hace nada. */
export const toggle = (a: Arms): void => {
  if (a.gun && !a.busy) hold(a, a.held === 'pistol' ? a.gun : 'pistol');
};
export const rest = (a: Arms): void => {
  const was = a.since;
  a.since += TICK;
  a.busy = Math.max(0, a.busy - TICK);
  const { kick, hold: beat } = WEAPONS[a.held];
  if (!kick) {
    if (a.since >= CALM) a.heat = 0;
  } else if (a.since >= BACK) steady(a);
  // Con el gatillo apretado los tiros salen a pasos enteros, algo después de `hold`: ahí aún no vuelve.
  else if (a.since > beat + 2 * TICK) {
    const left = (BACK - a.since) / (BACK - was);
    a.heat = Math.min(FAR, a.heat) * left;
    a.kick = [a.kick[0] * left, a.kick[1] * left];
  }
};
/** Si puede disparar ya. La espera es la del arma con la que se hizo el último tiro: cambiar no la salta. */
export const ready = (a: Arms, i: { tap: boolean; hold: boolean }): boolean =>
  !a.busy && ((i.tap && a.since >= WEAPONS[a.last].tap) || (i.hold && a.since >= WEAPONS[a.last].hold));
/** Gasta un tiro y dice cuánto se puede desviar. Con la última bala se queda sin el arma y vuelve a la pistola. */
export const spend = (a: Arms): number => {
  const {
      spread: [from, to],
      kick,
    } = WEAPONS[a.held],
    wide = from + ((to - from) * Math.min(RAMP, a.heat)) / RAMP;
  a.heat = kick ? a.heat + 1 : Math.min(RAMP, a.heat + 1);
  if (kick) a.kick = kickAt(kick, a.heat + 1);
  a.since = 0;
  a.last = a.held;
  if (a.held !== 'pistol' && !--a.ammo) leave(a);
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
