/** Lee una vez todo lo que se dibuja y se oye. Va dentro del propio fichero del juego. */
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import * as T from 'three';
import items from '../assets/items.glb';
import light from '../assets/light.jpg';
import hands from '../assets/hands.glb';
import sky from '../assets/sky.hdr';
import soldier from '../assets/soldier.glb';
import floorMap from '../assets/map/floor_map.jpg';
import floorNormal from '../assets/map/floor_normal.jpg';
import floorArm from '../assets/map/floor_arm.jpg';
import wallMap from '../assets/map/wall_map.jpg';
import wallNormal from '../assets/map/wall_normal.jpg';
import wallArm from '../assets/map/wall_arm.jpg';
import sheetMap from '../assets/map/sheet_map.jpg';
import sheetNormal from '../assets/map/sheet_normal.jpg';
import sheetArm from '../assets/map/sheet_arm.jpg';
import plateMap from '../assets/map/plate_map.jpg';
import plateNormal from '../assets/map/plate_normal.jpg';
import plateArm from '../assets/map/plate_arm.jpg';
import paintMap from '../assets/map/paint_map.jpg';
import paintNormal from '../assets/map/paint_normal.jpg';
import paintArm from '../assets/map/paint_arm.jpg';
import containerMap from '../assets/map/container_map.jpg';
import containerNormal from '../assets/map/container_normal.jpg';
import containerArm from '../assets/map/container_arm.jpg';
import planksMap from '../assets/map/planks_map.jpg';
import planksNormal from '../assets/map/planks_normal.jpg';
import planksArm from '../assets/map/planks_arm.jpg';
import type { Skin } from './dressing.ts';

/** Color, relieve y, en una sola imagen, sombra, brillo y metal. */
export interface Sheets { map: T.Texture; normal: T.Texture; arm: T.Texture }
export interface Kit { soldier: GLTF; hands: GLTF; sky: T.DataTexture; items: GLTF; maps: Record<Skin, Sheets>; /** Luz rebotada, ya calculada. */ light: T.Texture }
export const bytes = (d: Uint8Array<ArrayBuffer>): ArrayBuffer => d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength);
const model = (d: Uint8Array<ArrayBuffer>): Promise<GLTF> => new GLTFLoader().parseAsync(bytes(d), '');

/** Lo que reflejan los metales: una nave de verdad, a la redonda. */
const around = async (d: Uint8Array<ArrayBuffer>): Promise<T.DataTexture> => { const r = new HDRLoader().parse(bytes(d)), t = new T.DataTexture(r.data as Uint16Array<ArrayBuffer>, r.width, r.height, T.RGBAFormat, r.type); t.mapping = T.EquirectangularReflectionMapping; t.colorSpace = T.LinearSRGBColorSpace; t.minFilter = t.magFilter = T.LinearFilter; t.flipY = true; t.needsUpdate = true; return t; };

const picture = async (d: Uint8Array<ArrayBuffer>, colour: boolean, repeat = true): Promise<T.Texture> => { const t = new T.Texture(await createImageBitmap(new Blob([d], { type: 'image/jpeg' }), { imageOrientation: 'flipY', colorSpaceConversion: 'none' })); t.flipY = false; if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = colour ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; };
const SHEETS: Record<Skin, [Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>]> = {
  floor: [floorMap, floorNormal, floorArm],
  wall: [wallMap, wallNormal, wallArm],
  sheet: [sheetMap, sheetNormal, sheetArm],
  plate: [plateMap, plateNormal, plateArm],
  paint: [paintMap, paintNormal, paintArm],
  container: [containerMap, containerNormal, containerArm],
  planks: [planksMap, planksNormal, planksArm],
};
const sheets = async (): Promise<Kit['maps']> => Object.fromEntries(await Promise.all(Object.entries(SHEETS).map(async ([n, [map, normal, arm]]) => [n, { map: await picture(map, true), normal: await picture(normal, false), arm: await picture(arm, false) }]))) as Kit['maps'];

/** `progress` va de 0 a 1. Si algo falla, dice qué. */
export const loadKit = async (progress: (part: number) => void): Promise<Kit> => {
  const jobs = { soldier: () => model(soldier), hands: () => model(hands), sky: () => around(sky), items: () => model(items), maps: sheets, light: async () => { const t = await picture(light, true, false); t.channel = 1; t.generateMipmaps = false; t.minFilter = T.LinearFilter; return t; } }, names = Object.keys(jobs) as (keyof typeof jobs)[], kit: Record<string, unknown> = {}; let done = 0;
  await Promise.all(names.map(async n => { try { kit[n] = await jobs[n](); } catch (e) { throw new Error(`No se ha podido cargar «${n}»`, { cause: e }); } progress(++done / names.length); }));
  return kit as unknown as Kit;
};
