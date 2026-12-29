/** La plaza que ha hecho el usuario: sus edificios y su pavimento, ya colocados por `scripts/blender/plaza.py`, una malla por zona. De momento, con el color medio de cada material. */
import * as T from 'three';
import type { Vec } from '../sim/map.ts';
import type { Place } from '../sim/place.ts';
import { makeProbe } from './relief.ts';

/** `settle`: dónde se ve un tiro; nada, si ahí no se ve nada, y `undefined`, si no es de estos edificios. */
export interface Plaza { settle: (from: Vec, p: Vec) => { at: Vec; normal: Vec } | null | undefined }

const inside = (r: [number, number][], x: number, z: number): boolean => { let on = false; r.forEach(([a, b], i) => { const [c, e] = r[(i + 1) % r.length]!; if (b > z !== e > z && x < (c - a) * (z - b) / (e - b) + a) on = !on; }); return on; };
/** Dónde da de verdad un tiro que ha chocado con un contorno: en lo que se dibuja, que puede estar algo más adentro. */
export const marksOn = (d: Pick<Place, 'shells' | 'pit'>, shapes: T.BufferGeometry[]): Plaza['settle'] => {
  const probe = makeProbe(shapes, 2), rings = [...(d.shells ?? []).map(s => ({ r: s.rings[0]!, low: s.low, high: s.high })), ...(d.pit ? [{ r: d.pit.rings[0]!, low: -d.pit.deep, high: 0 }] : [])], boxes = rings.map(({ r, low, high }) => { const x = r.map(p => p[0]), z = r.map(p => p[1]); return { r, x0: Math.min(...x), x1: Math.max(...x), z0: Math.min(...z), z1: Math.max(...z), low: low - .05, high: high + .05 }; });
  return (from, p) => {
    const long = Math.hypot(p[0] - from[0], p[1] - from[1], p[2] - from[2]) || 1, u: Vec = [(p[0] - from[0]) / long, (p[1] - from[1]) / long, (p[2] - from[2]) / long], x = p[0] + u[0] * .03, z = p[2] + u[2] * .03;
    if (!boxes.some(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && p[1] > b.low && p[1] < b.high && inside(b.r, x, z))) return undefined;
    const hit = probe(from, u, Math.max(0, long - 1), long + 2.5); return hit && { at: [from[0] + u[0] * hit.t, from[1] + u[1] * hit.t, from[2] + u[2] * hit.t], normal: hit.normal };
  };
};

export const makePlaza = (d: Place, model: T.Object3D, still: (g: T.BufferGeometry, look: T.Material, cast?: boolean) => T.Mesh): Plaza => {
  if (!d.shells?.length) return { settle: () => undefined };
  const plain = new T.MeshStandardMaterial({ vertexColors: true, roughness: .85 }), floor = new T.MeshStandardMaterial({ vertexColors: true, roughness: .45 }), shapes: T.BufferGeometry[] = [];
  model.traverse(o => { if (!(o instanceof T.Mesh)) return; const g = o.geometry as T.BufferGeometry, m = still(g, o.name === 'square' ? floor : plain, o.name !== 'square'); m.name = `plaza ${o.name}`; const flat = new T.BufferGeometry(); flat.setAttribute('position', g.toNonIndexed().attributes.position!); shapes.push(flat); });
  return { settle: marksOn(d, shapes) };
};
