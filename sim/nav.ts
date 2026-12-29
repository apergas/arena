/** Por dónde se puede ir: puntos cada metro y medio y, entre ellos, solo los pasos que un cuerpo de verdad consigue dar. */
import { around, covers } from './blocks.ts';
import type { Arena, Vec } from './map.ts';
import { blocked, makeBody, move } from './move.ts';

/** `via` es hacia dónde se anda para dar el paso: en una plataforma o un borde no es donde se acaba. */
export interface Link {
  to: number;
  via: number;
  cost: number;
  jump: boolean;
}
export interface Nav {
  at: Vec[];
  links: Link[][];
}
const GAP = 1.5,
  UP = 1.3,
  NUDGE = [
    [0, 0],
    [0.5, 0],
    [-0.5, 0],
    [0, 0.5],
    [0, -0.5],
  ] as const;

export const makeNav = (arena: Arena): Nav => {
  const blocks = arena.blocks ?? [],
    at: Vec[] = [],
    cells = new Map<string, number[]>(),
    n = Math.floor((arena.half - 0.5) / GAP);
  for (let i = -n; i <= n; i++)
    for (let j = -n; j <= n; j++) {
      const here: number[] = [];
      // En la ciudad, si el punto cae en un seto o en una verja se prueba al lado: un pasillo estrecho puede no tener ninguno.
      for (const [u, v] of blocks.length ? NUDGE : NUDGE.slice(0, 1)) {
        const x = i * GAP + u,
          z = j * GAP + v,
          tops = arena.boxes
            .filter(b => x > b.min[0] && x < b.max[0] && z > b.min[2] && z < b.max[2] && b.max[1] < arena.top)
            .map(b => b.max[1])
            .concat(
              blocks.length
                ? around(blocks, x, z)
                    .filter(b => b.walk && covers(b, x, z, 0))
                    .map(b => b.high)
                : [],
            );
        for (const y of new Set(tops)) {
          const p: Vec = [x, y + 0.001, z];
          if (!blocked(p, arena.boxes, blocks)) {
            here.push(at.length);
            at.push(p);
          }
        }
        if (here.length) break;
      }
      cells.set(`${i},${j}`, here);
    }
  const nav: Nav = { at, links: at.map(() => []) };
  at.forEach((a, k) => {
    const i = Math.round(a[0] / GAP),
      j = Math.round(a[2] / GAP);
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++)
        if (di || dj)
          for (const m of cells.get(`${i + di},${j + dj}`) ?? []) {
            const b = at[m]!;
            if (b[1] - a[1] > UP) continue;
            const tries = b[1] - a[1] > 0.8 ? [true] : b[1] - a[1] > 0.3 ? [false, true] : [false];
            for (const jump of tries) {
              const link = attempt(nav, arena, a, m, jump);
              if (link) {
                nav.links[k]!.push(link);
                break;
              }
            }
          }
    // En la calle hay setos y muretes: donde andando no se pasa, se prueba a saltar, también hasta el punto siguiente.
    if (blocks.length)
      for (let di = -1; di <= 1; di++)
        for (let dj = -1; dj <= 1; dj++)
          if (di || dj) {
            const flat = (s: number): number | undefined =>
                (cells.get(`${i + di * s},${j + dj * s}`) ?? []).find(m => Math.abs(nav.at[m]![1] - a[1]) < 0.3),
              one = flat(1);
            if (one !== undefined && nav.links[k]!.some(l => l.to === one)) continue;
            for (const m of [one, flat(2)])
              if (m !== undefined) {
                const link = attempt(nav, arena, a, m, true);
                if (link) {
                  nav.links[k]!.push(link);
                  break;
                }
              }
          }
  });
  return blocks.length && arena.spawns.length ? prune(nav, arena.spawns[0]!.at) : nav;
};

/** Los caminos, listos para guardar: tres números por punto y, de cada uno, cuatro por paso. */
export interface Packed {
  at: number[];
  links: number[][];
}
export const pack = (nav: Nav): Packed => ({
  at: nav.at.flat(),
  links: nav.links.map(l => l.flatMap(k => [k.to, k.via, k.cost, Number(k.jump)])),
});
export const unpack = ({ at, links }: Packed): Nav => ({
  at: Array.from({ length: at.length / 3 }, (_, i): Vec => [at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!]),
  links: links.map(l =>
    Array.from({ length: l.length / 4 }, (_, i): Link => ({
      to: l[i * 4]!,
      via: l[i * 4 + 1]!,
      cost: l[i * 4 + 2]!,
      jump: l[i * 4 + 3] === 1,
    })),
  ),
});

/** Deja solo los puntos a los que se llega: en una ciudad hay parterres y patios cerrados, y nadie debe intentar ir. */
const prune = (nav: Nav, from: Vec): Nav => {
  const { cost } = survey(nav, nearest(nav, from)),
    name = new Map<number, number>();
  nav.at.forEach((_, i) => {
    if (Number.isFinite(cost[i]!)) name.set(i, name.size);
  });
  return {
    at: nav.at.filter((_, i) => name.has(i)),
    links: nav.links
      .filter((_, i) => name.has(i))
      .map(l => l.map(k => ({ ...k, to: name.get(k.to)!, via: name.get(k.via) ?? name.get(k.to)! }))),
  };
};

/** Da el paso con el movimiento del juego. Si pisa una plataforma o se tira de un borde, lleva a donde caiga. */
const attempt = (nav: Nav, arena: Arena, a: Vec, m: number, jump: boolean): Link | null => {
  const b = nav.at[m]!,
    body = makeBody(a);
  body.ground = true;
  body.air = 0;
  let flown = false;
  for (let k = 1; k <= 260; k++) {
    const dx = b[0] - body.pos[0],
      dz = b[2] - body.pos[2],
      near = Math.hypot(dx, dz) < 0.3;
    move(body, { forward: near || flown ? 0 : 1, side: 0, jump: jump && k < 30, yaw: Math.atan2(-dx, -dz) }, arena);
    if (body.launched >= 0) flown = true;
    if (!body.ground) continue;
    // Al tirarse de un sitio alto se cae más allá del punto de al lado: vale donde se caiga.
    if (flown || body.pos[1] < a[1] - 0.8) return { to: nearest(nav, body.pos), via: m, cost: k, jump };
    if (Math.hypot(b[0] - body.pos[0], b[2] - body.pos[2]) < 0.4)
      return Math.abs(body.pos[1] - b[1]) < 0.1 ? { to: m, via: m, cost: k, jump } : null;
    if (k > 90) return null;
  }
  return null;
};

export const nearest = (nav: Nav, p: Vec): number => {
  let best = 0,
    d = Infinity;
  nav.at.forEach((q, i) => {
    const e = (q[0] - p[0]) ** 2 + (q[2] - p[2]) ** 2 + ((q[1] - p[1]) * 3) ** 2;
    if (e < d) {
      d = e;
      best = i;
    }
  });
  return best;
};

/** El punto más cercano al que se puede ir de verdad desde `p`: en la calle, el más cercano a secas puede estar al otro lado de una verja o de un seto. */
export const reach = (nav: Nav, arena: Arena, p: Vec): number => {
  const first = nearest(nav, p);
  if (!arena.blocks?.length || attempt(nav, arena, p, first, false)) return first;
  const far = (k: number): number => Math.hypot(...nav.at[k]!.map((v, i) => (v - p[i]!) * (i === 1 ? 3 : 1))),
    list = nav.at
      .map((_, k) => k)
      .filter(k => k !== first && Math.abs(nav.at[k]![0] - p[0]) < 7 && Math.abs(nav.at[k]![2] - p[2]) < 7)
      .sort((a, b) => far(a) - far(b))
      .slice(0, 24);
  return (
    list.find(k => attempt(nav, arena, p, k, false)) ??
    [first, ...list].find(k => attempt(nav, arena, p, k, true)) ??
    first
  );
};

/** Lo que cuesta llegar a cada punto desde uno, y cómo. */
export const survey = (nav: Nav, from: number): { cost: Float64Array; path: (to: number) => Link[] } => {
  const cost = new Float64Array(nav.at.length).fill(Infinity),
    by: ({ from: number; link: Link } | undefined)[] = [],
    buckets: number[][] = [[from]];
  cost[from] = 0;
  // Los costes son pasos enteros: en vez de ordenar, una casilla por coste.
  for (let c = 0; c < buckets.length; c++)
    for (const k of buckets[c] ?? []) {
      if (cost[k] !== c) continue;
      for (const link of nav.links[k]!) {
        const next = c + link.cost;
        if (next < cost[link.to]!) {
          cost[link.to] = next;
          by[link.to] = { from: k, link };
          (buckets[next] ??= []).push(link.to);
        }
      }
    }
  return {
    cost,
    path: to => {
      const out: Link[] = [];
      for (let k = to; k !== from;) {
        const b = by[k];
        if (!b) return [];
        out.push(b.link);
        k = b.from;
      }
      return out.reverse();
    },
  };
};
/** El camino más rápido, sin contar el punto de salida. Vacío si ya se está o no se llega. */
export const route = (nav: Nav, from: number, to: number): Link[] => survey(nav, from).path(to);
