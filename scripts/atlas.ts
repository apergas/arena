/** Escribe el mapa para que Blender calcule la luz: node scripts/atlas.ts <fichero.json> */
import { writeFileSync } from 'node:fs';
import { makeArena } from '../sim/map.ts';
import { SKYLIGHTS, SUN, makeDressing, makeShell } from '../view/hall/dressing.ts';
import { LIGHT_SIZE, shellMeshes } from '../view/hall/shell.ts';
import { ROOF } from '../view/surface.ts';

const arena = makeArena(),
  meshes = shellMeshes(arena, makeShell(arena)).map(({ skin, shape }) => ({
    skin,
    at: [...shape.attributes.position!.array],
    uv: [...shape.attributes.uv1!.array],
    index: [...shape.index!.array],
  }));
writeFileSync(
  process.argv[2]!,
  JSON.stringify({ size: LIGHT_SIZE, sun: SUN, roof: ROOF, skylights: SKYLIGHTS, meshes, dress: makeDressing(arena) }),
);
