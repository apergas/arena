/** Los monumentos que no trae el modelo de la plaza (el Palau) y las vallas del borde, levantados sobre su planta real. Las medidas en alto van a ojo por las fotos, salvo las que se citan en docs/plans. Sin pantalla: se prueba en tests/. */
import type * as T from 'three';
import { edgesOf } from '../../sim/facade.ts';
import type { Vec } from '../../sim/map.ts';
import type { Mark, Place, Solid } from '../../sim/place.ts';
import { CARVED, arch, cornice, frameOf, hoop, inset, makeClay, makeProbe, put, rect } from './relief.ts';
import type { Clay, Frame, Look, Skin, Spot } from './relief.ts';
import { fronted } from './front.ts';

const PALE: Look = { skin: 'ashlar', tone: 0xebe4d6 }, SHADE: Look = { skin: 'ashlar', tone: 0x9c8f7a }, DEEP: Look = { skin: 'ashlar', tone: 0x4a4238 }, NIGHT: Look = { skin: 'stucco', tone: 0x1d1a17 };
const ROOF: Look = { skin: 'tile', tone: 0xffffff };
const carved = (name: Exclude<keyof typeof CARVED, 'size'>, tone = 0xffffff): Look => ({ skin: 'carved', tone, cell: CARVED[name] });

/** Una pared entera, con los huecos que se le quiten. */
const wall = (c: Clay, look: Look, f: Frame, half: number, y0: number, y1: number, holes: Spot[][] = []): void => c.face(look, f, rect(-half, half, y0, y1), holes);
const PALAU: Look = { skin: 'ashlar', tone: 0xe4dfd8 }, WORN: Look = { skin: 'ashlar', tone: 0xbdb3a5 }, IRON: Look = { skin: 'glaze', tone: 0x1b1e1d }, BEAM: Look = { skin: 'glaze', tone: 0x4a3423 };
/** Una ventana de tres luces góticas entre columnillas, con su marco. */
const triple = (c: Clay, f: Frame, m: number, w: number, y0: number, y1: number): Spot[] => {
  const path = rect(m - w, m + w, y0, y1); c.niche(f, path, .4, WORN, carved('ogee', 0xb5ab9c)); c.rim(WORN, f, [path[1]!, path[2]!, path[3]!, path[0]!], .24, .1); c.box(WORN, f, m - w - .3, m + w + .3, y0 - .24, y0, 0, .24);
  for (const k of [-1, 1]) { const p = put(f, m + k * w / 3, 0, -.27); c.column(PALE, p[0], p[2], .055, y0, y1 - (y1 - y0) * .27, 7); } return path;
};
/** Un hueco sencillo con marco, y cornisa encima si se pide. */
const plainWindow = (c: Clay, f: Frame, m: number, w: number, y0: number, y1: number, hood = true): Spot[] => { const path = rect(m - w, m + w, y0, y1); c.niche(f, path, .34, WORN, carved('casement')); c.rim(WORN, f, [path[1]!, path[2]!, path[3]!, path[0]!], .17, .07); c.box(WORN, f, m - w - .22, m + w + .22, y0 - .15, y0, 0, .12); if (hood) { c.box(WORN, f, m - w - .2, m + w + .2, y1 + .17, y1 + .42, 0, .08); c.box(WORN, f, m - w - .32, m + w + .32, y1 + .42, y1 + .54, 0, .2); } return path; };

/** Una torre del Palau, según las fotos: tres luces bajo frontón, ventanitas, balcón corrido de hierro y balaustrada con bolas y pináculos. */
const tower = (c: Clay, s: Solid): void => {
  const top = s.high, walk = 18.3, deep = .85;
  for (const e of edgesOf(s)) {
    if (e.long < .01) continue; const f = frameOf(e), half = e.long / 2, holes: Spot[][] = [], n = e.long < 3 ? 0 : Math.max(1, Math.round(e.long / 4.8)), w = e.long / Math.max(1, n);
    for (let k = 0; k < n; k++) {
      const m = -half + w * (k + .5); holes.push(plainWindow(c, f, m, .62, 2.5, 4.2), triple(c, f, m, .95, 5.9, 9.4), plainWindow(c, f, m, .36, 11.9, 12.9, false), plainWindow(c, f, m, .55, 14.2, 16.4), plainWindow(c, f, m, .45, walk + .35, walk + 2.3, false));
      c.box(WORN, f, m - 1.3, m + 1.3, 9.66, 9.95, 0, .2); c.face(WORN, f, [[m - 1.3, 9.95], [m + 1.3, 9.95], [m, 10.95]], [], .05); c.rim(WORN, f, [[m + 1.36, 9.95], [m, 11], [m - 1.36, 9.95]], .16, .24);
      if (k) { const a = m - w / 2; if (n > 2 && k === n - 1) { const door = arch(a, 1.15, 0, 2.7, 1.15), line = door.slice(1).concat([door[0]!]); c.niche(f, door, .5, WORN, carved('door')); holes.push(door); c.rim(PALE, f, line, .85, .05); c.rim(WORN, f, line, .12, .1); c.box(WORN, f, a - .3, a + .3, 4.95, 5.6, 0, .12); } const slit = arch(a, .27, 6.3, 8.6, .4); c.niche(f, slit, .34, WORN, NIGHT); holes.push(slit); c.rim(WORN, f, slit.slice(1).concat([slit[0]!]), .13, .06); c.box(WORN, f, a - .42, a + .42, 6.16, 6.3, 0, .1); }
    }
    wall(c, PALAU, f, half, 0, top, holes); if (e.long < 1) continue;
    // La barandilla del balcón corrido y la balaustrada de arriba.
    for (let k = 0, q = Math.round((e.long + deep * 2) / .17); k <= q; k++) { const m = -half - deep + .05 + (e.long + deep * 2 - .1) * k / q; c.box(IRON, f, m - .011, m + .011, walk, walk + 1.02, deep - .08, deep - .055); } for (const y of [walk + .1, walk + 1]) c.box(IRON, f, -half - deep + .05, half + deep - .05, y, y + .04, deep - .09, deep - .045);
    for (let k = 0, q = Math.round(e.long / .36); k < q; k++) { const p = put(f, -half + e.long * (k + .5) / q, 0, .12); c.loft(PALE, c.spun(p[0], p[2], [[.09, top + .28], [.12, top + .5], [.06, top + 1.05]], 5)); }
    for (let k = 1, q = Math.max(1, Math.round(e.long / 2.7)); k < q; k++) { const m = -half + e.long * k / q, p = put(f, m, 0, .12); c.box(PALE, f, m - .2, m + .2, top + .2, top + 1.32, -.1, .32); c.loft(PALE, c.spun(p[0], p[2], [[.14, top + 1.32], [.07, top + 1.45], [.2, top + 1.62], [.23, top + 1.78], [.14, top + 1.96], [.02, top + 2.05]], 8), true); }
  }
  for (const [x, z] of s.rings[0]!) { c.loft(PALE, c.spun(x, z, [[.4, top + .2], [.4, top + 1.35], [.32, top + 1.4], [.27, top + 1.5], [.03, top + 3.2]], 4, Math.PI / 4 - .25)); }
  hoop(c, WORN, s, [[.07, 0], [.07, 1.1], [.03, 1.2], [0, 1.2]]); hoop(c, WORN, s, cornice(5, .12, .26)); hoop(c, WORN, s, [[0, walk - 1], [.1, walk - .95], [.12, walk - .6], [.3, walk - .5], [.42, walk - .28], [deep - .06, walk - .2], [deep, walk - .12], [deep, walk], [0, walk]]); hoop(c, WORN, s, [[0, top - .75], [.12, top - .7], [.15, top - .4], [.45, top - .22], [.6, top - .1], [.6, top + .02], [.35, top + .1], [.35, top + .28], [-.1, top + .28]]); hoop(c, PALE, s, [[-.1, top + 1.05], [.28, top + 1.05], [.32, top + 1.12], [.28, top + 1.2], [-.1, top + 1.2], [-.1, top + 1.05]]); c.lid(SHADE, s.rings, top + .02);
};
/** El cuerpo central: ventanas de tres luces, galería de arquillos y un alero de madera y teja muy volado. */
const palace = (c: Clay, s: Solid): void => {
  const eave = s.high, arcade = eave - 2.35;
  for (const e of edgesOf(s)) {
    if (e.long < .01) continue; const f = frameOf(e), half = e.long / 2, holes: Spot[][] = [], n = e.long < 3 ? 0 : Math.max(1, Math.round(e.long / 3.7)), w = e.long / Math.max(1, n);
    for (let k = 0; k < n; k++) { const m = -half + w * (k + .5); holes.push(plainWindow(c, f, m, .6, 2.4, 4.3), triple(c, f, m, .72, 5.8, 8.7)); }
    if (n) for (let k = 0, q = Math.round(e.long / 1.3), v = e.long / q; k < q; k++) { const m = -half + v * (k + .5), path = arch(m, v * .33, arcade, arcade + .85, v * .33); holes.push(c.niche(f, path, .6, WORN, DEEP)); c.rim(WORN, f, path.slice(1).concat([path[0]!]), .1, .05); }
    wall(c, PALAU, f, half, 0, eave, holes); if (n) for (let k = 0, q = Math.round(e.long / .75); k < q; k++) { const m = -half + e.long * (k + .5) / q; c.box(BEAM, f, m - .08, m + .08, eave - .3, eave - .08, 0, .85); }
  }
  hoop(c, WORN, s, [[.12, 0], [.12, 1.1], [0, 1.25]]); hoop(c, WORN, s, cornice(5, .1, .24)); hoop(c, WORN, s, cornice(arcade - .35, .14, .24)); hoop(c, BEAM, s, [[0, eave - .08], [1, eave - .08]]); hoop(c, ROOF, s, [[1, eave - .08], [1.05, eave], [-3, eave + 1.7]]); c.lid(ROOF, [inset(s, 3)], eave + 1.68);
};

/** Un monumento: sus caras por materiales. */
export interface Landmark { name: string; faces: Map<Skin, T.BufferGeometry> }
/** Levanta todos los que haya en el mapa. */
export const raise = (d: Place): Landmark[] => {
  const of = (m: Mark): Solid[] => d.solids.filter(s => s.mark === m), out: Landmark[] = [], make = (name: string, work: (c: Clay) => void): void => { const c = makeClay(); work(c); const faces = c.build(); if (faces.size) out.push({ name, faces }); };
  make('palau', c => { for (const s of of('palace')) palace(c, s); for (const s of of('tower')) tower(c, s); });
  return out;
};

/** Las vallas de obra que cierran el mapa: postes, travesaños y albardilla, para que no sean una chapa lisa. */
export const fences = (d: Place): Landmark => {
  const c = makeClay(), STEEL: Look = { skin: 'trim', tone: 0x4a4f50 };
  for (const s of d.solids) if (s.kind === 'fence' && s.high > 3 && s.rings[0]!.length < 7) { for (const e of edgesOf(s)) if (e.long > 1) { const f = frameOf(e), half = e.long / 2, n = Math.max(1, Math.round(e.long / 2.4)); for (let k = 0; k <= n; k++) { const m = Math.max(-half + .05, Math.min(half - .05, -half + e.long * k / n)); c.box(STEEL, f, m - .05, m + .05, 0, s.high, 0, .07); } for (const y of [.12, 1.6, s.high - .16]) c.box(STEEL, f, -half, half, y, y + .08, 0, .045); } hoop(c, STEEL, s, [[0, s.high - .05], [.07, s.high - .03], [.07, s.high + .02], [-.08, s.high + .04]]); }
  return { name: 'vallas', faces: c.build() };
};

/** Dónde da de verdad un tiro: en lo que se ve, que puede estar algo más adentro o más afuera de lo que choca. En las casas solo cuenta si ha dado en la pared, y no en un balcón. */
export const makeSettle = (d: Place, all: Landmark[], fronts: Landmark[] = []) => {
  const homes = fronts.length ? d.solids.filter(fronted).map(s => { const x = s.rings[0]!.map(p => p[0]), z = s.rings[0]!.map(p => p[1]); return { s, x0: Math.min(...x), x1: Math.max(...x), z0: Math.min(...z), z1: Math.max(...z) }; }) : [], street = makeProbe(fronts.flatMap(l => [...l.faces.values()])), within = (r: Spot[], x: number, z: number): boolean => { let on = false; r.forEach(([a, b], i) => { const [p, q] = r[(i + 1) % r.length]!; if (b > z !== q > z && x < (p - a) * (z - b) / (q - b) + a) on = !on; }); return on; };
  const probe = makeProbe(all.flatMap(l => [...l.faces.values()])), boxes = d.solids.filter(s => s.mark && s.mark !== 'basin' && s.mark !== 'plinth').map(s => { const x = s.rings[0]!.map(p => p[0]), z = s.rings[0]!.map(p => p[1]); return [Math.min(...x) - .8, Math.max(...x) + .8, Math.min(...z) - .8, Math.max(...z) + .8] as const; });
  return (from: Vec, p: Vec, normal: Vec): { at: Vec; normal: Vec } | null => {
    if (p[1] < .02) return { at: p, normal }; const long = Math.hypot(p[0] - from[0], p[1] - from[1], p[2] - from[2]) || 1, u: Vec = [(p[0] - from[0]) / long, (p[1] - from[1]) / long, (p[2] - from[2]) / long];
    if (!boxes.some(b => p[0] > b[0] && p[0] < b[1] && p[2] > b[2] && p[2] < b[3])) { const x = p[0] + u[0] * .03, z = p[2] + u[2] * .03; if (!homes.some(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && p[1] > b.s.low && p[1] < b.s.high - .02 && within(b.s.rings[0]!, x, z))) return { at: p, normal }; const hit = street(from, u, Math.max(0, long - .8), long + 2.5); return hit ? { at: [from[0] + u[0] * hit.t, from[1] + u[1] * hit.t, from[2] + u[2] * hit.t], normal: hit.normal } : { at: p, normal }; }
    const hit = probe(from, u, Math.max(0, long - 6), long + 4);
    return hit ? { at: [from[0] + u[0] * hit.t, from[1] + u[1] * hit.t, from[2] + u[2] * hit.t], normal: hit.normal } : p[1] > 5 ? null : { at: p, normal };
  };
};
