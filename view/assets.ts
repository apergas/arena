/** Lee una vez todo lo que se dibuja y se oye. Va dentro del propio fichero del juego. */
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import * as T from 'three';
import items from '../assets/items.glb';
import props from '../assets/props.glb';
import light from '../assets/light.jpg';
import fountain from '../assets/fountain.glb';
import guns from '../assets/guns.glb';
import hands from '../assets/hands.glb';
import sky from '../assets/sky.hdr';
import plants from '../assets/plants.glb';
import plazaModel from '../assets/plaza.glb';
import street from '../assets/street.glb';
import yard from '../assets/yard.glb';
import squad from '../assets/squad.glb';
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
import day from '../assets/day.hdr';
import dome from '../assets/day.jpg';
import brickMap from '../assets/map/brick_map.jpg';
import brickNormal from '../assets/map/brick_normal.jpg';
import timberMap from '../assets/map/timber_map.jpg';
import timberNormal from '../assets/map/timber_normal.jpg';
import mosaicMap from '../assets/map/mosaic_map.jpg';
import mosaicNormal from '../assets/map/mosaic_normal.jpg';
import paveMap from '../assets/map/pave_map.jpg';
import paveNormal from '../assets/map/pave_normal.jpg';
import losasMap from '../assets/map/losas_map.jpg';
import losasNormal from '../assets/map/losas_normal.jpg';
import settsMap from '../assets/map/setts_map.jpg';
import settsNormal from '../assets/map/setts_normal.jpg';
import ashlarMap from '../assets/map/ashlar_map.jpg';
import ashlarNormal from '../assets/map/ashlar_normal.jpg';
import graniteMap from '../assets/map/granite_map.jpg';
import graniteNormal from '../assets/map/granite_normal.jpg';
import marbleMap from '../assets/map/marble_map.jpg';
import marbleNormal from '../assets/map/marble_normal.jpg';
import stuccoMap from '../assets/map/stucco_map.jpg';
import stuccoNormal from '../assets/map/stucco_normal.jpg';
import tileMap from '../assets/map/tile_map.jpg';
import tileNormal from '../assets/map/tile_normal.jpg';
import ambient from '../assets/sound/ambient.ogg';
import casing from '../assets/sound/casing.wav';
import concrete from '../assets/sound/concrete.wav';
import die from '../assets/sound/die.wav';
import hurt from '../assets/sound/hurt.wav';
import land from '../assets/sound/land.wav';
import metal from '../assets/sound/metal.wav';
import plaza from '../assets/sound/plaza.ogg';
import water from '../assets/sound/water.ogg';
import shot from '../assets/sound/shot.wav';
import shotgun from '../assets/sound/shotgun.wav';
import smg from '../assets/sound/smg.wav';
import stepConcrete from '../assets/sound/step_concrete.wav';
import stepMetal from '../assets/sound/step_metal.wav';
import stepWood from '../assets/sound/step_wood.wav';
import wood from '../assets/sound/wood.wav';
import type { Skin } from './hall/dressing.ts';
import type { Sounds } from './sound/sound.ts';
import { TAKES } from './sound/takes.ts';
import type { Noise } from './sound/takes.ts';

/** Color, relieve y, en una sola imagen, sombra, brillo y metal. */
export interface Sheets {
  map: T.Texture;
  normal: T.Texture;
  arm: T.Texture;
}
/** Lo de la ciudad no lleva la tercera imagen: su brillo es uno para toda la pared. */
export type Stone =
  'ashlar' | 'brick' | 'granite' | 'losas' | 'marble' | 'mosaic' | 'pave' | 'setts' | 'stucco' | 'tile' | 'timber';
export interface Kit {
  /** El mobiliario de la calle y las plantas, del usuario, ya aligerados. */ street: GLTF;
  plants: GLTF;
  /** Los jardines, las plantas en maceta y los muebles de la plaza, del usuario. */ yard: GLTF;
  /** La fuente del Turia, del usuario, ya aligerada. */ fountain: GLTF;
  /** Los edificios de la plaza y su pavimento, del usuario. */ plaza: GLTF;
  /** El día en Valencia: la luz que da el cielo y lo que se ve de él. */ day: T.DataTexture;
  dome: T.Texture;
  /** Los tres personajes, con un solo esqueleto y las animaciones. */ squad: GLTF;
  hands: GLTF;
  /** Las armas largas y los brazos que las sujetan. */ guns: GLTF;
  sky: T.DataTexture;
  items: GLTF;
  /** Cajas, contenedores, plataformas, focos y rejillas. */ props: GLTF;
  maps: Record<Skin, Sheets> & Record<Stone, Omit<Sheets, 'arm'>>;
  /** Luz rebotada, ya calculada. */ light: T.Texture;
  sounds: Sounds;
}
export const bytes = (d: Uint8Array<ArrayBuffer>): ArrayBuffer =>
  d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength);
const model = (d: Uint8Array<ArrayBuffer>): Promise<GLTF> => new GLTFLoader().parseAsync(bytes(d), '');

/** Lo que reflejan los metales: una nave de verdad, a la redonda. */
const around = async (d: Uint8Array<ArrayBuffer>): Promise<T.DataTexture> => {
  const r = new HDRLoader().parse(bytes(d)),
    t = new T.DataTexture(r.data as Uint16Array<ArrayBuffer>, r.width, r.height, T.RGBAFormat, r.type);
  t.mapping = T.EquirectangularReflectionMapping;
  t.colorSpace = T.LinearSRGBColorSpace;
  t.minFilter = t.magFilter = T.LinearFilter;
  t.flipY = true;
  t.needsUpdate = true;
  return t;
};

const picture = async (d: Uint8Array<ArrayBuffer>, colour: boolean, repeat = true): Promise<T.Texture> => {
  const t = new T.Texture(
    await createImageBitmap(new Blob([d], { type: 'image/jpeg' }), {
      imageOrientation: 'flipY',
      colorSpaceConversion: 'none',
    }),
  );
  t.flipY = false;
  if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
  t.colorSpace = colour ? T.SRGBColorSpace : T.NoColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
};
const SHEETS: Record<Skin, [Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>]> = {
  floor: [floorMap, floorNormal, floorArm],
  wall: [wallMap, wallNormal, wallArm],
  sheet: [sheetMap, sheetNormal, sheetArm],
  plate: [plateMap, plateNormal, plateArm],
  paint: [paintMap, paintNormal, paintArm],
  container: [containerMap, containerNormal, containerArm],
  planks: [planksMap, planksNormal, planksArm],
};
const STONES: Record<Stone, [Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>]> = {
  ashlar: [ashlarMap, ashlarNormal],
  brick: [brickMap, brickNormal],
  mosaic: [mosaicMap, mosaicNormal],
  pave: [paveMap, paveNormal],
  setts: [settsMap, settsNormal],
  losas: [losasMap, losasNormal],
  timber: [timberMap, timberNormal],
  granite: [graniteMap, graniteNormal],
  marble: [marbleMap, marbleNormal],
  stucco: [stuccoMap, stuccoNormal],
  tile: [tileMap, tileNormal],
};
const sheets = async (): Promise<Kit['maps']> =>
  Object.fromEntries(
    await Promise.all(
      Object.entries({ ...SHEETS, ...STONES }).map(async ([n, [map, normal, arm]]) => [
        n,
        {
          map: await picture(map!, true),
          normal: await picture(normal!, false),
          ...(arm && { arm: await picture(arm, false) }),
        },
      ]),
    ),
  ) as Kit['maps'];

const NOISES: Record<Noise, Uint8Array<ArrayBuffer>> = {
  shot,
  smg,
  shotgun,
  concrete,
  metal,
  wood,
  step_concrete: stepConcrete,
  step_metal: stepMetal,
  step_wood: stepWood,
  land,
  casing,
  hurt,
  die,
};
const sounds = async (): Promise<Sounds> => {
  const c = new OfflineAudioContext(1, 1, 44100),
    read = (d: Uint8Array<ArrayBuffer>): Promise<AudioBuffer> => c.decodeAudioData(bytes(d));
  const cut = async (n: Noise): Promise<AudioBuffer[]> => {
    const b = await read(NOISES[n]),
      size = Math.floor(b.length / TAKES[n]);
    return Array.from({ length: TAKES[n] }, (_, k) => {
      const t = c.createBuffer(1, size, b.sampleRate);
      t.copyToChannel(b.getChannelData(0).slice(k * size, (k + 1) * size), 0);
      return t;
    });
  };
  // El ambiente se repite: los dos últimos segundos se funden con los dos primeros para que no se note el salto.
  const loop = async (file: Uint8Array<ArrayBuffer>): Promise<AudioBuffer> => {
    const d = (await read(file)).getChannelData(0),
      n = 88200,
      size = d.length - n,
      t = c.createBuffer(1, size, 44100),
      o = d.slice(0, size);
    for (let i = 0; i < n; i++) {
      const k = ((i / n) * Math.PI) / 2;
      o[i] = d[i]! * Math.sin(k) + d[size + i]! * Math.cos(k);
    }
    t.copyToChannel(o, 0);
    return t;
  };
  const names = Object.keys(NOISES) as Noise[],
    [beds, ...cuts] = await Promise.all([Promise.all([ambient, plaza, water].map(loop)), ...names.map(cut)]);
  return {
    ...(Object.fromEntries(names.map((n, i) => [n, cuts[i]!])) as Record<Noise, AudioBuffer[]>),
    ambient: beds[0]!,
    plaza: beds[1]!,
    water: beds[2]!,
  };
};

/** `progress` va de 0 a 1. Si algo falla, dice qué. */
export const loadKit = async (progress: (part: number) => void): Promise<Kit> => {
  const jobs = {
      squad: () => model(squad),
      hands: () => model(hands),
      guns: () => model(guns),
      sky: () => around(sky),
      day: () => around(day),
      dome: () => picture(dome, true),
      items: () => model(items),
      street: () => model(street),
      plants: () => model(plants),
      yard: () => model(yard),
      fountain: () => model(fountain),
      plaza: () => model(plazaModel),
      props: () => model(props),
      maps: sheets,
      sounds,
      light: async () => {
        const t = await picture(light, true, false);
        t.channel = 1;
        t.generateMipmaps = false;
        t.minFilter = T.LinearFilter;
        return t;
      },
    },
    names = Object.keys(jobs) as (keyof typeof jobs)[],
    kit: Record<string, unknown> = {};
  let done = 0;
  await Promise.all(
    names.map(async n => {
      try {
        kit[n] = await jobs[n]();
      } catch (e) {
        throw new Error(`No se ha podido cargar «${n}»`, { cause: e });
      }
      progress(++done / names.length);
    }),
  );
  return kit as unknown as Kit;
};
