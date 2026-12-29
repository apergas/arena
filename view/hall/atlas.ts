/** Reparte las caras de las cajas en la textura de luz: a cada una, un trozo propio. */
import type { Vec } from '../../sim/map.ts';

/** Fracciones de 0 a 1. Caras en el orden de `BoxGeometry`: +x, -x, +y, -y, +z, -z. */
export interface Patch {
  box: number;
  face: 0 | 1 | 2 | 3 | 4 | 5;
  u: number;
  v: number;
  w: number;
  h: number;
}
type Block = { min: Vec; max: Vec };
const GAP = 2,
  LEAST = 4;

/** `seen` dice qué caras se ven; a las demás les basta con el mínimo. */
export const makeAtlas = (
  boxes: Block[],
  size: number,
  seen: (box: number, face: number) => boolean = () => true,
): Patch[] => {
  const faces = boxes.flatMap((b, box) => {
    const [x, y, z] = b.max.map((v, i) => v - b.min[i]!) as Vec;
    return (
      [
        [z, y],
        [z, y],
        [x, z],
        [x, z],
        [x, y],
        [x, y],
      ] as const
    ).map(([w, h], face) => {
      const k = seen(box, face) ? 1 : 0;
      return { box, face: face as Patch['face'], w: w * k, h: h * k };
    });
  });
  const lay = (scale: number): Patch[] | null => {
    const side = (m: number): number => Math.max(LEAST, Math.floor(m * scale)),
      sorted = faces.map(f => ({ ...f, pw: side(f.w), ph: side(f.h) })).sort((a, b) => b.ph - a.ph || b.pw - a.pw),
      out: Patch[] = [];
    let x = GAP,
      y = GAP,
      row = 0;
    for (const f of sorted) {
      if (f.pw + GAP * 2 > size) return null;
      if (x + f.pw + GAP > size) {
        x = GAP;
        y += row + GAP;
        row = 0;
      }
      row = Math.max(row, f.ph);
      if (y + f.ph + GAP > size) return null;
      out.push({ box: f.box, face: f.face, u: x / size, v: y / size, w: f.pw / size, h: f.ph / size });
      x += f.pw + GAP;
    }
    return out;
  };
  let low = 0,
    high = size,
    best = lay(0);
  if (!best) throw new Error('No caben las caras en la textura de luz');
  for (let k = 0; k < 24; k++) {
    const mid = (low + high) / 2,
      got = lay(mid);
    if (got) {
      best = got;
      low = mid;
    } else high = mid;
  }
  return best;
};
