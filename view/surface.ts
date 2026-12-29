/** De qué material es cada parte del mapa: decide el polvo, las chispas, el sonido y el aspecto. */
import type { Block, Box, Kind, Vec } from '../sim/map.ts';

export type Surface = 'concrete' | 'metal' | 'wood';
const SURFACE: Record<Kind, Surface> = {
  floor: 'concrete',
  wall: 'concrete',
  low: 'metal',
  high: 'metal',
  step: 'metal',
  crate: 'wood',
  bars: 'metal',
  house: 'concrete',
  stone: 'concrete',
  fence: 'metal',
  hedge: 'wood',
  trunk: 'wood',
};
/** Qué se dibuja en cada caja suelta: contenedor, bidones, el cofre de encima de un contenedor o caja de madera. */
export const crateOf = (b: Box): 'container' | 'drums' | 'case' | 'planks' | null => {
  if (b.kind !== 'crate') return null;
  const [x, y, z] = b.max.map((v, i) => v - b.min[i]!) as Vec;
  return x > 1.5 ? (z < 1.7 ? 'drums' : 'container') : y < 1.05 ? 'case' : b.min[1] === 3 ? 'drums' : 'planks';
};
export const surfaceOf = (b: Box): Surface =>
  crateOf(b) === 'planks' || b.kind !== 'crate' ? SURFACE[b.kind] : 'metal';
export const surfaceAt = (boxes: Box[], p: Vec, blocks: Block[] = []): Surface => {
  let best: Surface = 'concrete',
    near = Infinity;
  for (const b of boxes) {
    const d = Math.hypot(...p.map((v, i) => Math.max(b.min[i]! - v, 0, v - b.max[i]!)));
    if (d < near) {
      near = d;
      best = surfaceOf(b);
    }
  }
  for (const b of blocks) {
    const d = Math.max(0, b.low - p[1], p[1] - b.high, ...b.sides.map(s => s.x * p[0] + s.z * p[2] - s.at));
    if (d < near) {
      near = d;
      best = SURFACE[b.kind];
    }
  }
  return best;
};

/** Altura del techo que se dibuja. Para las reglas no hay techo. */
export const ROOF = 17;
/** Un tiro que no da en nada acaba en el techo o en la parte alta de la nave: dónde, y hacia dónde mira lo que toca. */
export const stopShot = (from: Vec, to: Vec, half: number): { to: Vec; normal: Vec } | null => {
  let best = 1,
    normal: Vec | null = null;
  for (const [axis, limit] of [
    [0, half],
    [0, -half],
    [1, ROOF],
    [2, half],
    [2, -half],
  ] as const) {
    const d = to[axis] - from[axis];
    if (d * limit <= 0) continue;
    const t = (limit - from[axis]) / d;
    if (t >= 0 && t < best) {
      best = t;
      normal = [0, 0, 0];
      normal[axis] = -Math.sign(limit);
    }
  }
  return normal && { to: from.map((v, i) => v + (to[i]! - v) * best) as Vec, normal };
};
