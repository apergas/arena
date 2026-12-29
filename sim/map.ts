/** El mapa de la nave: cajas rectas, plataformas de salto y sitios donde se aparece. Metros; y hacia arriba. */
import type { ItemKind } from './items.ts';

export type Vec = [number, number, number];
/** `bars` es una reja: no deja pasar a nadie, pero sí la vista y los tiros. */
export type Kind =
  'floor' | 'wall' | 'low' | 'high' | 'step' | 'crate' | 'house' | 'stone' | 'fence' | 'hedge' | 'trunk' | 'bars';
export interface Box {
  min: Vec;
  max: Vec;
  kind: Kind;
}
/** Lanza a quien la pisa hacia `to`, subiendo hasta `apex`. */
export interface Pad {
  at: Vec;
  half: number;
  to: Vec;
  apex: number;
}
export interface Spawn {
  at: Vec;
  yaw: number;
}
/** Prisma vertical de base convexa, para muros que no siguen los ejes. Se hacen con `cutBlocks`. */
export interface Block {
  base: [number, number][];
  low: number;
  high: number;
  kind: Kind;
  /** Se puede andar por encima. */ walk: boolean;
  /** Qué lados dan a la calle. Los demás son juntas con otro bloque y no empujan. */
  open: boolean[];
  tips: { axis: 0 | 2; sign: 1 | -1; at: number }[];
  /** Calculado: hacia dónde mira cada lado y a qué distancia del origen está; y la caja que lo encierra. */
  sides: { x: number; z: number; at: number; open: boolean }[];
  min: Vec;
  max: Vec;
}
/** Sin `items`, los objetos van donde en la nave. Con `sky` no hay techo: un tiro al aire no da en nada. */
export interface Arena {
  boxes: Box[];
  pads: Pad[];
  spawns: Spawn[];
  half: number;
  top: number;
  blocks?: Block[];
  items?: { kind: ItemKind; at: Vec }[];
  sky?: boolean;
}

const HALF = 22,
  TOP = 14,
  LOW = 3,
  HIGH = 6;

export const makeArena = (): Arena => {
  const boxes: Box[] = [],
    pads: Pad[] = [],
    spawns: Spawn[] = [];
  const one = (kind: Kind, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void => {
    boxes.push({ kind, min: [x0, y0, z0], max: [x1, y1, z1] });
  };
  /** Cada pieza y su gemela girada media vuelta: ningún lado tiene ventaja. */
  const both: typeof one = (kind, x0, x1, y0, y1, z0, z1) => {
    one(kind, x0, x1, y0, y1, z0, z1);
    one(kind, -x1, -x0, y0, y1, -z1, -z0);
  };

  one('floor', -HALF, HALF, -1, 0, -HALF, HALF);
  both('wall', -HALF - 1, HALF + 1, -1, TOP, -HALF - 1, -HALF);
  both('wall', -HALF - 1, -HALF, -1, TOP, -HALF, HALF);

  // Centro: una losa a media altura sobre cuatro pilares; por debajo se pasa.
  one('low', -5, 5, LOW - 0.4, LOW, -5, 5);
  both('wall', -4.6, -3.6, 0, LOW - 0.4, -4.6, -3.6);
  both('wall', 3.6, 4.6, 0, LOW - 0.4, -4.6, -3.6);
  // Puentes del centro a los balcones bajos.
  both('low', -1.5, 1.5, LOW - 0.4, LOW, -16, -5);
  // Balcones bajos, al norte y al sur, con sus pilares.
  both('low', -HALF, HALF, LOW - 0.4, LOW, -HALF, -16);
  for (const x of [-15, -7, 7, 15]) both('wall', x - 0.4, x + 0.4, 0, LOW - 0.4, -17, -16.2);
  // Escaleras del suelo al balcón bajo.
  for (let k = 0; k < 8; k++) both('step', -12, -8.5, 0, ((k + 1) * LOW) / 8, -10.4 - (k + 1) * 0.7, -10.4 - k * 0.7);
  // Balcones altos, al este y al oeste, y la esquina por la que se sube desde el bajo.
  both('high', 17, HALF, HIGH - 0.4, HIGH, -HALF, 14);
  for (let k = 0; k < 8; k++)
    both('step', 17 - (8 - k) * 0.7, 17 - (7 - k) * 0.7, LOW, LOW + ((k + 1) * LOW) / 8, -HALF, -18.6);
  for (const z of [-9, -1, 7]) both('wall', 17.2, 18, 0, HIGH - 0.4, z - 0.4, z + 0.4);
  // Cajas para cubrirse y para subir a saltos.
  both('crate', 9, 11, 0, 1.2, -6, -4);
  both('crate', 9.4, 10.6, 1.2, 2.2, -5.6, -4.4);
  both('crate', -11.5, -9.5, 0, 1.2, 1, 3);
  both('crate', 3, 5, 0, 1.2, -13, -11.6);
  both('crate', 19, 20.2, HIGH, HIGH + 1.1, -2, -0.8);
  both('crate', -4.6, -3.4, LOW, LOW + 1.1, 1.4, 2.6);

  const pad = (at: Vec, to: Vec, apex: number): void => {
    pads.push(
      { at, half: 0.8, to, apex },
      { at: [-at[0], at[1], -at[2]], half: 0.8, to: [-to[0], to[1], -to[2]], apex },
    );
  };
  pad([13.3, 0, 10.5], [19.5, HIGH, 10.5], HIGH + 2.6);
  pad([10, 0, 1.5], [3, LOW, 1.5], LOW + 2.2);

  const spawn = (at: Vec): void => {
    for (const s of [1, -1]) {
      const x = at[0] * s,
        z = at[2] * s;
      spawns.push({ at: [x, at[1], z], yaw: Math.atan2(x, z) });
    }
  };
  spawn([-14, 0, 9]);
  spawn([7, 0, 10]);
  spawn([-13, LOW, -19]);
  spawn([20, HIGH, 5]);
  return { boxes, pads, spawns, half: HALF, top: TOP };
};
