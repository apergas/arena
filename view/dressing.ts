/** Lo que viste el mapa sin contar para las reglas: piel de cada caja, techo, vigas, tubos, focos y cantos. */
import { ROOF, isContainer } from './surface.ts';
import type { Arena, Box, Vec } from '../sim/map.ts';

export type Skin = 'floor' | 'wall' | 'sheet' | 'plate' | 'paint' | 'container' | 'planks';
export interface Shell { min: Vec; max: Vec; skin: Skin }
export interface Dress { min: Vec; max: Vec; skin: 'beam' | 'pipe' | 'lamp' | 'grate' | 'trim' | 'edge' | 'truss' | 'clamp' }
/** Hacia el sol, desde cualquier punto. */
export const SUN: Vec = [18, 40, 12];
/** Claraboyas: centro en x y z, y medio lado de cada una. */
export const SKYLIGHTS = [-14, 0, 14].flatMap(x => [-10, 10].map(z => ({ x, z, w: 1.5, d: 4 })));
/** Hasta aquí la pared es de hormigón; de aquí al techo, de chapa. */
const SHEET = 7;

const outer = (b: Box, a: Arena): boolean => b.kind === 'wall' && b.max[1] === a.top;
/** Las mismas cajas de las reglas, cada una con su piel, más el techo. */
export const makeShell = (arena: Arena): Shell[] => {
  const all: Shell[] = [], half = arena.half + 1;
  for (const b of arena.boxes) {
    if (outer(b, arena)) { all.push({ min: b.min, max: [b.max[0], SHEET, b.max[2]], skin: 'wall' }, { min: [b.min[0], SHEET, b.min[2]], max: [b.max[0], ROOF, b.max[2]], skin: 'sheet' }); continue; }
    all.push({ min: b.min, max: b.max, skin: b.kind === 'floor' ? 'floor' : b.kind === 'wall' ? 'wall' : b.kind === 'high' ? 'paint' : b.kind === 'crate' ? isContainer(b) ? 'container' : 'planks' : 'plate' });
  }
  const roof = (x0: number, x1: number, z0: number, z1: number): void => { all.push({ min: [x0, ROOF, z0], max: [x1, ROOF + .3, z1], skin: 'sheet' }); };
  for (const [z0, z1, open] of [[-half, -14, 0], [-14, -6, 1], [-6, 6, 0], [6, 14, 1], [14, half, 0]] as const) if (!open) roof(-half, half, z0, z1); else for (const [x0, x1] of [[-half, -15.5], [-12.5, -1.5], [1.5, 12.5], [15.5, half]] as const) roof(x0, x1, z0, z1);
  return all;
};

export const makeDressing = (arena: Arena): Dress[] => {
  const all: Dress[] = [], H = arena.half, one = (skin: Dress['skin'], x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void => { all.push({ skin, min: [x0, y0, z0], max: [x1, y1, z1] }); };
  /** Cada pieza y su gemela girada media vuelta, como el mapa. */
  const both: typeof one = (skin, x0, x1, y0, y1, z0, z1) => { one(skin, x0, x1, y0, y1, z0, z1); one(skin, -x1, -x0, y0, y1, -z1, -z0); };
  // Paredes: zócalo, pilares cada 5,5 m, dos tubos con sus abrazaderas y rejillas.
  both('trim', -H, H, 0, .25, -H, -H + .03); both('trim', -H, -H + .03, 0, .25, -H, H);
  for (let k = 0; k < 8; k++) { const c = -19.25 + k * 5.5; both('beam', c - .15, c + .15, 0, arena.top, -H, -H + .1); both('beam', -H, -H + .1, 0, arena.top, c - .15, c + .15); }
  for (const y of [8, 8.4]) { both('pipe', -H, H, y, y + .09, -H + .005, -H + .095); both('pipe', -H + .005, -H + .095, y + .1, y + .19, -H, H); }
  for (const y of [8, 8.4]) for (let k = -3; k <= 3; k++) { const c = k * 5.5; both('clamp', c - .045, c + .045, y - .005, y + .095, -H, -H + .1); both('clamp', -H, -H + .1, y + .095, y + .195, c - .045, c + .045); }
  for (const c of [-11, 0, 11]) { both('grate', c - .7, c + .7, 10, 10.8, -H, -H + .04); both('grate', -H, -H + .04, 10, 10.8, c - .7, c + .7); }
  // Balcones, puentes y centro: perfil arriba y abajo en los cantos, y viguetas por debajo.
  for (const b of arena.boxes) if (b.kind === 'low' || b.kind === 'high') {
    const [x0, y0, z0] = b.min, [x1, y1, z1] = b.max, o = .025;
    for (const [a, c] of [[y1 - .07, y1 - .006], [y0 + .006, y0 + .07]] as const) for (const s of [0, 1, 2, 3]) {
      if (s === 0 && x0 > -H) one('trim', x0 - o, x0, a, c, z0, z1); if (s === 1 && x1 < H) one('trim', x1, x1 + o, a, c, z0, z1); if (s === 2 && z0 > -H) one('trim', x0, x1, a, c, z0 - o, z0); if (s === 3 && z1 < H) one('trim', x0, x1, a, c, z1, z1 + o);
    }
    const wide = x1 - x0 > z1 - z0, long = wide ? x1 - x0 : z1 - z0, n = Math.max(2, Math.round(long / 2.2));
    for (let k = 0; k < n; k++) { const c = (wide ? x0 : z0) + (k + .5) * long / n; if (wide) one('beam', c - .06, c + .06, y0 - .095, y0, z0 + .02, z1 - .02); else one('beam', x0 + .02, x1 - .02, y0 - .095, y0, c - .06, c + .06); }
  }
  // Borde amarillo de cada escalón, por el lado por el que se sube.
  for (let k = 0; k < 8; k++) { const y = (k + 1) * 3 / 8, z = -10.4 - k * .7, x = 17 - (8 - k) * .7; both('edge', -12, -8.5, y - .045, y + .004, z - .045, z + .004); both('edge', x - .004, x + .045, 3 + y - .045, 3 + y + .004, -H, -18.6); }
  // Tubos de luz bajo el centro y los balcones: sin ellos sería un agujero negro.
  both('lamp', -2.6, -2.4, 2.51, 2.6, -1.2, 1.2);
  for (const x of [-18.5, -10.5, -3.5, 3.5, 10.5]) both('lamp', x - 1, x + 1, 2.51, 2.6, -19.6, -19.4);
  for (const z of [-12, -4, 4, 11]) both('lamp', 19.4, 19.6, 5.51, 5.6, z - 1, z + 1);
  // Por encima de las paredes: cerchas, correas y focos.
  for (const z of [-18, -12, -6, 0, 6, 12, 18]) one('truss', -H, H, 14.9, 16.6, z - .11, z + .11);
  for (let k = 0; k < 8; k++) { const c = -19.25 + k * 5.5; one('beam', c - .06, c + .06, 16.6, 16.95, -H, H); }
  for (const x of [-16.5, -5.5, 5.5, 16.5]) for (const z of [-12, 0, 12]) one('lamp', x - .35, x + .35, 14.5, 14.9, z - .35, z + .35);
  return all;
};
