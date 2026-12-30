/** Cómo se ve, se mueve y suena cada arma. Lo que hace está en `WEAPONS`, en `sim/weapons.ts`. */
import * as T from 'three';
import type { Weapon } from '../../sim/weapons.ts';
import type { Noise } from '../sound/takes.ts';

const { max, sin, PI } = Math;
export interface Look {
  /** Como se lee en pantalla. */
  name: string;
  /** En `hands.glb` la pistola y en `guns.glb` las demás: su nodo, con qué empiezan los de sus puntos (`Muzzle`, `Eject`, `Grip` y `Trigger`) y la pieza que se mueve. */
  model: string;
  prefix: string;
  moving: string;
  /** Reposo, cuánto retrocede y gira al disparar, a qué ritmo vuelve y tamaño del fogonazo. */
  rest: T.Vector3;
  back: number;
  turn: number;
  calm: number;
  flash: number;
  /** Lo que ha retrocedido la pieza móvil a los `t` segundos del tiro, en metros. */
  travel(t: number): number;
  /** Solo si se bombea: dónde va la mano izquierda, que sigue a la pieza, y a los cuántos segundos del tiro sale el cartucho. */
  pump?: { hand: T.Vector3; wait: number };
  /** Grabación del disparo y su volumen, el propio y el ajeno. */
  sound: [name: Noise, mine: number, theirs: number];
}
/** Una pieza que salta atrás al disparar y vuelve sola. */
const slide =
  (far: number, back: number) =>
  (t: number): number =>
    far * (t < 0.02 ? t / 0.02 : max(0, 1 - (t - 0.02) / back));

export const LOOK: Record<Weapon, Look> = {
  pistol: {
    name: 'pistola',
    model: 'Gun',
    prefix: '',
    moving: 'Slide',
    rest: new T.Vector3(0.125, -0.125, -0.35),
    back: 0.07,
    turn: 0.314,
    calm: 19,
    flash: 1,
    travel: slide(0.03, 0.05),
    sound: ['shot', 0.75, 1.3],
  },
  smg: {
    name: 'ametralladora',
    model: 'Smg',
    prefix: 'Smg',
    moving: 'SmgBolt',
    rest: new T.Vector3(0.13, -0.15, -0.3),
    back: 0.018,
    turn: 0.044,
    calm: 26,
    flash: 0.8,
    travel: slide(0.04, 0.04),
    sound: ['smg', 0.5, 0.95],
  },
  shotgun: {
    name: 'escopeta',
    model: 'Shotgun',
    prefix: 'Shotgun',
    moving: 'ShotgunPump',
    rest: new T.Vector3(0.13, -0.15, -0.3),
    back: 0.1,
    turn: 0.244,
    calm: 9,
    flash: 1.6,
    sound: ['shotgun', 0.95, 1.6],
    travel: t => (t > 0.3 && t < 0.65 ? 0.09 * sin(((t - 0.3) / 0.35) * PI) ** 0.8 : 0),
    // La mano está hecha para el guardamanos de la ametralladora: el de la escopeta queda algo más adelante y más abajo.
    pump: { hand: new T.Vector3(0, -0.012, -0.038), wait: 0.35 },
  },
  // Provisional: el modelo y el sonido de la ametralladora.
  ak: {
    name: 'AK-47',
    model: 'Smg',
    prefix: 'Smg',
    moving: 'SmgBolt',
    rest: new T.Vector3(0.13, -0.15, -0.3),
    back: 0.035,
    turn: 0.03,
    calm: 18,
    flash: 1.2,
    travel: slide(0.06, 0.06),
    sound: ['smg', 0.6, 1.1],
  },
};
