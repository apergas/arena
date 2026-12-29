/** Cómo se mueve un cuerpo: correr, saltar, girar en el aire, subir escalones y chocar. Lo usan el jugador y los bots. */
import { around, covers, exit } from './blocks.ts';
import type { Arena, Block, Box, Pad, Vec } from './map.ts';

export const TICK = 1 / 120;
export const BODY = {
  half: 0.4,
  height: 1.8,
  eye: 1.62,
  /** Lo que baja al agacharse: queda en 1,2, lo que una caja baja. */ duck: 0.6,
};
/** A qué parte de la carrera se anda agachado. */
export const CREEP = 0.45;
export const RUN = 10,
  GRAVITY = 25,
  JUMP = 8.5,
  STEP = 0.55;
/** Lo que se gana en cada salto encadenado yendo recto, y hasta dónde. Girando en el aire se llega a MAX. */
export const HOP = 0.6,
  HOP_MAX = 13,
  MAX = 20;
const FRICTION = 7,
  STOP = 3,
  GROUND = 11,
  AIR = 1.4,
  STRAFE = 60,
  STRAFE_WISH = 1,
  CONTROL = 9;
/** Se puede pulsar saltar un poco antes de caer y un poco después de salirse de un borde. */
const COYOTE = 0.09;

export interface Input {
  forward: number;
  side: number;
  jump: boolean;
  yaw: number;
  /** Parte de RUN a la que se corre; 1 si no se dice. */ pace?: number;
  /** Agacharse, mientras se pida. */ duck?: boolean;
}
export interface Body {
  pos: Vec;
  vel: Vec;
  ground: boolean;
  /** Segundos desde que dejó el suelo. */ air: number;
  /** Ya saltó desde que dejó el suelo. */ jumped: boolean;
  /** Saltos seguidos. */ chain: number;
  /** Paso en que pisó una plataforma; para el sonido y el dibujo. */ launched: number;
  tick: number;
  /** Agachado. */ low: boolean;
}

export const makeBody = (at: Vec): Body => ({
  pos: [...at],
  vel: [0, 0, 0],
  ground: false,
  air: 1,
  jumped: false,
  chain: 0,
  launched: -1,
  tick: 0,
  low: false,
});
/** Lo que mide ahora. */
const tallOf = (b: Body): number => BODY.height - (b.low ? BODY.duck : 0);

const hits = (p: Vec, b: Box, tall: number): boolean =>
  p[0] + BODY.half > b.min[0] &&
  p[0] - BODY.half < b.max[0] &&
  p[1] + tall > b.min[1] &&
  p[1] < b.max[1] &&
  p[2] + BODY.half > b.min[2] &&
  p[2] - BODY.half < b.max[2];
/** Si a esa altura el cuerpo toca un muro torcido. */
const meets = (p: Vec, b: Block, tall: number): boolean =>
  p[1] + tall > b.low && p[1] < b.high && covers(b, p[0], p[2], BODY.half);
export const blocked = (p: Vec, boxes: Box[], blocks: Block[] = [], tall = BODY.height): boolean =>
  boxes.some(b => hits(p, b, tall)) || (blocks.length > 0 && around(blocks, p[0], p[2]).some(b => meets(p, b, tall)));

const EPS = 1e-4;
/** Mueve en un solo eje y para en la cara de lo que encuentre. Devuelve si ha chocado. */
const slide = (p: Vec, axis: 0 | 1 | 2, d: number, boxes: Box[], tall: number, blocks: Block[] = []): boolean => {
  if (!d) return false;
  p[axis] += d;
  let hit = false;
  for (const b of boxes)
    if (hits(p, b, tall)) {
      const low = axis === 1 ? tall : BODY.half,
        high = axis === 1 ? 0 : BODY.half;
      p[axis] = d > 0 ? b.min[axis] - low - EPS : b.max[axis] + high + EPS;
      hit = true;
    }
  if (axis === 1 && blocks.length)
    for (const b of around(blocks, p[0], p[2]))
      if (meets(p, b, tall)) {
        p[1] = d > 0 ? b.low - tall - EPS : b.high + EPS;
        hit = true;
      }
  return hit;
};
/** Saca el cuerpo de los muros torcidos, empezando por el que menos ha pisado. Devuelve hacia dónde miran los que lo han parado. */
const push = (p: Vec, from: Vec, boxes: Box[], tall: number, blocks: Block[]): { x: number; z: number }[] => {
  const met: { x: number; z: number }[] = [];
  if (!blocks.length) return met;
  for (let k = 0; k < 8; k++) {
    let best: ReturnType<typeof exit> = null;
    for (const b of around(blocks, p[0], p[2]))
      if (meets(p, b, tall)) {
        const e = exit(b, p[0], p[2], BODY.half);
        if (e && (!best || e.far < best.far)) best = e;
      }
    if (!best) break;
    met.push(best);
    p[0] += best.x * best.far;
    p[2] += best.z * best.far;
  }
  // En un rincón muy cerrado no hay salida: se queda donde estaba.
  if (met.length && blocked(p, boxes, blocks, tall)) {
    p[0] = from[0];
    p[2] = from[2];
    met.push({ x: 1, z: 0 }, { x: -1, z: 0 }, { x: 0, z: 1 }, { x: 0, z: -1 });
  }
  return met;
};
/** Quita la velocidad que va contra lo que lo ha parado. */
const deflect = (v: Vec, met: { x: number; z: number }[]): void => {
  for (const n of met) {
    const into = v[0] * n.x + v[2] * n.z;
    if (into < 0) {
      v[0] -= n.x * into;
      v[2] -= n.z * into;
    }
  }
  // Entre dos paredes que se cierran, lo que una quita la otra lo devuelve.
  if (met.length > 1 && met.some(n => v[0] * n.x + v[2] * n.z < -1e-6)) {
    v[0] = 0;
    v[2] = 0;
  }
};

const speed = (v: Vec): number => Math.hypot(v[0], v[2]);
const accelerate = (v: Vec, x: number, z: number, wish: number, rate: number): void => {
  const add = wish - (v[0] * x + v[2] * z);
  if (add <= 0) return;
  const k = Math.min(add, rate * TICK);
  v[0] += x * k;
  v[2] += z * k;
};
const limit = (v: Vec, top: number): void => {
  const s = speed(v);
  if (s > top) {
    v[0] *= top / s;
    v[2] *= top / s;
  }
};

/** Velocidad con la que se cae justo en el destino, se pise donde se pise. */
export const launch = (pad: Pad, at: Vec): Vec => {
  const up = Math.sqrt(2 * GRAVITY * (pad.apex - pad.at[1])),
    time = up / GRAVITY + Math.sqrt((2 * (pad.apex - pad.to[1])) / GRAVITY);
  return [(pad.to[0] - at[0]) / time, up, (pad.to[2] - at[2]) / time];
};

export const move = (b: Body, input: Input, arena: Arena): void => {
  const { boxes, blocks = [] } = arena,
    v = b.vel,
    sin = Math.sin(input.yaw),
    cos = Math.cos(input.yaw);
  // Con yaw 0 se mira hacia -z.
  let x = -sin * input.forward + cos * input.side,
    z = -cos * input.forward - sin * input.side;
  const size = Math.hypot(x, z);
  if (size) {
    x /= size;
    z /= size;
  }
  // Para levantarse hace falta sitio. Saltar pone de pie: si no, encadenando saltos se iría agachado a toda velocidad.
  b.low = (input.duck && !input.jump) || (b.low && blocked(b.pos, boxes, blocks));
  const run = RUN * (input.pace ?? 1) * (b.low && b.ground ? CREEP : 1),
    tall = tallOf(b);
  b.tick++;

  let leaping = false;
  if (input.jump && !b.low && !b.jumped && (b.ground || b.air < COYOTE)) {
    // Seguido es caer y saltar en el mismo instante: basta con mantener la tecla.
    b.chain = b.ground && b.air > 0 ? b.chain + 1 : 0;
    const s = speed(v);
    if (b.chain && size && s > RUN * 0.8 && s < HOP_MAX) {
      const k = Math.min(HOP_MAX, s + HOP) / s;
      v[0] *= k;
      v[2] *= k;
    }
    v[1] = JUMP;
    b.ground = false;
    b.jumped = true;
    leaping = true;
    b.air = COYOTE;
  }
  if (b.ground) {
    b.air = 0;
    const s = speed(v),
      k = s > 0 ? Math.max(0, s - Math.max(s, STOP) * FRICTION * TICK) / s : 0;
    v[0] *= k;
    v[2] *= k;
    if (size) accelerate(v, x, z, run, GROUND * run);
  } else {
    if (!leaping) b.air += TICK;
    if (size) {
      if (input.side && !input.forward) accelerate(v, x, z, STRAFE_WISH, STRAFE);
      else {
        accelerate(v, x, z, run, AIR * run);
        // Solo con adelante, la carrera gira hacia donde se mira sin perder velocidad.
        const s = speed(v);
        if (input.forward > 0 && !input.side && s > 1) {
          const dot = (v[0] * x + v[2] * z) / s;
          if (dot > 0) {
            const k = CONTROL * dot * dot * TICK,
              nx = v[0] / s + x * k,
              nz = v[2] / s + z * k,
              n = Math.hypot(nx, nz);
            v[0] = (nx / n) * s;
            v[2] = (nz / n) * s;
          }
        }
      }
    }
  }
  // Una plataforma lanza más fuerte que MAX si le hace falta; correr y girar, no.
  if (b.launched < 0) limit(v, MAX);
  v[1] = Math.max(-40, v[1] - GRAVITY * TICK);

  const was = b.ground,
    p = b.pos,
    from: Vec = [...p];
  const hx = slide(p, 0, v[0] * TICK, boxes, tall),
    hz = slide(p, 2, v[2] * TICK, boxes, tall),
    met = push(p, from, boxes, tall, blocks);
  if (hx || hz || met.length) {
    // Otra vez, subiendo un escalón: vale si así se llega más lejos y hay donde pisar.
    const q: Vec = [...from];
    if (was && !slide(q, 1, STEP, boxes, tall, blocks)) {
      const sx = slide(q, 0, v[0] * TICK, boxes, tall),
        sz = slide(q, 2, v[2] * TICK, boxes, tall),
        over = push(q, [from[0], q[1], from[2]], boxes, tall, blocks);
      if (
        Math.hypot(q[0] - from[0], q[2] - from[2]) > Math.hypot(p[0] - from[0], p[2] - from[2]) + 1e-5 &&
        slide(q, 1, -STEP - 0.01, boxes, tall, blocks)
      ) {
        p[0] = q[0];
        p[1] = q[1];
        p[2] = q[2];
        if (sx) v[0] = 0;
        if (sz) v[2] = 0;
        deflect(v, over);
      } else {
        if (hx) v[0] = 0;
        if (hz) v[2] = 0;
        deflect(v, met);
      }
    } else {
      if (hx) v[0] = 0;
      if (hz) v[2] = 0;
      deflect(v, met);
    }
  }
  const down = v[1] <= 0,
    hy = slide(p, 1, v[1] * TICK, boxes, tall, blocks);
  b.ground = hy && down;
  if (hy) v[1] = 0;
  // Bajando escaleras no se despega del suelo.
  if (was && !b.ground && down && !leaping) {
    const q: Vec = [...p];
    if (slide(q, 1, -STEP, boxes, tall, blocks)) {
      p[1] = q[1];
      v[1] = 0;
      b.ground = true;
    }
  }
  if (b.ground) {
    b.launched = -1;
    if (b.jumped) {
      b.jumped = false;
    } else b.chain = 0;
  }

  for (const pad of arena.pads)
    if (
      b.ground &&
      Math.abs(p[0] - pad.at[0]) < pad.half &&
      Math.abs(p[2] - pad.at[2]) < pad.half &&
      Math.abs(p[1] - pad.at[1]) < 0.3
    ) {
      const to = launch(pad, p);
      v[0] = to[0];
      v[1] = to[1];
      v[2] = to[2];
      b.ground = false;
      b.jumped = true;
      b.air = COYOTE;
      b.launched = b.tick;
    }
};
