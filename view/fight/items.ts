/** Dibuja botiquines, armadura, armas y el maletín de la campaña: flotan y giran, y dejan la base cuando faltan. Las armas soltadas, tumbadas en el suelo. */
import * as T from 'three';
import type { Drop } from '../../sim/drops.ts';
import type { Vec } from '../../sim/map.ts';
import type { Aid, Item, ItemKind } from '../../sim/items.ts';
import { isGun } from '../../sim/weapons.ts';
import type { Gun } from '../../sim/weapons.ts';
import type { Kit } from '../assets.ts';
import { gunOf } from './hands.ts';
import { partsOf } from '../hall/props.ts';

const SIZE: Record<Aid, number> = { small: 1.05, big: 1.68, armour: 1.35 },
  GLOW: Record<Aid, number> = { small: 0xff8a7a, big: 0xff4b3a, armour: 0x58a6ff },
  /** El de todas las armas. */ GOLD = 0xffc53d;
/** Color, brillo y metal de cada parte de `items.glb`. */
const PAINT: Record<string, Record<string, [colour: number, rough: number, metal: number]>> = {
  kit: {
    white: [0xe9e8e2, 0.42, 0],
    trim: [0xc9c8c2, 0.5, 0],
    red: [0xc4140f, 0.45, 0],
    dark: [0x26292c, 0.6, 0],
    steel: [0xa9afb4, 0.3, 0.9],
  },
  vest: {
    cloth: [0x1f4694, 0.92, 0],
    belt: [0x18376f, 0.95, 0],
    strap: [0x18376f, 0.95, 0],
    pouch: [0x2550a6, 0.9, 0],
    flap: [0x2a5ab8, 0.9, 0],
    web: [0x142d5c, 0.85, 0],
    dark: [0x15181d, 0.5, 0],
  },
};

/** Tela recia: trama cruzada y manchas suaves, sobre las que va el color. */
const cloth = (): T.Texture => {
  const c = document.createElement('canvas'),
    n = (c.width = c.height = 256),
    g = c.getContext('2d')!,
    d = g.createImageData(n, n),
    wave = (x: number, y: number): number =>
      Math.sin((x * Math.PI) / 64 + 2 * Math.sin((y * Math.PI) / 128)) *
      Math.sin((y * Math.PI) / 64 + 1.5 * Math.sin((x * Math.PI) / 128));
  for (let i = 0; i < n * n; i++) {
    const x = i % n,
      y = Math.floor(i / n),
      v = 205 + (((x >> 1) + (y >> 1)) & 1 ? 22 : -22) + wave(x, y) * 26;
    d.data.set([v, v, v, 255], i * 4);
  }
  g.putImageData(d, 0, 0);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
/** Coordenadas por la cara que más de frente mira; la textura cubre 16 cm. */
const wrap = (shape: T.BufferGeometry): void => {
  const at = shape.attributes.position!,
    n = shape.attributes.normal!,
    uv = new Float32Array(at.count * 2);
  for (let i = 0; i < at.count; i++) {
    const x = Math.abs(n.getX(i)),
      y = Math.abs(n.getY(i)),
      z = Math.abs(n.getZ(i));
    uv[i * 2] = (x > y && x > z ? at.getZ(i) : at.getX(i)) / 0.16;
    uv[i * 2 + 1] = (y > x && y > z ? at.getZ(i) : at.getY(i)) / 0.16;
  }
  shape.setAttribute('uv', new T.BufferAttribute(uv, 2));
};

/** El maletín de la receta: cuero, cantos y cierres de latón. */
const makeBag = (): T.Group => {
  const o = new T.Group(),
    skin = (color: number, roughness: number, metalness = 0): T.Material =>
      new T.MeshStandardMaterial({ color, roughness, metalness, emissive: color, emissiveIntensity: 0.25 }),
    leather = skin(0x7a3b1c, 0.6),
    dark = skin(0x2b1810, 0.7),
    brass = skin(0xd9a53a, 0.3, 0.8);
  const add = (shape: T.BufferGeometry, of: T.Material, x: number, y: number, z = 0): T.Mesh => {
    const m = new T.Mesh(shape, of);
    m.position.set(x, y, z);
    m.castShadow = true;
    o.add(m);
    return m;
  };
  add(new T.BoxGeometry(0.62, 0.42, 0.16), leather, 0, 0);
  add(new T.BoxGeometry(0.64, 0.02, 0.18), dark, 0, 0.06);
  for (const x of [-0.3, 0.3]) for (const y of [-0.2, 0.2]) add(new T.BoxGeometry(0.07, 0.07, 0.18), brass, x, y);
  for (const x of [-0.17, 0.17]) add(new T.BoxGeometry(0.06, 0.08, 0.19), brass, x, 0.06);
  add(new T.TorusGeometry(0.09, 0.018, 8, 20, Math.PI), dark, 0, 0.21);
  o.scale.setScalar(1.3);
  return o;
};

export const makeShelf = (
  scene: T.Scene,
  items: Item[],
  kit: Kit,
): ((items: Item[], drops: Drop[], time: number, bag: Vec | null) => void) => {
  const weave = cloth(),
    models = Object.fromEntries(
      Object.entries(PAINT).map(([model, paint]) => [
        model,
        partsOf(kit.items.scene, model).map(({ part, shape }) => {
          const [color, roughness, metalness] = paint[part]!,
            map = model === 'vest' && part !== 'dark' ? weave : null;
          if (map) wrap(shape);
          // Un poco de luz propia: hay que verlos de lejos.
          return {
            shape,
            skin: new T.MeshStandardMaterial({
              color,
              roughness,
              metalness,
              map,
              emissive: color,
              emissiveMap: map,
              emissiveIntensity: model === 'vest' ? 0.4 : 0.12,
            }),
          };
        }),
      ]),
    );
  const make = (kind: ItemKind): T.Object3D => {
    const o = new T.Group();
    if (isGun(kind)) {
      const g = gunOf(kit, kind);
      g.position.sub(new T.Box3().setFromObject(g).getCenter(new T.Vector3()));
      o.scale.setScalar(1.6);
      return o.add(g);
    }
    for (const { shape, skin } of models[kind === 'armour' ? 'vest' : 'kit']!) {
      const m = new T.Mesh(shape, skin);
      m.castShadow = true;
      o.add(m);
    }
    o.scale.setScalar(SIZE[kind]);
    return o;
  };
  const ring = (color: number, [x, y, z]: Vec): T.Mesh<T.RingGeometry, T.MeshBasicMaterial> => {
    const base = new T.Mesh(
      new T.RingGeometry(0.42, 0.5, 40),
      new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }),
    );
    base.rotation.x = -Math.PI / 2;
    base.position.set(x, y + 0.02, z);
    return base;
  };
  const all = items.map(i => {
    const body = make(i.kind),
      base = ring(isGun(i.kind) ? GOLD : GLOW[i.kind], i.at);
    scene.add(body, base);
    return { at: i.at.join(), body, base };
  });
  /** El maletín. Se hace la primera vez que hace falta. */
  let bag: { body: T.Group; base: T.Mesh } | null = null;
  /** Las soltadas de cada clase que se han dibujado alguna vez: se reutilizan. */
  const flat = new Map<Gun, T.Object3D[]>();
  const lay = (kind: Gun): T.Object3D => {
    const o = make(kind),
      side = new T.Group();
    side.add(...o.children);
    side.rotation.z = Math.PI / 2;
    o.add(side);
    // Apoyada en el suelo.
    o.updateMatrixWorld(true);
    side.position.y = -new T.Box3().setFromObject(o).min.y / o.scale.y;
    scene.add(o);
    return o;
  };
  // Un modo puede no poner todos los del mapa: los que faltan no se dibujan.
  return (now, drops, time, bagAt) => {
    if (bagAt && !bag) {
      bag = { body: makeBag(), base: ring(GOLD, bagAt) };
      scene.add(bag.body, bag.base);
    }
    if (bag) bag.body.visible = bag.base.visible = !!bagAt;
    if (bag && bagAt) {
      bag.base.position.set(bagAt[0], bagAt[1] + 0.02, bagAt[2]);
      bag.body.position.set(bagAt[0], bagAt[1] + 0.85 + Math.sin(time * 2.2) * 0.07, bagAt[2]);
      bag.body.rotation.y = time * 1.6;
    }
    for (const pile of flat.values()) for (const o of pile) o.visible = false;
    const used = new Map<Gun, number>();
    for (const { kind, body, look } of drops) {
      const k = used.get(kind) ?? 0,
        pile = flat.get(kind) ?? [];
      used.set(kind, k + 1);
      flat.set(kind, pile);
      const o = (pile[k] ??= lay(kind));
      o.visible = true;
      o.position.set(...body.pos);
      o.rotation.y = look + 0.9;
    }
    all.forEach(({ at, body, base }, k) => {
      const i = now.find(o => o.at.join() === at);
      base.visible = !!i;
      if (!i) {
        body.visible = false;
        return;
      }
      body.visible = !i.wait;
      body.position.set(i.at[0], i.at[1] + 0.75 + Math.sin(time * 2.2 + k) * 0.07, i.at[2]);
      body.rotation.y = time * 1.6 + k;
      base.material.opacity = i.wait ? 0.22 : 0.8;
    });
  };
};
