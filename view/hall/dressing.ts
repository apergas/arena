/** Lo que viste el mapa sin contar para las reglas: piel de cada caja, techo, vigas, tubos, focos y cantos. */
import { ROOF, crateOf } from '../surface.ts';
import { roundOf } from './round.ts';
import type { Arena, Box, Vec } from '../../sim/map.ts';

export type Skin = 'floor' | 'wall' | 'sheet' | 'plate' | 'paint' | 'container' | 'planks';
export interface Shell {
  min: Vec;
  max: Vec;
  skin: Skin;
}
export interface Dress {
  min: Vec;
  max: Vec;
  skin:
    | 'beam'
    | 'pipe'
    | 'lamp'
    | 'grate'
    | 'trim'
    | 'edge'
    | 'truss'
    | 'clamp'
    | /** Canto de tubo. */ 'rim'
    | /** Anillo de un pilar. */ 'collar'
    | /** Bajante, con su codo arriba. */ 'drop'
    | 'wheel'
    | 'duct'
    | 'cable';
}
/** Hacia el sol, desde cualquier punto. */
export const SUN: Vec = [18, 40, 12];
/** Claraboyas: centro en x y z, y medio lado de cada una. */
export const SKYLIGHTS = [-14, 0, 14].flatMap(x => [-10, 10].map(z => ({ x, z, w: 1.5, d: 4 })));
/** Hasta aquí la pared es de hormigón; de aquí al techo, de chapa. */
const SHEET = 7;

const outer = (b: Box, a: Arena): boolean => b.kind === 'wall' && b.max[1] === a.top;
/** Las mismas cajas de las reglas, cada una con su piel, más el techo. */
export const makeShell = (arena: Arena): Shell[] => {
  const all: Shell[] = [],
    half = arena.half + 1;
  for (const b of arena.boxes) {
    if (outer(b, arena)) {
      all.push(
        { min: b.min, max: [b.max[0], SHEET, b.max[2]], skin: 'wall' },
        { min: [b.min[0], SHEET, b.min[2]], max: [b.max[0], ROOF, b.max[2]], skin: 'sheet' },
      );
      continue;
    }
    all.push({
      min: b.min,
      max: b.max,
      skin:
        b.kind === 'floor'
          ? 'floor'
          : b.kind === 'wall'
            ? 'wall'
            : b.kind === 'high'
              ? 'paint'
              : b.kind === 'crate'
                ? crateOf(b) === 'planks'
                  ? 'planks'
                  : 'container'
                : 'plate',
    });
  }
  const roof = (x0: number, x1: number, z0: number, z1: number): void => {
    all.push({ min: [x0, ROOF, z0], max: [x1, ROOF + 0.3, z1], skin: 'sheet' });
  };
  for (const [z0, z1, open] of [
    [-half, -14, 0],
    [-14, -6, 1],
    [-6, 6, 0],
    [6, 14, 1],
    [14, half, 0],
  ] as const)
    if (!open) roof(-half, half, z0, z1);
    else
      for (const [x0, x1] of [
        [-half, -15.5],
        [-12.5, -1.5],
        [1.5, 12.5],
        [15.5, half],
      ] as const)
        roof(x0, x1, z0, z1);
  return all;
};

export const makeDressing = (arena: Arena): Dress[] => {
  const all: Dress[] = [],
    H = arena.half,
    one = (skin: Dress['skin'], x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void => {
      all.push({ skin, min: [x0, y0, z0], max: [x1, y1, z1] });
    };
  /** Cada pieza y su gemela girada media vuelta, como el mapa. */
  const both: typeof one = (skin, x0, x1, y0, y1, z0, z1) => {
    one(skin, x0, x1, y0, y1, z0, z1);
    one(skin, -x1, -x0, y0, y1, -z1, -z0);
  };
  // Paredes: zócalo, pilares cada 5,5 m, dos tubos con sus abrazaderas y rejillas.
  both('trim', -H, H, 0, 0.25, -H, -H + 0.03);
  both('trim', -H, -H + 0.03, 0, 0.25, -H, H);
  for (let k = 0; k < 8; k++) {
    const c = -19.25 + k * 5.5;
    both('beam', c - 0.15, c + 0.15, 0, arena.top, -H, -H + 0.1);
    both('beam', -H, -H + 0.1, 0, arena.top, c - 0.15, c + 0.15);
  }
  for (const y of [8, 8.4]) {
    both('pipe', -H, H, y, y + 0.09, -H + 0.005, -H + 0.095);
    both('pipe', -H + 0.005, -H + 0.095, y + 0.1, y + 0.19, -H, H);
  }
  for (const y of [8, 8.4])
    for (let k = -3; k <= 3; k++) {
      const c = k * 5.5;
      both('clamp', c - 0.045, c + 0.045, y - 0.005, y + 0.095, -H, -H + 0.1);
      both('clamp', -H, -H + 0.1, y + 0.095, y + 0.195, c - 0.045, c + 0.045);
    }
  for (const c of [-11, 0, 11]) {
    both('grate', c - 0.7, c + 0.7, 10, 10.8, -H, -H + 0.04);
    both('grate', -H, -H + 0.04, 10, 10.8, c - 0.7, c + 0.7);
  }
  // Balcones, puentes y centro: tubo arriba y abajo en los cantos, y viguetas por debajo.
  for (const b of arena.boxes)
    if (b.kind === 'low' || b.kind === 'high') {
      const [x0, y0, z0] = b.min,
        [x1, y1, z1] = b.max;
      for (const [y, r] of [
        [y1 - 0.076, 0.07],
        [y0 + 0.05, 0.045],
      ] as const)
        for (const s of [0, 1, 2, 3]) {
          const x = s ? x1 : x0,
            z = s === 2 ? z0 : z1;
          if (s < 2 ? Math.abs(x) < H : Math.abs(z) < H)
            if (s < 2) one('rim', x - r, x + r, y - r, y + r, z0 - r, z1 + r);
            else one('rim', x0 - r, x1 + r, y - r, y + r, z - r, z + r);
        }
      const wide = x1 - x0 > z1 - z0,
        long = wide ? x1 - x0 : z1 - z0,
        n = Math.max(2, Math.round(long / 2.2));
      for (let k = 0; k < n; k++) {
        const c = (wide ? x0 : z0) + ((k + 0.5) * long) / n;
        if (wide) one('beam', c - 0.06, c + 0.06, y0 - 0.095, y0, z0 + 0.02, z1 - 0.02);
        else one('beam', x0 + 0.02, x1 - 0.02, y0 - 0.095, y0, c - 0.06, c + 0.06);
      }
    }
  // Borde amarillo de cada escalón, por el lado por el que se sube.
  for (let k = 0; k < 8; k++) {
    const y = ((k + 1) * 3) / 8,
      z = -10.4 - k * 0.7,
      x = 17 - (8 - k) * 0.7;
    both('edge', -12, -8.5, y - 0.086, y + 0.004, z - 0.045, z + 0.045);
    both('edge', x - 0.045, x + 0.045, 3 + y - 0.086, 3 + y + 0.004, -H, -18.6);
  }
  // Anillos abajo y arriba de cada pilar.
  for (const b of arena.boxes)
    if (roundOf(b, arena) === 'pillar')
      for (const y of [b.min[1], b.max[1] - 0.1])
        one('collar', b.min[0] - 0.04, b.max[0] + 0.04, y, y + 0.1, b.min[2] - 0.04, b.max[2] + 0.04);
  // Bajantes de los tubos de la pared, con volantes a mano.
  for (const c of [-15.2, -4.2, 6.8, 17.8]) {
    both('drop', c - 0.045, c + 0.3, 0, 8.09, -H + 0.005, -H + 0.095);
    both('drop', -H + 0.005, -H + 0.095, 0, 8.19, c - 0.045, c + 0.3);
    for (const y of [1.3, 4.3]) {
      both('wheel', c - 0.15, c + 0.15, y - 0.15, y + 0.15, -H + 0.02, -H + 0.1);
      both('wheel', -H + 0.02, -H + 0.1, y - 0.15, y + 0.15, c - 0.15, c + 0.15);
    }
  }
  // Tubos de luz bajo el centro y los balcones: sin ellos sería un agujero negro.
  both('lamp', -2.6, -2.4, 2.51, 2.6, -1.2, 1.2);
  for (const x of [-18.5, -10.5, -3.5, 3.5, 10.5]) both('lamp', x - 1, x + 1, 2.51, 2.6, -19.6, -19.4);
  for (const z of [-12, -4, 4, 11]) both('lamp', 19.4, 19.6, 5.51, 5.6, z - 1, z + 1);
  // Por encima de las paredes: cerchas, correas y focos.
  for (const z of [-18, -12, -6, 0, 6, 12, 18]) one('truss', -H, H, 14.9, 16.6, z - 0.11, z + 0.11);
  for (let k = 0; k < 8; k++) {
    const c = -19.25 + k * 5.5;
    one('beam', c - 0.06, c + 0.06, 16.6, 16.95, -H, H);
  }
  // Conductos de aire bajo las cerchas y cables que cuelgan de una a otra.
  both('duct', 8.1, 8.9, 14.05, 14.85, -H, H);
  for (const [x, z] of [
    [-3, -12],
    [-2.6, -6],
    [2.8, -18],
    [11.5, -6],
    [12, 0],
    [-12, -12],
  ] as const)
    both('cable', x - 0.02, x + 0.02, 14.2 + (z + 18) * 0.015, 14.95, z, z + 6);
  for (const x of [-16.5, -5.5, 5.5, 16.5])
    for (const z of [-12, 0, 12]) one('lamp', x - 0.35, x + 0.35, 14.5, 14.9, z - 0.35, z + 0.35);
  return all;
};
