/** Dibuja botiquines y armadura: flotan y giran, y dejan la base cuando faltan. */
import * as T from 'three';
import type { Item, ItemKind } from '../sim/items.ts';
import type { Kit } from './assets.ts';

const SIZE: Record<ItemKind, number> = { small: 1.05, big: 1.68, armour: 1.35 }, GLOW: Record<ItemKind, number> = { small: 0xff8a7a, big: 0xff4b3a, armour: 0x58a6ff };

export const makeShelf = (scene: T.Scene, items: Item[], kit: Kit): (items: Item[], time: number) => void => {
  const make = (kind: ItemKind): T.Object3D => {
    const from = kit.items.scene.getObjectByName(kind === 'armour' ? 'armour' : 'kit'); if (!from) throw new Error(`Falta el objeto ${kind}`); const o = from.clone(); o.scale.setScalar(SIZE[kind]);
    // Un poco de luz propia: hay que verlos de lejos.
    o.traverse(x => { const m = x as T.Mesh; if (!m.isMesh) return; m.castShadow = true; const skin = (m.material as T.MeshStandardMaterial).clone(); skin.emissive.set(0xffffff); skin.emissiveMap = skin.map; skin.emissiveIntensity = kind === 'armour' ? .5 : .1; skin.side = T.DoubleSide; m.material = skin; }); return o;
  };
  const all = items.map(i => { const body = make(i.kind), base = new T.Mesh(new T.RingGeometry(.42, .5, 40), new T.MeshBasicMaterial({ color: GLOW[i.kind], transparent: true, opacity: .8, depthWrite: false })); base.rotation.x = -Math.PI / 2; base.position.set(i.at[0], i.at[1] + .02, i.at[2]); scene.add(body, base); return { body, base }; });
  return (now, time) => now.forEach((i, k) => { const { body, base } = all[k]!; body.visible = !i.wait; body.position.set(i.at[0], i.at[1] + .75 + Math.sin(time * 2.2 + k) * .07, i.at[2]); body.rotation.y = time * 1.6 + k; base.material.opacity = i.wait ? .22 : .8; });
};
