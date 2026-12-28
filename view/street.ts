/** Lo que hay en la calle: balcones, farolas, naranjos, bancos, terrazas y contenedores. Se hacen con código y las repetidas se dibujan de una vez. */
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BALCONY } from '../sim/facade.ts';
import type { Opening } from '../sim/facade.ts';
import { ARMS, PLINTH, POLE, PROP, SHADE } from '../sim/place.ts';
import type { Place, Prop } from '../sim/place.ts';

const hue = new T.Color();
export const paint = (g: T.BufferGeometry, colour: T.ColorRepresentation): T.BufferGeometry => { const f = g.index ? g.toNonIndexed() : g, n = f.attributes.position!.count, c = new Float32Array(n * 3); hue.set(colour); for (let i = 0; i < n; i++) hue.toArray(c, i * 3); f.setAttribute('color', new T.BufferAttribute(c, 3)); return f; };
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number): T.BufferGeometry => paint(new T.BoxGeometry(w, h, d).translate(x, y, z), c);
const tube = (r: number, s: number, h: number, x: number, y: number, z: number, c: number, sides = 8): T.BufferGeometry => paint(new T.CylinderGeometry(r, s, h, sides).translate(x, y, z), c);
const IRON = 0x1f2422, WOOD = 0x7a5534, STONE = 0xb9ae9a, CLOTH = 0xe9e0cc;

/** Un metro de balcón a lo ancho de `wide`, con la pared en z = 0. */
const balcony = (wide: number): T.BufferGeometry => {
  const d = BALCONY.deep, w = wide / 2, y = BALCONY.rail - .02, bits = [box(wide, BALCONY.slab, d, 0, -BALCONY.slab / 2, d / 2, STONE), box(wide - .1, .05, d - .06, 0, -BALCONY.slab - .025, (d - .06) / 2, 0x9b907d), box(wide, .035, .04, 0, y, d - .03, IRON), box(wide, .025, .025, 0, .08, d - .03, IRON)];
  for (const s of [-1, 1]) { bits.push(box(.04, .035, d, s * (w - .02), y, d / 2, IRON), box(.025, .025, d, s * (w - .02), .08, d / 2, IRON)); for (let k = 0; k < 4; k++) bits.push(box(.016, y, .016, s * (w - .02), y / 2, d * (k + .5) / 4, IRON)); }
  for (let k = 0, n = Math.round(wide / .11); k <= n; k++) bits.push(box(.016, y, .016, -w + .02 + (wide - .04) * k / n, y / 2, d - .03, IRON)); return mergeGeometries(bits);
};
/** La farola de la plaza: columna de hierro y cinco faroles. */
const lamp = (): T.BufferGeometry => {
  const high = POLE.lamp.high, bits = [tube(.16, .16, .9, 0, .45, 0, IRON, 10), tube(.1, .13, .3, 0, 1.05, 0, IRON, 10), tube(.05, .085, high - 1.2, 0, 1.2 + (high - 1.2) / 2, 0, IRON), tube(.1, .06, .12, 0, 2.7, 0, IRON)];
  const lantern = (x: number, y: number, z: number): void => { bits.push(tube(.13, .08, .3, x, y, z, 0xf3ead2, 6), tube(.02, .16, .13, x, y + .21, z, IRON, 6), tube(.09, .05, .05, x, y - .17, z, IRON, 6)); };
  lantern(0, ARMS.high - .3, 0); bits.push(tube(.03, .04, .75, 0, high + .3, 0, IRON));
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + .4, x = Math.cos(a) * .45, z = Math.sin(a) * .45; lantern(x, high + .22, z); bits.push(paint(new T.TorusGeometry(.225, .018, 5, 10, Math.PI).rotateZ(Math.PI).translate(.225, high, 0).rotateY(-a), IRON)); } return mergeGeometries(bits);
};
const bench = (): T.BufferGeometry => { const { half: [a, b], high } = PROP.bench, bits = [-1, 1].map(s => box(.12, high - .06, b * 1.7, s * (a - .25), (high - .06) / 2, 0, STONE)); for (let k = 0; k < 4; k++) bits.push(box(a * 2, .05, b * .42, 0, high - .03, (k - 1.5) * b * .5, WOOD)); return mergeGeometries(bits); };
const table = (): T.BufferGeometry => {
  const { half: [a], high } = PROP.table, bits = [tube(.36, .36, .03, 0, high - .02, 0, 0xc9c4b8, 16), tube(.03, .03, high, 0, high / 2, 0, IRON), tube(.24, .26, .06, 0, .03, 0, IRON, 12), tube(.022, .022, SHADE.high, 0, SHADE.high / 2, 0, WOOD, 6)];
  for (const s of [-1, 1]) { const x = s * (a - .24); bits.push(box(.42, .04, .42, x, .45, 0, 0x8a6a45), box(.04, .34, .42, x + s * .2, .62, 0, 0x8a6a45)); for (const i of [-1, 1]) for (const j of [-1, 1]) bits.push(box(.03, .45, .03, x + i * .18, .22, j * .18, IRON)); }
  const top = new T.ConeGeometry(SHADE.half * Math.SQRT2, SHADE.high - SHADE.low - .15, 4, 1, true).rotateY(Math.PI / 4).translate(0, (SHADE.high + SHADE.low + .15) / 2, 0); bits.push(paint(top, CLOTH)); for (const [w, d, x, z] of [[SHADE.half * 2, .02, 0, SHADE.half], [SHADE.half * 2, .02, 0, -SHADE.half], [.02, SHADE.half * 2, SHADE.half, 0], [.02, SHADE.half * 2, -SHADE.half, 0]] as const) bits.push(box(w, .17, d, x, SHADE.low + .08, z, CLOTH)); return mergeGeometries(bits);
};
const bin = (): T.BufferGeometry => { const { half: [a, b], high } = PROP.bin, c = 0x4d5a50, bits = [box(a * 2 - .08, high - .32, b * 2 - .1, 0, (high - .32) / 2 + .12, 0, c), box(a * 2, .08, b * 2, 0, high - .17, 0, 0x3b463e), box(a * 2 - .1, .12, b * 2 - .1, 0, high - .06, 0, 0xc7a62a), box(a * 1.2, .3, .01, 0, .75, b - .045, 0xd8d8d0)]; for (let k = -3; k <= 3; k++) bits.push(box(.05, high - .4, .03, k * .24, high / 2, -b + .045, 0x445046)); for (const x of [-1, 1]) for (const z of [-1, 1]) bits.push(paint(new T.CylinderGeometry(.09, .09, .06, 8).rotateZ(Math.PI / 2).translate(x * (a - .2), .09, z * (b - .2)), 0x151515)); return mergeGeometries(bits); };

/** Copas de hojas sueltas, con la luz repartida como en una bola. */
const crown = (): T.BufferGeometry => {
  const bits: T.BufferGeometry[] = [], m = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(); let seed = 9; const dice = (): number => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
  for (let k = 0; k < 46; k++) { const y = 1 - 2 * (k + .5) / 46, a = k * 2.39996, s = Math.sqrt(1 - y * y), r = .72 + dice() * .28; v.set(Math.cos(a) * s * 1.35 * r, y * 1.1 * r, Math.sin(a) * s * 1.35 * r); q.setFromEuler(e.set(dice() * 6, dice() * 6, dice() * 6)); const g = new T.PlaneGeometry(1.25, 1.25).applyMatrix4(m.compose(v, q, new T.Vector3(1, 1, 1))).toNonIndexed(), p = g.attributes.position!, n = g.attributes.normal!; for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i) * 1.2 + .35, p.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); } bits.push(paint(g, new T.Color().setScalar(.72 + (y + 1) * .16 + dice() * .1))); } return mergeGeometries(bits);
};

/** Pone todo en la escena. `spray` es el dibujo de las hojas. */
export const makeStreet = (scene: T.Scene, d: Place, openings: Opening[], spray: T.Texture): void => {
  const solid = new T.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .1, side: T.DoubleSide }), m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), at = new T.Vector3(), size = new T.Vector3();
  const many = <X>(shape: T.BufferGeometry, look: T.Material, list: X[], where: (x: X) => { x: number; y?: number; z: number; yaw: number; size?: [number, number, number] }): void => { if (!list.length) return; const o = new T.InstancedMesh(shape, look, list.length); list.forEach((x, i) => { const w = where(x); o.setMatrixAt(i, m.compose(at.set(w.x, w.y ?? 0, w.z), q.setFromAxisAngle(up, w.yaw), size.set(...(w.size ?? [1, 1, 1])))); }); o.castShadow = o.receiveShadow = true; o.computeBoundingSphere(); scene.add(o); };
  const hung = openings.filter(o => o.near && o.kind === 'balcony'), mean = 1.6;
  many(balcony(mean), solid, hung, o => ({ x: o.at[0], y: o.y, z: o.at[1], yaw: Math.atan2(o.out[0], o.out[1]), size: [(o.w + .44) / mean, 1, 1] }));
  const near = d.poles.filter(p => Math.max(Math.abs(p.at[0]), Math.abs(p.at[1])) < d.half + 60), spin = ([x, z]: [number, number]): number => Math.abs(x * 7.3 + z * 3.1) % 6.28, trees = near.filter(p => p.kind === 'tree');
  many(lamp(), solid, near.filter(p => p.kind === 'lamp'), p => ({ x: p.at[0], z: p.at[1], yaw: spin(p.at) }));
  const { half, high } = POLE.tree; many(mergeGeometries([paint(new T.CylinderGeometry(half * .6, half, high + .4, 9).translate(0, (high + .4) / 2, 0), 0x6b5a48), ...[0, 2.1, 4.2].map(a => paint(new T.CylinderGeometry(.04, .08, 1.3, 6).translate(0, .6, 0).rotateZ(.7).rotateY(a).translate(0, high - .2, 0), 0x6b5a48))]), solid, trees, p => ({ x: p.at[0], z: p.at[1], yaw: spin(p.at) }));
  const green = new T.MeshStandardMaterial({ map: spray, vertexColors: true, alphaTest: .45, side: T.DoubleSide, roughness: .75 }); many(crown(), green, trees, p => { const k = 1 + spin(p.at) / 6.28 * .35; return { x: p.at[0], y: high + 1.05 * k, z: p.at[1], yaw: spin(p.at) * 3, size: [k, k, k] }; });
  for (const [kind, shape] of [['bench', bench], ['table', table], ['bin', bin]] as [Prop['kind'], () => T.BufferGeometry][]) many(shape(), solid, d.props.filter(p => p.kind === kind), p => ({ x: p.at[0], z: p.at[1], yaw: -p.yaw }));
};

/** La fuente: las figuras de bronce, el agua que cae del pedestal, la de los cántaros y dos surtidores. `flow` es el dibujo del agua, que baja. */
export const makeFountain = (scene: T.Scene, d: Place, models: T.Object3D, flow: T.Texture): void => {
  const plinth = d.solids.find(s => s.mark === 'plinth')?.rings[0]; if (!plinth) return; const x = plinth.reduce((s, p) => s + p[0], 0) / plinth.length, z = plinth.reduce((s, p) => s + p[1], 0) / plinth.length, LEVEL = .72;
  const bronze = new T.MeshStandardMaterial({ color: 0x4d4435, metalness: .55, roughness: .42 }), shape = (name: string): T.BufferGeometry => { let g: T.BufferGeometry | null = null; models.updateMatrixWorld(true); models.traverse(o => { if (!g && o instanceof T.Mesh && (o.name.startsWith(name) || o.parent?.name.startsWith(name))) g = (o.geometry as T.BufferGeometry).clone().applyMatrix4(o.matrixWorld); }); if (!g) throw new Error(`Falta ${name} en fountain.glb`); return g; };
  const river = new T.Mesh(shape('river'), bronze); river.position.set(x, PLINTH - .02, z); river.castShadow = river.receiveShadow = true; scene.add(river);
  const girls = d.props.filter(p => p.kind === 'girl'), many = new T.InstancedMesh(shape('girl'), bronze, girls.length), m = new T.Matrix4(); girls.forEach((p, i) => many.setMatrixAt(i, m.makeRotationY(Math.atan2(Math.cos(p.yaw), Math.sin(p.yaw))).setPosition(p.at[0], 1.07, p.at[1]))); many.castShadow = many.receiveShadow = true; many.computeBoundingSphere(); scene.add(many);
  const at: number[] = [], uv: number[] = [], index: number[] = [], ribbon = (line: T.Vector3[], wide: (k: number) => T.Vector3, u0: number, u1: number): void => { const o = at.length / 3; let run = 0; line.forEach((p, i) => { if (i) run += p.distanceTo(line[i - 1]!); const w = wide(i / (line.length - 1)); at.push(p.x - w.x, p.y - w.y, p.z - w.z, p.x + w.x, p.y + w.y, p.z + w.z); uv.push(u0, -run * .8, u1, -run * .8); if (i) { const a = o + i * 2; index.push(a - 2, a - 1, a, a - 1, a + 1, a); } }); };
  // La cortina que rebosa por el borde del pedestal.
  plinth.forEach((p, i) => { const q = plinth[(i + 1) % plinth.length]!, u = [p, q].map(([a, b]) => { const n = Math.hypot(a - x, b - z); return [(a - x) / n, (b - z) / n] as const; }), drop = (k: 0 | 1, d0: number, y: number): T.Vector3 => { const [a, b] = k ? q : p; return new T.Vector3(a + u[k]![0] * d0, y, b + u[k]![1] * d0); }; const o = at.length / 3; [[-.35, PLINTH + .02], [.1, PLINTH], [.2, PLINTH - .16], [.26, LEVEL]].forEach(([e, y], j) => { for (const k of [0, 1] as const) { const v = drop(k, e!, y!); at.push(v.x, v.y, v.z); uv.push((i + k) * .5, -j * .25); } if (j) { const a = o + j * 2; index.push(a - 2, a - 1, a, a - 1, a + 1, a); } }); });
  const foam = (cx: number, cz: number, r: number): void => { for (let k = 0; k < 3; k++) { const a = k * Math.PI / 3; ribbon([new T.Vector3(cx - Math.cos(a) * r, LEVEL + .015 + k * .004, cz - Math.sin(a) * r), new T.Vector3(cx + Math.cos(a) * r, LEVEL + .015 + k * .004, cz + Math.sin(a) * r)], () => new T.Vector3(-Math.sin(a) * r * .5, 0, Math.cos(a) * r * .5), 0, .6); } };
  for (const { at: [gx, gz], yaw } of girls) { const u = Math.cos(yaw), v = Math.sin(yaw), line = Array.from({ length: 9 }, (_, i) => { const t = i / 8 * .5; return new T.Vector3(gx + u * (.38 + 1.5 * t), 1.97 - 4.9 * t * t - .1 * t, gz + v * (.38 + 1.5 * t)); }); ribbon(line, k => new T.Vector3(-v, 0, u).multiplyScalar(.035 + k * .05), .1, .35); ribbon(line, k => new T.Vector3(u, 1, v).multiplyScalar(.025 + k * .02), .5, .7); foam(gx + u * 1.13, gz + v * 1.13, .3); }
  for (const s of [-1, 1]) { const cx = x + s * 6.6; for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5, out = .25 + k % 3 * .16; ribbon(Array.from({ length: 8 }, (_, i) => { const t = i / 7; return new T.Vector3(cx + Math.cos(a) * out * t * 1.4, LEVEL + (1.5 - k % 3 * .3) * 4 * (t * .82 + .18) * (1 - (t * .82 + .18)) + .02, z + Math.sin(a) * out * t * 1.4); }), t => new T.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(.05 + t * .1), k * .1, k * .1 + .25); } foam(cx, z, .8); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals(); const veil = new T.Mesh(g, new T.MeshStandardMaterial({ map: flow, transparent: true, depthWrite: false, side: T.DoubleSide, roughness: .3, emissive: 0x9fb4bd, emissiveIntensity: .12 })); veil.receiveShadow = true; scene.add(veil);
};
