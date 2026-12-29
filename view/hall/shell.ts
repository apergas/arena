/** Malla de cada caja, con sus dos juegos de coordenadas: el del dibujo, que sigue al mundo, y el de la luz calculada. */
import * as T from 'three';
import { clad, fitCrate } from './props.ts';
import { roundOf, roundShape } from './round.ts';
import type { Arena } from '../../sim/map.ts';
import { makeAtlas } from './atlas.ts';
import type { Shell, Skin } from './dressing.ts';
import { ROOF } from '../surface.ts';

export const LIGHT_SIZE = 2048;
/** Metros que cubre cada textura. */
const SPAN: Record<Skin, number> = { floor: 3, wall: 4, sheet: 2, plate: 1.6, paint: 2.4, container: 2.4, planks: 1.3 };

/** Con `props`, las cajas sueltas salen con su modelo y la luz de la caja que sustituyen; sin él, para calcular la luz, lisas. */
export const shellMeshes = (
  arena: Arena,
  shell: Shell[],
  props?: T.Object3D,
): { skin: Skin; shape: T.BufferGeometry }[] => {
  const H = arena.half,
    eps = 1e-6;
  /** Las caras de fuera de la nave no las ve nadie. */
  const seen = (box: number, face: number): boolean => {
    const b = shell[box]!,
      axis = face >> 1,
      at = face % 2 ? b.min[axis]! : b.max[axis]!;
    return axis === 1
      ? !(face === 3 && at < eps) && !(face === 2 && at > ROOF - eps)
      : Math.abs(at) < H + 0.5 && !(b.min[1] >= ROOF);
  };
  const patches = makeAtlas(shell, LIGHT_SIZE, seen),
    of = new Map(patches.map(p => [p.box * 6 + p.face, p]));
  const kinds = new Map(arena.boxes.map(b => [b.min.join(), roundOf(b, arena)]));
  return shell.map((b, box) => {
    const kind = props && kinds.get(b.min.join());
    if (kind) {
      const face = (f: number) => of.get(box * 6 + f)!,
        shape = clad(roundShape(b, kind), b, SPAN[b.skin], face, true);
      if (kind !== 'pillar') return { skin: b.skin, shape };
      // La textura del hormigón sigue al mundo, y en las esquinas, al contorno.
      const at = shape.attributes.position!,
        n = shape.attributes.normal!,
        uv = shape.attributes.uv!,
        k = SPAN[b.skin];
      shape.deleteAttribute('color');
      for (let i = 0; i < at.count; i += 3) {
        const nx = n.getX(i) + n.getX(i + 1) + n.getX(i + 2),
          nz = n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2),
          side = Math.abs(nx) > Math.abs(nz);
        for (let v = i; v < i + 3; v++) uv.setXY(v, (side ? at.getZ(v) : at.getX(v)) / k, at.getY(v) / k);
      }
      // Las paredes, con las que se une, llevan índice.
      shape.setIndex(Array.from({ length: at.count }, (_, i) => i));
      return { skin: b.skin, shape };
    }
    if (props && (b.skin === 'container' || b.skin === 'planks'))
      return { skin: b.skin, shape: fitCrate(props, b, SPAN[b.skin], face => of.get(box * 6 + face)!) };
    const size = b.max.map((v, i) => v - b.min[i]!) as [number, number, number],
      shape = new T.BoxGeometry(...size);
    shape.translate((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
    const uv = shape.attributes.uv!,
      at = shape.attributes.position!,
      second = new Float32Array(uv.count * 2),
      k = SPAN[b.skin],
      own = b.skin === 'container' || b.skin === 'planks';
    for (let i = 0; i < uv.count; i++) {
      const face = i >> 2,
        p = of.get(box * 6 + face)!;
      second[i * 2] = p.u + uv.getX(i) * p.w;
      second[i * 2 + 1] = p.v + uv.getY(i) * p.h;
      // La textura sigue al mundo y así casa entre piezas; en las cajas sueltas, a la propia caja.
      const x = at.getX(i) - (own ? b.min[0] : 0),
        y = at.getY(i) - (own ? b.min[1] : 0),
        z = at.getZ(i) - (own ? b.min[2] : 0);
      if (face === 2 || face === 3) uv.setXY(i, x / k, z / k);
      else uv.setXY(i, (face < 2 ? z : x) / k, y / k);
    }
    shape.setAttribute('uv1', new T.BufferAttribute(second, 2));
    if (b.skin === 'wall') shape.setAttribute('other', new T.BufferAttribute(new Float32Array(uv.count * 3), 3));
    return { skin: b.skin, shape };
  });
};
