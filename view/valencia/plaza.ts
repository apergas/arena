/** La plaza que ha hecho el usuario: sus edificios y su pavimento, ya colocados por `scripts/blender/plaza.py`, una malla por zona y material. El color de cada pared va en sus puntos; aquí se le ponen la piedra, el ladrillo o la teja del juego. */
import * as T from 'three';
import type { Vec } from '../../sim/map.ts';
import type { Place } from '../../sim/place.ts';
import type { CityKit } from '../assets.ts';
import { makeProbe } from './relief.ts';

/** `settle`: dónde se ve un tiro; nada, si ahí no se ve nada, y `undefined`, si no es de estos edificios. */
export interface Plaza {
  settle: (from: Vec, p: Vec) => { at: Vec; normal: Vec } | null | undefined;
}

const inside = (r: [number, number][], x: number, z: number): boolean => {
  let on = false;
  r.forEach(([a, b], i) => {
    const [c, e] = r[(i + 1) % r.length]!;
    if (b > z !== e > z && x < ((c - a) * (z - b)) / (e - b) + a) on = !on;
  });
  return on;
};
/** Dónde da de verdad un tiro que ha chocado con un contorno: en lo que se dibuja, que puede estar algo más adentro. */
export const marksOn = (d: Pick<Place, 'shells' | 'pit'>, shapes: T.BufferGeometry[]): Plaza['settle'] => {
  const probe = makeProbe(shapes, 2),
    rings = [
      ...(d.shells ?? []).map(s => ({ r: s.rings[0]!, low: s.low, high: s.high })),
      ...(d.pit ? [{ r: d.pit.rings[0]!, low: -d.pit.deep, high: 0 }] : []),
    ],
    boxes = rings.map(({ r, low, high }) => {
      const x = r.map(p => p[0]),
        z = r.map(p => p[1]);
      return {
        r,
        x0: Math.min(...x),
        x1: Math.max(...x),
        z0: Math.min(...z),
        z1: Math.max(...z),
        low: low - 0.05,
        high: high + 0.05,
      };
    });
  return (from, p) => {
    const long = Math.hypot(p[0] - from[0], p[1] - from[1], p[2] - from[2]) || 1,
      u: Vec = [(p[0] - from[0]) / long, (p[1] - from[1]) / long, (p[2] - from[2]) / long],
      x = p[0] + u[0] * 0.03,
      z = p[2] + u[2] * 0.03;
    if (
      !boxes.some(
        b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && p[1] > b.low && p[1] < b.high && inside(b.r, x, z),
      )
    )
      return undefined;
    const hit = probe(from, u, Math.max(0, long - 1), long + 2.5);
    return hit && { at: [from[0] + u[0] * hit.t, from[1] + u[1] * hit.t, from[2] + u[2] * hit.t], normal: hit.normal };
  };
};

/** De qué puede ser una malla: la última parte de su nombre. */
export type Stuff =
  | 'mosaic'
  | 'pave'
  | 'setts'
  | 'earth'
  | 'bark'
  | 'leaf'
  | 'ashlar'
  | 'plaster'
  | 'stucco'
  | 'brick'
  | 'tile'
  | 'glaze'
  | 'slab'
  | 'wood'
  | 'iron'
  | 'glass'
  | 'pool'
  | 'paint'
  | 'floor'
  | 'losas';
/** El color medio de cada imagen: dividiendo por él, la pared se queda del color que dice el modelo. */
const MEAN = {
  ashlar: [0.581, 0.493, 0.37],
  stucco: [0.604, 0.604, 0.591],
  tile: [0.361, 0.112, 0.04],
  granite: [0.328, 0.291, 0.252],
  brick: [0.445, 0.207, 0.114],
  timber: [0.126, 0.044, 0.021],
  mosaic: [0.29, 0.223, 0.187],
  pave: [0.644, 0.578, 0.429],
  setts: [0.205, 0.188, 0.168],
  losas: [0.51, 0.441, 0.32],
} as const;
export type Cover = (
  s: CityKit['maps']['ashlar'],
  metres: number,
  rough: number,
  relief: number,
  aged?: boolean,
) => T.MeshStandardMaterial;
export const looks = (maps: CityKit['maps'], cover: Cover, sky: T.Texture): Record<Stuff, T.Material> => {
  const of = (
      name: keyof typeof MEAN,
      metres: number,
      rough: number,
      relief: number,
      aged = false,
    ): T.MeshStandardMaterial => {
      const look = cover(maps[name], metres, rough, relief, aged),
        [r, g, b] = MEAN[name];
      look.color.setRGB(1 / r, 1 / g, 1 / b);
      return look;
    },
    plain = (roughness: number, metalness = 0): T.MeshStandardMaterial =>
      new T.MeshStandardMaterial({ vertexColors: true, roughness, metalness }),
    glaze = plain(0.28);
  glaze.normalMap = maps.tile.normal.clone();
  glaze.normalMap.repeat.setScalar(1 / 1.6);
  glaze.normalScale.setScalar(0.5);
  // La luz de una hoja es la de la copa: da igual por qué cara se mire, y casi sin brillo, o a contraluz la copa entera se vuelve plateada.
  const leaf = new T.MeshPhysicalMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.8,
    specularIntensity: 0.2,
  });
  leaf.onBeforeCompile = p => {
    p.fragmentShader = p.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'),
    );
  };
  return {
    ashlar: of('ashlar', 3, 0.82, 1.2, true),
    plaster: of('stucco', 1.7, 0.85, 0.6, true),
    earth: of('stucco', 1.7, 0.95, 0.7),
    bark: of('timber', 0.7, 0.9, 1.4),
    setts: of('setts', 1, 0.8, 0.8),
    losas: of('losas', 1 / 0.2315, 0.75, 0.8),
    leaf,
    // El mármol de la plaza, pulido: su dibujo ya viene medido.
    mosaic: of('mosaic', 1, 0.36, 0.35),
    pave: of('pave', 1, 0.36, 0.35),
    stucco: of('stucco', 2.4, 0.9, 1.3, true),
    brick: of('brick', 4.8, 0.88, 1, true),
    tile: of('tile', 2.2, 0.85, 1),
    glaze,
    slab: of('granite', 2.4, 0.7, 1),
    wood: of('timber', 2, 0.6, 1),
    iron: plain(0.5, 0.35),
    paint: plain(0.85),
    floor: plain(0.45),
    // Cristal que no deja ver el cuarto: oscuro, y devuelve el cielo.
    glass: new T.MeshStandardMaterial({
      color: 0x46545d,
      metalness: 0.75,
      roughness: 0.06,
      envMap: sky,
      envMapIntensity: 0.8,
    }),
    pool: new T.MeshStandardMaterial({
      color: 0x1f5a60,
      metalness: 0.1,
      roughness: 0.08,
      envMap: sky,
      envMapIntensity: 0.6,
    }),
  };
};

/** `inner`: lo que se dibuja aparte dentro de estos edificios, para que las marcas de los tiros caigan donde se ve. */
export const makePlaza = (
  d: Place,
  model: T.Object3D,
  all: Record<Stuff, T.Material>,
  inner: T.BufferGeometry[],
  still: (g: T.BufferGeometry, look: T.Material, cast?: boolean) => T.Mesh,
): Plaza => {
  if (!d.shells?.length) return { settle: () => undefined };
  const shapes: T.BufferGeometry[] = [...inner];
  model.traverse(o => {
    if (!(o instanceof T.Mesh)) return;
    const g = o.geometry as T.BufferGeometry,
      stuff = o.name.split('_').at(-1) as Stuff,
      m = still(g, all[stuff], !['floor', 'mosaic', 'pave', 'glass'].includes(stuff));
    m.name = `plaza ${o.name}`;
    const flat = new T.BufferGeometry();
    flat.setAttribute('position', g.toNonIndexed().attributes.position!);
    shapes.push(flat);
  });
  return { settle: marksOn(d, shapes) };
};
