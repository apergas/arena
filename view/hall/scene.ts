/** Dibuja la nave: la piel de cada caja, los adornos, las plataformas y la luz. */
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Arena, Vec } from '../../sim/map.ts';
import type { HallKit } from '../assets.ts';
import { fitDress, partsOf } from './props.ts';
import { SKYLIGHTS, SUN, makeDressing, makeShell } from './dressing.ts';
import type { Dress, Skin } from './dressing.ts';
import { shellMeshes } from './shell.ts';
import { PILLAR, column } from './round.ts';
import { ROOF } from '../surface.ts';

/** Fuerza del sol y luz que representa el blanco de `light.jpg`: iguales que en scripts/blender/light.py. */
const SUNLIGHT = 5,
  WHITE = 2;
/** Metal, brillo y relieve de cada piel. */
const FEEL: Record<Skin, { metal: number; rough: number; bump: number }> = {
  floor: { metal: 0, rough: 0.82, bump: 0.8 },
  wall: { metal: 0, rough: 1, bump: 1 },
  sheet: { metal: 0.35, rough: 0.9, bump: 1.4 },
  plate: { metal: 0.55, rough: 0.85, bump: 1.2 },
  paint: { metal: 0.1, rough: 0.8, bump: 1 },
  container: { metal: 0.2, rough: 0.85, bump: 1.6 },
  planks: { metal: 0, rough: 1, bump: 1.2 },
};

/** Piel del mapa: la luz fija viene en la textura, y las manchas grandes, de aquí, para que no se note la repetición. */
const makeSkin = (kit: HallKit, name: Skin): T.MeshStandardMaterial => {
  const { map, arm } = kit.maps[name],
    boxy = name === 'container' || name === 'planks',
    /** Los pliegues del contenedor ya son malla: en su relieve solo quedan arañazos. */ normal =
      kit.maps[name === 'container' ? 'paint' : name].normal,
    f = FEEL[name],
    skin = new T.MeshStandardMaterial({
      vertexColors: boxy,
      map,
      normalMap: normal,
      roughnessMap: arm,
      aoMap: arm,
      aoMapIntensity: 0.6,
      roughness: f.rough,
      metalness: f.metal,
      normalScale: new T.Vector2(f.bump, f.bump),
      lightMap: kit.light,
      lightMapIntensity: Math.PI * WHITE,
    });
  skin.onBeforeCompile = s => {
    s.vertexShader = `varying vec3 vAt; attribute vec3 other; varying vec3 vOther;\n${s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position; vOther = other;')}`;
    s.fragmentShader = `varying vec3 vAt; varying vec3 vOther;
float dice(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float haze(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(dice(i), dice(i + vec3(1, 0, 0)), f.x), mix(dice(i + vec3(0, 1, 0)), dice(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(dice(i + vec3(0, 0, 1)), dice(i + vec3(1, 0, 1)), f.x), mix(dice(i + vec3(0, 1, 1)), dice(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
${s.fragmentShader
  .replace(
    '#include <map_fragment>',
    `#include <map_fragment>
float stain = haze(vAt * .45) * .6 + haze(vAt * 1.7 + 9.) * .4; diffuseColor.rgb *= ${name === 'floor' ? 'mix(.62, 1.18, stain)' : 'mix(.8, 1.12, stain)'};
${name === 'wall' || name === 'sheet' ? 'diffuseColor.rgb *= mix(.68, 1., smoothstep(0., 1.6 + stain * 2., vAt.y));' : ''}`,
  )
  .replace(
    '#include <roughnessmap_fragment>',
    `#include <roughnessmap_fragment>\n${name === 'floor' ? 'roughnessFactor *= mix(1.1, .5, smoothstep(.45, .75, stain));' : ''}`,
  )
  // El entorno solo da brillos, y según la luz que llega: la luz difusa ya está en la textura.
  .replace(
    '#include <lights_fragment_maps>',
    `vec3 before = irradiance;\n${T.ShaderChunk.lights_fragment_maps.replace('texture2D( lightMap, vLightMapUv )', 'mix(texture2D(lightMap, vLightMapUv), texture2D(lightMap, vOther.xy), vOther.z)')}\nirradiance = before + lightMapIrradiance + vec3(.14, .15, .16); radiance = min(radiance, vec3(1.1)) * clamp(dot(lightMapIrradiance, vec3(.33)) * .3, .05, .8);`,
  )}`;
  };
  skin.customProgramCacheKey = () => name;
  return skin;
};

const PAINT: Record<Dress['skin'], T.MeshStandardMaterialParameters> = {
  beam: { color: 0x59626a, metalness: 0.4, roughness: 0.6 },
  truss: { color: 0x59626a, metalness: 0.4, roughness: 0.6 },
  pipe: { color: 0x8a9197, metalness: 0.75, roughness: 0.42 },
  grate: { color: 0x2c3034, metalness: 0.5, roughness: 0.6 },
  rim: { color: 0x565e65, metalness: 0.55, roughness: 0.45 },
  collar: { color: 0x40464c, metalness: 0.5, roughness: 0.5 },
  drop: { color: 0x8a9197, metalness: 0.75, roughness: 0.42 },
  wheel: { color: 0xa3231a, metalness: 0.2, roughness: 0.5 },
  duct: { color: 0x9aa2a8, metalness: 0.7, roughness: 0.4 },
  cable: { color: 0x15171a, metalness: 0, roughness: 0.7 },
  clamp: { color: 0x3a4046, metalness: 0.5, roughness: 0.55 },
  trim: { color: 0x40464c, metalness: 0.5, roughness: 0.55 },
  edge: { color: 0xc79a1e, metalness: 0, roughness: 0.75 },
  lamp: { color: 0x202326, metalness: 0.4, roughness: 0.6 },
};
const block = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): T.BufferGeometry =>
  new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
const bar = (a: T.Vector3, b: T.Vector3, w: number): T.BufferGeometry =>
  new T.CylinderGeometry(w / 2, w / 2, a.distanceTo(b), 10, 1, true)
    .rotateX(Math.PI / 2)
    .applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), b.clone().sub(a).normalize()))
    .translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
const shapes = ({ min: [x0, y0, z0], max: [x1, y1, z1], skin }: Dress): T.BufferGeometry[] => {
  const x = (x0 + x1) / 2,
    y = (y0 + y1) / 2,
    z = (z0 + z1) / 2;
  if (skin === 'pipe') {
    const long = x1 - x0 > z1 - z0,
      g = new T.CylinderGeometry((y1 - y0) / 2, (y1 - y0) / 2, long ? x1 - x0 : z1 - z0, 12);
    if (long) g.rotateZ(Math.PI / 2);
    else g.rotateX(Math.PI / 2);
    return [g.translate(x, y, z)];
  }
  if (skin === 'beam') {
    // Perfil en H: dos alas y un alma.
    const t = 0.018,
      dx = x1 - x0,
      dy = y1 - y0,
      dz = z1 - z0;
    if (dy > dx && dy > dz)
      return dx > dz
        ? [block(x0, x1, y0, y1, z0, z0 + t), block(x0, x1, y0, y1, z1 - t, z1), block(x - t, x + t, y0, y1, z0, z1)]
        : [block(x0, x0 + t, y0, y1, z0, z1), block(x1 - t, x1, y0, y1, z0, z1), block(x0, x1, y0, y1, z - t, z + t)];
    return [
      block(x0, x1, y0, y0 + t, z0, z1),
      block(x0, x1, y1 - t, y1, z0, z1),
      dx > dz ? block(x0, x1, y0, y1, z - t, z + t) : block(x - t, x + t, y0, y1, z0, z1),
    ];
  }
  if (skin === 'truss') {
    const out = [y0 + 0.09, y1 - 0.09].map(h => bar(new T.Vector3(x0, h, z), new T.Vector3(x1, h, z), 0.18)),
      n = 16,
      step = (x1 - x0) / n,
      p = (k: number, up: boolean): T.Vector3 => new T.Vector3(x0 + k * step, up ? y1 - 0.08 : y0 + 0.08, z);
    for (let k = 0; k < n; k++) {
      out.push(bar(p(k, k % 2 === 0), p(k + 1, k % 2 === 1), 0.09));
      if (k) out.push(bar(p(k, true), p(k, false), 0.07));
    }
    return out;
  }
  // Por dentro de la nave, hacia dónde mira la pared de la que cuelga.
  const flat = x1 - x0 > z1 - z0,
    long = flat ? x1 - x0 : z1 - z0,
    lie = (g: T.BufferGeometry): T.BufferGeometry =>
      (flat ? g.rotateZ(Math.PI / 2) : g.rotateX(Math.PI / 2)).translate(x, y, z);
  if (skin === 'rim' || skin === 'edge') {
    const r = (y1 - y0) / 2;
    return [
      lie(skin === 'rim' ? new T.CapsuleGeometry(r, long - r * 2, 4, 14) : new T.CylinderGeometry(r, r, long, 14)),
    ];
  }
  if (skin === 'collar')
    return [
      column((x1 - x0) / 2, (z1 - z0) / 2, y0, y1, PILLAR + 0.04, true),
      column((x1 - x0) / 2 - 0.015, (z1 - z0) / 2 - 0.015, y0 - 0.012, y1 + 0.012, PILLAR + 0.025, true),
    ].map(g => g.translate(x, 0, z));
  if (skin === 'drop') {
    const r = 0.045,
      R = 0.25,
      a = flat ? x0 + r : z0 + r,
      at = (s: number, h: number): T.Vector3 => (flat ? new T.Vector3(s, h, z) : new T.Vector3(x, h, s)),
      path = new T.CurvePath<T.Vector3>(),
      top = y1 - r;
    path.add(new T.LineCurve3(at(a, y0), at(a, top - R)));
    const bend = new T.QuadraticBezierCurve3(at(a, top - R), at(a, top), at(a + R, top));
    return [new T.TubeGeometry(path.curves[0]!, 1, r, 12), new T.TubeGeometry(bend, 10, r, 12)].concat(
      [0.25, top - R].map(
        h =>
          new T.CylinderGeometry(r + 0.005, r + 0.005, 0.07, 12).translate(
            flat ? a : x,
            h,
            flat ? z : a,
          ) as unknown as T.TubeGeometry,
      ),
    );
  }
  if (skin === 'wheel') {
    const r = (y1 - y0) / 2 - 0.014,
      out: T.BufferGeometry[] = [
        new T.TorusGeometry(r, 0.014, 8, 24),
        new T.CylinderGeometry(0.022, 0.022, 0.07, 10).rotateX(Math.PI / 2),
      ];
    for (let k = 0; k < 3; k++) out.push(new T.CylinderGeometry(0.008, 0.008, r * 2, 6).rotateZ((k * Math.PI) / 3));
    const inward = flat ? Math.sign(-z) : Math.sign(-x);
    return out.map(g =>
      (flat ? g : g.rotateY(Math.PI / 2)).translate(flat ? x : x + inward * 0.02, y, flat ? z + inward * 0.02 : z),
    );
  }
  if (skin === 'duct') {
    const r = (y1 - y0) / 2,
      out: T.BufferGeometry[] = [lie(new T.CylinderGeometry(r - 0.02, r - 0.02, long, 24, 1, true))];
    for (let k = 0; k * 2.2 < long; k++)
      out.push(new T.TorusGeometry(r - 0.02, 0.02, 6, 24).translate(x, y, z0 + 1.1 + k * 2.2));
    return out;
  }
  if (skin === 'cable') {
    const top = y1 - 0.02;
    return [
      new T.TubeGeometry(
        new T.QuadraticBezierCurve3(
          new T.Vector3(x, top, z0),
          new T.Vector3(x, 2 * (y0 + 0.02) - top, z),
          new T.Vector3(x, top, z1),
        ),
        16,
        0.018,
        6,
      ),
    ];
  }
  return [block(x0, x1, y0, y1, z0, z1)];
};

export const makeScene = (
  arena: Arena,
  kit: HallKit,
): { scene: T.Scene; frame: (time: number) => void; sunAt: (p: Vec) => number } => {
  const scene = new T.Scene();
  scene.background = new T.Color(0x9fb0c0);
  scene.fog = new T.Fog(0x8f9aa3, 30, 150);
  scene.environment = kit.sky;
  scene.environmentIntensity = 1.15;
  const shell = makeShell(arena),
    dress = makeDressing(arena),
    still = (m: T.Mesh): T.Mesh => {
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      scene.add(m);
      return m;
    };
  const byKind = new Map<Skin, T.BufferGeometry[]>();
  for (const { skin, shape } of shellMeshes(arena, shell, kit.props.scene))
    byKind.set(skin, [...(byKind.get(skin) ?? []), shape]);
  for (const [name, list] of byKind) {
    const m = still(new T.Mesh(mergeGeometries(list), makeSkin(kit, name)));
    m.castShadow = name !== 'floor';
    m.receiveShadow = true;
  }
  const MODEL = ['lamp', 'grate', 'clamp'],
    extras = new Map<Dress['skin'], T.BufferGeometry[]>();
  for (const d of dress) if (!MODEL.includes(d.skin)) extras.set(d.skin, [...(extras.get(d.skin) ?? []), ...shapes(d)]);
  for (const [name, list] of extras) {
    const m = still(new T.Mesh(mergeGeometries(list), new T.MeshStandardMaterial(PAINT[name])));
    m.castShadow = ['truss', 'beam', 'duct'].includes(name);
    m.receiveShadow = true;
  }
  // Focos, rejillas y abrazaderas, con su modelo. Lo que da luz es la parte `glow`.
  const pit = new T.MeshStandardMaterial({ color: 0x08090a, roughness: 1 }),
    fittings = new Map<string, { list: T.BufferGeometry[]; skin: T.Material }>();
  for (const d of dress)
    if (MODEL.includes(d.skin))
      for (const { part, shape } of fitDress(kit.props.scene, d, arena.half)) {
        const key = part === 'glow' || part === 'pit' ? part : `${d.skin}/${part}`,
          had = fittings.get(key);
        if (had) had.list.push(shape);
        else
          fittings.set(key, {
            list: [shape],
            skin:
              part === 'glow'
                ? new T.MeshBasicMaterial({ color: new T.Color(2.6, 2.4, 2.1) })
                : part === 'pit'
                  ? pit
                  : new T.MeshStandardMaterial(part === 'trim' || d.skin === 'grate' ? PAINT.beam : PAINT[d.skin]),
          });
      }
  for (const { list, skin } of fittings.values()) still(new T.Mesh(mergeGeometries(list), skin)).receiveShadow = true;
  still(
    new T.Mesh(
      mergeGeometries(
        SKYLIGHTS.map(s => new T.PlaneGeometry(s.w * 2, s.d * 2).rotateX(Math.PI / 2).translate(s.x, ROOF + 0.29, s.z)),
      ),
      new T.MeshBasicMaterial({ color: new T.Color(2.4, 2.8, 3.2), fog: false }),
    ),
  );
  still(
    new T.Mesh(
      mergeGeometries(
        SKYLIGHTS.flatMap(s =>
          [-3, -2, -1, 0, 1, 2, 3]
            .map(k =>
              block(
                s.x - s.w,
                s.x + s.w,
                ROOF + 0.05,
                ROOF + 0.12,
                s.z + (k * s.d) / 3.5 - 0.03,
                s.z + (k * s.d) / 3.5 + 0.03,
              ),
            )
            .concat(block(s.x - 0.03, s.x + 0.03, ROOF + 0.05, ROOF + 0.12, s.z - s.d, s.z + s.d)),
        ),
      ),
      new T.MeshStandardMaterial(PAINT.trim),
    ),
  ).castShadow = true;

  const to = new T.Vector3(...SUN).normalize(),
    sun = new T.DirectionalLight(0xffedcc, SUNLIGHT);
  sun.position.copy(to).multiplyScalar(48);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 2;
  Object.assign(sun.shadow.camera, { left: -37, right: 37, top: 37, bottom: -37, near: 1, far: 100 });
  scene.add(sun);
  // Haces de sol: el polvo del aire bajo cada claraboya.
  const beams = SKYLIGHTS.map(s => {
    const y = ROOF,
      dx = (-to.x / to.y) * y,
      dz = (-to.z / to.y) * y,
      p: number[] = [],
      a: number[] = [];
    const c = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].map(([i, k]) => [s.x + i! * s.w, s.z + k! * s.d] as const);
    for (let k = 0; k < 4; k++) {
      const [ax, az] = c[k]!,
        [bx, bz] = c[(k + 1) % 4]!;
      for (const [x, z, down] of [
        [ax, az, 0],
        [bx, bz, 0],
        [bx, bz, 1],
        [ax, az, 0],
        [bx, bz, 1],
        [ax, az, 1],
      ] as const) {
        p.push(x + dx * down, y * (1 - down), z + dz * down);
        a.push(1 - down);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('high', new T.Float32BufferAttribute(a, 1));
    return g;
  });
  const haze = still(
    new T.Mesh(
      mergeGeometries(beams),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        blending: T.AdditiveBlending,
        vertexShader:
          'attribute float high; varying float vHigh; void main() { vHigh = high; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader:
          'varying float vHigh; void main() { gl_FragColor = vec4(vec3(1., .93, .8) * .05 * vHigh * vHigh, 1.); }',
      }),
    ),
  );
  haze.renderOrder = 2;

  const rings: T.Mesh[] = [],
    metal: Record<string, T.Material> = {
      rim: new T.MeshStandardMaterial({ color: 0x24282c, metalness: 0.6, roughness: 0.5 }),
      deck: new T.MeshStandardMaterial({ color: 0x3d454b, metalness: 0.55, roughness: 0.5 }),
      steel: new T.MeshStandardMaterial({ color: 0x6c767d, metalness: 0.55, roughness: 0.42 }),
      glow: new T.MeshBasicMaterial({ color: new T.Color(0.35, 1.9, 2.4) }),
    };
  for (const { part, shape } of partsOf(kit.props.scene, 'pad'))
    still(
      new T.Mesh(mergeGeometries(arena.pads.map(p => shape.clone().translate(...p.at))), metal[part]!),
    ).receiveShadow = true;
  for (const p of arena.pads) {
    for (let k = 0; k < 3; k++) {
      const ring = new T.Mesh(
        new T.TorusGeometry(p.half * 0.8, 0.03, 8, 40),
        new T.MeshBasicMaterial({
          color: 0x3fe0ff,
          transparent: true,
          depthWrite: false,
          blending: T.AdditiveBlending,
        }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.set(...p.at);
      ring.userData = { y: p.at[1], phase: k / 3 };
      rings.push(ring);
      scene.add(ring);
    }
  }
  /** Si entre el punto y el sol hay algo de la nave, está a la sombra. */
  const d = to.toArray(),
    sunAt = (p: Vec): number =>
      shell.some(b => {
        let near = 0,
          far = 99;
        for (let i = 0; i < 3; i++) {
          const x = (b.min[i]! - p[i]!) / d[i]!,
            y = (b.max[i]! - p[i]!) / d[i]!;
          near = Math.max(near, Math.min(x, y));
          far = Math.min(far, Math.max(x, y));
        }
        return near < far;
      })
        ? 0
        : 1;
  return {
    scene,
    sunAt,
    frame: time => {
      for (const r of rings) {
        const f = (time * 0.7 + r.userData.phase) % 1;
        r.position.y = r.userData.y + 0.1 + f * 1.3;
        r.scale.setScalar(1 - f * 0.35);
        (r.material as T.MeshBasicMaterial).opacity = (1 - f) * 0.75;
      }
    },
  };
};
