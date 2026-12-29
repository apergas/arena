/** Lo que hay en la calle. Balcones y farolas de la plaza se hacen con código; naranjos, bancos, terrazas, contenedores y el jardín son los modelos del usuario. */
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BALCONY } from '../sim/facade.ts';
import type { Opening } from '../sim/facade.ts';
import { ARMS, AWNING, POLE, SHADE, levelAt } from '../sim/place.ts';
import type { Place, Prop } from '../sim/place.ts';
import type { Kit } from './assets.ts';
import { herd } from './herd.ts';
import type { Stand } from './herd.ts';

const hue = new T.Color();
export const paint = (g: T.BufferGeometry, colour: T.ColorRepresentation): T.BufferGeometry => { const f = g.index ? g.toNonIndexed() : g, n = f.attributes.position!.count, c = new Float32Array(n * 3); hue.set(colour); for (let i = 0; i < n; i++) hue.toArray(c, i * 3); f.setAttribute('color', new T.BufferAttribute(c, 3)); return f; };
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number): T.BufferGeometry => paint(new T.BoxGeometry(w, h, d).translate(x, y, z), c);
const tube = (r: number, s: number, h: number, x: number, y: number, z: number, c: number, sides = 8): T.BufferGeometry => paint(new T.CylinderGeometry(r, s, h, sides).translate(x, y, z), c);
const IRON = 0x1f2422, STONE = 0xb9ae9a;

/** Un barrote por varios puntos, de cuatro caras y sin tapas. */
const rod = (line: [number, number, number][], r: number, c: number): T.BufferGeometry => { const at: number[] = [], normal: number[] = [], uv: number[] = [], side = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const; for (let i = 1; i < line.length; i++) { const a = line[i - 1]!, b = line[i]!; for (let k = 0; k < 4; k++) { const [x, z] = side[k]!, [p, q] = side[(k + 1) % 4]!, v = [[a, x, z], [b, x, z], [b, p, q], [a, x, z], [b, p, q], [a, p, q]] as const; for (const [o, u, w] of v) { at.push(o[0] + u * r, o[1], o[2] + w * r); normal.push((x + p) * .7, 0, (z + q) * .7); uv.push(0, 0); } } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); return paint(g, c); };
/** Un balcón de `wide` metros, con la pared en z = 0: losa moldurada, dos ménsulas y barrotes con barriga. */
const balcony = (wide: number): T.BufferGeometry => {
  const d = BALCONY.deep, w = wide / 2, y = BALCONY.rail - .02, slab = BALCONY.slab, bits = [box(wide, .05, d, 0, -.025, d / 2, STONE), box(wide - .06, slab - .05, d - .04, 0, -.05 - (slab - .05) / 2, (d - .04) / 2, 0xaaa08c), box(wide - .16, .05, d - .1, 0, -slab - .025, (d - .1) / 2, 0x9b907d)];
  const curl = new T.Shape(); curl.moveTo(0, 0); curl.lineTo(d - .12, 0); curl.quadraticCurveTo(d - .1, -.12, d * .42, -.13); curl.quadraticCurveTo(.1, -.15, .07, -.36); curl.lineTo(0, -.36); for (const s of [-1, 1]) bits.push(paint(new T.ExtrudeGeometry(curl, { depth: .11, bevelEnabled: false, curveSegments: 5 }).rotateY(-Math.PI / 2).translate(s * (w - .27) + .055, -slab - .05, 0), 0xb2a792));
  // La barriga: abajo el barrote sale y arriba se mete.
  const f = d - .035, h = f - .07, bow = (x: number): [number, number, number][] => [[x, .02, h - .02], [x, .2, f - .01], [x, .42, f - .015], [x, y, h]]; for (let k = 0, n = Math.round(wide / .12); k <= n; k++) bits.push(rod(bow(-w + .03 + (wide - .06) * k / n), .0095, IRON)); for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const x = s * (w - .03), z = h * (k + .4) / 3; bits.push(rod([[x, .02, z], [x, y, z]], .0095, IRON)); }
  bits.push(box(wide, .03, .045, 0, y, h, IRON), box(wide - .02, .018, .022, 0, .05, h, IRON)); for (const s of [-1, 1]) bits.push(box(.045, .03, h, s * (w - .025), y, h / 2, IRON), box(.022, .018, h, s * (w - .025), .05, h / 2, IRON)); return mergeGeometries(bits.map(b => { const g = b.index ? b.toNonIndexed() : b; return g; }));
};
/** La farola de la plaza: columna de hierro y cinco faroles. */
const lamp = (): T.BufferGeometry => {
  const high = POLE.lamp.high, bits = [tube(.16, .16, .9, 0, .45, 0, IRON, 10), tube(.1, .13, .3, 0, 1.05, 0, IRON, 10), tube(.05, .085, high - 1.2, 0, 1.2 + (high - 1.2) / 2, 0, IRON), tube(.1, .06, .12, 0, 2.7, 0, IRON)];
  const lantern = (x: number, y: number, z: number): void => { bits.push(tube(.13, .08, .3, x, y, z, 0xf3ead2, 6), tube(.02, .16, .13, x, y + .21, z, IRON, 6), tube(.09, .05, .05, x, y - .17, z, IRON, 6)); };
  lantern(0, ARMS.high - .3, 0); bits.push(tube(.03, .04, .75, 0, high + .3, 0, IRON));
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + .4, x = Math.cos(a) * .45, z = Math.sin(a) * .45; lantern(x, high + .22, z); bits.push(paint(new T.TorusGeometry(.225, .018, 5, 10, Math.PI).rotateZ(Math.PI).translate(.225, high, 0).rotateY(-a), IRON)); } return mergeGeometries(bits);
};
/** Pone todo en la escena. Devuelve lo que hay que llamar en cada imagen para cambiar el detalle de las plantas. */
export const makeStreet = (scene: T.Scene, d: Place, openings: Opening[], kit: Pick<Kit, 'street' | 'plants'>): (camera: T.Camera) => void => {
  const solid = new T.MeshStandardMaterial({ vertexColors: true, roughness: .62, metalness: .1, side: T.DoubleSide }), m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), at = new T.Vector3(), size = new T.Vector3();
  const many = <X>(shape: T.BufferGeometry, look: T.Material, list: X[], where: (x: X) => { x: number; y?: number; z: number; yaw: number; size?: [number, number, number] }): void => { if (!list.length) return; const o = new T.InstancedMesh(shape, look, list.length); list.forEach((x, i) => { const w = where(x); o.setMatrixAt(i, m.compose(at.set(w.x, w.y ?? 0, w.z), q.setFromAxisAngle(up, w.yaw), size.set(...(w.size ?? [1, 1, 1])))); }); o.castShadow = o.receiveShadow = true; o.computeBoundingSphere(); scene.add(o); };
  const hung = openings.filter(o => o.near && o.kind === 'balcony'), mean = 1.6;
  many(balcony(mean), solid, hung, o => ({ x: o.at[0], y: o.y, z: o.at[1], yaw: Math.atan2(o.out[0], o.out[1]), size: [(o.w + .44) / mean, 1, 1] }));
  const near = d.poles.filter(p => Math.max(Math.abs(p.at[0]), Math.abs(p.at[1])) < d.half + 60), spin = ([x, z]: [number, number]): number => Math.abs(x * 7.3 + z * 3.1) % 6.28, trees = near.filter(p => p.kind === 'tree');
  many(lamp(), solid, near.filter(p => p.kind === 'lamp'), p => ({ x: p.at[0], y: levelAt(d, ...p.at), z: p.at[1], yaw: spin(p.at) }));
  const find = (from: Kit['street'], name: string): T.Mesh => { const o = from.scene.getObjectByName(name); if (!(o instanceof T.Mesh)) throw new Error(`Falta ${name} entre los modelos de la calle`); return o; };
  const put = (name: string, stands: Stand[], shadow = true): void => { const o = find(kit.street, name), look = o.material as T.MeshStandardMaterial; if (look.map) look.map.anisotropy = 8; herd(scene, name, [{ shape: o.geometry, look, until: Infinity }], stands, shadow); };
  // Las plantas guardan su color a la mitad: aquí se dobla.
  const leafy = new T.MeshPhysicalMaterial({ map: (find(kit.plants, 'Seto_0').material as T.MeshStandardMaterial).map, color: new T.Color(2, 2, 2), vertexColors: true, side: T.DoubleSide, roughness: .8, specularIntensity: .2 }); /* La luz de una hoja es la de la copa: da igual por qué cara se mire, y casi sin brillo, o a contraluz la copa entera se vuelve plateada. */ leafy.onBeforeCompile = p => { p.fragmentShader = p.fragmentShader.replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; const live: NonNullable<ReturnType<typeof herd>>[] = [];
  const grow = (name: string, until: number[], stands: Stand[]): void => { const step = herd(scene, name, until.map((u, k) => ({ shape: find(kit.plants, `${name}_${k}`).geometry, look: leafy, until: u })), stands); if (step) live.push(step); };
  const TREE = [14, 42, Infinity], LOW = [11, Infinity], of = (model: string): Stand[] => (d.garden ?? []).filter(p => p.model === model).map(p => ({ at: p.at, yaw: p.yaw, size: [p.long, 1, 1] }));
  const wild = trees.map((p, i) => { const k = .95 + spin(p.at) / 6.28 * .3; return { kind: i % 3 ? 'Naranjo_CopaAncha' : 'Naranjo_Alto', at: [p.at[0], levelAt(d, ...p.at), p.at[1]] as const, yaw: spin(p.at) * 3, size: [k, k, k] as const }; });
  grow('Naranjo_Alto', TREE, wild.filter(t => t.kind === 'Naranjo_Alto')); grow('Naranjo_CopaAncha', TREE, [...wild.filter(t => t.kind !== 'Naranjo_Alto'), ...of('Naranjo_CopaAncha')]); grow('Limonero', TREE, of('Limonero')); for (const k of ['Seto', 'Rosal', 'Flores']) grow(k, LOW, k === 'Seto' ? [...of(k), ...(d.hedges ?? []).map(p => ({ at: p.at, yaw: p.yaw, size: [p.long, 1, 1] as const }))] : of(k));
  for (const k of ['Verja', 'Pilar', 'Farola']) put(k, of(k)); put('Bordillo', of('Canto'), false); put('Tierra', of('Parterre'), false); put('Albero', of('Camino'), false);
  const props = (kind: Prop['kind'], style?: number): Prop[] => d.props.filter(p => p.kind === kind && (style === undefined || (p.style ?? 0) === style)), stand = (p: Prop, u = 0, v = 0, turn = 0, y = 0): Stand => ({ at: [p.at[0] + u * Math.cos(p.yaw) - v * Math.sin(p.yaw), y + levelAt(d, ...p.at), p.at[1] + u * Math.sin(p.yaw) + v * Math.cos(p.yaw)], yaw: p.yaw + turn });
  put('Banco', [...props('bench').map(p => stand(p)), ...of('Banco')]); for (const [kind, name] of [['organic', 'Organica'], ['plastic', 'Envases'], ['paper', 'Papel'], ['glass', 'Vidrio']] as const) put(name, props(kind).map(p => stand(p)));
  for (const [style, table, chair] of [[0, 'Mesa_Marmol', 'Silla_Trenzada'], [1, 'Mesa_Teca', 'Silla_Aluminio']] as const) { const list = props('table', style); put(table, list.map(p => stand(p))); put(chair, list.flatMap(p => [stand(p, -.65, 0, -Math.PI / 2), stand(p, .65, 0, Math.PI / 2)])); }
  put('Sombrilla', props('table').map(p => stand(p, 0, SHADE.off))); put('Toldo', props('awning').map(p => ({ ...stand(p, 0, 0, 0, AWNING.y), size: [p.wide! / 4.04, 1, 1] })));
  const view = new T.Frustum(), both = new T.Matrix4(); return camera => { camera.updateMatrixWorld(); view.setFromProjectionMatrix(both.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); for (const step of live) step(camera.position, view); };
};

