/** Lee lo que se dibuja y se oye, cada cosa una vez y solo lo que pide cada mapa. Va dentro del propio fichero del juego. */
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import * as T from 'three';
// El orden de los recursos es el orden en que llegan por la web: primero lo común y la nave.
import items from '../assets/items.glb';
import props from '../assets/props.glb';
import light from '../assets/light.jpg';
import guns from '../assets/guns.glb';
import hands from '../assets/hands.glb';
import sky from '../assets/sky.hdr';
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
import ambient from '../assets/sound/ambient.ogg';
import casing from '../assets/sound/casing.wav';
import concrete from '../assets/sound/concrete.wav';
import die from '../assets/sound/die.wav';
import hurt from '../assets/sound/hurt.wav';
import land from '../assets/sound/land.wav';
import metal from '../assets/sound/metal.wav';
import ak from '../assets/sound/ak.wav';
import shot from '../assets/sound/shot.wav';
import shotgun from '../assets/sound/shotgun.wav';
import smg from '../assets/sound/smg.wav';
import stepConcrete from '../assets/sound/step_concrete.wav';
import stepMetal from '../assets/sound/step_metal.wav';
import stepWood from '../assets/sound/step_wood.wav';
import wood from '../assets/sound/wood.wav';
// Solo Valencia.
import fountain from '../assets/fountain.glb';
import plants from '../assets/plants.glb';
import plazaModel from '../assets/plaza.glb';
import street from '../assets/street.glb';
import yard from '../assets/yard.glb';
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
import plaza from '../assets/sound/plaza.ogg';
import water from '../assets/sound/water.ogg';
import type { MapName } from '../sim/maps.ts';
import { decode, drop, textOf } from './blocks.ts';
import type { Block } from './blocks.ts';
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
/** Lo que hace falta en cualquier mapa. */
export interface Kit {
  /** Los tres personajes, con un solo esqueleto y las animaciones. */ squad: GLTF;
  hands: GLTF;
  /** Las armas largas y los brazos que las sujetan. */ guns: GLTF;
  sky: T.DataTexture;
  items: GLTF;
  sounds: Sounds;
}
export interface HallKit extends Kit {
  /** Cajas, contenedores, plataformas, focos y rejillas. */ props: GLTF;
  maps: Record<Skin, Sheets>;
  /** Luz rebotada, ya calculada. */ light: T.Texture;
}
export interface CityKit extends Kit {
  /** El mobiliario de la calle y las plantas, del usuario, ya aligerados. */ street: GLTF;
  plants: GLTF;
  /** Los jardines, las plantas en maceta y los muebles de la plaza, del usuario. */ yard: GLTF;
  /** La fuente del Turia, del usuario, ya aligerada. */ fountain: GLTF;
  /** Los edificios de la plaza y su pavimento, del usuario. */ plaza: GLTF;
  /** El día en Valencia: la luz que da el cielo y lo que se ve de él. */ day: T.DataTexture;
  dome: T.Texture;
  maps: Record<Stone | 'sheet', Omit<Sheets, 'arm'>>;
}

/** Algo que leer: lo que ocupa y cómo se lee. `tick` recibe los bytes según se van leyendo. */
export interface Job<T> {
  size: number;
  run(tick: (bytes: number) => void): Promise<T>;
}
/** Un fichero. Se lee la primera vez que alguien lo pide; si falla, se puede volver a pedir. */
const file = <T>({ id, size }: Block, make: (d: Uint8Array<ArrayBuffer>) => Promise<T>): Job<T> => {
  let done: Promise<T> | null = null,
    seen = 0;
  const ears = new Set<(bytes: number) => void>();
  /** En base64, cada cuatro letras son tres bytes. */
  const part = (letters: number): void => {
    seen = Math.min(size, letters * 0.75);
    for (const hear of ears) hear(seen);
  };
  const read = async (): Promise<T> => {
    try {
      const made = await make(decode(await textOf(id, part)));
      drop(id);
      return made;
    } catch (e) {
      done = null;
      throw new Error(`No se ha podido cargar «${id}»`, { cause: e });
    }
  };
  return {
    size,
    run: async tick => {
      let told = 0;
      const hear = (bytes: number): void => {
        tick(bytes - told);
        told = bytes;
      };
      ears.add(hear);
      try {
        const made = await (done ??= read());
        hear(size);
        return made;
      } finally {
        ears.delete(hear);
      }
    },
  };
};
type Jobs<T> = { [K in keyof T]: Job<T[K]> };
/** Varias cosas a la vez. */
const all = <T extends object>(jobs: Jobs<T>): Job<T> => {
  const list = Object.entries(jobs) as [string, Job<unknown>][];
  return {
    size: list.reduce((n, [, j]) => n + j.size, 0),
    run: async tick =>
      Object.fromEntries(await Promise.all(list.map(async ([k, j]) => [k, await j.run(tick)] as const))) as T,
  };
};

const model = (f: Block): Job<GLTF> => file(f, d => new GLTFLoader().parseAsync(d.buffer, ''));

/** Lo que reflejan los metales: una nave de verdad, a la redonda. */
const around = (f: Block): Job<T.DataTexture> =>
  file(f, async d => {
    const r = new HDRLoader().parse(d.buffer),
      t = new T.DataTexture(r.data as Uint16Array<ArrayBuffer>, r.width, r.height, T.RGBAFormat, r.type);
    t.mapping = T.EquirectangularReflectionMapping;
    t.colorSpace = T.LinearSRGBColorSpace;
    t.minFilter = t.magFilter = T.LinearFilter;
    t.flipY = true;
    t.needsUpdate = true;
    return t;
  });

const picture = (f: Block, colour: boolean, repeat = true): Job<T.Texture> =>
  file(f, async d => {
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
  });
const lit = (f: Block): Job<T.Texture> => {
  const { size, run } = picture(f, true, false);
  return {
    size,
    run: async tick => {
      const t = await run(tick);
      t.channel = 1;
      t.generateMipmaps = false;
      t.minFilter = T.LinearFilter;
      return t;
    },
  };
};
const stone = (map: Block, normal: Block): Job<Omit<Sheets, 'arm'>> =>
  all({ map: picture(map, true), normal: picture(normal, false) });
const skin = (map: Block, normal: Block, arm: Block): Job<Sheets> =>
  all({ map: picture(map, true), normal: picture(normal, false), arm: picture(arm, false) });

const audio = new OfflineAudioContext(1, 1, 44100);
/** Una grabación con varias tomas seguidas, ya separadas. */
const takes = (f: Block, name: Noise): Job<AudioBuffer[]> =>
  file(f, async d => {
    const b = await audio.decodeAudioData(d.buffer),
      size = Math.floor(b.length / TAKES[name]);
    return Array.from({ length: TAKES[name] }, (_, k) => {
      const t = audio.createBuffer(1, size, b.sampleRate);
      t.copyToChannel(b.getChannelData(0).slice(k * size, (k + 1) * size), 0);
      return t;
    });
  });
/** El ambiente se repite: los dos últimos segundos se funden con los dos primeros para que no se note el salto. */
const loop = (f: Block): Job<AudioBuffer> =>
  file(f, async bytes => {
    const d = (await audio.decodeAudioData(bytes.buffer)).getChannelData(0),
      n = 88200,
      size = d.length - n,
      t = audio.createBuffer(1, size, 44100),
      o = d.slice(0, size);
    for (let i = 0; i < n; i++) {
      const k = ((i / n) * Math.PI) / 2;
      o[i] = d[i]! * Math.sin(k) + d[size + i]! * Math.cos(k);
    }
    t.copyToChannel(o, 0);
    return t;
  });

const noises: Jobs<Record<Noise, AudioBuffer[]>> = {
  shot: takes(shot, 'shot'),
  smg: takes(smg, 'smg'),
  shotgun: takes(shotgun, 'shotgun'),
  ak: takes(ak, 'ak'),
  concrete: takes(concrete, 'concrete'),
  metal: takes(metal, 'metal'),
  wood: takes(wood, 'wood'),
  step_concrete: takes(stepConcrete, 'step_concrete'),
  step_metal: takes(stepMetal, 'step_metal'),
  step_wood: takes(stepWood, 'step_wood'),
  land: takes(land, 'land'),
  casing: takes(casing, 'casing'),
  hurt: takes(hurt, 'hurt'),
  die: takes(die, 'die'),
};
const common = {
  squad: model(squad),
  hands: model(hands),
  guns: model(guns),
  sky: around(sky),
  items: model(items),
};
const sheet = skin(sheetMap, sheetNormal, sheetArm);

/** Lo que pide cada mapa. Lo que se repite entre dos se lee una sola vez. */
export const KITS = {
  hall: all<HallKit>({
    ...common,
    sounds: all<Sounds>({ ...noises, ambient: loop(ambient) }),
    props: model(props),
    light: lit(light),
    maps: all<Record<Skin, Sheets>>({
      floor: skin(floorMap, floorNormal, floorArm),
      wall: skin(wallMap, wallNormal, wallArm),
      sheet,
      plate: skin(plateMap, plateNormal, plateArm),
      paint: skin(paintMap, paintNormal, paintArm),
      container: skin(containerMap, containerNormal, containerArm),
      planks: skin(planksMap, planksNormal, planksArm),
    }),
  }),
  valencia: all<CityKit>({
    ...common,
    sounds: all<Sounds>({ ...noises, plaza: loop(plaza), water: loop(water) }),
    street: model(street),
    plants: model(plants),
    yard: model(yard),
    fountain: model(fountain),
    plaza: model(plazaModel),
    day: around(day),
    dome: picture(dome, true),
    maps: all<CityKit['maps']>({
      sheet,
      ashlar: stone(ashlarMap, ashlarNormal),
      brick: stone(brickMap, brickNormal),
      mosaic: stone(mosaicMap, mosaicNormal),
      pave: stone(paveMap, paveNormal),
      setts: stone(settsMap, settsNormal),
      losas: stone(losasMap, losasNormal),
      timber: stone(timberMap, timberNormal),
      granite: stone(graniteMap, graniteNormal),
      marble: stone(marbleMap, marbleNormal),
      stucco: stone(stuccoMap, stuccoNormal),
      tile: stone(tileMap, tileNormal),
    }),
  }),
} satisfies Record<MapName, Job<Kit>>;
