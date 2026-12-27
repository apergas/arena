/** Dibuja botiquines y armadura: flotan y giran, y dejan la base cuando faltan. */
import * as T from 'three';
import type { Item, ItemKind } from '../sim/items.ts';

const white = new T.MeshLambertMaterial({ color: 0xf6f7f9, emissive: 0x30343a }), red = new T.MeshLambertMaterial({ color: 0xe0332e, emissive: 0x5a0d0b }), blue = new T.MeshLambertMaterial({ color: 0x2f7fe0, emissive: 0x0c2c5c }), steel = new T.MeshLambertMaterial({ color: 0xc3d0de, emissive: 0x1f2a36 });
const box = (w: number, h: number, d: number, skin: T.Material, x = 0, y = 0, z = 0): T.Mesh => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), skin); m.position.set(x, y, z); m.castShadow = true; return m; };
const kit = (s: number): T.Group => { const g = new T.Group(); g.add(box(.6, .42, .28, white), box(.3, .1, .3, red), box(.1, .3, .3, red), box(.24, .05, .08, red, 0, .25)); g.scale.setScalar(s); return g; };
const vest = (): T.Group => { const g = new T.Group(); g.add(box(.62, .6, .3, blue), box(.2, .16, .3, steel, -.28, .32), box(.2, .16, .3, steel, .28, .32), box(.34, .34, .34, steel, 0, .02)); return g; };
const MAKE: Record<ItemKind, () => T.Group> = { small: () => kit(.8), big: () => kit(1.35), armour: vest }, GLOW: Record<ItemKind, number> = { small: 0xff8a7a, big: 0xff4b3a, armour: 0x58a6ff };

export const makeShelf = (scene: T.Scene, items: Item[]): (items: Item[], time: number) => void => {
  const all = items.map(i => { const body = MAKE[i.kind](), base = new T.Mesh(new T.RingGeometry(.42, .52, 32), new T.MeshBasicMaterial({ color: GLOW[i.kind], transparent: true, opacity: .8 })); base.rotation.x = -Math.PI / 2; base.position.set(i.at[0], i.at[1] + .02, i.at[2]); scene.add(body, base); return { body, base }; });
  return (now, time) => now.forEach((i, k) => { const { body, base } = all[k]!; body.visible = !i.wait; body.position.set(i.at[0], i.at[1] + .75 + Math.sin(time * 2.2 + k) * .07, i.at[2]); body.rotation.y = time * 1.6 + k; base.material.opacity = i.wait ? .22 : .8; });
};
