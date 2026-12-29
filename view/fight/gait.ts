/** De cómo se mueve un cuerpo a cómo mueve las piernas. Sin pantalla. */
/** Metros por vuelta de cada animación, medidos en su versión con movimiento de raíz. */
export const STRIDE = { walk: (0.975 * 4) / 3, jog: (5.357 * 14) / 15, sprint: (8.25 * 2) / 3 };
const PACE = { walk: 0.975, jog: 5.357, sprint: 8.25 };
/** Hasta aquí se trota, solo que con pasos más rápidos: a medias entre trote y esprint, los pies patinan. */
const JOG_TOP = 6.6,
  SPRINT = 7.6;
/** Más deprisa que esto casi siempre se va por el aire. */
export const TOP_PACE = 13;
export interface Gait {
  idle: number;
  walk: number;
  jog: number;
  sprint: number;
  /** Vueltas por segundo; negativas, hacia atrás. */ beat: number;
  /** Giro de las piernas respecto a la mirada; positivo, a la izquierda. */ turn: number;
  back: boolean;
}

/** `back` es lo que devolvió la vez anterior: evita dudar yendo justo de lado. */
export const gait = (vx: number, vz: number, look: number, back: boolean): Gait => {
  const s = Math.min(TOP_PACE, Math.hypot(vx, vz)),
    g: Gait = { idle: 0, walk: 0, jog: 0, sprint: 0, beat: 0, turn: 0, back: false };
  if (s < 0.05) {
    g.idle = 1;
    return g;
  }
  if (s < PACE.walk) {
    g.walk = s / PACE.walk;
    g.idle = 1 - g.walk;
  } else if (s < PACE.jog) {
    g.jog = (s - PACE.walk) / (PACE.jog - PACE.walk);
    g.walk = 1 - g.jog;
  } else {
    g.sprint = Math.min(1, Math.max(0, (s - JOG_TOP) / (SPRINT - JOG_TOP)));
    g.jog = 1 - g.sprint;
  }
  g.beat = s / (g.walk * STRIDE.walk + g.jog * STRIDE.jog + g.sprint * STRIDE.sprint);
  const ahead = -vx * Math.sin(look) - vz * Math.cos(look),
    left = -vx * Math.cos(look) + vz * Math.sin(look),
    a = Math.atan2(left, ahead);
  g.back = Math.abs(a) > (back ? 1.25 : 1.9);
  g.turn = g.back ? a - Math.sign(a) * Math.PI : a;
  if (g.back) g.beat = -g.beat;
  return g;
};
