/** Las casas de la zona de juego, con relieve: huecos hundidos en la pared, marcos, cristales, escaparates con género y molduras. Sin pantalla: se prueba en tests/. */
import type * as T from 'three';
import { GROUND, edgesOf, facades, floorsOf, mix, seedOf } from '../../sim/facade.ts';
import type { Edge, Opening } from '../../sim/facade.ts';
import type { Vec } from '../../sim/map.ts';
import { tablesOf } from '../../sim/place.ts';
import type { Place, Solid, Stall } from '../../sim/place.ts';
import { arch, cornice, frameOf, hoop, makeClay, put, rect } from './relief.ts';
import type { Clay, Frame, Look, Skin, Spot } from './relief.ts';

type Cell = readonly [number, number, number, number];
/** Cada casilla del dibujo de puertas y ventanas (`makeLeaves`): x, y, ancho y alto, de 0 a 1, contando desde arriba. */
const cell = (x: number, y: number, w = 1): Cell => [x / 8, y / 4, w / 8, 1 / 4];
export const LEAF = {
  window: [cell(0, 0), cell(1, 0), cell(2, 0), cell(3, 0), cell(4, 0)],
  balcony: [cell(5, 0), cell(2, 0), cell(3, 0), cell(4, 0), cell(6, 0)],
  door: [cell(7, 0), cell(6, 1)],
  shop: [cell(0, 1, 2), cell(2, 1, 2), cell(4, 1, 2)],
  grille: [cell(7, 1)],
};
const DRAPE = cell(0, 2),
  ROOM = cell(1, 2),
  GOODS = cell(2, 2, 2),
  SIGNS = Array.from({ length: 16 }, (_, k): Cell => {
    const [x, y, w, h] = k < 8 ? cell(4 + (k % 2) * 2, 2, 2) : cell((k % 4) * 2, 3, 2);
    return [x, y + (h * (k < 8 ? k >> 1 : (k - 8) >> 2)) / 4, w, h / 4];
  }),
  METAL = cell(4, 1, 2);
/** Colores de Ciutat Vella: ocres, cremas, rosados y algún gris azulado. */
export const WALLS = [
  0xd9b684, 0xe6d3ac, 0xd8a07c, 0xefe6d2, 0xc98f62, 0xe3bf93, 0xb9c0c2, 0xdcae9a, 0xe9dcb8, 0xcfa66a,
];
const TRIM = [0xe8dfcc, 0xcfc3ab, 0xf0eadc, 0xb8a98e],
  WOOD = [0xe2ddd0, 0x5c3d27, 0x2f4a38, 0x6a4a30],
  WARES = [0x9c4a3a, 0xd9c08a, 0x4d6b72, 0xe6ded0, 0x7a8a5a, 0xb7793f, 0x5a4a66, 0xc9a24a];
/** El color de una casa, con su matiz. */
export const toneOf = (s: Solid): { tone: number; shade: number } => {
  const seed = seedOf(s);
  return {
    tone: s.paint ?? s.tone ?? WALLS[Math.floor(mix(seed, 5) * WALLS.length)]!,
    shade: 0.9 + mix(seed, 6) * 0.14,
  };
};
const dim = (tone: number, k: number): number =>
  [16, 8, 0].reduce((n, b) => n | (Math.min(255, Math.round(((tone >> b) & 255) * k)) << b), 0);
const leaf = (c: Cell, tone = 0xffffff): Look => ({ skin: 'leaf', tone, cell: c }),
  part = ([x, y, w, h]: Cell, u: number, v: number, a: number, b: number): Cell => [x + w * u, y + h * v, w * a, h * b];

/** Lo que tiene de suyo cada casa: arcos o dinteles, sillares en las esquinas, bajos de piedra, bajante… */
interface Style {
  seed: number;
  trim: Look;
  body: Look;
  low: boolean;
  high: boolean;
  crown: number;
  quoin: boolean;
  socle: boolean;
  bands: boolean;
  pipe: boolean;
}
const styleOf = (s: Solid): Style => {
  const seed = seedOf(s),
    house = s.kind === 'house',
    { tone, shade } = toneOf(s),
    of = (k: number): number => mix(seed, k),
    quoin = house && of(24) < 0.4;
  return {
    seed,
    trim: house ? { skin: 'trim', tone: TRIM[Math.floor(of(8) * TRIM.length)]! } : { skin: 'ashlar', tone: 0xefe6d4 },
    body: house ? { skin: 'stucco', tone: dim(tone, shade) } : { skin: 'ashlar', tone: 0xe3dccd },
    low: of(21) < 0.5,
    high: of(22) < 0.35,
    crown: of(23) < 0.4 ? 2 : of(23) < 0.8 ? 1 : 0,
    quoin,
    socle: house && of(25) < 0.45,
    bands: of(26) < 0.4,
    pipe: !quoin && of(27) < 0.7,
  };
};

/** El contorno de un hueco: recto, o con arco dentro de su mismo alto. */
const outline = (o: Opening, st: Style, m: number): { path: Spot[]; line: Spot[]; rise: number } => {
  const w = o.w / 2,
    y0 = o.y,
    y1 = o.y + o.h,
    ground = y0 < GROUND - 0.5,
    rise = ground
      ? st.low && o.kind !== 'grille'
        ? o.kind === 'shop'
          ? Math.min(w, 0.62)
          : Math.min(w, 0.75)
        : 0
      : st.high
        ? w * 0.34
        : 0,
    path = rise ? arch(m, w, y0, y1 - rise, rise, 5) : rect(m - w, m + w, y0, y1);
  return { path, line: path.slice(1).concat([path[0]!]), rise };
};
/** Un cristal: refleja el cielo, y cada uno está un poco torcido, como los de verdad. */
const pane = (c: Clay, f: Frame, s0: number, s1: number, y0: number, y1: number, d: number, dice: number): void => {
  const a = (((dice * 7.13) % 1) - 0.5) * 0.07,
    b = (((dice * 3.77) % 1) - 0.5) * 0.06,
    [x, z] = f.out,
    n: Vec = [x + z * a, b, z - x * a],
    k = Math.hypot(...n);
  c.quad(
    { skin: 'glass', tone: 0xffffff },
    [put(f, s0, y0, d), put(f, s1, y0, d), put(f, s1, y1, d), put(f, s0, y1, d)],
    [n[0] / k, n[1] / k, n[2] / k],
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
  );
};
/** Una carpintería de dos hojas con sus travesaños, y un cristal en cada hoja. */
const sash = (
  c: Clay,
  f: Frame,
  m: number,
  w: number,
  y0: number,
  y1: number,
  d: number,
  wood: number,
  rows: number,
  dice: number,
): void => {
  const look: Look = { skin: 'trim', tone: wood },
    bar = (s0: number, s1: number, a: number, b: number, out = 0): void =>
      c.box(look, f, s0, s1, a, b, d - 0.01, d + 0.05 + out);
  bar(m - w, m - w + 0.07, y0, y1);
  bar(m + w - 0.07, m + w, y0, y1);
  bar(m - 0.045, m + 0.045, y0, y1, 0.015);
  bar(m - w, m + w, y0, y0 + 0.1);
  bar(m - w, m + w, y1 - 0.07, y1);
  for (let k = 1; k < rows; k++) {
    const y = y0 + ((y1 - y0) * k) / rows;
    bar(m - w, m + w, y - 0.02, y + 0.02, -0.015);
  }
  pane(c, f, m - w, m, y0, y1, d + 0.02, dice);
  pane(c, f, m, m + w, y0, y1, d + 0.02, dice * 1.7);
};
/** El marco de un hueco, su alféizar y lo que lleve encima. */
const surround = (c: Clay, f: Frame, o: Opening, st: Style, m: number, line: Spot[], rise: number): void => {
  const w = o.w / 2,
    top = o.y + o.h,
    look = st.trim,
    ground = o.y < GROUND - 0.5;
  c.rim(look, f, line, 0.13, 0.06);
  if (o.y > 0.1 && o.kind !== 'balcony') {
    c.box(look, f, m - w - 0.2, m + w + 0.2, o.y - 0.07, o.y, 0, 0.1);
    c.box(look, f, m - w - 0.14, m + w + 0.14, o.y - 0.15, o.y - 0.07, 0, 0.05);
  }
  if (rise) {
    c.box(look, f, m - 0.09, m + 0.09, top - 0.04, top + 0.22, 0, 0.1);
    return;
  }
  if (ground) return;
  if (st.crown === 2 && o.kind === 'balcony') {
    c.box(look, f, m - w - 0.2, m + w + 0.2, top + 0.13, top + 0.2, 0, 0.09);
    const p: Spot[] = [
      [m + w + 0.24, top + 0.2],
      [m, top + 0.46],
      [m - w - 0.24, top + 0.2],
    ];
    c.rim(look, f, p, 0.07, 0.13);
    c.face(st.trim, f, [p[2]!, p[0]!, p[1]!], [], 0.03);
  } else if (st.crown) {
    c.box(look, f, m - w - 0.16, m + w + 0.16, top + 0.13, top + 0.2, 0, 0.08);
    c.box(look, f, m - w - 0.22, m + w + 0.22, top + 0.2, top + 0.26, 0, 0.13);
  }
};
/** Un tarro, una botella o una caja del escaparate. */
const ware = (c: Clay, f: Frame, m: number, y: number, d: number, dice: number, tone: number): void => {
  const look: Look = { skin: 'inside', tone },
    h = 0.14 + dice * 0.2;
  if (dice < 0.4) {
    const w = 0.06 + dice * 0.14;
    c.box(look, f, m - w, m + w, y, y + h, d - 0.08, d + 0.06);
    return;
  }
  const p = put(f, m, 0, d),
    r = 0.05 + dice * 0.05;
  c.loft(
    look,
    c.spun(
      p[0],
      p[2],
      dice < 0.7
        ? [
            [r * 0.7, y],
            [r, y + h * 0.4],
            [r * 0.55, y + h * 0.8],
            [r * 0.75, y + h],
            [0.001, y + h],
          ]
        : [
            [r, y],
            [r, y + h * 0.6],
            [r * 0.35, y + h * 0.75],
            [r * 0.35, y + h * 1.1],
            [0.001, y + h * 1.1],
          ],
      7,
    ),
    true,
  );
};
/** `word`: su rótulo; con menos de cero va por fuera, en la cartela del edificio. `open`: si ya lleva un toldo abierto, no se le pone el recogido. Un local: rótulo, zócalo, puerta de cristal y un interior con estantes, o la persiana echada. */
const shop = (c: Clay, f: Frame, o: Opening, st: Style, m: number, path: Spot[], open: boolean, word: number): void => {
  // Con arco, el rótulo va donde arranca y encima queda un montante de cristal.
  const w = o.w / 2,
    arched = path.length > 4,
    full = o.h,
    top = arched ? full - Math.min(w, 0.62) : full,
    wood = [0x2b2725, 0xd8d2c4, 0x3d4a44][Math.floor(o.dice * 91) % 3]!,
    look: Look = { skin: 'trim', tone: wood },
    sign = top - (word < 0 ? 0.1 : 0.42),
    side: Look = { skin: 'inside', tone: 0x6a5c49 };
  if (closed(o)) {
    c.niche(f, path, 0.16, st.trim, leaf(METAL));
    c.box(look, f, m - w, m + w, 0, 0.09, -0.16, -0.1);
    c.box(look, f, m - w, m + w, top - 0.3, top, -0.16, -0.03);
    for (const k of [-1, 1]) c.box(look, f, m + k * w - 0.05, m + k * w + 0.05, 0, top, -0.16, -0.08);
    return;
  }
  if (arched) {
    c.face(leaf(ROOM), f, rect(m - w, m + w, top, full), [], -0.13);
    pane(c, f, m - w, m + w, top, full, -0.1, o.dice * 2.1);
    for (const k of [-1, 0, 1]) c.box(look, f, m + k * w * 0.5 - 0.02, m + k * w * 0.5 + 0.02, top, full, -0.12, -0.06);
  }
  const deep = 0.75,
    back = -deep,
    split = m + w * ((o.dice * 13) % 1 < 0.5 ? 0.36 : -0.36),
    left = split < m,
    [d0, d1] = left ? [m - w, split] : [split, m + w],
    [g0, g1] = left ? [split, m + w] : [m - w, split];
  c.reveal(st.trim, f, path.slice(1).concat([path[0]!]), 0, -0.14, false, true);
  // El interior: paredes, suelo, techo y fondo con género.
  const y0 = 0.02;
  c.face(leaf(GOODS, 0xa89a88), f, rect(m - w, m + w, y0, sign), [], back);
  c.reveal(side, f, rect(m - w, m + w, y0, sign), -0.14, back);
  for (const y of [0.62, 1.12, 1.6])
    if (y < sign - 0.3) {
      c.box({ skin: 'inside', tone: 0x6d5236 }, f, g0 + 0.06, g1 - 0.06, y - 0.03, y, back, back + 0.42);
      for (let s = g0 + 0.2, k = 0; s < g1 - 0.15; k++) {
        const n = mix(st.seed + k * 31, Math.round(o.dice * 1e4) + Math.round(y * 9));
        ware(c, f, s, y, back + 0.24, n, WARES[Math.floor(n * 997) % WARES.length]!);
        s += 0.2 + n * 0.16;
      }
    }
  // La carpintería: zócalo, montantes, rótulo y tirador.
  c.box(look, f, g0, g1, 0, 0.5, -0.14, -0.05);
  c.box(look, f, g0 + 0.1, g1 - 0.1, 0.12, 0.4, -0.05, -0.03);
  for (const s of [m - w, m + w - 0.07, split - 0.035]) c.box(look, f, s, s + 0.07, 0, sign, -0.14, -0.04);
  c.box(look, f, m - w, m + w, sign - 0.07, sign, -0.14, -0.03);
  c.box(look, f, d0 + 0.07, d1 - 0.07, 0, 0.22, -0.13, -0.07);
  const grip = left ? d1 - 0.14 : d0 + 0.12;
  c.box({ skin: 'trim', tone: 0xb08d4a }, f, grip, grip + 0.025, 0.95, 1.4, -0.07, -0.03);
  pane(c, f, g0, g1, 0.5, sign, -0.09, o.dice);
  pane(c, f, d0, d1, 0.22, sign, -0.1, o.dice * 1.3);
  c.box(look, f, m - w, m + w, sign, top, -0.14, 0.02);
  if (word < 0) return;
  {
    const h = 0.17,
      long = Math.min(w - 0.05, h * 4.2);
    c.face(leaf(SIGNS[word]!), f, rect(m - long, m + long, sign + 0.04, sign + 0.04 + h * 2), [], 0.024);
  }
  // El toldo recogido: un rollo de lona dentro de lo que puede sobresalir.
  const a = put(f, m - w - 0.05, 0, 0),
    b = put(f, m + w + 0.05, 0, 0),
    y = full + 0.16;
  if (!arched && !open && (o.dice * 29) % 1 < 0.6)
    c.belt(
      { skin: 'trim', tone: [0x8c3b2f, 0x3f5f4a, 0xd9cba8][Math.floor(o.dice * 53) % 3]! },
      [
        [a[0], a[2]],
        [b[0], b[2]],
      ],
      [f.out],
      Array.from({ length: 8 }, (_, k): Spot => {
        const t = -Math.PI / 2 + (k * Math.PI) / 7;
        return [Math.max(0, 0.02 + Math.cos(t) * 0.075), y + Math.sin(t) * 0.09];
      }),
      false,
    );
};
/** Lo que cierra un hueco. `room` es lo que queda libre a cada lado, para las contraventanas. */
const fill = (
  c: Clay,
  f: Frame,
  o: Opening,
  st: Style,
  m: number,
  path: Spot[],
  room: number,
  open: boolean,
  word: number,
): void => {
  const w = o.w / 2,
    y0 = o.y,
    y1 = o.y + o.h,
    wood = WOOD[Math.floor(mix(st.seed, 9) * WOOD.length)]!;
  if (o.kind === 'shop') {
    shop(c, f, o, st, m, path, open, word);
    return;
  }
  if (o.kind === 'door') {
    const line = path.slice(1).concat([path[0]!]);
    c.reveal(st.trim, f, line, 0, -0.3, false, true);
    c.face(leaf(LEAF.door[Math.floor(o.dice * 2)]!), f, path, [], -0.3);
    c.box(st.trim, f, m - w, m + w, 0, 0.05, -0.3, 0.02);
    for (const k of [-1, 1])
      for (const [a, h] of [
        [0.12, 0.2],
        [0.36, 0.28],
        [0.68, 0.22],
      ] as const)
        c.box(
          leaf(part(LEAF.door[Math.floor(o.dice * 2)]!, 0.12, 0.1, 0.2, 0.12)),
          f,
          m + k * w * 0.5 - w * 0.32,
          m + k * w * 0.5 + w * 0.32,
          o.h * a,
          o.h * (a + h) - 0.06,
          -0.3,
          -0.265,
        );
    return;
  }
  const deep = o.kind === 'balcony' ? 0.26 : 0.2,
    back = -deep,
    drape = (o.dice * 17) % 1 < 0.6;
  const inner = (): void => {
    c.niche(f, path, deep, st.trim, leaf(drape ? DRAPE : ROOM));
  };
  if (o.kind === 'grille') {
    inner();
    sash(c, f, m, w, y0, y1, -0.15, wood, 2, o.dice);
    const iron: Look = { skin: 'trim', tone: 0x17191a };
    for (let k = 0, n = Math.round(o.w / 0.15); k < n; k++) {
      const s = m - w + (o.w * (k + 0.5)) / n;
      c.box(iron, f, s - 0.011, s + 0.011, y0, y1, -0.04, -0.018);
    }
    for (const t of [0.16, 0.5, 0.84])
      c.box(iron, f, m - w, m + w, y0 + o.h * t - 0.014, y0 + o.h * t + 0.014, -0.045, -0.013);
    return;
  }
  const list = LEAF[o.kind],
    pick = o.dice < 0.8 ? Math.floor(mix(st.seed, 7) * list.length) : Math.floor(o.dice * 997) % list.length,
    shut = pick === (o.kind === 'balcony' ? 1 : 2) || pick === (o.kind === 'balcony' ? 2 : 3),
    blind = !shut && pick >= 3,
    rows = o.kind === 'balcony' ? 4 : 3;
  // Las contraventanas: cerradas, metidas en el hueco; o abiertas contra la pared, si caben.
  if (shut && (room < w + 0.2 || (o.dice * 41) % 1 < 0.4)) {
    c.niche(f, path, 0.1, st.trim, leaf(list[pick]!));
    return;
  }
  inner();
  sash(c, f, m, w, y0, y1, back + 0.03, wood, rows, o.dice);
  if (shut)
    for (const k of [-1, 1]) {
      const s = m + k * (w + 0.15 + w * 0.47),
        h = w * 0.47,
        face = rect(s - h, s + h, y0 + 0.02, y1 - 0.02);
      c.face(leaf(part(list[pick]!, k < 0 ? 0 : 0.5, 0, 0.5, 1)), f, face, [], 0.055);
      c.reveal(
        { skin: 'trim', tone: (pick === 2 && o.kind === 'window') || pick === 1 ? 0x2f4a38 : 0x5a3f29 },
        f,
        face,
        0.055,
        0.015,
        true,
      );
    }
  if (blind) {
    const long = o.h * (0.3 + ((o.dice * 11) % 1) * 0.5);
    c.face(leaf(part(list[pick]!, 0.03, 0, 0.94, 0.6)), f, rect(m - w, m + w, y1 - long, y1), [], -0.09);
    c.box({ skin: 'trim', tone: 0xa9a294 }, f, m - w, m + w, y1 - long - 0.05, y1 - long, -0.11, -0.075);
  }
};

/** Un local con la persiana echada: no lleva rótulo. */
const closed = (o: Opening): boolean => Math.floor(o.dice * 3) === 2;
/** Lo que pone en cada rótulo, en el orden en que los dibuja `makeLeaves`. */
export const WORDS = [
  'Forn de pa',
  'Llibres',
  'Flors',
  'Café',
  'Ceràmica',
  'Antiguitats',
  'Orxateria',
  'Ventalls',
  'Bar',
  'Tapes',
  'Arrosseria',
  'Records',
  'Sabateria',
  'Joieria',
  'Sedes',
  'Perfumeria',
] as const;
/** Los que dan de comer o de beber, y pueden tener terraza. */
export const FOOD = ['Orxateria', 'Café', 'Forn de pa', 'Bar', 'Tapes', 'Arrosseria'].map(w =>
  WORDS.indexOf(w as (typeof WORDS)[number]),
);
/** Si un local tiene una terraza delante. */
const servedBy = (d: Place) => {
  const tables = tablesOf(d);
  return (o: Pick<Opening, 'at' | 'out'>): boolean =>
    tables.some(t => {
      const x = t[0] - o.at[0],
        z = t[1] - o.at[1];
      return x * o.out[0] + z * o.out[1] > 0 && Math.hypot(x, z) < 6.5;
    });
};
const known = new WeakMap<Place, Map<Opening, Stall>>();
/** Los locales de los edificios del modelo, como un hueco más. El que tiene terraza delante no puede estar cerrado. */
export const stalls = (d: Place): Map<Opening, Stall> => {
  const had = known.get(d);
  if (had) return had;
  const served = servedBy(d),
    out = new Map(
      (d.stalls ?? []).map((s): [Opening, Stall] => {
        const dice = mix(seedOf({ rings: [[s.at]] }), 11),
          o: Opening = { kind: 'shop', s: 0, y: 0, w: s.w, h: s.h, at: s.at, out: s.out, owner: -1, dice, near: true };
        if (closed(o) && (served(o) || mix(seedOf({ rings: [[s.at]] }), 12) < 0.5)) o.dice -= 1 / 3;
        return [o, s];
      }),
    );
  known.set(d, out);
  return out;
};
/** Qué vende cada local. Los que tienen una terraza delante dan de comer o de beber; una orxateria sin terraza no tendría sentido. Dos iguales no van seguidos si se puede evitar. */
export const signs = (d: Place): Map<Opening, number> => {
  const out = new Map<Opening, number>(),
    served = servedBy(d),
    shops = [...facades(d).filter(o => o.kind === 'shop' && o.near), ...stalls(d).keys()].filter(o => !closed(o));
  for (const [list, food] of [
    [shops.filter(served), true],
    [shops.filter(o => !served(o)), false],
  ] as const)
    for (const o of list) {
      const pool = food ? FOOD : [1, 2, 4, 5, 7, 0, 3, 11, 12, 13, 14, 15],
        own = Math.floor(o.dice * 701) % WORDS.length,
        order = pool.includes(own) ? [own, ...pool] : pool,
        used = [...out].filter(([q]) => Math.hypot(q.at[0] - o.at[0], q.at[1] - o.at[1]) < 14).map(([, k]) => k);
      out.set(o, order.find(k => !used.includes(k)) ?? order[0]!);
    }
  return out;
};

/** Las tiendas de los locales del modelo, dentro del hueco que les deja `scripts/blender/plaza.py`, y su rótulo por fuera. */
export const booths = (d: Place, size = 50): Front[] => {
  const words = signs(d),
    clays = new Map<string, Clay>();
  for (const [o, { sign }] of stalls(d)) {
    const key = o.at.map(v => Math.floor(v / size)).join(),
      c = clays.get(key) ?? makeClay(),
      f: Frame = { at: o.at, out: o.out },
      w = o.w / 2,
      st = { seed: seedOf({ rings: [[o.at]] }), trim: { skin: 'trim', tone: 0x4a4038 } } as Style,
      word = words.get(o);
    clays.set(key, c);
    shop(c, f, o, st, 0, rect(-w, w, 0, o.h), true, -1);
    if (word === undefined) continue;
    // Del dibujo del rótulo se toma solo la franja de las letras, para que quepan grandes en un faldón estrecho.
    const thin = sign.h < 0.4,
      cut = thin ? 0.6 : 1,
      h = sign.h * (thin ? 0.94 : 0.8),
      long = Math.min(w - 0.1, (h * 4) / cut / 2),
      y = sign.y + (sign.h - h) / 2;
    c.face(leaf(part(SIGNS[word]!, 0, (1 - cut) / 2, 1, cut)), f, rect(-long, long, y, y + h), [], sign.d);
  }
  return [...clays].map(([key, c]) => ({ name: `locales ${key}`, faces: c.build() }));
};

/** Los lados que forman una misma pared recta, de punta a punta. */
const straight = (edges: Edge[]): Edge[] => {
  const out: Edge[][] = [];
  for (const e of edges) {
    const w = out.at(-1),
      a = w?.[0]!.a;
    if (w && a && w.at(-1)!.b === e.a) {
      const n = Math.hypot(e.b[0] - a[0], e.b[1] - a[1]),
        off = (p: Spot): number => Math.abs((e.b[0] - a[0]) * (p[1] - a[1]) - (e.b[1] - a[1]) * (p[0] - a[0])) / n;
      if (n > 0.1 && w[0]!.out[0] * e.out[0] + w[0]!.out[1] * e.out[1] > 0.99 && w.every(x => off(x.b) < 0.02)) {
        w.push(e);
        continue;
      }
    }
    out.push([e]);
  }
  return out.map(w => {
    const a = w[0]!.a,
      b = w.at(-1)!.b,
      long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { a, b, long, out: [(b[1] - a[1]) / long, -(b[0] - a[0]) / long] };
  });
};

/** Una casa en juego: sus caras por materiales. */
export interface Front {
  name: string;
  faces: Map<Skin, T.BufferGeometry>;
}
/** Las casas que se levantan aquí. Las de lejos siguen siendo paredes lisas con su dibujo. */
export const fronted = (s: Solid): boolean =>
  s.play &&
  !s.mark &&
  !s.plain &&
  (s.kind === 'house' || s.kind === 'stone') &&
  s.high >= 2.6 &&
  (s.low === 0 || s.home !== undefined);

/** Levanta las fachadas, juntas por barrios de `size` metros para no dibujar los que quedan a la espalda. */
export const front = (d: Place, size = 50): Front[] => {
  const words = signs(d),
    clays = new Map<string, Clay>(),
    all = facades(d).filter(o => o.near),
    based = new Set(
      d.solids.filter(s => s.home !== undefined && s.low === 0 && s.high > 2.6 && s.high <= GROUND).map(s => s.home),
    ),
    drawn = new Set<Opening>(),
    homes = d.solids.filter(s => fronted(s) && s.home !== undefined);
  /** Si otra parte más alta de la misma casa ya pone su pared en este mismo plano. */
  const covered = (s: Solid, e: Edge): boolean =>
    s.home !== undefined &&
    homes.some(
      o =>
        o !== s &&
        o.home === s.home &&
        o.high > s.high &&
        o.low <= s.low &&
        straight(edgesOf(o).filter(x => x.long > 0.01)).some(
          x =>
            x.out[0] * e.out[0] + x.out[1] * e.out[1] > 0.999 &&
            [e.a, e.b].every(p => {
              const u = p[0] - x.a[0],
                v = p[1] - x.a[1],
                along = (u * (x.b[0] - x.a[0]) + v * (x.b[1] - x.a[1])) / x.long;
              return Math.abs(u * x.out[0] + v * x.out[1]) < 0.04 && along > -0.04 && along < x.long + 0.04;
            }),
        ),
    );
  d.solids.forEach((s, owner) => {
    if (!fronted(s)) return;
    const r = s.rings[0]!,
      key = `${Math.floor(Math.max(-75, Math.min(75, r[0]![0])) / size)},${Math.floor(Math.max(-75, Math.min(75, r[0]![1])) / size)}`,
      c = clays.get(key) ?? makeClay();
    clays.set(key, c);
    const st = styleOf(s),
      split = st.socle && s.high > GROUND + 2 && s.low === 0 ? GROUND - 0.16 : 0;
    const sides = straight(edgesOf(s).filter(e => e.long > 0.01)),
      bare = sides.filter(e => !covered(s, e)),
      ring = (look: Look, profile: Spot[]): void => {
        if (bare.length === sides.length) hoop(c, look, s, profile);
        else for (const e of bare) c.belt(look, [e.a, e.b], [e.out], profile, false);
      };
    for (const e of sides) {
      const f = frameOf(e),
        half = e.long / 2,
        along = (o: Opening): number => (o.at[0] - f.at[0]) * f.out[1] - (o.at[1] - f.at[1]) * f.out[0],
        off = (o: Opening): number => (o.at[0] - f.at[0]) * f.out[0] + (o.at[1] - f.at[1]) * f.out[1];
      // Los huecos de esta pared, y los de otra parte de la casa que tenga la suya en el mismo plano.
      const here = all.filter(
          o =>
            o.out[0] * f.out[0] + o.out[1] * f.out[1] > 0.99 &&
            Math.abs(off(o)) < 0.06 &&
            Math.abs(along(o)) + o.w / 2 + 0.02 < half &&
            o.y >= s.low - 0.01 &&
            o.y + o.h < s.high - 0.02,
        ),
        holes: { path: Spot[]; low: boolean }[] = [];
      for (const o of here) {
        const m = along(o),
          own = o.owner === owner,
          look = own ? st : styleOf(d.solids[o.owner]!),
          { path, line, rise } = outline(o, look, m);
        holes.push({ path, low: o.y < GROUND - 0.5 });
        if (!own || drawn.has(o)) continue;
        drawn.add(o);
        const row = here.filter(q => q !== o && q.y < o.y + o.h && o.y < q.y + q.h),
          room = Math.min(
            half - Math.abs(m) - o.w / 2,
            ...row.map(q => (Math.abs(along(q) - m) - o.w / 2 - q.w / 2) / 2),
          );
        fill(
          c,
          f,
          o,
          look,
          m,
          path,
          room,
          d.props.some(p => p.kind === 'awning' && Math.hypot(p.at[0] - o.at[0], p.at[1] - o.at[1]) < 0.1),
          words.get(o) ?? 0,
        );
        surround(c, f, o, look, m, line, rise);
      }
      // La pared baja un poco del suelo para que ninguna puerta toque su borde.
      const foot = s.low === 0 ? -0.05 : s.low;
      if (!bare.includes(e)) continue;
      if (split) {
        c.face(
          { skin: 'ashlar', tone: 0xd8cfbd },
          f,
          rect(-half, half, foot, split),
          holes.filter(h => h.low).map(h => h.path),
        );
        c.face(
          st.body,
          f,
          rect(-half, half, split, s.high),
          holes.filter(h => !h.low).map(h => h.path),
        );
      } else {
        // Un hueco de otra parte más alta puede cruzar el borde de esta pared: ahí se corta.
        const over = all
            .filter(
              o =>
                o.owner !== owner &&
                s.home !== undefined &&
                d.solids[o.owner]!.home === s.home &&
                o.out[0] * f.out[0] + o.out[1] * f.out[1] > 0.99 &&
                Math.abs(off(o)) < 0.06 &&
                Math.abs(along(o)) < half + o.w / 2 &&
                o.y < s.high - 0.02 &&
                o.y + o.h >= s.high - 0.02,
            )
            .sort((a, b) => along(a) - along(b)),
          top = Math.min(s.high, ...over.map(o => o.y - 0.02));
        c.face(
          st.body,
          f,
          rect(-half, half, foot, top),
          holes.map(h => h.path),
        );
        let at = -half;
        for (const o of over) {
          const m = along(o),
            w = o.w / 2 + 0.02;
          if (m - w > at) c.face(st.body, f, rect(at, m - w, top, s.high));
          at = Math.min(half, m + w);
        }
        if (over.length && at < half - 0.01) c.face(st.body, f, rect(at, half, top, s.high));
      }
      if (s.low > 0) continue;
      const gates = here
        .filter(o => o.y < 0.1)
        .map(o => [along(o) - o.w / 2 - 0.12, along(o) + o.w / 2 + 0.12] as const)
        .sort((a, b) => a[0] - b[0]);
      let from = -half;
      for (const [a, b] of [...gates, [half, half] as const]) {
        if (a - from > 0.05) {
          const [p, q] = [put(f, from, 0, 0), put(f, a, 0, 0)];
          c.belt(
            { skin: 'ashlar', tone: 0xc9c4b8 },
            [
              [p[0], p[2]],
              [q[0], q[2]],
            ],
            [f.out],
            [
              [0.05, 0],
              [0.05, 0.74],
              [0.02, 0.82],
              [0, 0.83],
            ],
            false,
          );
        }
        from = Math.max(from, b);
      }
      if (st.quoin && e.long > 3 && s.high > GROUND)
        for (let y = split || 0.85, k = 0; y < s.high - 0.75; y += 0.42, k++)
          for (const side of [-1, 1]) {
            const w = k % 2 ? 0.3 : 0.46;
            if (split && y < split + 0.1) continue;
            c.box(
              st.trim,
              f,
              side < 0 ? -half : half - w,
              side < 0 ? -half + w : half,
              y + 0.015,
              Math.min(y + 0.405, s.high - 0.5),
              0,
              0.035,
            );
          }
      if (st.pipe && e.long > 5 && s.high > GROUND + 2) {
        const p = put(f, half - 0.2, 0, 0.045),
          look: Look = { skin: 'trim', tone: 0x8d8a80 };
        c.loft(
          look,
          c.spun(
            p[0],
            p[2],
            [
              [0.045, 0.05],
              [0.045, s.high - 0.4],
            ],
            7,
          ),
          true,
        );
        for (let y = 1; y < s.high - 0.6; y += 2.4) c.box(look, f, half - 0.27, half - 0.13, y, y + 0.05, 0, 0.1);
      }
    }
    const small = s.low > 0 || s.high < 3.3;
    if (small) ring(st.trim, cornice(s.high - 0.24, 0.1, 0.24));
    else {
      ring(st.trim, cornice(s.high - 0.5, 0.3, 0.42));
      ring({ skin: 'tile', tone: 0xffffff }, [
        [0, s.high - 0.1],
        [0.4, s.high - 0.1],
        [0.44, s.high - 0.03],
        [0.02, s.high + 0.1],
      ]);
    }
    if (s.low === 0 && s.high > GROUND + 2 && !(s.home !== undefined && based.has(s.home)))
      ring(st.trim, cornice(GROUND - 0.18, 0.09, 0.18));
    if (st.bands && s.low === 0) {
      const { count, step } = floorsOf(s.high);
      for (let k = 1; k < count; k++)
        ring(st.trim, [
          [0, GROUND + k * step - 0.1],
          [0.035, GROUND + k * step - 0.08],
          [0.035, GROUND + k * step + 0.02],
          [0, GROUND + k * step + 0.04],
        ]);
    }
  });
  return [...clays].map(([key, c]) => ({ name: `casas ${key}`, faces: c.build() }));
};
