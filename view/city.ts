/** Dibuja un sitio real: suelo, edificios, los de alrededor que solo se ven, sol y cielo. */
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { wall } from '../sim/game.ts';
import type { Arena, Kind, Vec } from '../sim/map.ts';
import { POLE } from '../sim/place.ts';
import type { Place, Solid } from '../sim/place.ts';
import type { Kit } from './assets.ts';

/** Una tarde de primavera en Valencia: el sol, al suroeste y a media altura. Con y hacia arriba y el norte hacia -z. */
const SUN = new T.Vector3(-.62, .74, .42).normalize(), HAZE = 0xc3d3e2;
const TONE: Record<Kind, number> = { floor: 0x8f8c86, wall: 0xb9b4aa, low: 0xb9b4aa, high: 0xb9b4aa, step: 0xb9b4aa, crate: 0xb9b4aa, house: 0xbfbdb8, stone: 0xcbb896, fence: 0x7d8791, hedge: 0x5f7a4c, trunk: 0x6d5a46 };
const GROUND = { square: 0xa39a8c, garden: 0x76845c, road: 0x77787b };

const paint = (g: T.BufferGeometry, colour: T.Color): T.BufferGeometry => { const n = g.attributes.position!.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) colour.toArray(c, i * 3); g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; };
const flat = (rings: [number, number][][], y: number): T.BufferGeometry => {
  // La forma se dibuja en vertical y se tumba: así la cara queda hacia arriba.
  const to = (r: [number, number][]): T.Vector2[] => r.map(([x, z]) => new T.Vector2(x, -z)), s = new T.Shape(to(rings[0]!)); s.holes.push(...rings.slice(1).map(h => new T.Path(to(h)))); return new T.ShapeGeometry(s).rotateX(-Math.PI / 2).translate(0, y, 0);
};
const raise = (s: Solid): T.BufferGeometry => {
  const at: number[] = [], normal: number[] = [], uv: number[] = [];
  s.rings.forEach((r, k) => {
    const turn = r.reduce((t, [x, z], i) => { const [p, q] = r[(i + 1) % r.length]!; return t + x * q - p * z; }, 0) > 0 === (k === 0) ? r : [...r].reverse();
    turn.forEach(([x, z], i) => { const [p, q] = turn[(i + 1) % turn.length]!, n = Math.hypot(p - x, q - z); for (const [a, b, h, u] of [[x, z, s.low, 0], [p, q, s.high, n], [p, q, s.low, n], [x, z, s.low, 0], [x, z, s.high, 0], [p, q, s.high, n]] as const) { at.push(a, h, b); normal.push((q - z) / n, 0, -(p - x) / n); uv.push(u, h); } });
  });
  const sides = new T.BufferGeometry(); sides.setAttribute('position', new T.Float32BufferAttribute(at, 3)); sides.setAttribute('normal', new T.Float32BufferAttribute(normal, 3)); sides.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  const caps = [flat(s.rings, s.high)]; if (s.low > 0) { const under = flat(s.rings, s.low), i = under.index!; for (let k = 0; k < i.count; k += 3) { const a = i.getX(k); i.setX(k, i.getX(k + 1)); i.setX(k + 1, a); } const n = under.attributes.normal!; for (let k = 0; k < n.count; k++) n.setY(k, -1); caps.push(under); }
  return mergeGeometries([sides, ...caps.map(c => c.toNonIndexed())]);
};

export const makeCity = (d: Place, arena: Arena, kit: Kit): { scene: T.Scene; frame: (time: number) => void; sunAt: (p: Vec) => number } => {
  const scene = new T.Scene(); scene.background = new T.Color(HAZE); scene.fog = new T.Fog(HAZE, 90, 330); scene.environment = kit.sky; scene.environmentIntensity = .35;
  const still = (m: T.Mesh): T.Mesh => { m.matrixAutoUpdate = false; m.updateMatrix(); scene.add(m); return m; }, wide = d.half + 260, tint = new T.Color();
  const ground = still(new T.Mesh(new T.PlaneGeometry(wide * 2, wide * 2).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: TONE.floor, roughness: .95 }))); ground.receiveShadow = true;
  // Cada mancha de suelo, un milímetro por encima de la anterior para que no parpadeen.
  const patches = d.areas.map((a, i) => paint(flat(a.rings, .004 + i * .0006), tint.set(GROUND[a.kind]))); if (patches.length) still(new T.Mesh(mergeGeometries(patches), new T.MeshStandardMaterial({ vertexColors: true, roughness: .95 }))).receiveShadow = true;
  const skin = new T.MeshStandardMaterial({ vertexColors: true, roughness: .92 });
  // En gris, cada edificio con un tono algo distinto para que se distingan.
  for (const near of [true, false]) { const list = d.solids.filter(s => s.play === near).map(s => paint(raise(s), tint.set(TONE[s.kind]).multiplyScalar(s.kind === 'house' ? .82 + (Math.abs(s.rings[0]![0]![0] * 37.7 + s.rings[0]![0]![1] * 11.3) % 1) * .3 : 1))); if (!list.length) continue; const m = still(new T.Mesh(mergeGeometries(list), skin)); m.castShadow = m.receiveShadow = true; }
  const poles = d.poles.filter(p => Math.max(Math.abs(p.at[0]), Math.abs(p.at[1])) < d.half + 40).flatMap(({ at: [x, z], kind }) => {
    const { half, high } = POLE[kind], post = paint(new T.CylinderGeometry(half * .8, half, high, 10).translate(x, high / 2, z).toNonIndexed(), tint.set(TONE[kind === 'tree' ? 'trunk' : 'fence']));
    return [post, kind === 'tree' ? paint(new T.IcosahedronGeometry(1.9, 1).translate(x, high + 1.1, z), tint.set(TONE.hedge)) : paint(new T.IcosahedronGeometry(.32, 1).translate(x, high + .2, z), tint.set(0xe8e4d8))];
  }); if (poles.length) { const m = still(new T.Mesh(mergeGeometries(poles), skin)); m.castShadow = m.receiveShadow = true; }

  scene.add(new T.HemisphereLight(0xcfe2f5, 0xb8a68a, 1.5));
  const sun = new T.DirectionalLight(0xfff0d6, 3.4), R = d.half * 1.45; sun.position.copy(SUN).multiplyScalar(190); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .06; Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 20, far: 360 }); scene.add(sun);
  const to = SUN.toArray() as Vec, sunAt = (p: Vec): number => wall(p, to, [], 150, arena.blocks).t < 150 ? 0 : 1;
  return { scene, sunAt, frame: () => {} };
};
