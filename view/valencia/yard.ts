/** Los jardines, las plantas en maceta y los muebles de la plaza, del usuario: `scripts/blender/yard.py` deja lo suelto ya en su sitio (`zona_material`) y lo que se repite en modelos (`modelo__detalle__material`). */
import * as T from 'three';
import type { Place } from '../../sim/place.ts';
import { herd } from './herd.ts';
import type { Step } from './herd.ts';
import type { Stuff } from './plaza.ts';

/** Lo que va pintado en el suelo: gana siempre a la calle que tiene debajo, sin parpadear. */
const FLAT = ['road', 'pits', 'street'];
/** De eso, lo que va encima de lo demás. */
const UPPER = ['paint', 'earth', 'iron', 'plaster'];
const LEVELS = [14, 42, Infinity];

/** `jets`: los surtidores de la fuente, que anima `view/valencia/fountain.ts`. */
export const makeYard = (
  scene: T.Scene,
  d: Place,
  model: T.Object3D,
  looks: Record<Stuff, T.Material>,
  still: (g: T.BufferGeometry, look: T.Material, cast?: boolean) => T.Mesh,
): { step: Step; jets: Map<string, T.BufferGeometry> } => {
  const jets = new Map<string, T.BufferGeometry>(),
    many = new Map<string, Map<string, T.BufferGeometry[]>>(),
    live: Step[] = [];
  if (!d.yard?.length) return { step: () => {}, jets };
  model.traverse(o => {
    if (!(o instanceof T.Mesh)) return;
    const g = o.geometry as T.BufferGeometry,
      [name, level, stuff] = o.name.split('__');
    if (stuff) {
      const all = many.get(name!) ?? new Map<string, T.BufferGeometry[]>(),
        list = all.get(stuff) ?? [];
      list[Number(level)] = g;
      all.set(stuff, list);
      many.set(name!, all);
      return;
    }
    const [zone, skin] = o.name.split('_') as [string, string];
    if (zone === 'jets') {
      jets.set(skin, g);
      return;
    }
    let look = looks[skin as Stuff];
    const flat = FLAT.includes(zone);
    if (flat) {
      look = look.clone();
      Object.assign(look, {
        polygonOffset: true,
        polygonOffsetFactor: UPPER.includes(skin) ? -4 : -2,
        polygonOffsetUnits: UPPER.includes(skin) ? -16 : -8,
      });
    }
    still(g, look, !flat).name = o.name;
  });
  const none = new T.BufferGeometry();
  for (const [name, stuffs] of many) {
    const stands = d.yard.filter(p => p.model === name),
      count = Math.max(...[...stuffs.values()].map(l => l.length));
    for (const [stuff, shapes] of stuffs) {
      const step = herd(
        scene,
        `${name} ${stuff}`,
        Array.from({ length: count }, (_, k) => ({
          shape: shapes[k] ?? none,
          look: looks[stuff as Stuff],
          until: count > 1 ? LEVELS[k]! : Infinity,
        })),
        stands,
      );
      if (step) live.push(step);
    }
  }
  return {
    step: (eye, view) => {
      for (const step of live) step(eye, view);
    },
    jets,
  };
};
