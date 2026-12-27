/** Lee una vez todo lo que se dibuja y se oye. Va dentro del propio fichero del juego. */
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import * as T from 'three';
import hands from '../assets/hands.glb';
import sky from '../assets/sky.hdr';
import soldier from '../assets/soldier.glb';

export interface Kit { soldier: GLTF; hands: GLTF; sky: T.DataTexture }
export const bytes = (d: Uint8Array<ArrayBuffer>): ArrayBuffer => d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength);
const model = (d: Uint8Array<ArrayBuffer>): Promise<GLTF> => new GLTFLoader().parseAsync(bytes(d), '');

/** Lo que reflejan los metales: una nave de verdad, a la redonda. */
const around = async (d: Uint8Array<ArrayBuffer>): Promise<T.DataTexture> => { const r = new HDRLoader().parse(bytes(d)), t = new T.DataTexture(r.data as Uint16Array<ArrayBuffer>, r.width, r.height, T.RGBAFormat, r.type); t.mapping = T.EquirectangularReflectionMapping; t.colorSpace = T.LinearSRGBColorSpace; t.minFilter = t.magFilter = T.LinearFilter; t.flipY = true; t.needsUpdate = true; return t; };

/** `progress` va de 0 a 1. Si algo falla, dice qué. */
export const loadKit = async (progress: (part: number) => void): Promise<Kit> => {
  const jobs = { soldier: () => model(soldier), hands: () => model(hands), sky: () => around(sky) }, names = Object.keys(jobs) as (keyof typeof jobs)[], kit: Record<string, unknown> = {}; let done = 0;
  await Promise.all(names.map(async n => { try { kit[n] = await jobs[n](); } catch (e) { throw new Error(`No se ha podido cargar «${n}»`, { cause: e }); } progress(++done / names.length); }));
  return kit as unknown as Kit;
};
