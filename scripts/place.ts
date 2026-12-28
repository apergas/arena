/** Prepara el mapa de Valencia con los datos de OpenStreetMap: node scripts/place.ts [--bajar]. Mismos datos y misma semilla, mismo fichero. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { around, covers, tidy } from '../sim/blocks.ts';
import { wall } from '../sim/game.ts';
import type { ItemKind } from '../sim/items.ts';
import type { Vec } from '../sim/map.ts';
import { makeNav, nearest, survey } from '../sim/nav.ts';
import { makePlace } from '../sim/place.ts';
import { PROP, plot } from '../sim/place.ts';
import type { Place, Prop, Solid } from '../sim/place.ts';
import { edgesOf } from '../sim/facade.ts';

type Ring = [number, number][];
interface Geo { lat: number; lon: number }
export interface Element { type: 'node' | 'way' | 'relation'; id: number; lat?: number; lon?: number; tags?: Record<string, string>; geometry?: Geo[]; members?: { type: string; role: string; geometry?: Geo[] }[] }
/** `half`: medio lado de la zona de juego. `far`: hasta dónde se dibuja más allá. */
export interface Plan { name: string; centre: Geo; half: number; far: number; seed: number; date: string }
/** Entre la fuente del Turia y la puerta de los Apóstoles. */
const VALENCIA = { name: 'Valencia', centre: { lat: 39.476275, lon: -.375195 }, half: 75, far: 100, seed: 42 };
/** El que une la basílica con la catedral por encima de la calle. */
const ARCHES = [1287107024];
/** Barandillas de l'Almoina: dejan un foso de metro y medio en el que un bot no se sabe mover. */
const RAILS = [809242078, 1285627910, 1285627911];
/** Alturas y colores que no están en los datos, a ojo por las fotos de la plaza: las casas del lado oeste y la Casa Vestuari. */
const SEEN: Record<number, { high: number; tone?: number }> = { 414793963: { high: 24, tone: 0xd6b48c }, 414793978: { high: 17, tone: 0xe2b765 }, 414793969: { high: 17, tone: 0xe6d3ac }, 624143436: { high: 14 } };
/** Las farolas de la plaza tampoco están: sitios aproximados, por las fotos. */
const LAMPS: [number, number][] = [[-31, -13], [-31, 3], [-27, 19], [13, -15], [12, 3], [8, 17], [-9, 21], [-20, -40], [8, -34]];
const FLOOR = 3, FENCE = 3.2, TERRACE = { under: 1.6, high: 1.2 }, THIN = { wall: [.35, 1], hedge: [.8, .9], fence: [.12, 2] } as const;

const inside = (r: Ring, x: number, z: number): boolean => { let on = false; r.forEach(([a, b], i) => { const [c, d] = r[(i + 1) % r.length]!; if (b > z !== d > z && x < (c - a) * (z - b) / (d - b) + a) on = !on; }); return on; };
const area = (r: Ring): number => Math.abs(r.reduce((s, [x, z], i) => { const [p, q] = r[(i + 1) % r.length]!; return s + x * q - p * z; }, 0)) / 2;
const dice = (n: number, seed: number): number => { let t = Math.imul(n ^ seed * 0x9e3779b1, 0x85ebca6b); t = Math.imul(t ^ t >>> 13, 0xc2b2ae35); return ((t ^ t >>> 16) >>> 0) / 4294967296; };
const number = (v: string | undefined): number | null => { const n = parseFloat(v ?? ''); return Number.isFinite(n) && n >= 0 ? n : null; };
const cm = (v: number): number => Math.round(v * 100) / 100 + 0;

/** Coloca farolas, bancos, terrazas y contenedores donde dejan pasar. Los bancos y los bares son los de los datos; lo demás, a ojo. */
const dress = ({ half, seed }: Plan, solids: Solid[], poles: Place['poles'], benches: [number, number][], bars: [number, number][]): Prop[] => {
  const out: Prop[] = [], near = solids.filter(s => s.play && s.low < 3), sides = near.filter(s => s.kind === 'house' || s.kind === 'stone').flatMap(edgesOf), within = (p: [number, number], m: number): boolean => Math.max(...p.map(Math.abs)) < half - m;
  /** Lo más cercano a un punto: a qué distancia y qué lado es. */
  const gap = ([x, z]: [number, number], list = sides) => { let far = Infinity, edge = list[0]!; for (const e of list) { const u = (e.b[0] - e.a[0]) / e.long, v = (e.b[1] - e.a[1]) / e.long, k = Math.max(0, Math.min(e.long, (x - e.a[0]) * u + (z - e.a[1]) * v)), d = Math.hypot(x - e.a[0] - u * k, z - e.a[1] - v * k); if (d < far) { far = d; edge = e; } } return { far, edge }; };
  const every = near.flatMap(edgesOf), buried = ([x, z]: [number, number]): boolean => near.some(s => inside(s.rings[0]!, x, z)), apart = (p: [number, number], m: number): boolean => [...poles.map(o => o.at), ...out.map(o => o.at)].every(o => Math.hypot(o[0] - p[0], o[1] - p[1]) > m);
  const turn = (e: { a: [number, number]; b: [number, number] }): number => cm(Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]));
  const free = (p: [number, number], m: number): boolean => within(p, 3) && !buried(p) && gap(p, every).far > m;
  if (!sides.length) return out;
  if (half === VALENCIA.half) for (const at of LAMPS) if (free(at, 1.2) && apart(at, 1.5)) poles.push({ at, kind: 'lamp' });
  for (const at of benches) if (free(at, 1.1) && apart(at, .9)) out.push({ kind: 'bench', at, yaw: turn(gap(at).edge) });
  // Una terraza por bar, a tres metros y medio de la fachada, solo donde sobra sitio al otro lado.
  for (const bar of bars) { const { edge: e } = gap(bar), u = [(e.b[0] - e.a[0]) / e.long, (e.b[1] - e.a[1]) / e.long] as const, s = (bar[0] - e.a[0]) * u[0] + (bar[1] - e.a[1]) * u[1]; for (const k of [-1, 0, 1]) { const at = [cm(e.a[0] + u[0] * (s + k * 3.6) + e.out[0] * 3.6), cm(e.a[1] + u[1] * (s + k * 3.6) + e.out[1] * 3.6)] as [number, number], over: [number, number] = [at[0] + e.out[0] * 5, at[1] + e.out[1] * 5]; if (free(at, 2.6) && free(over, 1) && apart(at, 3)) out.push({ kind: 'table', at, yaw: turn(e) }); } }
  // Contenedores pegados a la pared en calles anchas, lejos de la plaza y entre sí.
  sides.forEach((e, i) => { if (e.long < 6) return; const k = .25 + dice(i, seed + 9) * .5, at = [cm(e.a[0] + (e.b[0] - e.a[0]) * k + e.out[0] * .75), cm(e.a[1] + (e.b[1] - e.a[1]) * k + e.out[1] * .75)] as [number, number], over: [number, number] = [at[0] + e.out[0] * 3.4, at[1] + e.out[1] * 3.4]; if (Math.hypot(at[0] + 8, at[1] + 5) > 42 && free(at, .7) && free(over, .9) && out.every(o => o.kind !== 'bin' || Math.hypot(o.at[0] - at[0], o.at[1] - at[1]) > 22) && apart(at, 2.5)) out.push({ kind: 'bin', at, yaw: turn(e) }); });
  return out.filter(p => Math.max(...plot(p.at, p.yaw, PROP[p.kind].half[0], PROP[p.kind].half[1]).flat().map(Math.abs)) < half - 1);
};

/** De los datos al mapa, sin sitios donde aparecer todavía. */
export const convert = (all: Element[], plan: Plan): Place => {
  const { centre, half, far, seed } = plan, east = 111320 * Math.cos(centre.lat * Math.PI / 180), north = 110950, list = [...all].sort((a, b) => a.id - b.id);
  const spot = (p: Geo): [number, number] => [cm((p.lon - centre.lon) * east), cm(-(p.lat - centre.lat) * north)];
  /** Contornos cerrados de un elemento, cada uno con sus patios. */
  const shapes = (e: Element): Ring[][] => {
    const ring = (g: Geo[]): Ring => tidy(g.map(spot).slice(0, -1)), closed = (g?: Geo[]): g is Geo[] => !!g && g.length > 3 && g[0]!.lat === g.at(-1)!.lat && g[0]!.lon === g.at(-1)!.lon;
    if (e.type === 'way') return closed(e.geometry) ? [[ring(e.geometry)]] : [];
    const ways = (e.members ?? []).filter(m => m.type === 'way' && closed(m.geometry)), holes = ways.filter(m => m.role === 'inner').map(m => ring(m.geometry!));
    return ways.filter(m => m.role !== 'inner').map(m => { const o = ring(m.geometry!); return [o, ...holes.filter(h => inside(o, ...h[0]!))]; });
  };
  const span = (r: Ring): [number, number, number, number] => [Math.min(...r.map(p => p[0])), Math.max(...r.map(p => p[0])), Math.min(...r.map(p => p[1])), Math.max(...r.map(p => p[1]))];
  const touches = (r: Ring, h: number): boolean => { const [a, b, c, d] = span(r); return b > -h && a < h && d > -h && c < h; };
  const mid = (r: Ring): [number, number] => { const [a, b, c, d] = span(r); return [(a + b) / 2, (c + d) / 2]; };
  const height = (t: Record<string, string>): number | null => { const l = number(t['building:levels']); return number(t.height) ?? (l === null ? null : l * FLOOR); }, floor = (t: Record<string, string>): number => number(t.min_height) ?? (number(t['building:min_level']) ?? 0) * FLOOR;
  const solids: Solid[] = [], poles: Place['poles'] = [], benches: [number, number][] = [], bars: [number, number][] = [], areas: Place['areas'] = []; let guessed = 0;
  const add = (rings: Ring[], low: number, high: number, kind: Solid['kind'], plain = false, tone?: number): void => { if (rings[0]!.length > 2 && high > low && touches(rings[0]!, half + far)) solids.push({ rings, low: cm(low), high: cm(high), kind, walk: low === 0 && high <= 1.6 && kind !== 'fence' && (kind !== 'hedge' || area(rings[0]!) > 4), play: touches(rings[0]!, half + 1), ...(plain && { plain }), ...(tone !== undefined && { tone }) }); };

  const parts = list.filter(e => e.type !== 'node' && e.tags?.['building:part']).flatMap(e => shapes(e).map(rings => ({ id: e.id, rings, low: floor(e.tags!), high: height(e.tags!) }))), old = (t: Record<string, string>): boolean => ['church', 'cathedral', 'historic', 'government', 'bell_tower'].includes(t.building ?? '') || 'historic' in t;
  const stone: Ring[] = [], holy: Ring[] = [];
  for (const e of list) if (e.type !== 'node' && e.tags?.building && e.tags.building !== 'no') for (const rings of shapes(e)) {
    const t = e.tags, kind = old(t) ? 'stone' : 'house'; const plain = ['church', 'cathedral', 'bell_tower', 'chapel'].includes(t.building!) || 'building' in t && t.amenity === 'place_of_worship'; if (kind === 'stone') stone.push(rings[0]!); if (plain) holy.push(rings[0]!);
    // El arco puede venir dentro del contorno del edificio, como un saliente: se le quita, y queda solo su parte de arriba.
    for (const p of parts) if (ARCHES.includes(p.id)) for (const same = (q: [number, number]): boolean => p.rings[0]!.some(r => Math.hypot(r[0] - q[0], r[1] - q[1]) < .02), r = rings[0]!, n = r.length; ;) { const at = r.findIndex((q, i) => same(q) && !same(r[(i + n - 1) % n]!)); if (at < 0) break; let run = 1; while (run < n && same(r[(at + run) % n]!)) run++; if (run > 2) { const drop = new Set(Array.from({ length: run - 2 }, (_, k) => (at + 1 + k) % n)); rings[0] = r.filter((_, i) => !drop.has(i)); } break; }
    // Un arco sobre la calle: el edificio entero es una parte que no llega al suelo, y se pasa por debajo.
    const arch = parts.find(p => p.low > 0 && inside(rings[0]!, ...mid(p.rings[0]!)) && area(p.rings[0]!) > area(rings[0]!) * .9); if (arch) { add(rings, arch.low, arch.high ?? arch.low + FLOOR, kind, true); continue; }
    // Sin altura propia, la de su parte más baja; y si no tiene partes, unas cuantas plantas.
    const own = parts.filter(p => p.low === 0 && p.high !== null && inside(rings[0]!, ...mid(p.rings[0]!))).map(p => p.high!), known = SEEN[e.id]?.high ?? height(t) ?? (own.length ? Math.min(...own) : null); if (known === null) guessed++;
    // Lo que no llega a una planta es una terraza: se sube de un salto, y sin patios de los que no se podría salir.
    if (known !== null && known <= TERRACE.under && floor(t) === 0) { add([rings[0]!], 0, TERRACE.high, kind); continue; }
    if (t.building === 'roof') add(rings, Math.max(2.6, (known ?? 3) - .3), known ?? 3, kind); else add(rings, floor(t), known ?? (3 + Math.floor(dice(e.id, seed) * 3)) * FLOOR, kind, plain, SEEN[e.id]?.tone);
  }
  for (const p of parts) if (p.high !== null) { const within = (list: Ring[]): boolean => list.some(r => inside(r, ...mid(p.rings[0]!))); add(p.rings, p.low, p.high, within(stone) ? 'stone' : 'house', within(holy)); }
  for (const e of list) {
    const t = e.tags; if (!t) continue;
    if (e.type === 'node') {
      const at = spot({ lat: e.lat!, lon: e.lon! }), kind = t.natural === 'tree' ? 'tree' : t.highway === 'street_lamp' ? 'lamp' : null; if (Math.max(Math.abs(at[0]), Math.abs(at[1])) > half + far) continue;
      if (kind) poles.push({ at, kind }); else if (t.amenity === 'bench') benches.push(at); else if (['bar', 'cafe', 'restaurant'].includes(t.amenity ?? '')) bars.push(at); continue;
    }
    // La fuente: un vaso al que se puede subir y, dentro, el grupo de figuras.
    if (t.amenity === 'fountain') { for (const r of shapes(e)) { const [a, b] = span(r[0]!); if (b - a > 10) { add(r, 0, .7, 'stone', true); areas.push({ rings: r, kind: 'water' }); } else if (b - a > 3) add(r, 0, 2.6, 'fence'); } continue; }
    const kind = t.place === 'square' || t.highway === 'pedestrian' && t.area === 'yes' ? 'square' : t.leisure === 'garden' || t.leisure === 'park' || t.landuse === 'grass' ? 'garden' : null; if (kind) for (const rings of shapes(e)) if (touches(rings[0]!, half + far)) areas.push({ rings, kind });
    if (!(t.barrier! in THIN) || e.type !== 'way' || RAILS.includes(e.id)) continue;
    // Un parterre con seto alrededor es macizo: se sube encima en vez de caer dentro.
    if (t.barrier === 'hedge' && shapes(e).length) { for (const rings of shapes(e)) add(rings, 0, number(t.height) ?? THIN.hedge[1], 'hedge'); continue; }
    const sort = t.barrier as keyof typeof THIN, [wide, tall] = THIN[sort], line = e.geometry!.map(spot);
    for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1]!, line[i]!], n = Math.hypot(b[0] - a[0], b[1] - a[1]); if (n < .15 || Math.max(...a.map(Math.abs), ...b.map(Math.abs)) > half + 5) continue; const x = (b[0] - a[0]) / n * wide / 2, z = (b[1] - a[1]) / n * wide / 2; add([[[a[0] - x + z, a[1] - z - x], [b[0] + x + z, b[1] + z - x], [b[0] + x - z, b[1] + z + x], [a[0] - x - z, a[1] - z + x]].map(p => p.map(cm)) as Ring], 0, number(t.height) ?? tall, sort === 'wall' ? 'stone' : sort); }
  }
  // Donde no hay edificio en el borde, una valla de obra.
  const walls = solids.filter(s => s.play && s.low === 0 && s.high >= FENCE), full = (x: number, z: number): boolean => walls.some(s => inside(s.rings[0]!, x, z) && !s.rings.slice(1).some(h => inside(h, x, z)));
  for (const [axis, sign] of [[0, -1], [0, 1], [1, -1], [1, 1]] as const) {
    let from: number | null = null; const at = sign * (half - .15), point = (s: number, off: number): [number, number] => axis === 0 ? [cm(at + off), cm(s)] : [cm(s), cm(at + off)];
    for (let k = 0; k <= half * 4; k++) { const s = -half + k / 2, free = k < half * 4 && !full(...point(s, 0)); if (free) from ??= s; else if (from !== null) { const a = from - .5, b = s + .1; from = null; add([[point(a, -.1), point(b, -.1), point(b, .1), point(a, .1)]], 0, FENCE, 'fence'); } }
  }
  return { name: plan.name, centre, half, date: plan.date, credit: '© OpenStreetMap contributors, ODbL 1.0', guessed, solids, poles, props: dress(plan, solids, poles, benches, bars), areas, spawns: [], items: [] };
};

/** Reparte apariciones y objetos: siempre lo más lejos posible, andando, de lo ya puesto. */
export const furnish = (d: Place): { place: Place; reach: number } => {
  const arena = makePlace(d), nav = makeNav(arena), blocks = arena.blocks!, home = nearest(nav, [0, 0, 0]), first = survey(nav, home).cost;
  const room = nav.at.map((p, i) => i).filter(i => { const [x, y, z] = nav.at[i]!; return y < .01 && Number.isFinite(first[i]!) && Math.max(Math.abs(x), Math.abs(z)) < d.half - 5 && !around(blocks, x, z).some(b => covers(b, x, z, 1.3)); });
  const gap = new Float64Array(nav.at.length).fill(Infinity), used: number[] = [];
  const put = (i: number): number => { used.push(i); const { cost } = survey(nav, i); cost.forEach((c, k) => { gap[k] = Math.min(gap[k]!, c); }); if (!Number.isFinite(cost[home]!)) throw new Error(`Desde ${nav.at[i]!.join(' ')} no se vuelve al centro`); return i; };
  const next = (): number => put(room.reduce((a, b) => gap[b]! > gap[a]! ? b : a)), at = (i: number): Vec => nav.at[i]!.map((v, k) => k === 1 ? 0 : cm(v)) as Vec;
  put(home); used.length = 0;
  const spawns = Array.from({ length: 8 }, next).map(i => {
    const p = at(i); let yaw = 0, long = 0; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, { t } = wall([p[0], 1.6, p[2]], [-Math.sin(a), 0, -Math.cos(a)], [], 120, blocks); if (t > long) { long = t; yaw = a; } } return { at: p, yaw: cm(yaw) };
  });
  const items = (['smg', 'shotgun', 'smg', 'shotgun', 'armour', 'big', 'small', 'small', 'small', 'small', 'small', 'small'] as ItemKind[]).map(kind => ({ kind, at: at(next()) }));
  return { place: { ...d, spawns, items }, reach: first.filter(Number.isFinite).length / nav.at.length };
};

if (import.meta.main) {
  const root = join(import.meta.dirname, '..'), dir = join(root, 'assets/source/valencia'), file = join(dir, 'osm.json'), { centre: c } = VALENCIA;
  if (process.argv.includes('--bajar')) {
    const y = (VALENCIA.half + VALENCIA.far + 25) / 110950, x = y / Math.cos(c.lat * Math.PI / 180), box = [c.lat - y, c.lon - x, c.lat + y, c.lon + x].map(v => v.toFixed(5));
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': 'arena-map-script/1.0' }, body: new URLSearchParams({ data: `[out:json][timeout:50];(nwr(${box}););out body geom;` }), signal: AbortSignal.timeout(70000) });
    if (!r.ok) throw new Error(`Overpass responde ${r.status}: no se ha cambiado nada`); const text = await r.text(); JSON.parse(text); mkdirSync(dir, { recursive: true }); writeFileSync(file, text);
  }
  const data = JSON.parse(readFileSync(file, 'utf8')) as { osm3s: { timestamp_osm_base: string }; elements: Element[] };
  const { place, reach } = furnish(convert(data.elements, { ...VALENCIA, date: data.osm3s.timestamp_osm_base.slice(0, 10) })), arena = makePlace(place), out = join(root, 'assets/valencia.json');
  writeFileSync(out, JSON.stringify(place) + '\n');
  for (const e of data.elements) if (e.tags?.tunnel || e.tags?.bridge) { const g = e.geometry?.[0]; if (g && Math.abs(g.lat - c.lat) * 110950 < VALENCIA.half && Math.abs(g.lon - c.lon) * 85900 < VALENCIA.half) console.log('se deja fuera', e.id, e.tags.tunnel ? 'un paso cubierto' : 'un puente'); }
  console.log(`${place.solids.length} cuerpos, ${place.solids.filter(s => s.play).length} en juego y ${arena.blocks!.length} bloques; ${place.guessed} edificios sin altura conocida; se llega al ${(reach * 100).toFixed(1)} % de los puntos; ${(readFileSync(out).length / 1e3).toFixed(0)} kB`);
}
