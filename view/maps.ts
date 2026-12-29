/** Cómo se dibuja y qué se oye en cada mapa de `sim/maps.ts`. */
import type * as T from 'three';
import type { Arena, Vec } from '../sim/map.ts';
import { VALENCIA } from '../sim/maps.ts';
import type { MapName } from '../sim/maps.ts';
import type { Kit } from './assets.ts';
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
export const DRAW: Record<MapName, (arena: Arena, kit: Kit) => Drawn> = {
  hall: (arena, kit) => ({ ...makeScene(arena, kit), spot: null }),
  valencia: (arena, kit) => {
    const water = VALENCIA.areas.find(a => a.kind === 'water')?.rings[0];
    return { ...makeCity(VALENCIA, arena, kit), spot: water ? { water: middle(water) } : null };
  },
};
