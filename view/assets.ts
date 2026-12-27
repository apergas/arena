/** Lee una vez todo lo que se dibuja y se oye. Va dentro del propio fichero del juego. */
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import soldier from '../assets/soldier.glb';

export interface Kit { soldier: GLTF }
export const bytes = (d: Uint8Array<ArrayBuffer>): ArrayBuffer => d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength);
const model = (d: Uint8Array<ArrayBuffer>): Promise<GLTF> => new GLTFLoader().parseAsync(bytes(d), '');

/** `progress` va de 0 a 1. Si algo falla, dice qué. */
export const loadKit = async (progress: (part: number) => void): Promise<Kit> => {
  const jobs = { soldier: () => model(soldier) }, names = Object.keys(jobs) as (keyof typeof jobs)[], kit: Partial<Kit> = {}; let done = 0;
  await Promise.all(names.map(async n => { try { kit[n] = await jobs[n](); } catch (e) { throw new Error(`No se ha podido cargar «${n}»`, { cause: e }); } progress(++done / names.length); }));
  return kit as Kit;
};
