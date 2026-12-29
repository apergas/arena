/** Monta un mapa sacado de un sitio real a partir de los datos que prepara `scripts/place.ts`. */
import { around, covers, cutBlocks } from './blocks.ts';
import { BALCONY, facades, ledge } from './facade.ts';
import type { ItemKind } from './items.ts';
import type { Arena, Block, Kind, Spawn, Vec } from './map.ts';

type Ring = [number, number][];
/** Un cuerpo con su planta: contorno y patios. `play` dice si está en la zona de juego o solo se ve. */
export interface Solid {
  rings: Ring[];
  low: number;
  high: number;
  kind: Kind;
  walk: boolean;
  play: boolean;
  /** Un monumento: sin ventanas ni balcones de casa. */ plain?: true;
  /** El color de una casa que se ha visto en foto. Esas llevan balcón en todas las plantas. */ tone?: number;
  /** El color del edificio nuevo que tiene pegado. A diferencia de `tone`, no cambia sus balcones. */ paint?: number;
  /** En un edificio hecho de varias partes, el número que comparten todas: así salen del mismo color. */ home?: number;
  /** Qué parte de un monumento es: la dibuja `view/valencia/landmarks.ts`. */ mark?: Mark;
}
export type Mark =
  | 'girola'
  | 'portal'
  | 'cimborrio'
  | 'turret'
  | 'micalet'
  | 'basilica'
  | 'drum'
  | 'dome'
  | 'lantern'
  | 'tower'
  | 'palace'
  | 'basin'
  | 'plinth';
/** Un banco, una mesa con sus dos sillas y su sombrilla (las terrazas de la plaza van aparte, en `yard`), uno de los cuatro contenedores, un toldo o una de las ocho acequias de la fuente. `yaw` gira su lado largo; el frente mira hacia +z. `style`: mármol y trenzado, o teca. `wide`: lo que ocupa un toldo. */
export interface Prop {
  kind: 'bench' | 'table' | 'organic' | 'plastic' | 'paper' | 'glass' | 'awning' | 'girl';
  at: [number, number];
  yaw: number;
  style?: 0 | 1;
  wide?: number;
}
/** Una planta o un mueble de la plaza, con el nombre que lleva en el diseño del usuario. `size` lo estira a lo largo, a lo alto y a lo ancho. */
export interface Piece {
  model: string;
  at: Vec;
  yaw: number;
  size: Vec;
}
/** Lo que choca de lo que va suelto en jardines y calles: bordillos, bancos, verjas bajas, bolardos, señales… Con sus alturas de verdad. */
export interface Guard {
  rings: Ring[];
  low: number;
  high: number;
  kind: Kind;
  walk: boolean;
}
/** Lo que choca de un modelo: su contorno entre dos alturas. */
export interface Shell {
  zone: Zone;
  rings: Ring[];
  low: number;
  high: number;
  kind: Kind;
  walk: boolean;
}
export type Zone =
  | 'cathedral'
  | 'cimborrio'
  | 'micalet'
  | 'basilica'
  | 'vestuari'
  | 'west'
  | 'north'
  | 'almoina'
  | 'garden'
  | 'choir'
  | 'street'
  | 'chapels'
  | 'houses'
  | 'reina';
/** Un local de los edificios del modelo: el pie de su hueco y hacia dónde mira. `sign`: dónde va el rótulo, y cuánto sobresale: en la cartela o en el faldón del toldo. No choca con nada: lo dibuja `view/valencia/front.ts`. */
export interface Stall {
  at: [number, number];
  out: [number, number];
  w: number;
  h: number;
  sign: { d: number; y: number; h: number };
}
export interface Pole {
  at: [number, number];
  kind: 'tree';
}
export interface Place {
  name: string;
  centre: { lat: number; lon: number };
  half: number;
  date: string;
  credit: string;
  /** Edificios cuya altura no consta. */ guessed: number;
  solids: Solid[];
  poles: Pole[];
  props: Prop[];
  /** Las plantas y los muebles de la plaza, uno a uno. */ yard?: Piece[];
  guards?: Guard[];
  areas: { rings: Ring[]; kind: 'square' | 'garden' | 'road' | 'water' }[];
  spawns: Spawn[];
  items: { kind: ItemKind; at: Vec }[];
  /** Lo que choca de los edificios de la plaza que ha hecho el usuario. */
  shells?: Shell[];
  stalls?: Stall[];
  /** El centro hundido: los bordes de cada peldaño, de fuera a dentro, y lo que baja en total. */
  pit?: { rings: Ring[]; deep: number };
  /** Trozos de juego más allá del cuadrado, pegados a uno de sus lados: l'Almoina, hasta el museo, y la calle del Micalet, hasta la plaza de la Reina. */
  annex?: Patch[];
}
export interface Patch {
  x: [number, number];
  z: [number, number];
}
/** El cuadrado de juego y sus añadidos. */
export const patches = (d: Pick<Place, 'half' | 'annex'>): Patch[] => [
  { x: [-d.half, d.half], z: [-d.half, d.half] },
  ...(d.annex ?? []),
];
/** Si un punto está en la zona de juego, a más de `m` del borde. */
export const within = (d: Pick<Place, 'half' | 'annex'>, x: number, z: number, m = 0): boolean =>
  patches(d).some(p => x > p.x[0] + m && x < p.x[1] - m && z > p.z[0] + m && z < p.z[1] - m);
/** Si un contorno toca la zona de juego, ensanchada en `m`. */
export const meets = (d: Pick<Place, 'half' | 'annex'>, r: Ring, m = 0): boolean => {
  const x = r.map(p => p[0]),
    z = r.map(p => p[1]),
    a = Math.min(...x),
    b = Math.max(...x),
    c = Math.min(...z),
    e = Math.max(...z);
  return patches(d).some(p => b > p.x[0] - m && a < p.x[1] + m && e > p.z[0] - m && c < p.z[1] + m);
};

/** Grueso y alto de lo que choca de un árbol. */
export const POLE = { tree: { half: 0.15, high: 2.4 } };
/** Medio largo, medio ancho y alto de lo que choca de cada cosa. Un toldo no toca el suelo. */
export const PROP = {
  bench: { half: [0.95, 0.26], high: 0.47, kind: 'crate' },
  table: { half: [0.94, 0.36], high: 0.76, kind: 'crate' },
  organic: { half: [0.88, 0.64], high: 1.55, kind: 'low' },
  plastic: { half: [1, 0.62], high: 1.52, kind: 'low' },
  paper: { half: [1, 0.62], high: 1.52, kind: 'low' },
  glass: { half: [0.8, 0.8], high: 1.76, kind: 'low' },
  awning: { half: [2.02, 0], high: 0, kind: 'hedge' },
  girl: { half: [0.22, 0.22], high: 2.32, kind: 'fence' },
} as const;
/** Lo que choca de cada planta y de cada mueble, por trozos, desde el suelo que pisa, y si se puede subir. Los rosales no paran a nadie, y los pilares van a ras de la verja para que nadie se enganche; por lo mismo, las sillas son redondas. Las copas de las jardineras tapan la vista y los tiros. */
const PIECE: Record<
  string,
  { half: readonly [number, number]; low: number; high: number; kind: Kind; walk?: true; round?: true }[]
> = {
  Verja: [
    { half: [1.31, 0.13], low: 0, high: 0.32, kind: 'stone' },
    { half: [1.31, 0.13], low: 0.32, high: 1.56, kind: 'bars' },
  ],
  Pilar: [{ half: [0.13, 0.13], low: 0, high: 2.2, kind: 'stone' }],
  Seto: [{ half: [1.05, 0.31], low: 0, high: 0.84, kind: 'hedge', walk: true }],
  Farola_CincoBrazos: [
    { half: [0.2, 0.2], low: 0, high: 5.3, kind: 'fence', round: true },
    { half: [1.1, 1.1], low: 5.3, high: 6.4, kind: 'fence', round: true },
  ],
  Terraza_Mesa: [{ half: [0.4, 0.4], low: 0, high: 0.77, kind: 'crate', walk: true, round: true }],
  Terraza_Sombrilla: [
    { half: [0.07, 0.07], low: 0, high: 2.15, kind: 'fence', round: true },
    { half: [1.4, 1.4], low: 2.15, high: 2.7, kind: 'hedge' },
  ],
  ...Object.fromEntries(
    ['Terraza_Silla_Lima', 'Terraza_Silla_Verde'].map(k => [
      k,
      [{ half: [0.27, 0.27], low: 0, high: 0.8, kind: 'fence', round: true }],
    ]),
  ),
  ...Object.fromEntries(
    ['Limonero', 'Naranjo_CopaAncha', 'Naranjo_Alto'].map(k => [
      k,
      [{ half: [POLE.tree.half, POLE.tree.half], low: 0, high: POLE.tree.high, kind: 'trunk', round: true }],
    ]),
  ),
  ...Object.fromEntries(
    ['Palmera_1', 'Palmera_2', 'Palmera_3'].map(k => [
      k,
      [
        { half: [0.54, 0.54], low: 0, high: 0.85, kind: 'stone' },
        { half: [0.18, 0.18], low: 0.85, high: 2.4, kind: 'trunk', round: true },
      ],
    ]),
  ),
  Jardinera_Madera_0: [
    { half: [0.41, 0.41], low: 0, high: 0.8, kind: 'crate' },
    { half: [0.06, 0.06], low: 0.8, high: 1.4, kind: 'trunk', round: true },
    { half: [0.62, 0.62], low: 1.4, high: 2.6, kind: 'hedge', round: true },
  ],
  Jardinera_Madera_1: [
    { half: [0.41, 0.41], low: 0, high: 0.8, kind: 'crate' },
    { half: [0.44, 0.44], low: 0.8, high: 3.2, kind: 'hedge', round: true },
  ],
};
/** Dónde hay mesas: las sueltas y las de las terrazas de la plaza. Los locales que las tienen delante son de comer o de beber. */
export const tablesOf = (d: Pick<Place, 'props' | 'yard'>): [number, number][] => [
  ...d.props.filter(p => p.kind === 'table').map(p => p.at),
  ...(d.yard ?? []).filter(p => p.model === 'Terraza_Mesa').map((p): [number, number] => [p.at[0], p.at[2]]),
];
/** La fuente del Turia, con las medidas del diseño del usuario: medio ancho y altura del borde del vaso, de su agua, del anillo de piedra, del agua de dentro y del pedestal, y dónde están las ocho acequias, desde el centro. */
export const FOUNTAIN = {
  basin: { half: [8.19, 4.8], high: 0.45 },
  water: { half: [7.6, 4.45], high: 0.3 },
  ring: { half: [4.64, 3.75], high: 0.71 },
  pool: { half: [4.2, 3.38], high: 0.55 },
  plinth: { half: [2.68, 2.02], high: 1.77 },
  girls: [
    [0, 3.17],
    [2.81, 2.24],
    [3.98, 0],
    [2.81, -2.24],
    [0, -3.17],
    [-2.81, -2.24],
    [-3.98, 0],
    [-2.81, 2.24],
  ],
} as const;
/** El Turia, tumbado en lo alto: trozos de su cuerpo a lo largo, desde el centro del pedestal, con lo que ocupan a lo ancho. */
export const RIVER = [
  { from: -1.75, to: -0.75, side: [-0.5, 0.52], high: 0.6 },
  { from: -0.75, to: 0, side: [-0.88, 0.57], high: 1.35 },
  { from: 0, to: 0.95, side: [-0.75, 0.7], high: 1.08 },
  { from: 0.95, to: 1.82, side: [-0.72, 0.82], high: 1.2 },
  { from: 1.2, to: 1.82, side: [-0.25, 0.6], high: 1.92 },
] as const;
/** La tela de la sombrilla: su radio, entre qué alturas está y cuánto se aparta del centro de la mesa. */
export const SHADE = { half: 1.4, low: 2.15, high: 2.7, off: 0.66 };
/** Un toldo abierto: a qué altura se engancha, y su caída por trozos (desde dónde, hasta dónde, y entre qué alturas). */
export const AWNING = {
  y: 3.3,
  deep: 2.33,
  steps: [
    [0, 0.8, 2.95, 3.35],
    [0.8, 1.6, 2.68, 3.05],
    [1.6, 2.33, 2.3, 2.75],
  ],
} as const;
/** Un saliente menor que esto entre dos fachadas vecinas no para a nadie. */
const JOG = 0.2;

/** Cierra las juntas entre edificios pegados: donde sigue habiendo pared al otro lado, ni empuja ese lado ni para esa esquina. */
export const seam = (blocks: Block[]): Block[] => {
  const full = (b: Block, x: number, z: number): boolean =>
    around(blocks, x, z).some(
      o => o !== b && o.low <= b.low + 0.3 && o.high >= Math.min(b.high, 2.5) - 0.05 && covers(o, x, z, 0),
    );
  return blocks.map(b => {
    const open = b.open.map((on, i) => {
      if (!on) return false;
      const p = b.base[i]!,
        q = b.base[(i + 1) % b.base.length]!,
        s = b.sides[i]!,
        long = Math.hypot(q[0] - p[0], q[1] - p[1]),
        n = Math.max(2, Math.ceil(long / 0.1));
      let free = 0;
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n;
        if (!full(b, p[0] + (q[0] - p[0]) * f + s.x * 0.04, p[1] + (q[1] - p[1]) * f + s.z * 0.04)) free += long / n;
      }
      return free > Math.min(JOG, long * 0.5);
    });
    const tips = b.tips.filter(t => {
      const v = b.base.find(p => p[t.axis === 0 ? 0 : 1] === t.at);
      if (!v) return false;
      for (const r of [0.06, JOG])
        for (let k = 0; k < 24; k++) {
          const a = (k * Math.PI) / 12,
            dx = Math.cos(a) * r,
            dz = Math.sin(a) * r;
          if ((t.axis === 0 ? dx : dz) * t.sign > 0.01 && full(b, v[0] + dx, v[1] + dz)) return false;
        }
      return true;
    });
    return { ...b, open, tips, sides: b.sides.map((s, i) => ({ ...s, open: open[i]! })) };
  });
};

/** Un rectángulo girado. */
export const plot = ([x, z]: [number, number], yaw: number, a: number, b: number): Ring => {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [
    [-a, -b],
    [a, -b],
    [a, b],
    [-a, b],
  ].map(([u, v]): [number, number] => [x + u! * c - v! * s, z + u! * s + v! * c]);
};
const ROUND = (x: number, z: number, r: number): Ring =>
  Array.from({ length: 8 }, (_, k) => [
    x + r * Math.cos(((k + 0.5) * Math.PI) / 4),
    z + r * Math.sin(((k + 0.5) * Math.PI) / 4),
  ]);

const inside = (r: Ring, x: number, z: number): boolean => {
  let on = false;
  r.forEach(([a, b], i) => {
    const [c, e] = r[(i + 1) % r.length]!;
    if (b > z !== e > z && x < ((c - a) * (z - b)) / (e - b) + a) on = !on;
  });
  return on;
};
/** A qué altura está el suelo: 0 en la calle, menos en el centro de la plaza y más en la terraza de l'Almoina. */
export const levelAt = (d: Pick<Place, 'pit' | 'shells'>, x: number, z: number): number => {
  if (d.pit) {
    const { rings, deep } = d.pit,
      n = rings.filter(r => inside(r, x, z)).length;
    if (n) return (-deep * n) / rings.length;
  }
  let top = 0;
  for (const s of d.shells ?? [])
    if (s.walk && s.high > top && inside(s.rings[0]!, x, z) && !s.rings.slice(1).some(h => inside(h, x, z)))
      top = s.high;
  return top;
};
/** El suelo de la calle. Con el centro hundido, una losa con su hueco, los peldaños y, en el fondo, otra. */
const ground = (d: Place): Pick<Arena, 'boxes'> & { blocks: Block[] } => {
  const H = d.half + 1;
  if (!d.pit) return { boxes: [{ kind: 'floor', min: [-H, -1, -H], max: [H, 0, H] }], blocks: [] };
  const { rings, deep } = d.pit,
    x = rings[0]!.map(p => p[0]),
    z = rings[0]!.map(p => p[1]),
    square = (a: number, b: number, c: number, e: number): Ring => [
      [a, c],
      [b, c],
      [b, e],
      [a, e],
    ],
    blocks = cutBlocks([square(-H, H, -H, H), rings[0]!], -1, 0, 'floor', true);
  for (const a of d.annex ?? [])
    blocks.push(
      ...cutBlocks(
        [
          a.x[0] >= d.half
            ? square(H, a.x[1] + 1, a.z[0] - 1, a.z[1] + 1)
            : square(a.x[0] - 1, a.x[1] + 1, H, a.z[1] + 1),
        ],
        -1,
        0,
        'floor',
        true,
      ),
    );
  rings
    .slice(1)
    .forEach((r, i) => blocks.push(...cutBlocks([rings[i]!, r], -1, (-deep * (i + 1)) / rings.length, 'floor', true)));
  return {
    boxes: [{ kind: 'floor', min: [Math.min(...x), -1, Math.min(...z)], max: [Math.max(...x), -deep, Math.max(...z)] }],
    blocks,
  };
};

export const makePlace = (d: Place): Arena => {
  const far = Math.max(d.half, ...(d.annex ?? []).flatMap(a => [...a.x, ...a.z])),
    base = ground(d),
    blocks = d.solids.filter(s => s.play).flatMap(s => cutBlocks(s.rings, s.low, s.high, s.kind, s.walk));
  for (const s of d.shells ?? [])
    if (meets(d, s.rings[0]!, 1)) blocks.push(...cutBlocks(s.rings, s.low, s.high, s.kind, s.walk));
  /** Lo mismo que `cutBlocks`, sobre el suelo que haya en `at`. */
  const stand = (
    [x, z]: readonly [number, number],
    rings: Ring[],
    low: number,
    high: number,
    kind: Kind,
    walk: boolean,
  ): void => {
    const y = levelAt(d, x, z);
    blocks.push(...cutBlocks(rings, low + y, high + y, kind, walk));
  };
  for (const {
    at: [x, z],
  } of d.poles)
    if (within(d, x, z, -1)) {
      const { half: r, high } = POLE.tree;
      stand([x, z], [ROUND(x, z, r)], 0, high, 'trunk', false);
    }
  const off = ([x, z]: readonly [number, number], yaw: number, u: number, v: number): [number, number] => [
      x + u * Math.cos(yaw) - v * Math.sin(yaw),
      z + u * Math.sin(yaw) + v * Math.cos(yaw),
    ],
    bench = (at: [number, number], yaw: number): void => {
      stand(at, [plot(at, yaw, ...PROP.bench.half)], 0, PROP.bench.high, 'crate', true);
      stand(at, [plot(off(at, yaw, 0, -0.27), yaw, 0.95, 0.05)], 0, 0.88, 'crate', false);
    };
  for (const { kind, at, yaw, wide = 0 } of d.props) {
    if (kind === 'bench') {
      bench(at, yaw);
      continue;
    }
    if (kind === 'awning') {
      for (const [a, b, low, high] of AWNING.steps)
        stand(at, [plot(off(at, yaw, 0, (a + b) / 2), yaw, wide / 2, (b - a) / 2)], low, high, 'hedge', false);
      continue;
    }
    const {
      half: [a, b],
      high,
      kind: made,
    } = PROP[kind];
    stand(at, [kind === 'glass' ? ROUND(...at, a) : plot(at, yaw, a, b)], 0, high, made, kind !== 'girl');
    if (kind === 'table') {
      const [x, z] = off(at, yaw, 0, SHADE.off);
      stand(at, [ROUND(x, z, SHADE.half)], SHADE.low, SHADE.high, 'hedge', false);
      stand(at, [ROUND(x, z, 0.07)], 0, SHADE.low, 'fence', false);
    }
  }
  for (const { rings, low, high, kind, walk } of d.guards ?? [])
    if (meets(d, rings[0]!, 1)) blocks.push(...cutBlocks(rings, low, high, kind, walk));
  for (const {
    model,
    at: [x, , z],
    yaw,
    size: [long, tall, wide],
  } of d.yard ?? []) {
    if (model === 'Banco') bench([x, z], yaw);
    for (const {
      half: [a, b],
      low,
      high,
      kind,
      walk,
      round,
    } of PIECE[model] ?? [])
      stand(
        [x, z],
        [round ? ROUND(x, z, a) : plot([x, z], yaw, a * long, b * wide)],
        low * (round ? 1 : tall),
        high * (round ? 1 : tall),
        kind,
        !!walk,
      );
  }
  for (const s of d.solids)
    if (s.mark === 'plinth') {
      const x = s.rings[0]!.map(p => p[0]),
        z = s.rings[0]!.map(p => p[1]),
        cx = (Math.min(...x) + Math.max(...x)) / 2,
        cz = (Math.min(...z) + Math.max(...z)) / 2;
      for (const { from, to, side, high } of RIVER)
        blocks.push(
          ...cutBlocks(
            [
              [
                [cx + from, cz + side[0]],
                [cx + to, cz + side[0]],
                [cx + to, cz + side[1]],
                [cx + from, cz + side[1]],
              ],
            ],
            s.high,
            s.high + high,
            'fence',
            false,
          ),
        );
    }
  // Los balcones van aparte: están por encima de las cabezas y no entran en las juntas.
  const hung = facades(d)
    .filter(o => o.near && o.kind === 'balcony' && within(d, ...o.at, -1))
    .flatMap(o => cutBlocks([ledge(o)], o.y - BALCONY.slab, o.y + BALCONY.rail, 'fence', false));
  return {
    boxes: base.boxes,
    blocks: [...base.blocks, ...seam(blocks), ...hung],
    pads: [],
    spawns: d.spawns,
    items: d.items,
    half: far,
    top: 90,
    sky: true,
  };
};
