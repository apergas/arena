/** Dibuja un sitio real: suelo, casas, tejados, cielo y sol. */
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { edgesOf, facades, mix, seedOf } from '../../sim/facade.ts';
import type { Edge, Opening } from '../../sim/facade.ts';
import { wall } from '../../sim/game.ts';
import type { Arena, Vec } from '../../sim/map.ts';
import type { Place, Solid } from '../../sim/place.ts';
import { patches } from '../../sim/place.ts';
import type { CityKit } from '../assets.ts';
import { makeSettle, fences, raise } from './landmarks.ts';
import { LEAF, booths, front, fronted, toneOf } from './front.ts';
import { makeCarved, makeGround, makeLeaves } from './pictures.ts';
import type { Skin } from './relief.ts';
import { makeFountain } from './fountain.ts';
import { looks, makePlaza } from './plaza.ts';
import { makeStreet, paint } from './street.ts';
import { makeYard } from './yard.ts';

/** Valencia a mediados de abril, hacia las cinco menos cuarto de la tarde: el sol a 48 grados, al suroeste. Con y hacia arriba y el norte hacia -z. Igual que en scripts/day.py. */
const SUN = new T.Vector3(-0.545, 0.743, 0.388).normalize(),
  HAZE = 0xb9c8d8;

/** La cámara de las sombras, ajustada a la zona de juego vista desde el sol: cada metro lleva los mismos puntos por grande que sea el mapa. */
const shade = (
  d: Place,
): {
  at: T.Vector3;
  to: T.Vector3;
  size: [number, number];
  box: { left: number; right: number; top: number; bottom: number; near: number; far: number };
} => {
  const side = new T.Vector3(0, 1, 0).cross(SUN).normalize(),
    up = SUN.clone().cross(side),
    all = patches(d).flatMap(p => p.x.flatMap(x => p.z.flatMap(z => [0, 25].map(y => new T.Vector3(x, y, z))))),
    span = (v: T.Vector3): [number, number] => {
      const k = all.map(p => p.dot(v));
      return [Math.min(...k), Math.max(...k)];
    };
  const [a, b] = span(side),
    [c, e] = span(up),
    [f, g] = span(SUN),
    to = side
      .clone()
      .multiplyScalar((a + b) / 2)
      .addScaledVector(up, (c + e) / 2)
      .addScaledVector(SUN, f),
    px = (m: number): number => Math.min(8192, Math.ceil((m * 19.3) / 128) * 128);
  return {
    to,
    at: to.clone().addScaledVector(SUN, g - f + 90),
    size: [px(b - a), px(e - c)],
    box: { left: (a - b) / 2, right: (b - a) / 2, top: (e - c) / 2, bottom: (c - e) / 2, near: 10, far: g - f + 100 },
  };
};

/** Junta caras sueltas: cada una con su sitio, hacia dónde mira, su trozo de dibujo y su color. */
const makePile = () => {
  const at: number[] = [],
    normal: number[] = [],
    uv: number[] = [],
    colour: number[] = [],
    c = new T.Color();
  const quad = (p: Vec[], n: Vec, u: [number, number][], tone: T.ColorRepresentation, shade = 1): void => {
    c.set(tone).multiplyScalar(shade);
    for (const i of [0, 1, 2, 0, 2, 3]) {
      at.push(...p[i]!);
      normal.push(...n);
      uv.push(...u[i]!);
      colour.push(c.r, c.g, c.b);
    }
  };
  return {
    quad,
    build: (): T.BufferGeometry => {
      const g = new T.BufferGeometry();
      for (const [name, list, size] of [
        ['position', at, 3],
        ['normal', normal, 3],
        ['uv', uv, 2],
        ['color', colour, 3],
      ] as const)
        g.setAttribute(name, new T.Float32BufferAttribute(list, size));
      return g;
    },
  };
};
type Pile = ReturnType<typeof makePile>;
/** Un rectángulo en una pared, visto desde la calle: `s` va hacia la derecha y `d` es lo que sobresale. */
const panel = (
  pile: Pile,
  [x, z]: readonly [number, number],
  [nx, nz]: readonly [number, number],
  s0: number,
  s1: number,
  y0: number,
  y1: number,
  d: number,
  tone: T.ColorRepresentation,
  uv?: readonly [number, number, number, number],
): void => {
  const p = (s: number, y: number): Vec => [x + nz * s + nx * d, y, z - nx * s + nz * d],
    [u, v, w, h] = uv ?? [s0, y0, s1 - s0, y1 - y0];
  pile.quad(
    [p(s0, y0), p(s1, y0), p(s1, y1), p(s0, y1)],
    [nx, 0, nz],
    [
      [u, v],
      [u + w, v],
      [u + w, v + h],
      [u, v + h],
    ],
    tone,
  );
};
const middle = (e: Edge): [number, number] => [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2];

/** Un tejado o un suelo elevado. La forma se dibuja en vertical y se tumba: así la cara queda hacia arriba. */
const cap = (rings: [number, number][][], y: number, tone: T.ColorRepresentation, under = false): T.BufferGeometry => {
  const to = (r: [number, number][]): T.Vector2[] => r.map(([x, z]) => new T.Vector2(x, -z)),
    s = new T.Shape(to(rings[0]!));
  s.holes.push(...rings.slice(1).map(h => new T.Path(to(h))));
  const g = new T.ShapeGeometry(s)
    .rotateX(-Math.PI / 2)
    .translate(0, y, 0)
    .toNonIndexed();
  if (under)
    for (const [name, size] of [
      ['position', 3],
      ['uv', 2],
    ] as const) {
      const a = g.attributes[name]!;
      for (let k = 0; k < a.count; k += 3)
        for (let i = 0; i < size; i++) {
          const v = a.getComponent(k, i);
          a.setComponent(k, i, a.getComponent(k + 1, i));
          a.setComponent(k + 1, i, v);
        }
    }
  if (under) {
    const n = g.attributes.normal!;
    for (let k = 0; k < n.count; k++) n.setY(k, -1);
  }
  return paint(g, tone);
};

/** El dibujo de un hueco de una casa lejana: pegado a la pared, sin relieve. */
const fit = (o: Opening, house: Solid, leaves: Pile): void => {
  const seed = seedOf(house),
    list = LEAF[o.kind],
    [u, v, w, h] =
      list[
        o.kind === 'window' || o.kind === 'balcony'
          ? o.dice < 0.86
            ? Math.floor(mix(seed, 7) * list.length)
            : Math.floor(o.dice * 997) % list.length
          : Math.floor(o.dice * list.length)
      ]!,
    s = o.w / 2;
  panel(leaves, o.at, o.out, -s, s, o.y, o.y + o.h, 0.015, 0xffffff, [u, 1 - v - h, w, h]);
};

export const makeCity = (
  d: Place,
  arena: Arena,
  kit: CityKit,
): {
  scene: T.Scene;
  frame: (time: number, camera: T.Camera) => void;
  sunAt: (p: Vec) => number;
  settle: ReturnType<typeof makeSettle>;
} => {
  const scene = new T.Scene(),
    { tile, stucco, ashlar, marble, granite, sheet } = kit.maps,
    REACH = arena.half + 6;
  scene.fog = new T.Fog(HAZE, 120, 420);
  scene.environment = kit.day;
  scene.environmentIntensity = 0.5;
  const still = (g: T.BufferGeometry, look: T.Material, cast = true): T.Mesh => {
    const m = new T.Mesh(g, look);
    m.matrixAutoUpdate = false;
    m.castShadow = cast;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  /** Las medidas de las paredes van en metros: cada textura dice cuántos ocupa. */
  const cover = (
    s: { map: T.Texture; normal: T.Texture },
    metres: number,
    rough: number,
    relief: number,
    aged = false,
  ): T.MeshStandardMaterial => {
    const map = s.map.clone(),
      normalMap = s.normal.clone();
    for (const t of [map, normalMap]) t.repeat.setScalar(1 / metres);
    const look = new T.MeshStandardMaterial({
      map,
      normalMap,
      normalScale: new T.Vector2(relief, relief),
      vertexColors: true,
      roughness: rough,
    });
    if (aged) wear(look);
    return look;
  };
  /** Manchas grandes, chorretones y suciedad al pie, para que una pared no sea un color liso. */
  const wear = (look: T.MeshStandardMaterial): void => {
    look.onBeforeCompile = p => {
      p.vertexShader = p.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWall; varying float vSide;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWall = position; vSide = 1.0 - abs(normal.y);');
      p.fragmentShader = p.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWall; varying float vSide;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
      { float run = vWall.x + vWall.z; float big = texture2D(map, vec2(run, vWall.y) / 23.0, 4.0).g + texture2D(map, vec2(vWall.x - vWall.z, vWall.y * .7) / 9.0 + .37, 4.0).g; float drip = texture2D(map, vec2(run / 7.0, vWall.y / 40.0), 3.5).g;
        float mean = texture2D(map, vec2(.5), 12.0).g; float stain = clamp(1.0 + (big * .5 / mean - 1.0) * 1.9 + (drip / mean - 1.0) * .8, .74, 1.16); float foot = mix(.74, 1.0, smoothstep(0.0, 1.5, vWall.y + (big * .5 / mean - 1.0) * 1.5)); diffuseColor.rgb *= mix(1.0, stain * foot, vSide); }`,
        );
    };
    look.customProgramCacheKey = () => 'wear';
  };

  // El cielo va detrás de todo y no se aleja nunca lo bastante para que se note.
  const dome = new T.Mesh(
    new T.SphereGeometry(300, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(-1, 1, 1),
    new T.MeshBasicMaterial({ map: kit.dome, fog: false, toneMapped: false, depthTest: false, depthWrite: false }),
  );
  dome.position.y = -6;
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  scene.add(dome);
  scene.background = new T.Color(HAZE);

  const plaster = makePile(),
    stone = makePile(),
    leaves = makePile(),
    panels = makePile(),
    metal = makePile(),
    roofs: T.BufferGeometry[] = [],
    flats: T.BufferGeometry[] = [],
    tops: T.BufferGeometry[] = [],
    tint = new T.Color();
  for (const s of d.solids) {
    if (s.mark) continue;
    const raised = fronted(s);
    const seed = seedOf(s),
      house = s.kind === 'house',
      built = house || s.kind === 'stone',
      basin = s.plain && s.high < 1,
      tone = house ? toneOf(s).tone : basin ? 0xd2c4ba : 0xe3dccd,
      shade = house ? toneOf(s).shade : 1,
      statue = s.kind === 'fence' && s.rings[0]!.length > 6,
      site = s.kind === 'fence' && s.high > 3;
    const pile = house ? plaster : built || statue ? stone : site ? panels : metal,
      colour = built ? tone : statue ? 0xa99c8c : 0xffffff;
    if (!raised)
      for (const e of edgesOf(s)) {
        if (e.long < 0.02) continue;
        const half = e.long / 2;
        panel(pile, middle(e), e.out, -half, half, s.low, s.high, 0, tint.set(colour).multiplyScalar(shade));
      }
    const tiled = house && s.high > 4 && mix(seed, 9) < 0.6;
    (tiled ? roofs : built ? flats : tops).push(
      cap(s.rings, s.high, tiled ? 0xffffff : built ? (basin ? 0xd2c4ba : house ? 0xb58a6c : 0xc9b793) : 0x6b6f68),
    );
    if (s.low > 0) flats.push(cap(s.rings, s.low, 0xb7a688, true));
  }
  const openings = facades(d);
  for (const o of openings) if (!o.near) fit(o, d.solids[o.owner]!, leaves);
  const { map, rough, bump } = makeLeaves(),
    iron = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.35 });
  still(plaster.build(), cover(stucco, 2.4, 0.9, 0.8));
  still(stone.build(), cover(ashlar, 3, 0.82, 1));
  still(leaves.build(), new T.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 1 }), false);
  still(panels.build(), cover(sheet, 2, 0.6, 1));
  still(metal.build(), iron);
  if (roofs.length) still(mergeGeometries(roofs), cover(tile, 2.2, 0.85, 1));
  still(mergeGeometries(flats), cover(stucco, 3, 0.9, 0.6));
  if (tops.length) still(mergeGeometries(tops), iron);

  // Los monumentos, cada uno por su lado para no dibujar los que quedan a la espalda.
  const landmarks = raise(d),
    art = makeCarved(),
    clays: Record<Skin, T.Material> = {
      ashlar: cover(ashlar, 3, 0.82, 1.2, true),
      stucco: cover(stucco, 2.4, 0.9, 1.3, true),
      tile: cover(tile, 2.2, 0.85, 1),
      glaze: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.34 }),
      carved: new T.MeshStandardMaterial({
        map: art.map,
        roughnessMap: art.rough,
        normalMap: art.bump,
        vertexColors: true,
        roughness: 1,
      }),
      leaf: new T.MeshStandardMaterial({ map, roughnessMap: rough, normalMap: bump, vertexColors: true, roughness: 1 }),
      trim: new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }),
      inside: new T.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.85,
        emissive: 0xffd9a0,
        emissiveIntensity: 0.03,
      }),
      // El cristal deja ver lo de detrás y devuelve el cielo.
      glass: new T.MeshStandardMaterial({
        color: 0x8fa6b3,
        metalness: 0.95,
        roughness: 0.05,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
        envMap: kit.day,
        envMapIntensity: 0.6,
      }),
    };
  const fronts = front(d),
    shops = booths(d),
    border = fences(d);
  for (const l of [...landmarks, ...fronts, ...shops, border])
    for (const [skin, g] of l.faces) {
      const m = still(g, clays[skin], skin !== 'glass' && skin !== 'inside');
      m.name = l.name;
      if (skin === 'glass') m.receiveShadow = false;
    }
  const stuffs = looks(kit.maps, cover, kit.day),
    yard = makeYard(scene, d, kit.yard.scene, stuffs, still),
    fountain = makeFountain(scene, d, kit.fountain.scene, yard.jets, stucco.normal, kit.day),
    settle = makeSettle(d, [...landmarks, border], fronts),
    plaza = makePlaza(
      d,
      kit.plaza.scene,
      stuffs,
      shops.flatMap(l => [...l.faces].filter(([skin]) => skin !== 'glass').map(([, g]) => g)),
      still,
    );

  // Un solo suelo con tres piedras: así no parpadea nada donde se juntan.
  const ground = makeGround(d, REACH),
    floor = new T.MeshStandardMaterial({ map: granite.map, normalMap: granite.normal, roughness: 0.8 });
  floor.onBeforeCompile = s => {
    Object.assign(s.uniforms, {
      tint: { value: ground.tint },
      mask: { value: ground.mask },
      marbleMap: { value: marble.map },
      marbleNormal: { value: marble.normal },
      earthMap: { value: stucco.map },
    });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vPlace;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec2 vPlace; uniform sampler2D tint, mask, marbleMap, marbleNormal, earthMap; vec3 kindOf; float glint;',
      )
      .replace(
        '#include <map_fragment>',
        `vec2 wide = vec2(vPlace.x, -vPlace.y) / ${(REACH * 2).toFixed(1)} + .5; kindOf = texture2D(mask, wide).rgb; vec3 a = texture2D(map, vPlace / 2.4).rgb, b = texture2D(marbleMap, vPlace / 3.0).rgb, c = texture2D(earthMap, vPlace / 1.7).rgb; vec3 t = texture2D(tint, wide).rgb; glint = dot(b, vec3(.4));\n        diffuseColor.rgb *= mix(mix(a, b, kindOf.r), c, kindOf.g) * t * t * 1.75;`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = mix(mix(roughness, .3 + .25 * glint, kindOf.r), .95, kindOf.g);',
      )
      .replace(
        '#include <normal_fragment_maps>',
        'vec3 bump = mix(texture2D(normalMap, vPlace / 2.4).xyz, texture2D(marbleNormal, vPlace / 3.0).xyz, kindOf.r) * 2.0 - 1.0; bump.xy *= 1.0 - kindOf.g; normal = normalize((viewMatrix * vec4(bump.x, bump.z, bump.y, 0.0)).xyz);',
      );
  };
  // Con el centro hundido, al suelo de la calle se le abre su hueco.
  still(
    cap(
      [
        [
          [-350, -350],
          [350, -350],
          [350, 350],
          [-350, 350],
        ],
        ...(d.pit ? [d.pit.rings[0]!] : []),
      ],
      0,
      0xffffff,
    ),
    floor,
    false,
  );
  const near = [makeStreet(scene, d, openings, kit), yard.step];

  scene.add(new T.HemisphereLight(0xe6e2da, 0xc9ad84, 0.8));
  const sun = new T.DirectionalLight(0xffe9c4, 3.3),
    lens = shade(d);
  sun.position.copy(lens.at);
  sun.target.position.copy(lens.to);
  scene.add(sun.target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(...lens.size);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, lens.box);
  scene.add(sun);
  const view = new T.Frustum(),
    both = new T.Matrix4(),
    to = SUN.toArray() as Vec,
    sunAt = (p: Vec): number => (wall(p, to, [], 150, arena.blocks).t < 150 ? 0 : 1);
  return {
    scene,
    sunAt,
    settle: (from, p, normal) => {
      const spot = fountain.settle(from, p);
      if (spot !== undefined) return spot;
      const seen = plaza.settle(from, p);
      return seen === undefined ? settle(from, p, normal) : seen;
    },
    frame: (time, camera) => {
      camera.updateMatrixWorld();
      view.setFromProjectionMatrix(both.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const step of near) step(camera.position, view);
      fountain.frame(time);
    },
  };
};
