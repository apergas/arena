/** Las verjas cubiertas de enredadera: un cuerpo de cantos redondos y ramitas sueltas, que se dibujan de una vez. */
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { edgesOf } from '../sim/facade.ts';
import type { Place, Solid } from '../sim/place.ts';
import { hoop, inset, makeClay } from './relief.ts';
import type { Spot } from './relief.ts';

const dicer = (seed: number) => (): number => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
/** Los setos que se recortan, y las verjas cubiertas de enredadera. */
export const trimmed = (s: Solid): boolean => s.low === 0 && s.rings[0]!.length > 2 && (s.kind === 'hedge' || s.kind === 'fence' && s.high < 3 && s.rings[0]!.length < 7);
/** El cuerpo de los setos, con los cantos redondos. Va dentro de lo que choca. */
export const hedgeBody = (d: Place): T.BufferGeometry | null => {
  const c = makeClay(), look = { skin: 'leaf', tone: 0x59664c } as const; for (const s of d.solids) if (trimmed(s)) { const h = s.high, wide = Math.min(...edgesOf(s).map(e => e.long)) > .5 && size(s) > 3, k = wide ? 1 : .35; hoop(c, look, s, [[0, 0], [-.02, h * .35], [0, h - .2], [-.06 * k, h - .1], [-.16 * k, h - .04], [-.3 * k, h]]); c.lid(look, [inset(s, .3 * k), ...s.rings.slice(1)], h); } return c.build().get('leaf') ?? null;
};
const size = (s: Solid): number => Math.abs(s.rings[0]!.reduce((n, [x, z], i, r) => { const [p, q] = r[(i + 1) % r.length]!; return n + x * q - p * z; }, 0)) / 2;
/** Dónde va cada ramita: sitio, hacia dónde mira y lo clara que es. */
export const sprigs = (d: Place, reach: number): { at: [number, number, number]; out: [number, number, number]; light: number; size: number }[] => {
  const dice = dicer(77), list: ReturnType<typeof sprigs> = []; for (const s of d.solids) {
    if (!trimmed(s) || s.rings[0]!.some(p => Math.max(Math.abs(p[0]), Math.abs(p[1])) > reach)) continue;
    for (const e of edgesOf(s)) for (let k = 0, n = Math.round(e.long * s.high * 34); k < n; k++) { const t = dice(), y = .06 + dice() * (s.high - .12); list.push({ at: [e.a[0] + (e.b[0] - e.a[0]) * t - e.out[0] * .105, y, e.a[1] + (e.b[1] - e.a[1]) * t - e.out[1] * .105], out: [e.out[0], .35, e.out[1]], light: .38 + y / s.high * .3 + dice() * .22, size: .8 + dice() * .35 }); }
    const r = s.rings[0]!, xs = r.map(p => p[0]), zs = r.map(p => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, h = Math.max(...zs) - z0, on = (x: number, z: number): boolean => { let yes = false; for (const ring of s.rings) ring.forEach(([a, b]: Spot, i) => { const [p, q] = ring[(i + 1) % ring.length]!; if (b > z !== q > z && x < (p - a) * (z - b) / (q - b) + a) yes = !yes; }); return yes; };
    for (let k = 0, n = Math.round(w * h * 52); k < n; k++) { const x = x0 + dice() * w, z = z0 + dice() * h; if (on(x, z)) list.push({ at: [x, s.high - .055, z], out: [(dice() - .5) * .5, 1, (dice() - .5) * .5], light: .55 + dice() * .34, size: .8 + dice() * .4 }); }
  } return list;
};
/** Tres tarjetas cruzadas: una ramita que mira hacia arriba. */
export const sprig = (): T.BufferGeometry => { const bits = [0, 1.05, 2.1].map((a, i) => new T.PlaneGeometry(.3, .24).translate(0, .02, 0).rotateX(i ? -.35 : .35).rotateY(a)); const g = mergeGeometries(bits), n = g.attributes.normal!, p = g.attributes.position!, v = new T.Vector3(); for (let i = 0; i < n.count; i++) { v.set(p.getX(i) * 2.2, .55, p.getZ(i) * 2.2).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g; };

/** Cómo se coloca la ramita número `i`. */
export const placed = (s: ReturnType<typeof sprigs>[number], i: number, m = new T.Matrix4()): T.Matrix4 => { const up = new T.Vector3(0, 1, 0); return m.compose(new T.Vector3(...s.at), new T.Quaternion().setFromUnitVectors(up, new T.Vector3(...s.out).normalize()).multiply(new T.Quaternion().setFromAxisAngle(up, i * 2.4)), new T.Vector3().setScalar(s.size)); };

/** Pone los setos en la escena. `body` es el follaje tupido y `twig`, la ramita suelta. */
export const makeHedges = (scene: T.Scene, d: Place, body: T.Material, twig: T.Texture): void => {
  const g = hedgeBody(d); if (!g) return; const mass = new T.Mesh(g, body); mass.castShadow = mass.receiveShadow = true; scene.add(mass);
  const list = sprigs(d, d.half + 4), many = new T.InstancedMesh(sprig(), new T.MeshStandardMaterial({ map: twig, alphaTest: .4, alphaToCoverage: true, side: T.DoubleSide, roughness: .7 }), list.length), m = new T.Matrix4(), c = new T.Color();
  list.forEach((s, i) => { many.setMatrixAt(i, placed(s, i, m)); many.setColorAt(i, c.setRGB(s.light * (.96 + i % 7 * .02), s.light, s.light * (.86 + i % 5 * .03))); }); many.receiveShadow = true; many.computeBoundingSphere(); scene.add(many);
};
