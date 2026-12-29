/** La fuente del Turia: el modelo del usuario, ya aligerado (`scripts/blender/fountain.py`), con el agua en marcha. El agua que cae baja por su dibujo, las láminas ondean, la espuma hierve y cada chorro levanta ondas. */
import * as T from 'three';
import type { Vec } from '../../sim/map.ts';
import { FOUNTAIN, levelAt } from '../../sim/place.ts';
import type { Place } from '../../sim/place.ts';
import { makeProbe } from './relief.ts';

const BRONZE = ['Bronce', 'Cobre'],
  SOLID = [...BRONZE, 'Marmol', 'Vetas', 'Piedra'],
  WAVES = 3;
export interface Fountain {
  frame: (time: number) => void;
  /** Dónde se ve un tiro que ha dado en la fuente: nada, si ha sido en el agua; y `undefined`, si no es de la fuente. */ settle: (
    from: Vec,
    p: Vec,
  ) => { at: Vec; normal: Vec } | null | undefined;
}

export const middleOf = (d: Place): [number, number] | null => {
  const r = d.solids.find(s => s.mark === 'plinth')?.rings[0];
  if (!r) return null;
  const mid = (k: 0 | 1): number => (Math.min(...r.map(p => p[k])) + Math.max(...r.map(p => p[k]))) / 2;
  return [mid(0), mid(1)];
};

/** Dónde da un tiro, sobre las piezas macizas, con la fuente en `x`, `z` y su suelo a la altura `y`. Las casillas son pequeñas porque las figuras tienen muchos triángulos en poco sitio. */
export const markOn = (solid: T.BufferGeometry[], [x, z]: [number, number], y = 0): Fountain['settle'] => {
  const probe = makeProbe(solid, 0.5),
    [a, b] = FOUNTAIN.basin.half,
    [u, v] = FOUNTAIN.water.half;
  return (from, p) => {
    if (Math.abs(p[0] - x) > a + 0.3 || Math.abs(p[2] - z) > b + 0.3 || p[1] - y > 4 || p[1] - y < 0.02)
      return undefined;
    const long = Math.hypot(p[0] - from[0], p[1] - from[1], p[2] - from[2]) || 1,
      d: Vec = [(p[0] - from[0]) / long, (p[1] - from[1]) / long, (p[2] - from[2]) / long],
      hit = probe(from, d, Math.max(0, long - 1.5), long + 3);
    if (!hit) return null;
    const at: Vec = [from[0] + d[0] * hit.t, from[1] + d[1] * hit.t, from[2] + d[2] * hit.t],
      far = ((at[0] - x) / u) ** 2 + ((at[2] - z) / v) ** 2,
      inner = ((at[0] - x) / FOUNTAIN.ring.half[0]) ** 2 + ((at[2] - z) / FOUNTAIN.ring.half[1]) ** 2;
    return far < 1 && at[1] - y < (inner < 0.9 ? 0.57 : 0.32) ? null : { at, normal: hit.normal };
  };
};

export const makeFountain = (
  scene: T.Scene,
  d: Place,
  model: T.Object3D,
  jets: Map<string, T.BufferGeometry>,
  wave: T.Texture,
  sky: T.Texture,
): Fountain => {
  const at = middleOf(d);
  if (!at) return { frame: () => {}, settle: () => undefined };
  const y = levelAt(d, ...at),
    clock = { value: 0 },
    parts = new Map<string, T.Mesh>(),
    drops: T.Vector3[] = [],
    solid: T.BufferGeometry[] = [];
  model.updateMatrixWorld(true);
  model.traverse(o => {
    if (o instanceof T.Mesh) parts.set((o.material as T.Material).name, o as T.Mesh);
    else if (o.name.startsWith('Onda')) drops.push(o.getWorldPosition(new T.Vector3()));
  });
  const put = (name: string, look: T.Material, cast: boolean): T.Mesh => {
    const from = parts.get(name);
    if (!from) throw new Error(`Falta ${name} en fountain.glb`);
    const g = (from.geometry as T.BufferGeometry).clone().applyMatrix4(from.matrixWorld).translate(at[0], y, at[1]);
    if (SOLID.includes(name)) {
      const flat = g.toNonIndexed(),
        only = new T.BufferGeometry();
      only.setAttribute('position', flat.attributes.position!);
      solid.push(only);
    }
    const m = new T.Mesh(g, look);
    m.name = `fuente ${name}`;
    m.matrixAutoUpdate = false;
    m.castShadow = cast;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const skin = (name: string): T.MeshStandardMaterial =>
    (parts.get(name)?.material as T.MeshStandardMaterial | undefined)?.clone() ?? new T.MeshStandardMaterial();
  for (const name of SOLID) {
    const look = skin(name);
    if (look.map) look.map.anisotropy = 8;
    if (BRONZE.includes(name)) look.envMapIntensity = 1.6;
    put(name, look, true);
  }

  // Las dos láminas: el dibujo del diseño, que se desliza, y encima un oleaje menudo.
  const sheet = skin('Lamina'),
    ripple = wave.clone();
  ripple.repeat.setScalar(1.7);
  Object.assign(sheet, {
    normalMap: ripple,
    normalScale: new T.Vector2(0.7, 0.7),
    roughness: 0.12,
    envMap: sky,
    envMapIntensity: 0.3,
  });
  put('Lamina', sheet, false);

  // Lo que cae: dos veces el mismo dibujo, a distinta velocidad, para que no parezca una tela que baja entera.
  const fall = skin('Caida');
  Object.assign(fall, {
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    roughness: 0.22,
    emissive: new T.Color(0x9fb4bd),
    emissiveIntensity: 0.1,
  });
  fall.map!.wrapS = fall.map!.wrapT = T.RepeatWrapping;
  fall.map!.anisotropy = 8;
  fall.onBeforeCompile = s => {
    s.uniforms.clock = clock;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float clock;').replace(
      '#include <map_fragment>',
      `
    vec4 near = texture2D(map, vMapUv + vec2(sin(vMapUv.y * 5.0 + clock * 2.1) * .003, -clock * 1.45)), far = texture2D(map, vMapUv * vec2(1.0, .7) + vec2(.37, -clock * .95));
    float cover = near.a + far.a * .6 * (1.0 - near.a); diffuseColor.rgb *= (near.rgb * near.a + far.rgb * far.a * .6 * (1.0 - near.a)) / max(cover, .001); diffuseColor.a *= cover;`,
    );
  };
  put('Caida', fall, false).renderOrder = 2;

  // La espuma: cada burbuja sube y baja a su aire.
  const foam = new T.MeshStandardMaterial({ color: 0xe9f3f2, roughness: 0.3 });
  foam.onBeforeCompile = s => {
    s.uniforms.clock = clock;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float clock; attribute vec2 turn;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ntransformed.y += (sin(clock * (5.0 + turn.y * 6.0) + turn.x * 6.283) - .35) * .035; transformed.xz += sin(clock * 3.0 + turn.yx * 6.283) * .02;',
      );
  };
  const bubbles = put('Espuma', foam, false).geometry as T.BufferGeometry;
  bubbles.setAttribute('turn', bubbles.attributes.uv!);

  // Los surtidores de los lados, con la misma agua y la misma espuma, y un velo casi transparente. Ya vienen en su sitio.
  const spray = (name: string, look: T.Material, order = 0): void => {
    const g = jets.get(name);
    if (!g) return;
    const m = new T.Mesh(g, look);
    m.name = `surtidor ${name}`;
    m.matrixAutoUpdate = false;
    m.receiveShadow = true;
    m.renderOrder = order;
    scene.add(m);
    if (name === 'foam') g.setAttribute('turn', g.attributes.uv!);
  };
  spray('fall', fall, 2);
  spray('foam', foam);
  spray(
    'gleam',
    new T.MeshStandardMaterial({
      color: 0xc4dedb,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      side: T.DoubleSide,
      roughness: 0.1,
      envMap: sky,
      envMapIntensity: 0.5,
    }),
    2,
  );
  spray('iron', new T.MeshStandardMaterial({ color: 0x3a3c3b, roughness: 0.5, metalness: 0.6 }));

  // Las ondas, donde cae cada chorro.
  const rings = new T.InstancedMesh(
      new T.RingGeometry(0.93, 1, 40).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
      drops.length * WAVES,
    ),
    m = new T.Matrix4(),
    tone = new T.Color();
  rings.name = 'fuente ondas';
  rings.renderOrder = 1;
  rings.frustumCulled = false;
  scene.add(rings);
  const frame = (time: number): void => {
    clock.value = time;
    ripple.offset.set((time * 0.05) % 1, (time * 0.08) % 1);
    sheet.map!.offset.set((time * 0.012) % 1, (time * 0.02) % 1);
    drops.forEach((p, i) => {
      for (let k = 0; k < WAVES; k++) {
        const t = (time * 0.55 + k / WAVES + i * 0.37) % 1,
          r = 0.12 + t * 0.62;
        rings.setMatrixAt(i * WAVES + k, m.makeScale(r, 1, r).setPosition(at[0] + p.x, p.y + y + 0.008, at[1] + p.z));
        rings.setColorAt(i * WAVES + k, tone.setScalar((1 - t) ** 2));
      }
    });
    rings.instanceMatrix.needsUpdate = true;
    if (rings.instanceColor) rings.instanceColor.needsUpdate = true;
  };
  frame(0);
  return { frame, settle: markOn(solid, at, y) };
};
