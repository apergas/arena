/** Los mapas que hay: su nombre en el menú y cómo se hacen. Quién los dibuja está en `view/maps.ts`. */
import paths from '../assets/paths.json' with { type: 'json' };
import valencia from '../assets/valencia.json' with { type: 'json' };
import { makeArena } from './map.ts';
import type { Arena } from './map.ts';
import { makeNav, unpack } from './nav.ts';
import type { Nav, Packed } from './nav.ts';
import { makePlace } from './place.ts';
import type { Place } from './place.ts';

export const VALENCIA = valencia as unknown as Place;
/** `paths`: por dónde se puede ir, si calcularlo al abrir tarda demasiado. Lo hace `scripts/paths.ts`. */
interface Spec {
  title: string;
  make(): Arena;
  paths?: Packed;
}
const LIST = {
  hall: { title: 'Arena', make: makeArena },
  valencia: { title: 'Valencia', make: () => makePlace(VALENCIA), paths },
} satisfies Record<string, Spec>;
export type MapName = keyof typeof LIST;
export const MAPS: Record<MapName, Spec> = LIST;
export const navOf = (name: MapName, arena: Arena): Nav => {
  const { paths } = MAPS[name];
  return paths ? unpack(paths) : makeNav(arena);
};
