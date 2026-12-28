/** Monta un mapa sacado de un sitio real a partir de los datos que prepara `scripts/place.ts`. */
import { around, covers, cutBlocks } from './blocks.ts';
import type { ItemKind } from './items.ts';
import type { Arena, Block, Kind, Spawn, Vec } from './map.ts';

type Ring = [number, number][];
/** Un cuerpo con su planta: contorno y patios. `play` dice si está en la zona de juego o solo se ve. */
export interface Solid { rings: Ring[]; low: number; high: number; kind: Kind; walk: boolean; play: boolean }
export interface Pole { at: [number, number]; kind: 'tree' | 'lamp' }
export interface Place {
  name: string; centre: { lat: number; lon: number }; half: number; date: string; credit: string; /** Edificios cuya altura no consta. */ guessed: number;
  solids: Solid[]; poles: Pole[]; benches: [number, number][]; areas: { rings: Ring[]; kind: 'square' | 'garden' | 'road' }[]; spawns: Spawn[]; items: { kind: ItemKind; at: Vec }[];
}

/** Grueso y alto de lo que choca de un árbol y de una farola. */
export const POLE = { tree: { half: .2, high: 3 }, lamp: { half: .16, high: 4.5 } };
/** Un saliente menor que esto entre dos fachadas vecinas no para a nadie. */
const JOG = .2;

/** Cierra las juntas entre edificios pegados: donde sigue habiendo pared al otro lado, ni empuja ese lado ni para esa esquina. */
export const seam = (blocks: Block[]): Block[] => {
  const full = (b: Block, x: number, z: number): boolean => around(blocks, x, z).some(o => o !== b && o.low <= b.low + .3 && o.high >= Math.min(b.high, 2.5) - .05 && covers(o, x, z, 0));
  return blocks.map(b => {
    const open = b.open.map((on, i) => {
      if (!on) return false; const p = b.base[i]!, q = b.base[(i + 1) % b.base.length]!, s = b.sides[i]!, long = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(2, Math.ceil(long / .1)); let free = 0;
      for (let k = 0; k < n; k++) { const f = (k + .5) / n; if (!full(b, p[0] + (q[0] - p[0]) * f + s.x * .04, p[1] + (q[1] - p[1]) * f + s.z * .04)) free += long / n; } return free > Math.min(JOG, long * .5);
    });
    const tips = b.tips.filter(t => {
      const v = b.base.find(p => p[t.axis === 0 ? 0 : 1] === t.at); if (!v) return false;
      for (const r of [.06, JOG]) for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12, dx = Math.cos(a) * r, dz = Math.sin(a) * r; if ((t.axis === 0 ? dx : dz) * t.sign > .01 && full(b, v[0] + dx, v[1] + dz)) return false; } return true;
    });
    return { ...b, open, tips, sides: b.sides.map((s, i) => ({ ...s, open: open[i]! })) };
  });
};

export const makePlace = (d: Place): Arena => {
  const H = d.half + 1, blocks = d.solids.filter(s => s.play).flatMap(s => cutBlocks(s.rings, s.low, s.high, s.kind, s.walk));
  for (const { at: [x, z], kind } of d.poles) if (Math.max(Math.abs(x), Math.abs(z)) < H) { const { half: r, high } = POLE[kind]; blocks.push(...cutBlocks([Array.from({ length: 8 }, (_, k): [number, number] => [x + r * Math.cos((k + .5) * Math.PI / 4), z + r * Math.sin((k + .5) * Math.PI / 4)])], 0, high, kind === 'tree' ? 'trunk' : 'fence', false)); }
  return { boxes: [{ kind: 'floor', min: [-H, -1, -H], max: [H, 0, H] }], blocks: seam(blocks), pads: [], spawns: d.spawns, items: d.items, half: d.half, top: 90, sky: true };
};
