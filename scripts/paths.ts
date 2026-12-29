/** Calcula por dónde pueden ir los bots en Valencia y lo deja en `assets/paths.json`: node scripts/paths.ts
 * Al abrir el juego costaba un segundo. Hay que rehacerlo si cambian el mapa o el movimiento: lo avisa `tests/paths.test.ts`. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeNav, pack } from '../sim/nav.ts';
import { makePlace } from '../sim/place.ts';
import type { Place } from '../sim/place.ts';

// Se lee `valencia.json` sin pasar por `sim/maps.ts`, que ya necesita el fichero que se hace aquí.
const root = join(import.meta.dirname, '../assets'),
  place = JSON.parse(readFileSync(join(root, 'valencia.json'), 'utf8')) as Place;
const nav = makeNav(makePlace(place)),
  text = JSON.stringify(pack(nav));
writeFileSync(join(root, 'paths.json'), `${text}\n`);
console.log(
  `${nav.at.length} puntos, ${nav.links.flat().length} pasos, ${Math.round(text.length / 1024)} KB. Falta poner su huella en assets/LICENCIAS.md`,
);
