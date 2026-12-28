/** Dibuja un sitio real: suelo, casas, tejados, cielo y sol. */
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GROUND, edgesOf, facades, mix, seedOf } from '../sim/facade.ts';
import type { Edge, Opening } from '../sim/facade.ts';
import { wall } from '../sim/game.ts';
import type { Arena, Vec } from '../sim/map.ts';
import type { Place, Solid } from '../sim/place.ts';
import type { Kit } from './assets.ts';
import { makeSettle, raise } from './landmarks.ts';
import { LEAF, makeCarved, makeGreen, makeGround, makeLeaves, makeWater } from './pictures.ts';
import type { Skin } from './relief.ts';
import { makeFountain, makeStreet, paint } from './street.ts';

/** Valencia a mediados de abril, hacia las cinco menos cuarto de la tarde: el sol a 48 grados, al suroeste. Con y hacia arriba y el norte hacia -z. Igual que en scripts/day.py. */
const SUN = new T.Vector3(-.545, .743, .388).normalize(), HAZE = 0xb9c8d8;
/** Colores de Ciutat Vella: ocres, cremas, rosados y algún gris azulado. */
const WALLS = [0xd9b684, 0xe6d3ac, 0xd8a07c, 0xefe6d2, 0xc98f62, 0xe3bf93, 0xb9c0c2, 0xdcae9a, 0xe9dcb8, 0xcfa66a];
const TRIM = [0xe8dfcc, 0xcfc3ab, 0xf0eadc, 0xb8a98e];

/** Junta caras sueltas: cada una con su sitio, hacia dónde mira, su trozo de dibujo y su color. */
const makePile = () => {
  const at: number[] = [], normal: number[] = [], uv: number[] = [], colour: number[] = [], c = new T.Color();
  const quad = (p: Vec[], n: Vec, u: [number, number][], tone: T.ColorRepresentation, shade = 1): void => { c.set(tone).multiplyScalar(shade); for (const i of [0, 1, 2, 0, 2, 3]) { at.push(...p[i]!); normal.push(...n); uv.push(...u[i]!); colour.push(c.r, c.g, c.b); } };
  return { quad, build: (): T.BufferGeometry => { const g = new T.BufferGeometry(); for (const [name, list, size] of [['position', at, 3], ['normal', normal, 3], ['uv', uv, 2], ['color', colour, 3]] as const) g.setAttribute(name, new T.Float32BufferAttribute(list, size)); return g; } };
};
type Pile = ReturnType<typeof makePile>;
/** Un rectángulo en una pared, visto desde la calle: `s` va hacia la derecha y `d` es lo que sobresale. */
const panel = (pile: Pile, [x, z]: readonly [number, number], [nx, nz]: readonly [number, number], s0: number, s1: number, y0: number, y1: number, d: number, tone: T.ColorRepresentation, uv?: readonly [number, number, number, number]): void => {
  const p = (s: number, y: number): Vec => [x + nz * s + nx * d, y, z - nx * s + nz * d], [u, v, w, h] = uv ?? [s0, y0, s1 - s0, y1 - y0]; pile.quad([p(s0, y0), p(s1, y0), p(s1, y1), p(s0, y1)], [nx, 0, nz], [[u, v], [u + w, v], [u + w, v + h], [u, v + h]], tone);
};
/** Un listón pegado a la pared: de frente y con sus cuatro cantos. */
const strip = (pile: Pile, at: readonly [number, number], n: readonly [number, number], s0: number, s1: number, y0: number, y1: number, d: number, tone: T.ColorRepresentation): void => {
  const [x, z] = at, [nx, nz] = n, p = (s: number, y: number, o: number): Vec => [x + nz * s + nx * o, y, z - nx * s + nz * o], u: [number, number][] = [[s0, y0], [s1, y0], [s1, y1], [s0, y1]]; panel(pile, at, n, s0, s1, y0, y1, d, tone);
  pile.quad([p(s0, y1, d), p(s1, y1, d), p(s1, y1, 0), p(s0, y1, 0)], [0, 1, 0], u, tone); pile.quad([p(s0, y0, 0), p(s1, y0, 0), p(s1, y0, d), p(s0, y0, d)], [0, -1, 0], u, tone, .8);
  pile.quad([p(s0, y0, 0), p(s0, y0, d), p(s0, y1, d), p(s0, y1, 0)], [-nz, 0, nx], u, tone); pile.quad([p(s1, y0, d), p(s1, y0, 0), p(s1, y1, 0), p(s1, y1, d)], [nz, 0, -nx], u, tone);
};
const middle = (e: Edge): [number, number] => [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2];

/** Un tejado o un suelo elevado. La forma se dibuja en vertical y se tumba: así la cara queda hacia arriba. */
const cap = (rings: [number, number][][], y: number, tone: T.ColorRepresentation, under = false): T.BufferGeometry => {
  const to = (r: [number, number][]): T.Vector2[] => r.map(([x, z]) => new T.Vector2(x, -z)), s = new T.Shape(to(rings[0]!)); s.holes.push(...rings.slice(1).map(h => new T.Path(to(h)))); const g = new T.ShapeGeometry(s).rotateX(-Math.PI / 2).translate(0, y, 0).toNonIndexed();
  if (under) for (const [name, size] of [['position', 3], ['uv', 2]] as const) { const a = g.attributes[name]!; for (let k = 0; k < a.count; k += 3) for (let i = 0; i < size; i++) { const v = a.getComponent(k, i); a.setComponent(k, i, a.getComponent(k + 1, i)); a.setComponent(k + 1, i, v); } } if (under) { const n = g.attributes.normal!; for (let k = 0; k < n.count; k++) n.setY(k, -1); } return paint(g, tone);
};

/** El marco, el alféizar y la hoja de cada hueco. */
const fit = (o: Opening, house: Solid, leaves: Pile, trims: Pile): void => {
  const seed = seedOf(house), list = LEAF[o.kind], pick = o.kind === 'window' || o.kind === 'balcony' ? (o.dice < .86 ? Math.floor(mix(seed, 7) * list.length) : Math.floor(o.dice * 997) % list.length) : Math.floor(o.dice * list.length), [u, v, w, h] = list[pick]!, low = o.y === 0, d = low ? .055 : .015, s = o.w / 2, tone = house.kind === 'stone' ? 0xcdbb98 : TRIM[Math.floor(mix(seed, 8) * TRIM.length)]!;
  panel(leaves, o.at, o.out, -s, s, o.y, o.y + o.h, d, 0xffffff, [u, 1 - v - h, w, h]); if (!o.near) return;
  const m = o.kind === 'shop' ? .08 : .13, out = low ? .095 : .07; for (const k of [-1, 1]) strip(trims, o.at, o.out, k < 0 ? -s - m : s, k < 0 ? -s : s + m, o.y, o.y + o.h, out, tone); strip(trims, o.at, o.out, -s - m, s + m, o.y + o.h, o.y + o.h + m * 1.2, out + .02 > .1 ? .1 : out + .02, tone);
  if (o.kind === 'window' || o.kind === 'grille') strip(trims, o.at, o.out, -s - m, s + m, o.y - .09, o.y, .1, tone);
};

export const makeCity = (d: Place, arena: Arena, kit: Kit): { scene: T.Scene; frame: (time: number) => void; sunAt: (p: Vec) => number; settle: ReturnType<typeof makeSettle> } => {
  const scene = new T.Scene(), { tile, stucco, ashlar, marble, granite, sheet } = kit.maps, REACH = d.half + 6; scene.fog = new T.Fog(HAZE, 120, 420); scene.environment = kit.day; scene.environmentIntensity = .5;
  const still = (g: T.BufferGeometry, look: T.Material, cast = true): T.Mesh => { const m = new T.Mesh(g, look); m.matrixAutoUpdate = false; m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m; };
  /** Las medidas de las paredes van en metros: cada textura dice cuántos ocupa. */
  const cover = (s: { map: T.Texture; normal: T.Texture }, metres: number, rough: number, relief: number): T.MeshStandardMaterial => { const map = s.map.clone(), normalMap = s.normal.clone(); for (const t of [map, normalMap]) t.repeat.setScalar(1 / metres); return new T.MeshStandardMaterial({ map, normalMap, normalScale: new T.Vector2(relief, relief), vertexColors: true, roughness: rough }); };

  // El cielo va detrás de todo y no se aleja nunca lo bastante para que se note.
  const dome = new T.Mesh(new T.SphereGeometry(300, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(-1, 1, 1), new T.MeshBasicMaterial({ map: kit.dome, fog: false, toneMapped: false, depthTest: false, depthWrite: false })); dome.position.y = -6; dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome); scene.background = new T.Color(HAZE);

  const plaster = makePile(), stone = makePile(), trims = makePile(), leaves = makePile(), hedges = makePile(), panels = makePile(), metal = makePile(), roofs: T.BufferGeometry[] = [], flats: T.BufferGeometry[] = [], tops: T.BufferGeometry[] = [], tint = new T.Color();
  // En una casa hecha de partes, si la planta baja ya trae su cornisa, los cuerpos de encima no llevan otra.
  const based = new Set(d.solids.filter(s => s.home !== undefined && s.low === 0 && s.high > 2.6 && s.high <= GROUND).map(s => s.home));
  for (const s of d.solids) {
    if (s.mark) continue;
    const seed = seedOf(s), house = s.kind === 'house', built = house || s.kind === 'stone', basin = s.plain && s.high < 1, tone = house ? s.tone ?? WALLS[Math.floor(mix(seed, 5) * WALLS.length)]! : basin ? 0xd2c4ba : 0xe3dccd, shade = house ? .9 + mix(seed, 6) * .14 : 1, statue = s.kind === 'fence' && s.rings[0]!.length > 6, site = s.kind === 'fence' && s.high > 3;
    const pile = house ? plaster : built || statue ? stone : s.kind === 'hedge' || s.kind === 'fence' && !site ? hedges : site ? panels : metal, colour = built ? tone : statue ? 0xa99c8c : 0xffffff;
    for (const e of edgesOf(s)) {
      if (e.long < .02) continue; const half = e.long / 2, at = middle(e); panel(pile, at, e.out, -half, half, s.low, s.high, 0, tint.set(colour).multiplyScalar(shade));
      if (built && s.play && s.low > 0 && s.home !== undefined) strip(trims, at, e.out, -half, half, s.high - .2, s.high, .07, 0xd9cdb6);
      if (!built || s.plain || !s.play || s.high < 2.6 || s.low > 0) continue;
      strip(stone, at, e.out, -half, half, 0, .85, .04, 0xc9c4b8); strip(trims, at, e.out, -half, half, s.high - .32, s.high, .1, 0xd9cdb6); if (s.high > GROUND + 2 && !(s.home !== undefined && based.has(s.home))) strip(trims, at, e.out, -half, half, GROUND - .16, GROUND - .02, .05, 0xd9cdb6);
    }
    const tiled = house && s.high > 4 && mix(seed, 9) < .6; (tiled ? roofs : built ? flats : tops).push(cap(s.rings, s.high, tiled ? 0xffffff : built ? basin ? 0xd2c4ba : house ? 0xb58a6c : 0xc9b793 : s.kind === 'hedge' ? 0xffffff : 0x6b6f68)); if (s.low > 0) flats.push(cap(s.rings, s.low, 0xb7a688, true));
  }
  const openings = facades(d); for (const o of openings) fit(o, d.solids[o.owner]!, leaves, trims);
  const { map, rough } = makeLeaves(), { spray, hedge } = makeGreen(), green = new T.MeshStandardMaterial({ map: hedge, vertexColors: true, roughness: .8 });
  still(plaster.build(), cover(stucco, 2.4, .9, .8)); still(stone.build(), cover(ashlar, 3, .82, 1)); still(trims.build(), new T.MeshStandardMaterial({ vertexColors: true, roughness: .8 }), false); still(leaves.build(), new T.MeshStandardMaterial({ map, roughnessMap: rough, roughness: 1 }), false);
  still(hedges.build(), green); still(panels.build(), cover(sheet, 2, .6, 1)); still(metal.build(), new T.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .35 }));
  if (roofs.length) still(mergeGeometries(roofs), cover(tile, 2.2, .85, 1)); still(mergeGeometries(flats), cover(stucco, 3, .9, .6)); if (tops.length) still(mergeGeometries(tops), green);

  // Los monumentos, cada uno por su lado para no dibujar los que quedan a la espalda.
  const landmarks = raise(d), art = makeCarved(), clays: Record<Skin, T.Material> = { ashlar: cover(ashlar, 3, .82, 1), stucco: cover(stucco, 2.4, .9, .8), tile: cover(tile, 2.2, .85, 1), glaze: new T.MeshStandardMaterial({ vertexColors: true, roughness: .34 }), carved: new T.MeshStandardMaterial({ map: art.map, roughnessMap: art.rough, vertexColors: true, roughness: 1 }) };
  for (const l of landmarks) for (const [skin, g] of l.faces) still(g, clays[skin]).name = l.name;
  const flow = makeWater(); makeFountain(scene, d, kit.fountain.scene, flow);

  // Un solo suelo con tres piedras: así no parpadea nada donde se juntan.
  const ground = makeGround(d, REACH), floor = new T.MeshStandardMaterial({ map: granite.map, normalMap: granite.normal, roughness: .8 });
  floor.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tint: { value: ground.tint }, mask: { value: ground.mask }, marbleMap: { value: marble.map }, marbleNormal: { value: marble.normal }, earthMap: { value: stucco.map } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPlace;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlace = position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPlace; uniform sampler2D tint, mask, marbleMap, marbleNormal, earthMap; vec3 kindOf; float glint;')
      .replace('#include <map_fragment>', `vec2 wide = vec2(vPlace.x, -vPlace.y) / ${(REACH * 2).toFixed(1)} + .5; kindOf = texture2D(mask, wide).rgb; vec3 a = texture2D(map, vPlace / 2.4).rgb, b = texture2D(marbleMap, vPlace / 3.0).rgb, c = texture2D(earthMap, vPlace / 1.7).rgb; vec3 t = texture2D(tint, wide).rgb; glint = dot(b, vec3(.4));\n        diffuseColor.rgb *= mix(mix(a, b, kindOf.r), c, kindOf.g) * t * t * 1.75;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(mix(roughness, .3 + .25 * glint, kindOf.r), .95, kindOf.g);')
      .replace('#include <normal_fragment_maps>', 'vec3 bump = mix(texture2D(normalMap, vPlace / 2.4).xyz, texture2D(marbleNormal, vPlace / 3.0).xyz, kindOf.r) * 2.0 - 1.0; bump.xy *= 1.0 - kindOf.g; normal = normalize((viewMatrix * vec4(bump.x, bump.z, bump.y, 0.0)).xyz);');
  };
  still(new T.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), floor, false);
  const wave = stucco.normal.clone(); wave.repeat.setScalar(1 / 2.5); for (const a of d.areas) if (a.kind === 'water') { const r = a.rings[0]!, x = r.reduce((s, p) => s + p[0], 0) / r.length, z = r.reduce((s, p) => s + p[1], 0) / r.length; still(cap([r.map(([p, q]): [number, number] => [x + (p - x) * .9, z + (q - z) * .86])], .715, 0x2d5a5c), new T.MeshStandardMaterial({ vertexColors: true, normalMap: wave, normalScale: new T.Vector2(1.6, 1.6), roughness: .12, envMap: kit.day, envMapIntensity: .16 }), false); }
  makeStreet(scene, d, openings, spray);

  scene.add(new T.HemisphereLight(0xe6e2da, 0xc9ad84, .8));
  const sun = new T.DirectionalLight(0xffe9c4, 3.3), R = d.half * 1.42; sun.position.copy(SUN).multiplyScalar(190); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 20, far: 360 }); scene.add(sun);
  const to = SUN.toArray() as Vec, sunAt = (p: Vec): number => wall(p, to, [], 150, arena.blocks).t < 150 ? 0 : 1;
  return { scene, sunAt, settle: makeSettle(d, landmarks), frame: time => { flow.offset.y = time * 1.3 % 1; wave.offset.set(time * .05 % 1, time * .08 % 1); } };
};
