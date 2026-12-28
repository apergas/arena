/** Los monumentos de la plaza, levantados sobre su planta real. Las medidas en alto van a ojo por las fotos, salvo las que se citan en docs/plans. Sin pantalla: se prueba en tests/. */
import type * as T from 'three';
import { edgesOf } from '../sim/facade.ts';
import type { Edge } from '../sim/facade.ts';
import type { Vec } from '../sim/map.ts';
import type { Mark, Place, Solid } from '../sim/place.ts';
import { CARVED, arch, between, circle, cornice, frameOf, hoop, inset, makeClay, makeProbe, middle, put, rect, ringAt } from './relief.ts';
import type { Clay, Frame, Look, Skin, Spot } from './relief.ts';
import { fronted } from './front.ts';

const STONE: Look = { skin: 'ashlar', tone: 0xdcd5c9 }, PALE: Look = { skin: 'ashlar', tone: 0xebe4d6 }, SHADE: Look = { skin: 'ashlar', tone: 0x9c8f7a }, DEEP: Look = { skin: 'ashlar', tone: 0x4a4238 }, NIGHT: Look = { skin: 'stucco', tone: 0x1d1a17 };
const ROOF: Look = { skin: 'tile', tone: 0xffffff }, BLUE: Look = { skin: 'glaze', tone: 0x1f3860 }, RIB: Look = { skin: 'glaze', tone: 0xd8d2c2 }, ROSY: Look = { skin: 'stucco', tone: 0xe0b196 }, CREAM: Look = { skin: 'stucco', tone: 0xe6dcc6 };
const carved = (name: Exclude<keyof typeof CARVED, 'size'>, tone = 0xffffff): Look => ({ skin: 'carved', tone, cell: CARVED[name] });

/** Una pared entera, con los huecos que se le quiten. */
const wall = (c: Clay, look: Look, f: Frame, half: number, y0: number, y1: number, holes: Spot[][] = []): void => c.face(look, f, rect(-half, half, y0, y1), holes);
/** Las paredes lisas de un cuerpo y su tapa. */
const shell = (c: Clay, s: Solid, look: Look, top: Look, only: (e: Edge) => boolean = () => true): void => { for (const e of edgesOf(s)) if (e.long > .01 && only(e)) wall(c, look, frameOf(e), e.long / 2, s.low, s.high); c.lid(top, s.rings, s.high); };
const DOME = Array.from({ length: 9 }, (_, k) => k * Math.PI / 18);
/** Una cúpula sobre un anillo, con nervios claros y su linterna. */
const cupola = (c: Clay, ring: Spot[], y: number, high: number, ribs: number, top: number): void => {
  const steps = DOME.map(a => [Math.max(top, Math.cos(a)), y + high * Math.sin(a)] as const), [x, z] = middle(ring); c.loft(BLUE, c.scaled(ring, steps), true); c.lid(BLUE, [ring.map(([a, b]): Spot => [x + (a - x) * top, z + (b - z) * top])], y + high);
  for (let k = 0; k < ribs; k++) { const p = ring[Math.floor(k * ring.length / ribs)]!, far = Math.hypot(p[0] - x, p[1] - z), u = [(p[0] - x) / far, (p[1] - z) / far] as const, w = Math.min(.14, far * .04); for (let i = 1; i < steps.length; i++) { const at = (j: number, s: number): Vec => { const [m, h] = steps[j]!; return [x + u[0] * (far * m + .05) - u[1] * s, h + .04, z + u[1] * (far * m + .05) + u[0] * s]; }, a = (DOME[i - 1]! + DOME[i]!) / 2; c.quad(RIB, [at(i - 1, -w), at(i - 1, w), at(i, w), at(i, -w)], [u[0] * Math.cos(a), Math.sin(a), u[1] * Math.cos(a)], [[0, 0], [1, 0], [1, 1], [0, 1]]); } }
};
const ball = (c: Clay, look: Look, x: number, y: number, z: number, r: number): void => c.loft(look, c.spun(x, z, [-1, -.7, 0, .7, 1].map(k => [r * Math.sqrt(1 - k * k), y + r * k] as const), 8), true);
/** Un pináculo: fuste, gabletes y aguja con su bola. */
const spire = (c: Clay, look: Look, x: number, z: number, r: number, y0: number, y1: number, tip: number): void => { c.loft(look, c.spun(x, z, [[r, y0], [r, y1 - r * .5], [r * 1.35, y1 - r * .2], [r * 1.35, y1], [r * .8, y1 + r * .2], [r * .1, tip]], 8, Math.PI / 8)); ball(c, look, x, tip, z, r * .28); };
/** Un santo: túnica y cabeza. */
const saint = (c: Clay, look: Look, [x, y, z]: Vec, h = 1.5): void => { c.loft(look, c.spun(x, z, [[.17, y - .3], [.24, y - .12], [.2, y], [.15, y + h * .45], [.19, y + h * .72], [.06, y + h * .82]], 7), true); ball(c, look, x, y + h * .91, z, h * .085); };

const girola = (c: Clay, s: Solid): void => {
  const line = s.rings[0]!.slice(0, s.rings[0]!.findIndex(p => Math.hypot(p[0] - 51.32, p[1] - 35.94) < .02) + 1), inner: Spot = [30, 46], F1 = 5.9, F2 = 10.2, top = s.high, outs: Spot[] = [];
  for (let i = 1; i < line.length; i++) {
    const { f, half } = between(line[i - 1]!, line[i]!, inner), long = half * 2; outs.push(f.out); if (long < 1.3) { wall(c, STONE, f, half, 0, top); c.face(STONE, f, rect(-half, half, F2, top), [], -.45, true); continue; }
    // Planta baja: arcos ciegos con su ventana.
    const wide = Math.max(1, Math.round(long / 5.4)), b = long / wide, low: Spot[][] = [];
    for (let k = 0; k < wide; k++) { const m = -half + b * (k + .5), a = b * .41, path = arch(m, a, .7, 2.7, Math.min(a, 2.1)), hole = rect(m - .42, m + .42, 2.3, 3.5); low.push(path); c.reveal(STONE, f, path, 0, -.22); c.face(STONE, f, path, [hole], -.22); c.niche(f, hole, .25, SHADE, carved('casement', 0x8a8a8a), -.22); c.rim(PALE, f, path.slice(1).concat([path[0]!]).filter(p => p[1] >= 2.7), .16, .06); }
    wall(c, STONE, f, half, 0, F1, low);
    // Primera galería, honda y a la sombra; la de arriba, abierta al cielo.
    const n = Math.max(1, Math.round(long / 2.3)), w = long / n, mid: Spot[][] = [], high: Spot[][] = [];
    for (let k = 0; k < n; k++) {
      const m = -half + w * (k + .5), r = w * .385; mid.push(c.niche(f, arch(m, r, F1 + .35, 8.55, r), 1.5, SHADE, DEEP)); const open = arch(m, w * .42, F2 + .5, 12.6, w * .42); high.push(open); c.reveal(STONE, f, open, 0, -.45);
      c.box(PALE, f, m - r, m + r, F1 + 1.25, F1 + 1.38, -.3, -.12); for (let q = 0; q < 5; q++) { const at = put(f, m + r * (q - 2) * .4, 0, -.21); c.loft(PALE, c.spun(at[0], at[2], [[.05, F1 + .35], [.075, F1 + .7], [.04, F1 + 1.25]], 5)); }
      for (const [y0, y1] of [[F1 + .35, 8.6], [F2 + .5, 12.65]] as const) { const at = put(f, m - w / 2, 0, .02); c.column(PALE, at[0], at[2], .12, y0, y1); }
    }
    wall(c, STONE, f, half, F1, F2, mid); wall(c, STONE, f, half, F2, top, high); c.face(SHADE, f, rect(-half, half, F2, top), high, -.45, true); const p = (e: number, d: number): Vec => put(f, e, top + .3, d); c.quad(STONE, [p(-half, 0), p(half, 0), p(half, -.6), p(-half, -.6)], [0, 1, 0], [[0, 0], [long, 0], [long, 1], [0, 1]]); c.face(STONE, f, rect(-half, half, top, top + .3), [], -.6, true);
  }
  for (const [y, d, h] of [[F1 - .3, .3, .4], [F2 - .25, .35, .45], [top - .1, .5, .4]] as const) c.belt(PALE, line, outs, cornice(y, d, h), false); c.belt(PALE, line, outs, [[.08, 0], [.08, .6], [0, .7]], false); c.lid(SHADE, s.rings, F2);
};

/** La fachada de los Apóstoles: portada en embudo, friso de santos, rosetón y gablete. */
const apostles = (c: Clay, nave: Solid, doors: Solid[]): void => {
  const a = nave.rings[0]!;
  const west = a.findIndex((p, i) => i > 4 && Math.hypot(p[0] + 5.73, p[1] - 44.08) < .05), { f, half } = between(a[0]!, a[west]!, [20, 60]), sOf = (p: Spot): number => (p[0] - f.at[0]) * f.out[1] - (p[1] - f.at[1]) * f.out[0], dOf = (p: Spot): number => (p[0] - f.at[0]) * f.out[0] + (p[1] - f.at[1]) * f.out[1];
  const right = doors[0]!.rings[0]![7]!, left = doors[1]!.rings[0]![1]!, front = between(right, left, [20, 60]), g = front.f, H = front.half, centre = sOf(g.at), step = dOf(g.at), wide = 3.5, tight = 1.75, deep = 2.6;
  const mark = (d: number): number => wide - (wide - tight) * d / deep, path = (d: number, over = 0): Spot[] => { const k = d / deep, w = mark(d) + over; return arch(0, w, 0, 4.2, (5.6 - 2 * k) * (w / mark(d)), 9); };
  // El embudo, en ocho arcos que entran cada uno un poco más que el de fuera.
  const N = 8; for (let k = 0; k < N; k++) { const d0 = deep * k / N, d1 = deep * (k + 1) / N, big = path(d0 + .16), small = path(d1 + .16); const p = big.slice(1).concat([big[0]!]), q = small.slice(1).concat([small[0]!]); if (k === 0) c.face(STONE, g, [...path(0).slice(1), path(0)[0]!, ...p.slice().reverse()], [], 0); c.reveal(k % 2 ? SHADE : STONE, g, p, -d0, -d1, false, true); if (k < N - 1) for (let i = 1; i < p.length; i++) c.face(k % 2 ? STONE : PALE, g, [q[i - 1]!, p[i - 1]!, p[i]!, q[i]!], [], -d1); }
  const back = path(deep), leaf = rect(-tight - .15, tight + .15, 0, 4.2); c.face(carved('door'), g, leaf, [], -deep); c.face(carved('tympanum'), g, [[-tight - .15, 4.2], [tight + .15, 4.2], ...back.slice(3, -1).map(([s, y]): Spot => [s * 1.09, y + .1])], [], -deep + .001); c.box(PALE, g, -tight, tight, 4.1, 4.35, -deep, -deep + .12);
  for (const side of [-1, 1]) for (const d of [.45, 1.1, 1.75]) saint(c, PALE, put(g, side * (mark(d) - .06), 2.5, -d + .1));
  wall(c, STONE, g, H, 0, 12, [path(0)]); c.rim(PALE, g, path(0).slice(1).concat([path(0)[0]!]).filter(p => p[1] >= 4.2), .28, .12); c.face(carved('saints'), g, rect(-H + .1, H - .1, 10.15, 11.7), [], .03); c.box(PALE, g, -H, H, 11.72, 12, 0, .22); c.box(PALE, g, -H, H, 9.95, 10.13, 0, .1);
  // Los dos contrafuertes con su pináculo, y los costados de la portada.
  for (const s of doors) { shell(c, s, STONE, STONE, e => { const p = frameOf(e).at, d = dOf(p); return d > .03 && !(Math.abs(d - step) < .06 && Math.abs(sOf(p) - centre) < H + .02) && !(Math.abs(sOf(p) - centre) < wide && d < step); }); const far = s.rings[0]!.filter(p => dOf(p) > step + .15), [x, z] = middle(far.length ? far : s.rings[0]!); spire(c, PALE, x, z, .55, 12, 13.8, 16.6); }
  // El muro, con el rosetón y su gablete.
  const Y = 15.5, R = 2.85, hole = circle(centre, Y, R), under = rect(centre - H + .2, centre + H - .2, 0, 11.8); wall(c, STONE, f, half, 0, nave.high, [hole, under]); for (const [r0, d0, d1] of [[R, 0, -.2], [R - .2, -.2, -.42]] as const) { c.reveal(PALE, f, circle(centre, Y, r0), d0, d1); if (r0 === R) c.face(PALE, f, circle(centre, Y, R), [circle(centre, Y, R - .2)], -.2); } c.face(carved('rose'), f, circle(centre, Y, R - .2), [], -.42);
  c.rim(PALE, f, [...circle(centre, Y, R), [centre + R, Y]], .22, .12); c.rim(PALE, f, [[centre + 4, 13], [centre, 20.6], [centre - 4, 13]], .34, .28); spire(c, PALE, ...((p: Vec): [number, number] => [p[0], p[2]])(put(f, centre, 0, .1)), .2, 20.4, 21, 22.4);
  c.belt(PALE, [a[0]!, a[west]!], [f.out], cornice(nave.high - .5, .3, .5), false); for (const [s0, s1] of [[-half, -half + 2.4], [half - 2.4, half]] as const) c.box(STONE, f, s0, s1, nave.high, nave.high + .9, -1.2, 0);
  shell(c, nave, STONE, ROOF, e => { const p = frameOf(e).at, s = Math.abs(sOf(p)), d = dOf(p); return !(d > -.12 && s < half) && !(s < half && d > -2 && Math.abs(sOf(p) - centre) < 3); });
};

/** El cimborrio: dos cuerpos de ocho lados, cada uno con su ventanal de tracería. */
const cimborrio = (c: Clay, s: Solid): void => {
  const mid = s.low + 8.6, top = s.high - .7; for (const e of edgesOf(s)) {
    const f = frameOf(e), half = e.long / 2, w = half - 1; for (const [y0, y1] of [[s.low, mid], [mid, top]] as const) { const base = y0 + (y0 === mid ? 1 : 1.5), rise = w * 1.35, path = arch(0, w, base, y1 - 1.1 - rise, rise); c.niche(f, path, .45, PALE, carved('tracery')); wall(c, STONE, f, half, y0, y1, [path]); c.rim(PALE, f, path.slice(1).concat([path[0]!]).filter(p => p[1] > base + 2), .2, .14); c.rim(PALE, f, [[w * .95, y1 - 2.4], [0, y1 + .1], [-w * .95, y1 - 2.4]], .16, .1); }
    wall(c, STONE, f, half, top, s.high); const [x, z] = e.a; c.loft(STONE, c.spun(x, z, [[.62, s.low], [.62, mid - .3], [.5, mid], [.5, top]], 8, Math.PI / 8)); spire(c, PALE, x, z, .32, top, s.high + .3, s.high + 1.3);
  }
  hoop(c, PALE, s, cornice(mid - .25, .3, .45)); hoop(c, PALE, s, cornice(top - .2, .4, .5)); c.loft(ROOF, c.scaled(s.rings[0]!, [[1, s.high], [.02, s.high + 1.4]]));
};

/** El Micalet: cuatro cuerpos, sala de campanas con un ventanal por cara, terraza y espadaña. */
const micalet = (c: Clay, s: Solid): void => {
  const T = [13, 25.5, 36.2] as const; for (const e of edgesOf(s)) {
    if (e.long < .01) continue; const f = frameOf(e), half = e.long / 2, holes: Spot[][] = []; if (e.long > 4) { const path = arch(0, 1.05, 37.4, 43.6, 1.5); holes.push(c.niche(f, path, 1.1, SHADE, NIGHT)); c.rim(PALE, f, path.slice(1).concat([path[0]!]), .22, .1); for (const k of [-1, 1]) holes.push(c.niche(f, arch(k * 2.05, .38, 37.6, 43.4, .6), .22, STONE, STONE)); c.rim(PALE, f, [[1.7, 45], [0, 47.8], [-1.7, 45]], .18, .1); if (half > 2) holes.push(c.niche(f, rect(-.18, .18, 18, 19.4), .4, SHADE, NIGHT)); }
    wall(c, STONE, f, half, s.low, s.high, holes); if (e.long > 1) for (let k = 0, n = Math.max(2, Math.round(e.long / .7)); k < n; k++) { const m = -half + e.long * (k + .5) / n; c.box(PALE, f, m - .1, m + .1, s.high + .5, s.high + 1.3, -.35, -.15); }
  }
  c.lid(SHADE, s.rings, s.high + .02); hoop(c, PALE, s, [[.12, 0], [.12, 1.6], [0, 1.8]]); for (const y of T) hoop(c, PALE, s, cornice(y - .25, .22, .4)); hoop(c, PALE, s, cornice(s.high - .5, .35, .95)); const rail = c.scaled(s.rings[0]!, [[.985, s.high + 1.3], [.985, s.high + 1.5], [.93, s.high + 1.5], [.93, s.high + 1.3]]); c.loft(PALE, rail);
  const [x, z] = middle(s.rings[0]!); let y = s.high; for (const [r, h] of [[2.1, 6], [1.15, 4]] as const) { const ring = ringAt(x, z, r, 6, .3); for (let i = 0; i < 6; i++) { const { f, half } = between(ring[i]!, ring[(i + 1) % 6]!, [x, z]), path = arch(0, half * .5, y + h * .22, y + h * .6, half * .7); c.niche(f, path, half * .6, SHADE, NIGHT); wall(c, STONE, f, half, y, y + h, [path]); spire(c, PALE, ring[i]![0], ring[i]![1], r * .11, y + h - .1, y + h + .4, y + h + 1.3); } c.loft(PALE, c.scaled(ring, [[1.02, y + h - .3], [1.14, y + h], [1.02, y + h + .12], [.5, y + h + .3]])); y += h; }
  spire(c, STONE, x, z, .5, y, y + 1, y + 3.4); c.box(NIGHT, { at: [x, z], out: [0, 1] }, -.04, .04, y + 3.4, y + 4.9, -.04, .04); c.box(NIGHT, { at: [x, z], out: [0, 1] }, -.4, .4, y + 4.2, y + 4.28, -.04, .04);
};

/** La basílica: muro rosado entre pilastras de piedra, dos portadas y balaustrada. */
const basilica = (c: Clay, s: Solid): void => {
  const top = s.high, base = .95, frieze = 10.9, glass = (f: Frame, m: number, w: number, y0: number, y1: number, round = false): Spot[] => { const path = round ? arch(m, w, y0, y1 - w, w) : rect(m - w, m + w, y0, y1); c.niche(f, path, .3, CREAM, carved('casement')); const line = round ? path.slice(1).concat([path[0]!]) : [path[1]!, path[2]!, path[3]!, path[0]!]; c.rim(PALE, f, line, .2, .08); c.box(PALE, f, m - w - .3, m + w + .3, y0 - .16, y0, 0, y0 > 3 ? .16 : .09); return path; };
  for (const e of edgesOf(s)) {
    if (e.long < .01) continue; const f = frameOf(e), half = e.long / 2, west = e.a[0] < 20 && Math.abs(e.out[0]) > .9;
    if (west && e.long > 4.4 && e.long < 4.75) {
      // Portada: puerta entre columnas, frontón y hornacina.
      const door = rect(-1.15, 1.15, 0, 4.3), up = glass(f, 0, .75, 7.3, 9.9, true); c.niche(f, door, .1, PALE, carved('door')); wall(c, PALE, f, half, 0, top, [door, up]); c.rim(PALE, f, [door[1]!, door[2]!, door[3]!, door[0]!], .24, .07);
      for (const k of [-1, 1]) { const p = put(f, k * 1.8, 0, -.08); c.column(CREAM, p[0], p[2], .17, .5, 4.9, 10); c.box(PALE, f, k * 1.8 - .28, k * 1.8 + .28, 0, .5, 0, .1); } c.box(PALE, f, -2.2, 2.2, 4.9, 5.4, 0, .28); c.rim(PALE, f, [[2.2, 5.4], [0, 6.5], [-2.2, 5.4]], .2, .3); c.face(CREAM, f, [[-2.2, 5.4], [2.2, 5.4], [0, 6.5]], [], .06);
    } else {
      const n = Math.max(1, Math.round(e.long / 4.6)), w = e.long / n, holes: Spot[][] = []; if (e.long > 3) for (let k = 0; k < n; k++) { const m = -half + w * (k + .5); holes.push(glass(f, m, .6, 3, 5.4), glass(f, m, .6, 7.2, 9.4)); } wall(c, e.long > 1.2 ? ROSY : PALE, f, half, 0, top, holes);
      if (e.long > 3) for (let k = 0; k <= n; k++) { const m = Math.max(-half + .36, Math.min(half - .36, -half + w * k)); c.box(PALE, f, m - .36, m + .36, base, frieze, 0, .09); c.box(PALE, f, m - .46, m + .46, frieze - .5, frieze, 0, .2); }
    }
    if (e.long > 1) for (let k = 0, q = Math.round(e.long / .42); k < q; k++) { const p = put(f, -half + e.long * (k + .5) / q, 0, -.2); c.loft(PALE, c.spun(p[0], p[2], [[.09, top + .25], [.13, top + .55], [.07, top + 1]], 5)); }
  }
  hoop(c, PALE, s, [[.1, 0], [.1, base - .1], [0, base]]); hoop(c, PALE, s, cornice(frieze, .16, .35)); hoop(c, PALE, s, cornice(top - .75, .6, .75)); hoop(c, PALE, s, [[.02, top], [.02, top + .25], [-.4, top + .25]]); hoop(c, PALE, s, [[-.35, top + 1], [.02, top + 1], [.02, top + 1.2], [-.4, top + 1.2]]); c.lid(ROOF, s.rings, top + .02);
};
const crown = (c: Clay, drum: Solid, dome: Solid, lantern: Solid): void => {
  const y = drum.high, list = edgesOf(drum); list.forEach((e, i) => { const f = frameOf(e), half = e.long / 2, holes: Spot[][] = []; if (i % 4 === 1 && half > .6) holes.push(c.niche(f, arch(0, .45, 14.2, 15.5, .45), .3, CREAM, carved('casement'))); wall(c, ROSY, f, half, 13, y, holes); if (i % 4 === 3) c.box(PALE, f, -.25, .25, 13.2, y - .5, 0, .14); }); hoop(c, PALE, drum, cornice(y - .5, .45, .6));
  // El tejado baja de la cúpula al tambor en dos anillos que no tienen los mismos puntos: se rehace uno con los ángulos del otro.
  const heart = middle(dome.rings[0]!), reach = (r: Spot[], a: number): number => { let far = 0; r.forEach((p, i) => { const q = r[(i + 1) % r.length]!, x = Math.cos(a), z = Math.sin(a), ex = q[0] - p[0], ez = q[1] - p[1], det = ex * z - ez * x; if (Math.abs(det) < 1e-9) return; const px = p[0] - heart[0], pz = p[1] - heart[1], t = (ex * pz - ez * px) / det, u = (x * pz - z * px) / det; if (t > 0 && u >= 0 && u <= 1) far = Math.max(far, t); }); return far; };
  const M = 40, at = (r: Spot[], y0: number, k = 1): Vec[] => Array.from({ length: M }, (_, i) => { const a = i * 2 * Math.PI / M, d = reach(r, a) * k; return [heart[0] + Math.cos(a) * d, y0, heart[1] + Math.sin(a) * d]; }), outer = drum.rings[0]!, inner = dome.rings[0]!;
  c.loft(ROOF, [at(outer, y + .1, 1.02), at(inner, y + 1.1)], true); c.loft(ROSY, [at(inner, y + 1), at(inner, y + 1.9)], true); c.loft(PALE, [at(inner, y + 1.7, 1.01), at(inner, y + 1.95, 1.04), at(inner, y + 2.1, 1)]);
  const ring = at(inner, 0).map((p): Spot => [p[0], p[2]]), L = lantern.rings[0]!, small = Math.max(...L.map(p => Math.hypot(p[0] - heart[0], p[1] - heart[1]))) / 8; cupola(c, ring, y + 2, dome.high - y - 2, 10, Math.min(.36, small));
  for (const e of edgesOf(lantern)) { const f = frameOf(e), half = e.long / 2, path = arch(0, half * .5, lantern.low + .9, lantern.low + 2.9, half * .5); c.niche(f, path, .3, PALE, NIGHT); wall(c, ROSY, f, half, lantern.low - .8, lantern.low + 4, [path]); c.box(PALE, f, -half, -half + .18, lantern.low, lantern.low + 4, 0, .08); }
  hoop(c, PALE, lantern, cornice(lantern.low + 3.6, .35, .5)); cupola(c, L, lantern.low + 4, 1.8, 8, .12); const [x, z] = middle(L); ball(c, RIB, x, lantern.low + 6.1, z, .28); c.box(NIGHT, { at: [x, z], out: [1, 0] }, -.04, .04, lantern.low + 6.3, lantern.low + 8, -.04, .04); c.box(NIGHT, { at: [x, z], out: [1, 0] }, -.4, .4, lantern.low + 7.3, lantern.low + 7.38, -.04, .04);
};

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
  make('catedral', c => {
    for (const s of of('girola')) girola(c, s); const [nave] = of('nave'), doors = of('portal'); if (nave && doors.length === 2) apostles(c, nave, doors); for (const s of of('cimborrio')) cimborrio(c, s);
    for (const s of of('chevet')) { shell(c, s, STONE, ROOF); hoop(c, PALE, s, cornice(s.high - .4, .25, .4)); }
    for (const s of of('turret')) { shell(c, { ...s, high: 21.5 }, STONE, STONE); hoop(c, PALE, s, cornice(21.2, .25, .4)); const [x, z] = middle(s.rings[0]!); c.loft(PALE, c.scaled(s.rings[0]!, [[1, 21.5], [.75, 22.4], [.04, s.high]])); ball(c, PALE, x, s.high, z, .22); for (const p of s.rings[0]!) spire(c, PALE, p[0], p[1], .16, 21.5, 22.3, 23.6); }
  });
  make('capillas', c => { for (const s of of('chapel')) { const y = s.high; for (const e of edgesOf(s)) { const f = frameOf(e), half = e.long / 2, path = arch(0, half * .32, y - 1.9, y - .9, half * .32); c.niche(f, path, .25, PALE, carved('casement')); wall(c, STONE, f, half, 0, y, [path]); } hoop(c, PALE, s, cornice(y - .35, .3, .4)); const [x, z] = middle(s.rings[0]!); cupola(c, s.rings[0]!, y, 3.7, 8, .1); spire(c, PALE, x, z, .3, y + 3.6, y + 4.5, y + 5.6); } });
  make('micalet', c => { for (const s of of('micalet')) micalet(c, s); });
  make('basílica', c => { for (const s of of('basilica')) basilica(c, s); const [a] = of('drum'), [b] = of('dome'), [l] = of('lantern'); if (a && b && l) crown(c, a, b, l); });
  make('palau', c => { for (const s of of('palace')) palace(c, s); for (const s of of('tower')) tower(c, s); });
  make('fuente', c => { for (const s of of('plinth')) { shell(c, s, SHADE, SHADE); hoop(c, PALE, s, [[0, s.high - .22], [.1, s.high - .16], [.1, s.high - .02], [0, s.high]]); } for (const p of d.props) if (p.kind === 'girl') c.loft(PALE, c.spun(p.at[0], p.at[1], [[.34, .6], [.34, .95], [.27, 1.02], [.27, 1.08], [.01, 1.08]], 10)); });
  return out;
};

/** Las terrazas de piedra: murete, albardilla y suelo de losas. En la de l'Almoina, el lucernario: una lámina de agua sobre cristal que deja ver las ruinas. */
export const museum = (d: Place, decks: Solid[]): Landmark => {
  const c = makeClay(), floor: Look = { skin: 'marble', tone: 0xc9b9a6 }, STEEL: Look = { skin: 'trim', tone: 0x4a4f50 }; for (const s of decks) {
    const y = s.high; for (const e of edgesOf(s)) if (e.long > .01) wall(c, STONE, frameOf(e), e.long / 2, 0, y); hoop(c, PALE, s, [[0, y - .17], [.06, y - .14], [.07, y - .03], [.04, y], [-.42, y + .002]]); c.lid(floor, [inset(s, .4), ...s.rings.slice(1)], y);
    const [x, z] = [66, 6], a = s.rings[0]!; let on = false; a.forEach(([p, q], i) => { const [u, v] = a[(i + 1) % a.length]!; if (q > z !== v > z && x < (u - p) * (z - q) / (v - q) + p) on = !on; }); if (!on) continue;
    const f: Frame = { at: [x, z], out: [-.98, .199] }, W = 6, D = 3.2, at = (s0: number, d0: number, h: number): Vec => put(f, s0, y + h, d0), slab = (look: Look, s0: number, s1: number, d0: number, d1: number, h: number): void => c.quad(look, [at(s0, d0, h), at(s1, d0, h), at(s1, d1, h), at(s0, d1, h)], [0, 1, 0], [[s0, d0], [s1, d0], [s1, d1], [s0, d1]]);
    slab({ skin: 'glaze', tone: 0x1d3f45 }, -W, W, -D, D, .012); for (const [s0, s1, d0, d1] of [[-5, -4.6, -2.6, 1.4], [-5, -1.8, 1, 1.4], [-2.2, -1.8, -.6, 1.4], [-3.4, -.6, -2.6, -2.2], [.2, .6, -2.8, 2.6], [.6, 3.4, .4, .8], [3, 3.4, -1.9, .8], [4.2, 5.4, -2.4, -1.2], [1.4, 2.2, 1.7, 2.5], [4.4, 5, 1.2, 2.6]] as const) slab({ skin: 'glaze', tone: 0x4d6460 }, s0, s1, d0, d1, .016); slab({ skin: 'glass', tone: 0xffffff }, -W, W, -D, D, .05); for (const k of [-1, 1]) { c.box(PALE, f, -W - .35, W + .35, y, y + .09, k * (D + .17) - .18, k * (D + .17) + .18); c.box(PALE, f, k * (W + .17) - .18, k * (W + .17) + .18, y, y + .09, -D, D); slab(PALE, -W - .35, W + .35, k * (D + .17) - .18, k * (D + .17) + .18, .09); slab(PALE, k * (W + .17) - .18, k * (W + .17) + .18, -D, D, .09); } for (let k = 1; k < 6; k++) slab(STEEL, -W + k * 2 - .03, -W + k * 2 + .03, -D, D, .056); for (const k of [-1, 0, 1]) slab(STEEL, -W, W, k * 1.6 - .03, k * 1.6 + .03, .057);
  }
  // Las vallas de obra que cierran el mapa: postes, travesaños y albardilla, para que no sean una chapa lisa.
  for (const s of d.solids) if (s.kind === 'fence' && s.high > 3 && s.rings[0]!.length < 7) { for (const e of edgesOf(s)) if (e.long > 1) { const f = frameOf(e), half = e.long / 2, n = Math.max(1, Math.round(e.long / 2.4)); for (let k = 0; k <= n; k++) { const m = Math.max(-half + .05, Math.min(half - .05, -half + e.long * k / n)); c.box(STEEL, f, m - .05, m + .05, 0, s.high, 0, .07); } for (const y of [.12, 1.6, s.high - .16]) c.box(STEEL, f, -half, half, y, y + .08, 0, .045); } hoop(c, STEEL, s, [[0, s.high - .05], [.07, s.high - .03], [.07, s.high + .02], [-.08, s.high + .04]]); }
  return { name: 'terrazas', faces: c.build() };
};

/** Dónde da de verdad un tiro: en lo que se ve, que puede estar algo más adentro o más afuera de lo que choca. En las casas solo cuenta si ha dado en la pared, y no en un balcón. */
export const makeSettle = (d: Place, all: Landmark[], fronts: Landmark[] = []) => {
  const homes = fronts.length ? d.solids.filter(fronted).map(s => { const x = s.rings[0]!.map(p => p[0]), z = s.rings[0]!.map(p => p[1]); return { s, x0: Math.min(...x), x1: Math.max(...x), z0: Math.min(...z), z1: Math.max(...z) }; }) : [], street = makeProbe(fronts.flatMap(l => [...l.faces.values()])), within = (r: Spot[], x: number, z: number): boolean => { let on = false; r.forEach(([a, b], i) => { const [p, q] = r[(i + 1) % r.length]!; if (b > z !== q > z && x < (p - a) * (z - b) / (q - b) + a) on = !on; }); return on; };
  const probe = makeProbe(all.flatMap(l => [...l.faces.values()])), boxes = d.solids.filter(s => s.mark).map(s => { const x = s.rings[0]!.map(p => p[0]), z = s.rings[0]!.map(p => p[1]); return [Math.min(...x) - .8, Math.max(...x) + .8, Math.min(...z) - .8, Math.max(...z) + .8] as const; });
  return (from: Vec, p: Vec, normal: Vec): { at: Vec; normal: Vec } | null => {
    if (p[1] < .02) return { at: p, normal }; const long = Math.hypot(p[0] - from[0], p[1] - from[1], p[2] - from[2]) || 1, u: Vec = [(p[0] - from[0]) / long, (p[1] - from[1]) / long, (p[2] - from[2]) / long];
    if (!boxes.some(b => p[0] > b[0] && p[0] < b[1] && p[2] > b[2] && p[2] < b[3])) { const x = p[0] + u[0] * .03, z = p[2] + u[2] * .03; if (!homes.some(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && p[1] > b.s.low && p[1] < b.s.high - .02 && within(b.s.rings[0]!, x, z))) return { at: p, normal }; const hit = street(from, u, Math.max(0, long - .8), long + 2.5); return hit ? { at: [from[0] + u[0] * hit.t, from[1] + u[1] * hit.t, from[2] + u[2] * hit.t], normal: hit.normal } : { at: p, normal }; }
    const hit = probe(from, u, Math.max(0, long - 6), long + 4);
    return hit ? { at: [from[0] + u[0] * hit.t, from[1] + u[1] * hit.t, from[2] + u[2] * hit.t], normal: hit.normal } : p[1] > 5 ? null : { at: p, normal };
  };
};
