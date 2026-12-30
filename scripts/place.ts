/** Prepara el mapa de Valencia con los datos de OpenStreetMap: node scripts/place.ts [--bajar]. Mismos datos y misma semilla, mismo fichero. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { around, covers, tidy } from '../sim/blocks.ts';
import { wall } from '../sim/game.ts';
import type { ItemKind } from '../sim/items.ts';
import type { Vec } from '../sim/map.ts';
import { makeNav, nearest, survey } from '../sim/nav.ts';
import { AWNING, FOUNTAIN, PROP, levelAt, makePlace, meets, plot, tablesOf, within } from '../sim/place.ts';
import type { Guard, Mark, Patch, Piece, Place, Prop, Solid, Stall } from '../sim/place.ts';
import { grow, like, makeGrid, mix, paint, shrink, split, trace } from './outline.ts';
import type { Shells } from './shells.ts';
import { GROUND, edgesOf, facades, seedOf } from '../sim/facade.ts';

type Ring = [number, number][];
interface Geo {
  lat: number;
  lon: number;
}
export interface Element {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
  geometry?: Geo[];
  members?: { type: string; role: string; geometry?: Geo[] }[];
}
/** `half`: medio lado de la zona de juego. `far`: hasta dónde se dibuja más allá. */
export interface Plan {
  name: string;
  centre: Geo;
  half: number;
  far: number;
  seed: number;
  date: string;
  /** Los jardines y los muebles de la plaza. */ yard?: Yard;
  /** Los edificios de la plaza hechos aparte, con lo que chocan: sustituyen a los del mapa. */ plaza?: Shells & {
    stalls?: Stall[];
    /** La planta y el color de cada edificio. */ walls?: { ring: Ring; tone: number }[];
  };
}
/** Entre la fuente del Turia y la puerta de los Apóstoles. */
const VALENCIA = { name: 'Valencia', centre: { lat: 39.476275, lon: -0.375195 }, half: 75, far: 100, seed: 42 };
/** El que une la basílica con la catedral por encima de la calle. */
const ARCHES = [1287107024];
/** Barandillas de l'Almoina: dejan un foso de metro y medio en el que un bot no se sabe mover. */
const RAILS = [809242078, 1285627910, 1285627911];
/** Alturas y colores que no están en los datos, a ojo por las fotos de la plaza: las casas del lado oeste y la Casa Vestuari. */
const SEEN: Record<number, { high: number; tone?: number }> = {
  414793963: { high: 24, tone: 0xd6b48c },
  414793978: { high: 17, tone: 0xe2b765 },
  414793969: { high: 17, tone: 0xe6d3ac },
  624143436: { high: 14 },
  809242074: { high: 15, tone: 0xb07a66 },
};
/** Las partes de los monumentos. Las alturas que se cambian van a ojo por las fotos, menos el cimborrio (unos 40 m) y el Micalet (51), que están publicadas. */
const MARKS: Record<number, { mark: Mark; low?: number; high?: number }> = {
  1287107075: { mark: 'girola', high: 14.2 },
  1287107070: { mark: 'portal', high: 12 },
  386225954: { mark: 'cimborrio', high: 40 },
  1287107071: { mark: 'turret' },
  625039852: { mark: 'micalet' },
  135630265: { mark: 'basilica' },
  387030403: { mark: 'drum' },
  387384484: { mark: 'dome', high: 25 },
  388158790: { mark: 'lantern' },
  1285287691: { mark: 'tower', high: 23 },
  1285287692: { mark: 'tower', high: 23 },
  1285287693: { mark: 'palace', high: 12.6 },
};
/** Contornos que ya cubren sus partes, y partes que repiten el contorno: si se dibujan los dos, se pisan. La espadaña del Micalet se modela aparte. */
const TWICE = [135630267, 11137438, 1287107025, 1287107026, 385173835, 385173836];
/** Lo que deja `scripts/blender/yard.py`: cada planta y cada mueble del modelo, con qué se choca, la explanada del jardín del Palau y la calzada curva, en triángulos. */
export interface Yard {
  spots: Piece[];
  guards: Guard[];
  sand: Ring[];
  road: Ring[];
  /** El pavimento de la calle del Micalet, en triángulos. */ street?: Ring[];
}
/** Dentro de este rectángulo, los árboles, los bancos, los setos y las vallas bajas son los del modelo: fuera los del mapa. `palau`: un punto de su jardín. */
const YARD = { x: [-80, 57], z: [-56, 150], palau: [-55, -32] } as const;
/** Lo que el modelo del usuario hace entero: de esto no queda nada, aunque asome. */
const REPLACED: Mark[] = ['girola', 'portal', 'cimborrio', 'micalet', 'basilica', 'drum', 'dome', 'lantern'];
/** Hasta dónde se amplía el juego: por el este, para que quepa entera l'Almoina, y por el sur, por la calle del Micalet hasta la plaza de la Reina. */
const ANNEX: Patch[] = [
  { x: [75, 88], z: [-9, 27.5] },
  { x: [-75, -10], z: [75, 143] },
];
/** Delante de la última casa del carrer de Sant Calze, la del mapa sale tres metros más que la del modelo: se le quita ese trozo. */
const CLEAR: Ring[] = [
  [
    [-66.8, 43],
    [-57, 43],
    [-55, 57.5],
    [-62.5, 57.5],
  ],
];
/** Detrás de las casas dels Bordadors hay un patio sin salida del que no se tienen fotos: una casa entre las dos de la calle lo tapa entero. */
const YARDLESS = {
  ring: [
    [-68.65, 89.85],
    [-65.9, 90.85],
    [-60.6, 101],
    [-62.8, 107.4],
    [-65.4, 112.6],
    [-72.4, 109.4],
    [-77.4, 107.4],
  ] as Ring,
  high: 12,
};
/** Un resto más estrecho que esto, o con menos metros cuadrados, no es una casa: es lo que asoma por delante de un edificio del modelo. De un monumento asoma más. */
const SLIVER = 1.6,
  SCRAP = 6,
  OLD = 30;
const FLOOR = 3,
  FENCE = 3.2,
  TERRACE = { under: 1.6, high: 1.2 },
  THIN = { wall: [0.35, 1], hedge: [0.8, 0.9], fence: [0.12, 2] } as const;

const inside = (r: Ring, x: number, z: number): boolean => {
  let on = false;
  r.forEach(([a, b], i) => {
    const [c, d] = r[(i + 1) % r.length]!;
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) on = !on;
  });
  return on;
};
const area = (r: Ring): number =>
  Math.abs(
    r.reduce((s, [x, z], i) => {
      const [p, q] = r[(i + 1) % r.length]!;
      return s + x * q - p * z;
    }, 0),
  ) / 2;
const dice = (n: number, seed: number): number => {
  let t = Math.imul(n ^ (seed * 0x9e3779b1), 0x85ebca6b);
  t = Math.imul(t ^ (t >>> 13), 0xc2b2ae35);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
};
const number = (v: string | undefined): number | null => {
  const n = parseFloat(v ?? '');
  return Number.isFinite(n) && n >= 0 ? n : null;
};
const cm = (v: number): number => Math.round(v * 100) / 100 + 0;

const BINS = { organic: 1, plastic: 1, paper: 1, glass: 1 };
/** Coloca bancos, terrazas y contenedores donde dejan pasar. Los bancos y los bares son los de los datos; lo demás, a ojo. */
const dress = (
  { half, yard }: Plan,
  solids: Solid[],
  poles: Place['poles'],
  benches: [number, number][],
  bars: [number, number][],
  steps: Ring[] = [],
): Prop[] => {
  const out: Prop[] = [],
    near = solids.filter(s => s.play && s.low < 3),
    sides = near.filter(s => s.kind === 'house' || s.kind === 'stone').flatMap(edgesOf),
    within = (p: [number, number], m: number): boolean => Math.max(...p.map(Math.abs)) < half - m;
  /** Lo más cercano a un punto: a qué distancia y qué lado es. */
  const gap = ([x, z]: [number, number], list = sides) => {
    let far = Infinity,
      edge = list[0]!;
    for (const e of list) {
      const u = (e.b[0] - e.a[0]) / e.long,
        v = (e.b[1] - e.a[1]) / e.long,
        k = Math.max(0, Math.min(e.long, (x - e.a[0]) * u + (z - e.a[1]) * v)),
        d = Math.hypot(x - e.a[0] - u * k, z - e.a[1] - v * k);
      if (d < far) {
        far = d;
        edge = e;
      }
    }
    return { far, edge };
  };
  const every = [
      ...near.flatMap(edgesOf),
      ...steps.flatMap(r => edgesOf({ rings: [r] } as Solid)),
      ...[...(yard?.guards ?? []).filter(g => g.low < 2), ...(yard ? [{ rings: yard.sand }] : [])].flatMap(g =>
        edgesOf({ rings: g.rings } as Solid),
      ),
    ],
    pieces = (yard?.spots ?? []).map((p): [number, number] => [p.at[0], p.at[2]]),
    buried = ([x, z]: [number, number]): boolean => near.some(s => inside(s.rings[0]!, x, z)),
    apart = (p: [number, number], m: number): boolean =>
      [...poles.map(o => o.at), ...out.map(o => o.at), ...pieces].every(o => Math.hypot(o[0] - p[0], o[1] - p[1]) > m);
  const turn = (e: { a: [number, number]; b: [number, number] }): number =>
    cm(Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]));
  const free = (p: [number, number], m: number): boolean => within(p, 3) && !buried(p) && gap(p, every).far > m;
  if (!sides.length) return out;
  for (const at of benches)
    if (free(at, 1.1) && apart(at, 0.9)) out.push({ kind: 'bench', at, yaw: turn(gap(at).edge) });
  // Una mesa sola no es una terraza: queda suelta en medio de la calle.
  // Una terraza por bar que no tenga ya cerca las del modelo, a tres metros y medio de la fachada, solo donde sobra sitio al otro lado.
  const model = tablesOf({ props: [], yard: yard?.spots ?? [] });
  let served = 0;
  for (const bar of bars) {
    if (model.some(t => Math.hypot(t[0] - bar[0], t[1] - bar[1]) < 14)) continue;
    const set: Prop[] = [],
      { edge: e } = gap(bar),
      u = [(e.b[0] - e.a[0]) / e.long, (e.b[1] - e.a[1]) / e.long] as const,
      s = (bar[0] - e.a[0]) * u[0] + (bar[1] - e.a[1]) * u[1];
    for (const k of [-1, 0, 1]) {
      const at = [
          cm(e.a[0] + u[0] * (s + k * 3.6) + e.out[0] * 3.6),
          cm(e.a[1] + u[1] * (s + k * 3.6) + e.out[1] * 3.6),
        ] as [number, number],
        over: [number, number] = [at[0] + e.out[0] * 5, at[1] + e.out[1] * 5];
      if (
        free(at, 2.6) &&
        free(over, 1) &&
        apart(at, 3) &&
        set.every(o => Math.hypot(o.at[0] - at[0], o.at[1] - at[1]) > 3)
      )
        set.push({ kind: 'table', at, yaw: cm(turn(e) + Math.PI), style: served % 2 ? 1 : 0 });
    }
    if (set.length) served++;
    if (set.length > 1) out.push(...set);
  }
  // Contenedores: pocos grupos y repartidos, en rincones apartados. Solo contra las vallas que cierran las calles o contra muros ciegos; nunca en un monumento ni delante de una puerta, un escaparate o una ventana.
  const holes = facades({ solids } as Place).filter(o => o.near),
    low = holes.filter(o => o.y < GROUND - 0.1),
    marked = near.filter(s => s.mark).flatMap(edgesOf),
    SETS = [
      ['organic', 'plastic', 'paper', 'glass'],
      ['organic', 'plastic', 'paper'],
      ['glass', 'organic'],
    ] as const;
  const blind = near
      .filter(s => !s.mark && (s.kind === 'fence' ? s.high > 3 : s.kind === 'stone' && s.plain && s.high > 4))
      .flatMap(edgesOf),
    covers = ([x, z]: [number, number], r: number): boolean =>
      low.some(o => {
        const dx = x - o.at[0],
          dz = z - o.at[1],
          ahead = dx * o.out[0] + dz * o.out[1];
        return ahead > -0.5 && ahead < 3 && Math.abs(dx * o.out[1] - dz * o.out[0]) < o.w / 2 + r;
      });
  const spots = (set: readonly (keyof typeof BINS)[]): Prop[][] =>
    blind.flatMap(e => {
      const u = [(e.b[0] - e.a[0]) / e.long, (e.b[1] - e.a[1]) / e.long] as const,
        long = set.reduce((t, k) => t + PROP[k].half[0] * 2 + 0.14, 0),
        spot = (s: number, d: number): [number, number] => [
          cm(e.a[0] + u[0] * s + e.out[0] * d),
          cm(e.a[1] + u[1] * s + e.out[1] * d),
        ];
      // Arrimados a una punta de la pared: la primera que valga por cada lado.
      return [1, -1].flatMap(way => {
        for (let k = 0.3; k + long + 0.3 < e.long; k += 0.3) {
          let s = way > 0 ? k : e.long - k - long;
          const row = set.map((kind): Prop & { half: number; ahead: [number, number] } => {
            const half = PROP[kind].half[0],
              m = s + half;
            s += half * 2 + 0.14;
            return { kind, at: spot(m, 0.86), yaw: cm(turn(e) + Math.PI), half, ahead: spot(m, 3.2) };
          });
          if (
            row.every(
              p =>
                within(p.at, 1) &&
                !buried(p.at) &&
                gap(p.at, every).far > 0.7 &&
                within(p.ahead, 1) &&
                !buried(p.ahead) &&
                gap(p.ahead, every).far > 0.9 &&
                apart(p.at, 2.2) &&
                tablesOf({ props: out, yard: yard?.spots ?? [] }).every(
                  o => Math.hypot(o[0] - p.at[0], o[1] - p.at[1]) > 10,
                ) &&
                !yard?.road.some(t => inside(t, ...p.at) || inside(t, ...p.ahead)) &&
                !covers(p.at, p.half + 0.3) &&
                (!marked.length || gap(p.at, marked).far > 6),
            )
          )
            return [row.map(({ kind, at, yaw }) => ({ kind, at, yaw }))];
        }
        return [];
      });
    });
  // Cada grupo, lo más lejos posible de los que ya hay y de la plaza.
  const taken: [number, number][] = [[-8, -5]];
  for (let n = 0; n < 4; n++) {
    let best: Prop[] | undefined,
      far = 35;
    for (const row of spots(SETS[Math.min(n, 2)]!)) {
      const d = Math.min(...taken.map(t => Math.hypot(t[0] - row[0]!.at[0], t[1] - row[0]!.at[1])));
      if (d > far) {
        far = d;
        best = row;
      }
    }
    if (best) {
      out.push(...best);
      taken.push(best[0]!.at);
    }
  }
  // Toldos abiertos en los locales de los bares y en alguno más, donde la calle es ancha.
  const shops = holes.filter(o => o.kind === 'shop' && Math.floor(o.dice * 3) < 2 && o.w > 1.6),
    tables = tablesOf({ props: out, yard: yard?.spots ?? [] });
  for (const o of shops) {
    const at = o.at.map(cm) as [number, number],
      bar = tables.some(t => Math.hypot(t[0] - at[0], t[1] - at[1]) < 6),
      ahead = [1.4, 3, 4.6].map((d): [number, number] => [at[0] + o.out[0] * d, at[1] + o.out[1] * d]),
      wide = cm(Math.min(4.04, o.w + 0.5));
    if (
      (bar || (o.dice * 61) % 1 < 0.3) &&
      ahead.every(p => within(p, 1) && !buried(p) && gap(p).far > 1.1) &&
      out.every(
        p => p.kind !== 'awning' || Math.hypot(p.at[0] - at[0], p.at[1] - at[1]) > (p.wide! + wide) / 2 + 0.1,
      ) &&
      [...poles.map(p => p.at), ...pieces].every(
        p => Math.hypot(p[0] - ahead[0]![0], p[1] - ahead[0]![1]) > AWNING.deep,
      )
    )
      out.push({ kind: 'awning', at, yaw: cm(Math.atan2(-o.out[0], o.out[1])), wide });
  }
  return out.filter(
    p =>
      p.kind in BINS ||
      Math.max(...plot(p.at, p.yaw, PROP[p.kind].half[0], PROP[p.kind].half[1]).flat().map(Math.abs)) < half - 1,
  );
};

/** Quita del mapa el sitio de los edificios del modelo. Lo que sobra de una casa se queda detrás, para que no haya huecos en las esquinas ni en los tejados. */
const evict = (solids: Solid[], { shells, prints }: Shells, street: Ring[]): void => {
  const walks = shells.filter(s => s.walk).map(s => s.rings),
    arches = shells.filter(s => s.low > 2 && s.low < 7 && s.kind === 'stone').map(s => s.rings);
  for (let i = solids.length; i--;) {
    const s = solids[i]!,
      r = s.rings[0]!;
    if (s.mark === 'basin' || s.mark === 'plinth' || (s.kind === 'fence' && s.high < 3)) continue;
    if (REPLACED.includes(s.mark!)) {
      solids.splice(i, 1);
      continue;
    }
    const xs = r.map(p => p[0]),
      zs = r.map(p => p[1]),
      box = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] as const,
      near = (q: Ring): boolean =>
        Math.max(...q.map(p => p[0])) > box[0] &&
        Math.min(...q.map(p => p[0])) < box[2] &&
        Math.max(...q.map(p => p[1])) > box[1] &&
        Math.min(...q.map(p => p[1])) < box[3];
    const over = [
      ...prints.map(p => p.rings),
      ...[...street, ...CLEAR].map(r => [r]),
      ...(s.walk ? walks : []),
      ...(s.low > 2 ? arches : []),
    ].filter(q => near(q[0]!));
    if (!over.length) continue;
    const all = makeGrid(...box, 0.05),
      mask = like(all);
    paint(all, s.rings);
    for (const q of over) paint(mask, q);
    const size = (g: typeof all): number => g.on.reduce((n, v) => n + v, 0) * 0.0025,
      hit = size(mix(all, mask, (a, b) => a & b));
    if (hit < 0.5) continue;
    if (s.walk || (s.low > 2 && hit > size(all) * 0.3)) {
      solids.splice(i, 1);
      continue;
    }
    const rest = mix(all, mask, (a, b) => a & (1 - b)),
      core = shrink(rest, SLIVER / 2),
      left = mix(grow(core, SLIVER * 0.72), rest, (a, b) => a & b),
      pins = [...s.rings.flat(), ...over.flat(2)] as [number, number][];
    const parts = split(left, s.plain ? OLD : SCRAP).flatMap(g =>
      trace(
        g,
        0.07,
        p =>
          pins
            .map(q => ({ q, d: Math.hypot(q[0] - p[0], q[1] - p[1]) }))
            .filter(o => o.d < 0.12)
            .sort((a, b) => a.d - b.d)[0]?.q,
        2,
      ),
    );
    solids.splice(
      i,
      1,
      ...parts.map((rings): Solid => ({
        ...s,
        rings: rings.map(q => q.map(([x, z]): [number, number] => [cm(x), cm(z)])),
      })),
    );
  }
};

/** De los datos al mapa, sin sitios donde aparecer todavía. */
export const convert = (all: Element[], plan: Plan): Place => {
  const { centre, half, far, seed } = plan,
    east = 111320 * Math.cos((centre.lat * Math.PI) / 180),
    north = 110950,
    list = [...all].sort((a, b) => a.id - b.id);
  const spot = (p: Geo): [number, number] => [cm((p.lon - centre.lon) * east), cm(-(p.lat - centre.lat) * north)];
  /** Contornos cerrados de un elemento, cada uno con sus patios. */
  const shapes = (e: Element): Ring[][] => {
    const ring = (g: Geo[]): Ring => tidy(g.map(spot).slice(0, -1)),
      closed = (g?: Geo[]): g is Geo[] =>
        !!g && g.length > 3 && g[0]!.lat === g.at(-1)!.lat && g[0]!.lon === g.at(-1)!.lon;
    if (e.type === 'way') return closed(e.geometry) ? [[ring(e.geometry)]] : [];
    const ways = (e.members ?? []).filter(m => m.type === 'way' && closed(m.geometry)),
      holes = ways.filter(m => m.role === 'inner').map(m => ring(m.geometry!));
    return ways
      .filter(m => m.role !== 'inner')
      .map(m => {
        const o = ring(m.geometry!);
        return [o, ...holes.filter(h => inside(o, ...h[0]!))];
      });
  };
  const span = (r: Ring): [number, number, number, number] => [
    Math.min(...r.map(p => p[0])),
    Math.max(...r.map(p => p[0])),
    Math.min(...r.map(p => p[1])),
    Math.max(...r.map(p => p[1])),
  ];
  const touches = (r: Ring, h: number): boolean => {
    const [a, b, c, d] = span(r);
    return b > -h && a < h && d > -h && c < h;
  };
  const mid = (r: Ring): [number, number] => {
    const [a, b, c, d] = span(r);
    return [(a + b) / 2, (c + d) / 2];
  };
  const height = (t: Record<string, string>): number | null => {
      const l = number(t['building:levels']);
      return number(t.height) ?? (l === null ? null : l * FLOOR);
    },
    floor = (t: Record<string, string>): number =>
      number(t.min_height) ?? (number(t['building:min_level']) ?? 0) * FLOOR;
  const { plaza } = plan,
    annex = plaza && ANNEX,
    near = (r: Ring): boolean => meets({ half, ...(annex && { annex }) }, r, 1),
    solids: Solid[] = [],
    poles: Place['poles'] = [],
    benches: [number, number][] = [],
    bars: [number, number][] = [],
    areas: Place['areas'] = [],
    girls: Prop[] = [];
  let guessed = 0;
  const add = (
    rings: Ring[],
    low: number,
    high: number,
    kind: Solid['kind'],
    plain = false,
    tone?: number,
    mark?: Mark,
  ): void => {
    if (rings[0]!.length > 2 && high > low && touches(rings[0]!, half + far))
      solids.push({
        rings,
        low: cm(low),
        high: cm(high),
        kind,
        walk: low === 0 && high <= 1.6 && kind !== 'fence' && (kind !== 'hedge' || area(rings[0]!) > 4),
        play: near(rings[0]!),
        ...((plain || mark) && { plain: true as const }),
        ...(tone !== undefined && { tone }),
        ...(mark && { mark }),
      });
  };

  const parts = list
      .filter(e => e.type !== 'node' && e.tags?.['building:part'])
      .flatMap(e =>
        shapes(e).map(rings => ({
          id: e.id,
          rings,
          low: MARKS[e.id]?.low ?? floor(e.tags!),
          high: MARKS[e.id]?.high ?? height(e.tags!),
        })),
      ),
    old = (t: Record<string, string>): boolean =>
      ['church', 'cathedral', 'historic', 'government', 'bell_tower'].includes(t.building ?? '') ||
      'historic' in t ||
      t.museum === 'archaeological';
  const stone: Ring[] = [],
    holy: Ring[] = [];
  for (const e of list)
    if (e.type !== 'node' && e.tags?.building && e.tags.building !== 'no')
      for (const rings of shapes(e)) {
        const t = e.tags,
          kind = old(t) ? 'stone' : 'house';
        const plain =
          ['church', 'cathedral', 'bell_tower', 'chapel'].includes(t.building!) ||
          ('building' in t && t.amenity === 'place_of_worship');
        if (kind === 'stone') stone.push(rings[0]!);
        if (plain) holy.push(rings[0]!);
        if (TWICE.includes(e.id)) continue;
        // El arco puede venir dentro del contorno del edificio, como un saliente: se le quita, y queda solo su parte de arriba.
        for (const p of parts)
          if (ARCHES.includes(p.id))
            for (
              const same = (q: [number, number]): boolean =>
                  p.rings[0]!.some(r => Math.hypot(r[0] - q[0], r[1] - q[1]) < 0.02),
                r = rings[0]!,
                n = r.length;
              ;
            ) {
              const at = r.findIndex((q, i) => same(q) && !same(r[(i + n - 1) % n]!));
              if (at < 0) break;
              let run = 1;
              while (run < n && same(r[(at + run) % n]!)) run++;
              if (run > 2) {
                const drop = new Set(Array.from({ length: run - 2 }, (_, k) => (at + 1 + k) % n));
                rings[0] = r.filter((_, i) => !drop.has(i));
              }
              break;
            }
        // Un arco sobre la calle: el edificio entero es una parte que no llega al suelo, y se pasa por debajo.
        const arch = parts.find(
          p => p.low > 0 && inside(rings[0]!, ...mid(p.rings[0]!)) && area(p.rings[0]!) > area(rings[0]!) * 0.9,
        );
        if (arch) {
          add(rings, arch.low, arch.high ?? arch.low + FLOOR, kind, true);
          continue;
        }
        // Sin altura propia, la de su parte más baja; y si no tiene partes, unas cuantas plantas.
        const own = parts
            .filter(p => p.low === 0 && p.high !== null && inside(rings[0]!, ...mid(p.rings[0]!)))
            .map(p => p.high!),
          known = SEEN[e.id]?.high ?? height(t) ?? (own.length ? Math.min(...own) : null);
        if (known === null) guessed++;
        // Lo que no llega a una planta es una terraza: se sube de un salto, y sin patios de los que no se podría salir.
        if (known !== null && known <= TERRACE.under && floor(t) === 0) {
          add([rings[0]!], 0, TERRACE.high, kind);
          continue;
        }
        if (t.building === 'roof') add(rings, Math.max(2.6, (known ?? 3) - 0.3), known ?? 3, kind);
        else
          add(
            rings,
            floor(t),
            known ?? (3 + Math.floor(dice(e.id, seed) * 3)) * FLOOR,
            kind,
            plain,
            SEEN[e.id]?.tone,
            MARKS[e.id]?.mark,
          );
      }
  const whole = solids.filter(s => !s.plain);
  for (const p of parts)
    if (p.high !== null && !TWICE.includes(p.id)) {
      const within = (list: Ring[]): boolean => list.some(r => inside(r, ...mid(p.rings[0]!)));
      add(p.rings, p.low, p.high, within(stone) ? 'stone' : 'house', within(holy), undefined, MARKS[p.id]?.mark);
    }
  // Las partes de una casa comparten número con su contorno, para que no parezcan casas distintas.
  // Si una parte ocupa dos contornos, los dos son el mismo edificio.
  const share = (p: Ring, w: Ring): number => {
    const [a, b, c, d] = span(p);
    let all = 0,
      both = 0;
    for (let i = 0; i < 20; i++)
      for (let j = 0; j < 20; j++) {
        const x = a + ((b - a) * (i + 0.5)) / 20,
          z = c + ((d - c) * (j + 0.5)) / 20;
        if (inside(p, x, z)) {
          all++;
          if (inside(w, x, z)) both++;
        }
      }
    return all ? both / all : 0;
  };
  for (const p of solids)
    if (!p.plain && !whole.includes(p)) {
      const on = whole.filter(w => touches(w.rings[0]!, half + far) && share(p.rings[0]!, w.rings[0]!) > 0.1);
      if (!on.length) continue;
      const had = new Set(on.flatMap(w => w.home ?? [])),
        home = on.find(w => w.home !== undefined)?.home ?? seedOf({ rings: on[0]!.rings });
      for (const s of solids) if ((s.home !== undefined && had.has(s.home)) || s === p || on.includes(s)) s.home = home;
    }
  if (plan.plaza) add([YARDLESS.ring], 0, YARDLESS.high, 'house');
  if (plan.plaza) evict(solids, plan.plaza, plan.yard?.street ?? []);
  const shells = plaza?.shells.filter(s => touches(s.rings[0]!, half + far)),
    pit = plaza && { rings: plaza.pit, deep: 0.45 };
  /** Los edificios del modelo, como cuerpos del mapa: para apartar de ellos lo que se pone en la calle y para saber dónde no hace falta valla. */
  // Una casa pegada a un edificio nuevo, o lo que queda de ella detrás, toma su color.
  const reach = ([x, z]: [number, number], r: Ring): number =>
    Math.min(
      ...r.map((a, i) => {
        const b = r[(i + 1) % r.length]!,
          u = b[0] - a[0],
          v = b[1] - a[1],
          k = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v || 1)));
        return Math.hypot(x - a[0] - u * k, z - a[1] - v * k);
      }),
    );
  for (const s of solids)
    if (s.play && s.kind === 'house' && !s.plain && s.high > 2.6) {
      const near = (plaza?.walls ?? [])
        .map(w => ({
          tone: w.tone,
          far: Math.min(
            ...s.rings[0]!.map(p => (inside(w.ring, ...p) ? 0 : reach(p, w.ring))),
            ...w.ring.map(p => reach(p, s.rings[0]!)),
          ),
        }))
        .sort((a, b) => a.far - b.far)[0];
      if (near && near.far < 0.6) s.paint = near.tone;
    }
  const built = plaza
    ? [
        ...plaza.shells.filter(s => s.low === 0).map((s): Solid => ({ ...s, play: near(s.rings[0]!), plain: true })),
        ...plaza.prints.map((p): Solid => ({
          rings: p.rings,
          low: 0,
          high: p.high,
          kind: 'stone',
          walk: false,
          play: near(p.rings[0]!),
          plain: true,
          mark: 'basilica',
        })),
      ]
    : [];
  for (const e of list) {
    const t = e.tags;
    if (!t) continue;
    if (e.type === 'node') {
      const at = spot({ lat: e.lat!, lon: e.lon! }),
        kind = t.natural === 'tree' ? 'tree' : null;
      if (Math.max(Math.abs(at[0]), Math.abs(at[1])) > half + far) continue;
      if (kind) poles.push({ at, kind });
      else if (t.amenity === 'bench') benches.push(at);
      else if (['bar', 'cafe', 'restaurant'].includes(t.amenity ?? '')) bars.push(at);
      continue;
    }
    // La fuente del Turia es la del diseño del usuario, centrada en la del mapa. Las demás, un vaso de piedra.
    // El pedestal que trae el mapa dentro de una fuente grande sobra: ya va en el diseño.
    if (t.amenity === 'fountain') {
      const wide = list
        .filter(o => o.type !== 'node' && o.tags?.amenity === 'fountain')
        .flatMap(o => shapes(o).map(r => r[0]!))
        .filter(o => {
          const [p, q] = span(o);
          return q - p > 10;
        });
      for (const r of shapes(e)) {
        const [a, b, c, f] = span(r[0]!);
        if (b - a > 10) {
          const x = cm((a + b) / 2),
            z = cm((c + f) / 2),
            oval = ([u, v]: readonly [number, number], n: number): Ring =>
              Array.from({ length: n }, (_, k): [number, number] => {
                const g = ((k + 0.5) * 2 * Math.PI) / n;
                return [cm(x + Math.cos(g) * u), cm(z + Math.sin(g) * v)];
              });
          const { basin, water, ring, pool, plinth, girls: around } = FOUNTAIN,
            tier = (rings: Ring[], high: number, mark: Mark): void => {
              add(rings, 0, high, 'stone', true, undefined, mark);
              solids.at(-1)!.walk = true;
            };
          tier([oval(basin.half, 32), oval(water.half, 32)], basin.high, 'basin');
          tier([oval(water.half, 32), oval(ring.half, 32)], water.high, 'basin');
          tier([oval(ring.half, 32), oval(pool.half, 32)], ring.high, 'basin');
          tier([oval(pool.half, 32), oval(plinth.half, 24)], pool.high, 'basin');
          tier([oval(plinth.half, 24)], plinth.high, 'plinth');
          areas.push({ rings: [oval(water.half, 32)], kind: 'water' });
          for (const [u, v] of around)
            girls.push({ kind: 'girl', at: [cm(x + u), cm(z + v)], yaw: cm(Math.atan2(v, u)) });
        } else if (b - a > 3 && !wide.some(o => inside(o, (a + b) / 2, (c + f) / 2))) add(r, 0, 0.7, 'stone', true);
      }
      continue;
    }
    const kind =
      t.place === 'square' || (t.highway === 'pedestrian' && t.area === 'yes')
        ? 'square'
        : t.leisure === 'garden' || t.leisure === 'park' || t.landuse === 'grass'
          ? 'garden'
          : null;
    if (kind) for (const rings of shapes(e)) if (touches(rings[0]!, half + far)) areas.push({ rings, kind });
    if (!(t.barrier! in THIN) || e.type !== 'way' || RAILS.includes(e.id)) continue;
    // Un parterre con seto alrededor es macizo: se sube encima en vez de caer dentro.
    if (t.barrier === 'hedge' && shapes(e).length) {
      for (const rings of shapes(e)) add(rings, 0, number(t.height) ?? THIN.hedge[1], 'hedge');
      continue;
    }
    const sort = t.barrier as keyof typeof THIN,
      [wide, tall] = THIN[sort],
      line = e.geometry!.map(spot);
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1]!, line[i]!],
        n = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (n < 0.15 || Math.max(...a.map(Math.abs), ...b.map(Math.abs)) > half + 5) continue;
      const x = (((b[0] - a[0]) / n) * wide) / 2,
        z = (((b[1] - a[1]) / n) * wide) / 2;
      add(
        [
          [
            [a[0] - x + z, a[1] - z - x],
            [b[0] + x + z, b[1] + z - x],
            [b[0] + x - z, b[1] + z + x],
            [a[0] - x - z, a[1] - z + x],
          ].map(p => p.map(cm)) as Ring,
        ],
        0,
        number(t.height) ?? tall,
        sort === 'wall' ? 'stone' : sort,
      );
    }
  }
  // Los jardines del modelo: fuera los setos, las vallas bajas, los bancos y los árboles del mapa en todo su sitio.
  if (plan.yard) {
    const on = ([x, z]: readonly [number, number]): boolean =>
      x > YARD.x[0] && x < YARD.x[1] && z > YARD.z[0] && z < YARD.z[1];
    for (let i = solids.length; i--;)
      if (['hedge', 'fence'].includes(solids[i]!.kind) && solids[i]!.high < 3 && on(mid(solids[i]!.rings[0]!)))
        solids.splice(i, 1);
    for (const list of [poles, benches] as const)
      for (let i = list.length; i--;) {
        const o = list[i]!;
        if (on(Array.isArray(o) ? o : o.at)) list.splice(i, 1);
      }
    const palau = areas.find(a => a.kind === 'garden' && inside(a.rings[0]!, ...YARD.palau));
    if (!palau) throw new Error('No se encuentra el recinto del jardín');
    palau.rings = [plan.yard.sand[0]!.map(p => p.map(cm)) as Ring];
  }
  // Donde no hay edificio en el borde, una valla de obra.
  const walls = [...solids, ...built].filter(s => s.play && s.low === 0 && s.high >= FENCE),
    full = (x: number, z: number): boolean =>
      walls.some(s => inside(s.rings[0]!, x, z) && !s.rings.slice(1).some(h => inside(h, x, z)));
  /** Cierra un borde donde no haya edificio: `axis` 0 es un lado este u oeste. */
  const close = (axis: 0 | 1, at: number, s0: number, s1: number, skip?: readonly [number, number]): void => {
    let from: number | null = null;
    const n = Math.round((s1 - s0) * 2),
      point = (s: number, off: number): [number, number] =>
        axis === 0 ? [cm(at + off), cm(s)] : [cm(s), cm(at + off)];
    for (let k = 0; k <= n; k++) {
      const s = s0 + k / 2,
        free = k < n && !(skip && s > skip[0] && s < skip[1]) && !full(...point(s, 0));
      if (free) from ??= s;
      else if (from !== null) {
        const a = from - 0.5,
          b = s + 0.1;
        from = null;
        add([[point(a, -0.1), point(b, -0.1), point(b, 0.1), point(a, 0.1)]], 0, FENCE, 'fence');
        solids.at(-1)!.play = true;
      }
    }
  };
  for (const [axis, sign] of [
    [0, -1],
    [0, 1],
    [1, -1],
    [1, 1],
  ] as const)
    close(
      axis,
      sign * (half - 0.15),
      -half,
      half,
      sign > 0 ? (axis === 0 ? annex?.find(p => p.x[0] === half)?.z : annex?.find(p => p.z[0] === half)?.x) : undefined,
    );
  for (const {
    x: [a, b],
    z: [c, e],
  } of annex ?? [])
    if (a === half) {
      close(1, c, a - 0.5, b);
      close(1, e, a - 0.5, b);
      close(0, b - 0.15, c, e);
    } else {
      close(0, a + 0.15, c - 0.5, e);
      close(0, b - 0.15, c - 0.5, e);
      close(1, e - 0.15, a, b);
    }
  if (pit)
    for (const s of solids)
      if (s.mark === 'basin' || s.mark === 'plinth') {
        s.low = -pit.deep;
        s.high = cm(s.high - pit.deep);
      }
  return {
    name: plan.name,
    centre,
    half,
    date: plan.date,
    credit: '© OpenStreetMap contributors, ODbL 1.0',
    guessed,
    solids,
    poles,
    props: [...dress(plan, [...solids, ...built], poles, benches, bars, pit?.rings), ...girls],
    ...(plan.yard && {
      yard: plan.yard.spots.map(p => ({
        model: p.model,
        at: p.at.map(cm) as Vec,
        yaw: cm(p.yaw),
        size: p.size.map(cm) as Vec,
      })),
      guards: plan.yard.guards,
    }),
    areas,
    spawns: [],
    items: [],
    ...(plaza && {
      shells: shells!,
      stalls: (plaza.stalls ?? []).filter(s => within({ half, annex: annex! }, ...s.at, -1)),
      pit: pit!,
      annex: annex!,
    }),
  };
};

/** Cerca de dónde va la AK-47. */
const AK: Vec = [0, 0, 31.5];
/** Los suelos llanos donde se pone algo: el centro de la plaza, la calle y la terraza de l'Almoina. */
const FLAT = [-0.45, 0, 0.57];
/** Reparte apariciones y objetos: siempre lo más lejos posible, andando, de lo ya puesto. */
export const furnish = (d: Place): { place: Place; reach: number } => {
  const arena = makePlace(d),
    nav = makeNav(arena),
    blocks = arena.blocks!,
    home = nearest(nav, [0, levelAt(d, 0, 0), 0]),
    first = survey(nav, home).cost;
  const room = nav.at
    .map((_, i) => i)
    .filter(i => {
      const [x, y, z] = nav.at[i]!;
      return (
        Math.abs(y - levelAt(d, x, z)) < 0.01 &&
        FLAT.some(v => Math.abs(v - y) < 0.01) &&
        Number.isFinite(first[i]!) &&
        within(d, x, z, 5) &&
        !d.pit?.rings.some(r =>
          edgesOf({ rings: [r] } as Solid).some(e => {
            const u = (e.b[0] - e.a[0]) / e.long,
              v = (e.b[1] - e.a[1]) / e.long,
              k = Math.max(0, Math.min(e.long, (x - e.a[0]) * u + (z - e.a[1]) * v));
            return Math.hypot(x - e.a[0] - u * k, z - e.a[1] - v * k) < 1;
          }),
        ) &&
        !around(blocks, x, z).some(b => b.high > y && covers(b, x, z, 1.3))
      );
    });
  const gap = new Float64Array(nav.at.length).fill(Infinity),
    used: number[] = [];
  const put = (i: number): number => {
    used.push(i);
    const { cost } = survey(nav, i);
    cost.forEach((c, k) => {
      gap[k] = Math.min(gap[k]!, c);
    });
    if (!Number.isFinite(cost[home]!)) throw new Error(`Desde ${nav.at[i]!.join(' ')} no se vuelve al centro`);
    return i;
  };
  const next = (): number => put(room.reduce((a, b) => (gap[b]! > gap[a]! ? b : a))),
    at = (i: number): Vec => nav.at[i]!.map((v, k) => cm(k === 1 ? v - 0.001 : v)) as Vec;
  put(home);
  used.length = 0;
  const spawns = Array.from({ length: 8 }, next).map(i => {
    const p = at(i);
    let yaw = 0,
      long = 0;
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8,
        { t } = wall([p[0], p[1] + 1.6, p[2]], [-Math.sin(a), 0, -Math.cos(a)], [], 120, blocks);
      if (t > long) {
        long = t;
        yaw = a;
      }
    }
    return { at: p, yaw: cm(yaw) };
  });
  const items = (
    [
      'smg',
      'shotgun',
      'smg',
      'shotgun',
      'armour',
      'big',
      'small',
      'small',
      'small',
      'small',
      'small',
      'small',
    ] as ItemKind[]
  ).map(kind => ({ kind, at: at(next()) }));
  // Una sola, donde menos ventaja da: lejos de lo demás y a parecida distancia de todas las apariciones.
  items.push({ kind: 'ak', at: at(put(nearest(nav, AK))) });
  return { place: { ...d, spawns, items }, reach: first.filter(Number.isFinite).length / nav.at.length };
};

if (import.meta.main) {
  const root = join(import.meta.dirname, '..'),
    dir = join(root, 'assets/source/valencia'),
    file = join(dir, 'osm.json'),
    { centre: c } = VALENCIA;
  if (process.argv.includes('--bajar')) {
    const y = (VALENCIA.half + VALENCIA.far + 25) / 110950,
      x = y / Math.cos((c.lat * Math.PI) / 180),
      box = [c.lat - y, c.lon - x, c.lat + y, c.lon + x].map(v => v.toFixed(5));
    const r = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'User-Agent': 'arena-map-script/1.0' },
      body: new URLSearchParams({ data: `[out:json][timeout:50];(nwr(${box}););out body geom;` }),
      signal: AbortSignal.timeout(70000),
    });
    if (!r.ok) throw new Error(`Overpass responde ${r.status}: no se ha cambiado nada`);
    const text = await r.text();
    JSON.parse(text);
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, text);
  }
  const data = JSON.parse(readFileSync(file, 'utf8')) as { osm3s: { timestamp_osm_base: string }; elements: Element[] };
  const { place, reach } = furnish(
      convert(data.elements, {
        ...VALENCIA,
        yard: JSON.parse(readFileSync(join(root, 'assets/source/virgen/yard.json'), 'utf8')) as Yard,
        plaza: {
          ...(JSON.parse(readFileSync(join(root, 'assets/source/virgen/shells.json'), 'utf8')) as Shells),
          ...(JSON.parse(readFileSync(join(root, 'assets/source/virgen/stalls.json'), 'utf8')) as Pick<
            NonNullable<Plan['plaza']>,
            'stalls' | 'walls'
          >),
        },
        date: data.osm3s.timestamp_osm_base.slice(0, 10),
      }),
    ),
    arena = makePlace(place),
    out = join(root, 'assets/valencia.json');
  writeFileSync(out, JSON.stringify(place) + '\n');
  for (const e of data.elements)
    if (e.tags?.tunnel || e.tags?.bridge) {
      const g = e.geometry?.[0];
      if (g && Math.abs(g.lat - c.lat) * 110950 < VALENCIA.half && Math.abs(g.lon - c.lon) * 85900 < VALENCIA.half)
        console.log('se deja fuera', e.id, e.tags.tunnel ? 'un paso cubierto' : 'un puente');
    }
  console.log(
    `${place.solids.length} cuerpos, ${place.solids.filter(s => s.play).length} en juego y ${arena.blocks!.length} bloques; ${place.guessed} edificios sin altura conocida; se llega al ${(reach * 100).toFixed(1)} % de los puntos; ${(readFileSync(out).length / 1e3).toFixed(0)} kB`,
  );
}
