/** Los mapas que hay: su nombre en el menú y cómo se hacen. Quién los dibuja está en `view/maps.ts`. */
import valencia from '../assets/valencia.json' with { type: 'json' };
import { makeArena } from './map.ts';
import type { Arena } from './map.ts';
import { makePlace } from './place.ts';
import type { Place } from './place.ts';

export const VALENCIA = valencia as unknown as Place;
const LIST = {
  hall: { title: 'Arena', make: makeArena },
  valencia: { title: 'Valencia', make: () => makePlace(VALENCIA) },
} satisfies Record<string, { title: string; make(): Arena }>;
export type MapName = keyof typeof LIST;
export const MAPS: Record<MapName, { title: string; make(): Arena }> = LIST;
