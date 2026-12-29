/** Lo que hay en la calle. Los balcones se hacen con código; naranjos, setos, bancos, verjas, terrazas sueltas y contenedores son los modelos del usuario. */
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BALCONY } from '../../sim/facade.ts';
import type { Opening } from '../../sim/facade.ts';
import { AWNING, SHADE, levelAt } from '../../sim/place.ts';
import type { Place, Prop } from '../../sim/place.ts';
import type { CityKit } from '../assets.ts';
import { herd } from './herd.ts';
import type { Stand, Step } from './herd.ts';

const hue = new T.Color();
export const paint = (g: T.BufferGeometry, colour: T.ColorRepresentation): T.BufferGeometry => {
  const f = g.index ? g.toNonIndexed() : g,
    n = f.attributes.position!.count,
    c = new Float32Array(n * 3);
  hue.set(colour);
  for (let i = 0; i < n; i++) hue.toArray(c, i * 3);
  f.setAttribute('color', new T.BufferAttribute(c, 3));
  return f;
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number): T.BufferGeometry =>
  paint(new T.BoxGeometry(w, h, d).translate(x, y, z), c);
const IRON = 0x1f2422,
  STONE = 0xb9ae9a;

/** Un barrote por varios puntos, de cuatro caras y sin tapas. */
const rod = (line: [number, number, number][], r: number, c: number): T.BufferGeometry => {
  const at: number[] = [],
    normal: number[] = [],
    uv: number[] = [],
    side = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ] as const;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!,
      b = line[i]!;
    for (let k = 0; k < 4; k++) {
      const [x, z] = side[k]!,
        [p, q] = side[(k + 1) % 4]!,
        v = [
          [a, x, z],
          [b, x, z],
          [b, p, q],
          [a, x, z],
          [b, p, q],
          [a, p, q],
        ] as const;
      for (const [o, u, w] of v) {
        at.push(o[0] + u * r, o[1], o[2] + w * r);
        normal.push((x + p) * 0.7, 0, (z + q) * 0.7);
        uv.push(0, 0);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  return paint(g, c);
};
/** Un balcón de `wide` metros, con la pared en z = 0: losa moldurada, dos ménsulas y barrotes con barriga. */
const balcony = (wide: number): T.BufferGeometry => {
  const d = BALCONY.deep,
    w = wide / 2,
    y = BALCONY.rail - 0.02,
    slab = BALCONY.slab,
    bits = [
      box(wide, 0.05, d, 0, -0.025, d / 2, STONE),
      box(wide - 0.06, slab - 0.05, d - 0.04, 0, -0.05 - (slab - 0.05) / 2, (d - 0.04) / 2, 0xaaa08c),
      box(wide - 0.16, 0.05, d - 0.1, 0, -slab - 0.025, (d - 0.1) / 2, 0x9b907d),
    ];
  const curl = new T.Shape();
  curl.moveTo(0, 0);
  curl.lineTo(d - 0.12, 0);
  curl.quadraticCurveTo(d - 0.1, -0.12, d * 0.42, -0.13);
  curl.quadraticCurveTo(0.1, -0.15, 0.07, -0.36);
  curl.lineTo(0, -0.36);
  for (const s of [-1, 1])
    bits.push(
      paint(
        new T.ExtrudeGeometry(curl, { depth: 0.11, bevelEnabled: false, curveSegments: 5 })
          .rotateY(-Math.PI / 2)
          .translate(s * (w - 0.27) + 0.055, -slab - 0.05, 0),
        0xb2a792,
      ),
    );
  // La barriga: abajo el barrote sale y arriba se mete.
  const f = d - 0.035,
    h = f - 0.07,
    bow = (x: number): [number, number, number][] => [
      [x, 0.02, h - 0.02],
      [x, 0.2, f - 0.01],
      [x, 0.42, f - 0.015],
      [x, y, h],
    ];
  for (let k = 0, n = Math.round(wide / 0.12); k <= n; k++)
    bits.push(rod(bow(-w + 0.03 + ((wide - 0.06) * k) / n), 0.0095, IRON));
  for (const s of [-1, 1])
    for (let k = 0; k < 3; k++) {
      const x = s * (w - 0.03),
        z = (h * (k + 0.4)) / 3;
      bits.push(
        rod(
          [
            [x, 0.02, z],
            [x, y, z],
          ],
          0.0095,
          IRON,
        ),
      );
    }
  bits.push(box(wide, 0.03, 0.045, 0, y, h, IRON), box(wide - 0.02, 0.018, 0.022, 0, 0.05, h, IRON));
  for (const s of [-1, 1])
    bits.push(
      box(0.045, 0.03, h, s * (w - 0.025), y, h / 2, IRON),
      box(0.022, 0.018, h, s * (w - 0.025), 0.05, h / 2, IRON),
    );
  return mergeGeometries(
    bits.map(b => {
      const g = b.index ? b.toNonIndexed() : b;
      return g;
    }),
  );
};
/** Pone todo en la escena. Devuelve lo que hay que llamar en cada imagen para cambiar el detalle de las plantas. */
export const makeStreet = (
  scene: T.Scene,
  d: Place,
  openings: Opening[],
  kit: Pick<CityKit, 'street' | 'plants'>,
): Step => {
  const solid = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.1, side: T.DoubleSide }),
    m = new T.Matrix4(),
    q = new T.Quaternion(),
    up = new T.Vector3(0, 1, 0),
    at = new T.Vector3(),
    size = new T.Vector3();
  const many = <X>(
    shape: T.BufferGeometry,
    look: T.Material,
    list: X[],
    where: (x: X) => { x: number; y?: number; z: number; yaw: number; size?: [number, number, number] },
  ): void => {
    if (!list.length) return;
    const o = new T.InstancedMesh(shape, look, list.length);
    list.forEach((x, i) => {
      const w = where(x);
      o.setMatrixAt(
        i,
        m.compose(at.set(w.x, w.y ?? 0, w.z), q.setFromAxisAngle(up, w.yaw), size.set(...(w.size ?? [1, 1, 1]))),
      );
    });
    o.castShadow = o.receiveShadow = true;
    o.computeBoundingSphere();
    scene.add(o);
  };
  const hung = openings.filter(o => o.near && o.kind === 'balcony'),
    mean = 1.6;
  many(balcony(mean), solid, hung, o => ({
    x: o.at[0],
    y: o.y,
    z: o.at[1],
    yaw: Math.atan2(o.out[0], o.out[1]),
    size: [(o.w + 0.44) / mean, 1, 1],
  }));
  const trees = d.poles.filter(p => Math.max(Math.abs(p.at[0]), Math.abs(p.at[1])) < d.half + 60),
    spin = ([x, z]: [number, number]): number => Math.abs(x * 7.3 + z * 3.1) % 6.28;
  const find = (from: CityKit['street'], name: string): T.Mesh => {
    const o = from.scene.getObjectByName(name);
    if (!(o instanceof T.Mesh)) throw new Error(`Falta ${name} entre los modelos de la calle`);
    return o;
  };
  const put = (name: string, stands: Stand[], shadow = true): void => {
    const o = find(kit.street, name),
      look = o.material as T.MeshStandardMaterial;
    if (look.map) look.map.anisotropy = 8;
    herd(scene, name, [{ shape: o.geometry, look, until: Infinity }], stands, shadow);
  };
  // Las plantas guardan su color a la mitad: aquí se dobla.
  const leafy = new T.MeshPhysicalMaterial({
    map: (find(kit.plants, 'Seto_0').material as T.MeshStandardMaterial).map,
    color: new T.Color(2, 2, 2),
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.8,
    specularIntensity: 0.2,
  });
  /* La luz de una hoja es la de la copa: da igual por qué cara se mire, y casi sin brillo, o a contraluz la copa entera se vuelve plateada. */ leafy.onBeforeCompile =
    p => {
      p.fragmentShader = p.fragmentShader.replace(
        '#include <normal_fragment_begin>',
        T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'),
      );
    };
  const live: Step[] = [];
  const grow = (name: string, until: number[], stands: Stand[]): void => {
    const step = herd(
      scene,
      name,
      until.map((u, k) => ({ shape: find(kit.plants, `${name}_${k}`).geometry, look: leafy, until: u })),
      stands,
    );
    if (step) live.push(step);
  };
  const TREE = [14, 42, Infinity],
    LOW = [11, Infinity],
    of = (model: string): Stand[] => (d.yard ?? []).filter(p => p.model === model);
  const wild = trees.map((p, i) => {
    const k = 0.95 + (spin(p.at) / 6.28) * 0.3;
    return {
      kind: i % 3 ? 'Naranjo_CopaAncha' : 'Naranjo_Alto',
      at: [p.at[0], levelAt(d, ...p.at), p.at[1]] as const,
      yaw: spin(p.at) * 3,
      size: [k, k, k] as const,
    };
  });
  for (const k of ['Naranjo_Alto', 'Naranjo_CopaAncha', 'Limonero'])
    grow(k, TREE, [...wild.filter(t => t.kind === k), ...of(k)]);
  for (const k of ['Seto', 'Rosal']) grow(k, LOW, of(k));
  for (const k of ['Verja', 'Pilar']) put(k, of(k));
  const props = (kind: Prop['kind'], style?: number): Prop[] =>
      d.props.filter(p => p.kind === kind && (style === undefined || (p.style ?? 0) === style)),
    stand = (p: Prop, u = 0, v = 0, turn = 0, y = 0): Stand => ({
      at: [
        p.at[0] + u * Math.cos(p.yaw) - v * Math.sin(p.yaw),
        y + levelAt(d, ...p.at),
        p.at[1] + u * Math.sin(p.yaw) + v * Math.cos(p.yaw),
      ],
      yaw: p.yaw + turn,
    });
  put('Banco', [...props('bench').map(p => stand(p)), ...of('Banco')]);
  for (const [kind, name] of [
    ['organic', 'Organica'],
    ['plastic', 'Envases'],
    ['paper', 'Papel'],
    ['glass', 'Vidrio'],
  ] as const)
    put(
      name,
      props(kind).map(p => stand(p)),
    );
  for (const [style, table, chair] of [
    [0, 'Mesa_Marmol', 'Silla_Trenzada'],
    [1, 'Mesa_Teca', 'Silla_Aluminio'],
  ] as const) {
    const list = props('table', style);
    put(
      table,
      list.map(p => stand(p)),
    );
    put(
      chair,
      list.flatMap(p => [stand(p, -0.65, 0, -Math.PI / 2), stand(p, 0.65, 0, Math.PI / 2)]),
    );
  }
  put(
    'Sombrilla',
    props('table').map(p => stand(p, 0, SHADE.off)),
  );
  put(
    'Toldo',
    props('awning').map(p => ({ ...stand(p, 0, 0, 0, AWNING.y), size: [p.wide! / 4.04, 1, 1] })),
  );
  return (eye, view) => {
    for (const step of live) step(eye, view);
  };
};
