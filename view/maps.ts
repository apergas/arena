/** Cómo se dibuja y qué se oye en cada mapa de `sim/maps.ts`. */
import type * as T from 'three';
import type { Arena, Vec } from '../sim/map.ts';
import { VALENCIA } from '../sim/maps.ts';
import type { MapName } from '../sim/maps.ts';
import { KITS } from './assets.ts';
import type { Job, Kit } from './assets.ts';
import { makeCity } from './valencia/city.ts';
import { makeScene } from './hall/scene.ts';
import type { Spot } from './sound/sound.ts';

export interface Drawn {
  scene: T.Scene;
  frame(time: number, camera: T.Camera): void;
  /** Cuánto sol da en un punto, de 0 a 1. */
  sunAt(p: Vec): number;
  /** Lleva la marca de un tiro a la superficie que se ve, donde no es la de la caja. */
  settle?: ReturnType<typeof makeCity>['settle'];
  /** El fondo: `null`, la nave; si no, la calle, con el agua donde está la fuente. */
  spot: Spot;
}

const middle = (ring: readonly (readonly number[])[]): Vec => [
  ring.reduce((s, p) => s + p[0]!, 0) / ring.length,
  1,
  ring.reduce((s, p) => s + p[1]!, 0) / ring.length,
];
/** Lo que hay que leer para un mapa y, ya leído, cómo se dibuja. */
interface Look {
  size: number;
  read(tick: (bytes: number) => void): Promise<{ kit: Kit; draw(arena: Arena): Drawn }>;
}
const look = <K extends Kit>({ size, run }: Job<K>, draw: (arena: Arena, kit: K) => Drawn): Look => ({
  size,
  read: async tick => {
    const kit = await run(tick);
    return { kit, draw: arena => draw(arena, kit) };
  },
});
export const DRAW: Record<MapName, Look> = {
  hall: look(KITS.hall, (arena, kit) => ({ ...makeScene(arena, kit), spot: null })),
  valencia: look(KITS.valencia, (arena, kit) => {
    const water = VALENCIA.areas.find(a => a.kind === 'water')?.rings[0];
    return { ...makeCity(VALENCIA, arena, kit), spot: water ? { water: middle(water) } : null };
  }),
};
