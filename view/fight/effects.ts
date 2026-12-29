/** Lo que salta con cada tiro y cada caída: humo, polvo, chispas, astillas, casquillos, cartuchos y agujeros. */
import * as T from 'three';
import { around, covers, exit } from '../../sim/blocks.ts';
import type { Block, Box, Vec } from '../../sim/map.ts';
import { flame } from './hands.ts';
import type { Surface } from '../surface.ts';

export interface Effects {
  muzzle(at: T.Vector3, dir: T.Vector3, mine: boolean): void;
  trace(from: T.Vector3, to: T.Vector3): void;
  /** `quiet`: solo la marca, sin lo que salta. */
  impact(at: Vec, normal: Vec, surface: Surface, quiet?: boolean): void;
  blood(at: Vec, dir: T.Vector3): void;
  /** `fell` avisa del primer golpe contra el suelo; `shell`, un cartucho de escopeta en vez de un casquillo. */ casing(
    at: T.Vector3,
    vel: T.Vector3,
    fell: (at: Vec) => void,
    shell: boolean,
  ): void;
  dust(at: Vec, force: number): void;
  frame(dt: number): void;
  reset(): void;
}
interface Bit {
  life: number;
  span: number;
  pos: T.Vector3;
  vel: T.Vector3;
  size: T.Vector3;
  turn: T.Quaternion;
  spin: T.Vector3;
  colour: T.Color;
  bounce: number;
  fall: number;
  fell: ((at: Vec) => void) | null;
}
const { random, max, min, PI } = Math,
  any = (k: number): number => (random() - 0.5) * 2 * k,
  UP = new T.Vector3(0, 1, 0),
  FRONT = new T.Vector3(0, 0, 1);

const canvas = (size: number, paint: (g: CanvasRenderingContext2D) => void): T.Texture => {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  paint(c.getContext('2d')!);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
const blob = (g: CanvasRenderingContext2D, x: number, y: number, r: number, stops: [number, string][]): void => {
  const f = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [k, c] of stops) f.addColorStop(k, c);
  g.fillStyle = f;
  g.fillRect(x - r, y - r, r * 2, r * 2);
};
const puff = (): T.Texture =>
  canvas(128, g => {
    for (let k = 0; k < 40; k++) {
      const a = k * 2.4,
        r = (k * 29) % 34,
        s = 14 + ((k * 13) % 16);
      blob(g, 64 + Math.cos(a) * r, 64 + Math.sin(a) * r, s, [
        [0, 'rgba(255,255,255,.16)'],
        [1, 'rgba(255,255,255,0)'],
      ]);
    }
  });
/** Agujero con el borde desconchado; en metal, una mella brillante. */
const hole = (metal: boolean): T.Texture =>
  canvas(64, g => {
    if (!metal)
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * PI * 2,
          r = 11 + ((k * 7) % 9);
        blob(g, 32 + Math.cos(a) * r * 0.8, 32 + Math.sin(a) * r * 0.8, 9, [
          [0, 'rgba(190,184,172,.6)'],
          [1, 'rgba(190,184,172,0)'],
        ]);
      }
    else {
      blob(g, 32, 32, 26, [
        [0, 'rgba(20,20,20,.7)'],
        [1, 'rgba(20,20,20,0)'],
      ]);
      blob(g, 32, 32, 15, [
        [0, 'rgba(230,230,235,1)'],
        [0.7, 'rgba(200,200,205,.9)'],
        [1, 'rgba(200,200,205,0)'],
      ]);
    }
    blob(g, 32, 32, metal ? 9 : 13, [
      [0, 'rgba(6,6,7,1)'],
      [0.6, 'rgba(10,10,11,.95)'],
      [1, 'rgba(12,12,13,0)'],
    ]);
  });

export const makeEffects = (scene: T.Scene, boxes: Box[], blocks: Block[] = []): Effects => {
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    v = new T.Vector3(),
    w = new T.Vector3(),
    tint = new T.Color(),
    none = new T.Matrix4().makeScale(0, 0, 0);
  /** Reserva fija: disparar no crea nada. */
  const pool = (count: number, shape: T.BufferGeometry, skin: T.Material, shadow = false) => {
    const mesh = new T.InstancedMesh(shape, skin, count);
    mesh.frustumCulled = false;
    mesh.castShadow = shadow;
    for (let k = 0; k < count; k++) {
      mesh.setMatrixAt(k, none);
      mesh.setColorAt(k, tint.set(0xffffff));
    }
    scene.add(mesh);
    const bits: Bit[] = Array.from({ length: count }, () => ({
      life: 0,
      span: 1,
      pos: new T.Vector3(),
      vel: new T.Vector3(),
      size: new T.Vector3(1, 1, 1),
      turn: new T.Quaternion(),
      spin: new T.Vector3(),
      colour: new T.Color(),
      bounce: 0,
      fall: 0,
      fell: null,
    }));
    let k = 0;
    return {
      mesh,
      bits,
      next(life: number): Bit {
        const b = bits[k++ % count]!;
        b.life = b.span = life;
        b.spin.set(0, 0, 0);
        b.vel.set(0, 0, 0);
        b.turn.identity();
        b.bounce = 0;
        b.fall = 0;
        b.fell = null;
        return b;
      },
    };
  };
  const glow = (map: T.Texture | null): T.Material =>
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      side: T.DoubleSide,
      toneMapped: false,
    });
  const mark = (metal: boolean): T.Material =>
    new T.MeshStandardMaterial({
      map: hole(metal),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      roughness: metal ? 0.35 : 0.95,
      metalness: metal ? 0.5 : 0,
    });
  const blades = (() => {
    const parts = [0, 1, 2].map(k =>
      new T.PlaneGeometry(k ? 0.42 : 0.3, k ? 0.2 : 0.3)
        .applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(0, k ? PI / 2 : 0, 0)))
        .applyMatrix4(new T.Matrix4().makeRotationZ(k === 2 ? PI / 2 : 0))
        .translate(0, 0, k ? 0.15 : 0.02),
    );
    const pos: number[] = [],
      uv: number[] = [],
      idx: number[] = [];
    for (const p of parts) {
      const n = pos.length / 3;
      pos.push(...p.attributes.position!.array);
      uv.push(...p.attributes.uv!.array);
      idx.push(...[...p.index!.array].map(i => i + n));
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    return g;
  })();
  const solid = pool(220, new T.TetrahedronGeometry(0.62), new T.MeshStandardMaterial({ roughness: 0.9 })),
    sparks = pool(160, new T.BoxGeometry(1, 1, 1), glow(null)),
    lines = pool(64, new T.BoxGeometry(1, 1, 1), glow(null)),
    flashes = pool(8, blades, glow(flame()));
  const shells = pool(
      24,
      new T.CylinderGeometry(0.0048, 0.0048, 0.019, 10),
      new T.MeshStandardMaterial({ color: 0xc9973f, metalness: 1, roughness: 0.28 }),
      true,
    ),
    hulls = pool(
      12,
      new T.CylinderGeometry(0.009, 0.009, 0.06, 12),
      new T.MeshStandardMaterial({ color: 0x7d0f0a, roughness: 0.45 }),
      true,
    ),
    plane = new T.PlaneGeometry(1, 1),
    holes = pool(70, plane, mark(false)),
    dents = pool(70, plane, mark(true));
  for (const p of [holes, dents]) {
    p.mesh.receiveShadow = true;
    p.mesh.renderOrder = 1;
  }

  // Nubes: láminas que miran siempre a la cámara, todas en un solo dibujo.
  const CLOUDS = 140,
    quad = new T.InstancedBufferGeometry();
  quad.index = plane.index;
  quad.setAttribute('position', plane.attributes.position!);
  quad.setAttribute('uv', plane.attributes.uv!);
  const where = new T.InstancedBufferAttribute(new Float32Array(CLOUDS * 4), 4),
    look = new T.InstancedBufferAttribute(new Float32Array(CLOUDS * 4), 4),
    spin = new T.InstancedBufferAttribute(new Float32Array(CLOUDS), 1);
  quad.setAttribute('where', where);
  quad.setAttribute('look', look);
  quad.setAttribute('spin', spin);
  quad.instanceCount = CLOUDS;
  const cloudMesh = new T.Mesh(
    quad,
    new T.ShaderMaterial({
      uniforms: { map: { value: puff() } },
      transparent: true,
      depthWrite: false,
      vertexShader:
        'attribute vec4 where; attribute vec4 look; attribute float spin; varying vec2 vUv; varying vec4 vLook; void main() { vUv = uv; vLook = look; float c = cos(spin), s = sin(spin); vec4 p = viewMatrix * vec4(where.xyz, 1.); p.xy += mat2(c, s, -s, c) * position.xy * where.w; gl_Position = projectionMatrix * p; }',
      fragmentShader:
        'uniform sampler2D map; varying vec2 vUv; varying vec4 vLook; void main() { gl_FragColor = vec4(vLook.rgb, vLook.a * texture2D(map, vUv).a); if (gl_FragColor.a < .004) discard;\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    }),
  );
  cloudMesh.frustumCulled = false;
  cloudMesh.renderOrder = 3;
  scene.add(cloudMesh);
  const clouds = Array.from({ length: CLOUDS }, () => ({
    life: 0,
    span: 1,
    pos: new T.Vector3(),
    vel: new T.Vector3(),
    from: 0,
    to: 0,
    alpha: 0,
    colour: new T.Color(),
  }));
  let nextCloud = 0;
  const cloud = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    from: number,
    to: number,
    alpha: number,
    colour: number,
    life: number,
  ): void => {
    const k = nextCloud++ % CLOUDS,
      c = clouds[k]!;
    c.life = c.span = life;
    c.pos.set(x, y, z);
    c.vel.set(vx, vy, vz);
    c.from = from;
    c.to = to;
    c.alpha = alpha;
    c.colour.set(colour);
    spin.setX(k, random() * 6.28);
    spin.needsUpdate = true;
  };
  const light = new T.PointLight(0xffb866, 0, 9, 1.6);
  scene.add(light);

  /** Si se ha metido en una caja, sale por la cara más cercana y rebota. */
  const hit = (b: Bit): boolean => {
    for (const o of boxes) {
      const { pos: p } = b;
      if (
        p.x <= o.min[0] ||
        p.x >= o.max[0] ||
        p.y <= o.min[1] ||
        p.y >= o.max[1] ||
        p.z <= o.min[2] ||
        p.z >= o.max[2]
      )
        continue;
      let axis = 0,
        far = Infinity,
        to = 0;
      for (let i = 0; i < 3; i++)
        for (const e of [o.min[i]!, o.max[i]!]) {
          const d = Math.abs(p.getComponent(i) - e);
          if (d < far) {
            far = d;
            axis = i;
            to = e;
          }
        }
      p.setComponent(axis, to);
      const out = -b.vel.getComponent(axis) * b.bounce;
      b.vel.multiplyScalar(0.65);
      b.vel.setComponent(axis, out);
      b.spin.multiplyScalar(0.5);
      if (axis === 1 && Math.abs(out) < 0.5) {
        b.vel.set(0, 0, 0);
        b.fall = 0;
        b.spin.set(0, 0, 0);
      }
      return true;
    }
    if (blocks.length)
      for (const o of around(blocks, b.pos.x, b.pos.z)) {
        if (b.pos.y <= o.low || b.pos.y >= o.high || !covers(o, b.pos.x, b.pos.z, 0)) continue;
        const e = exit(o, b.pos.x, b.pos.z, 0);
        if (!e) continue;
        b.pos.x += e.x * e.far;
        b.pos.z += e.z * e.far;
        const into = b.vel.x * e.x + b.vel.z * e.z;
        if (into < 0) {
          b.vel.x -= e.x * into * (1 + b.bounce);
          b.vel.z -= e.z * into * (1 + b.bounce);
        }
        return true;
      }
    return false;
  };
  const fly = (p: ReturnType<typeof pool>, dt: number, draw: (b: Bit, part: number) => void): void => {
    let live = false;
    p.bits.forEach((b, k) => {
      if (b.life <= 0) return;
      live = true;
      b.life -= dt;
      if (b.life <= 0) {
        p.mesh.setMatrixAt(k, none);
        return;
      }
      if (b.fall || b.vel.lengthSq()) {
        b.vel.y -= b.fall * dt;
        b.pos.addScaledVector(b.vel, dt);
        if (b.bounce && hit(b) && b.fell) {
          b.fell(b.pos.toArray());
          b.fell = null;
        }
      }
      if (b.spin.lengthSq()) {
        q.setFromEuler(new T.Euler(b.spin.x * dt, b.spin.y * dt, b.spin.z * dt));
        b.turn.premultiply(q);
      }
      draw(b, b.life / b.span);
      p.mesh.setMatrixAt(k, m);
      p.mesh.setColorAt(k, tint);
    });
    p.mesh.visible = live;
    if (live) {
      p.mesh.instanceMatrix.needsUpdate = true;
      p.mesh.instanceColor!.needsUpdate = true;
    }
  };
  const chip = (at: Vec, n: Vec, colour: number, size: [number, number, number], life: number, speed: number): void => {
    const b = solid.next(life * (0.7 + random() * 0.6));
    b.pos.set(at[0] + n[0] * 0.03, at[1] + n[1] * 0.03, at[2] + n[2] * 0.03);
    b.vel.set(n[0] * speed + any(speed * 0.6), n[1] * speed + any(speed * 0.6) + 1, n[2] * speed + any(speed * 0.6));
    b.size.set(...size).multiplyScalar(0.6 + random() * 0.8);
    b.turn.set(any(1), any(1), any(1), 1).normalize();
    b.spin.set(any(20), any(20), any(20));
    b.colour.set(colour).multiplyScalar(0.75 + random() * 0.5);
    b.bounce = 0.35;
    b.fall = 14;
  };

  return {
    muzzle(at, dir, mine) {
      light.position.copy(at).addScaledVector(dir, 0.3);
      light.intensity = 9;
      // El fogonazo propio lo dibujan los brazos, que van por delante.
      if (!mine) {
        const f = flashes.next(0.05);
        f.pos.copy(at);
        f.turn.setFromUnitVectors(FRONT, dir);
        q.setFromAxisAngle(FRONT, random() * 6);
        f.turn.multiply(q);
        f.size.setScalar(0.9 + random() * 0.5);
        f.colour.set(0xffffff);
      }
      for (let k = 0; k < 3; k++) {
        const s = 0.5 + k * 0.7 + random() * 0.4;
        cloud(
          at.x + dir.x * 0.06 * k,
          at.y + dir.y * 0.06 * k,
          at.z + dir.z * 0.06 * k,
          dir.x * s + any(0.15),
          dir.y * s + 0.35,
          dir.z * s + any(0.15),
          0.05,
          mine ? 0.3 : 0.5,
          mine ? 0.34 : 0.5,
          0xc4c1bb,
          0.4 + random() * 0.2,
        );
      }
    },
    trace(from, to) {
      const n = from.distanceTo(to);
      if (n < 1.5) return;
      const t = lines.next(0.07);
      t.pos.copy(from).lerp(to, 0.5);
      t.turn.setFromUnitVectors(FRONT, v.copy(to).sub(from).normalize());
      t.size.set(0.012, 0.012, n);
      t.colour.set(0xffd9a0);
    },
    impact(at, n, surface, quiet = false) {
      const metal = surface === 'metal',
        h = (metal ? dents : holes).next(25);
      h.pos.set(at[0] + n[0] * 0.004, at[1] + n[1] * 0.004, at[2] + n[2] * 0.004);
      h.turn.setFromUnitVectors(FRONT, v.set(...n));
      h.turn.multiply(q.setFromAxisAngle(FRONT, random() * 6));
      h.size.setScalar(metal ? 0.09 : surface === 'wood' ? 0.1 : 0.16);
      h.colour.set(surface === 'wood' ? 0xc9a878 : 0xffffff);
      if (quiet) return;
      if (metal) {
        for (let k = 0; k < 10; k++) {
          const s = sparks.next(0.18 + random() * 0.3),
            f = 3 + random() * 6;
          s.pos.set(at[0] + n[0] * 0.03, at[1] + n[1] * 0.03, at[2] + n[2] * 0.03);
          s.vel.set(n[0] * f + any(4), n[1] * f + any(4), n[2] * f + any(4));
          s.bounce = 0.5;
          s.fall = 14;
          s.colour.setRGB(1.6, 0.9 + random() * 0.3, 0.35);
        }
        cloud(at[0], at[1], at[2], n[0] * 0.5, n[1] * 0.5 + 0.2, n[2] * 0.5, 0.06, 0.3, 0.25, 0x9a9a9a, 0.4);
      } else if (surface === 'wood') {
        for (let k = 0; k < 7; k++) chip(at, n, 0xb08a58, [0.012, 0.07, 0.012], 0.6, 2.6);
        cloud(at[0], at[1], at[2], n[0] * 0.6, n[1] * 0.6 + 0.1, n[2] * 0.6, 0.08, 0.4, 0.35, 0x9c8468, 0.5);
      } else {
        for (let k = 0; k < 6; k++) chip(at, n, 0x9b978f, [0.05, 0.04, 0.045], 0.6, 3.2);
        for (let k = 0; k < 3; k++) {
          const f = 0.5 + k * 0.8;
          cloud(
            at[0] + n[0] * 0.05,
            at[1] + n[1] * 0.05,
            at[2] + n[2] * 0.05,
            n[0] * f + any(0.3),
            n[1] * f + any(0.3) + 0.15,
            n[2] * f + any(0.3),
            0.16,
            0.8 + k * 0.2,
            0.75,
            0xb4afa5,
            0.7,
          );
        }
      }
    },
    blood(at, dir) {
      for (let k = 0; k < 8; k++) {
        chip(at, [dir.x * 0.4, dir.y * 0.4 + 0.1, dir.z * 0.4], 0x4a0806, [0.03, 0.03, 0.045], 0.35, 3);
      }
      cloud(at[0], at[1], at[2], dir.x * 0.8, dir.y * 0.8, dir.z * 0.8, 0.14, 0.5, 0.8, 0x4d0b08, 0.35);
    },
    casing(at, vel, fell, shell) {
      const s = (shell ? hulls : shells).next(3);
      s.pos.copy(at);
      s.vel.copy(vel);
      s.size.setScalar(shell ? 1 : 0.8);
      s.colour.set(0xffffff);
      s.turn.set(any(1), any(1), any(1), 1).normalize();
      s.spin.set(any(28), any(28), any(28));
      s.bounce = 0.42;
      s.fall = 9.8;
      s.fell = fell;
    },
    dust(at, force) {
      const n = Math.round(4 + force * 6);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * PI * 2 + random() * 0.5,
          s = (0.7 + random()) * (0.6 + force);
        cloud(
          at[0] + Math.cos(a) * 0.2,
          at[1] + 0.06,
          at[2] + Math.sin(a) * 0.2,
          Math.cos(a) * s,
          0.2 + random() * 0.2,
          Math.sin(a) * s,
          0.14,
          0.55 + force * 0.3,
          0.16 + force * 0.2,
          0xa8a196,
          0.5 + random() * 0.3,
        );
      }
    },
    frame(dt) {
      light.intensity *= Math.exp(-dt * 38);
      if (light.intensity < 0.01) light.intensity = 0;
      const still = (b: Bit, scale = 1): void => {
        m.compose(b.pos, b.turn, w.copy(b.size).multiplyScalar(scale));
        tint.copy(b.colour);
      };
      fly(solid, dt, (b, k) => still(b, min(1, k * 4)));
      for (const [p, lift] of [
        [shells, 0.006],
        [hulls, 0.009],
      ] as const)
        fly(p, dt, (b, k) => {
          still(b, min(1, k * 12));
          m.elements[13]! += lift;
        });
      for (const p of [holes, dents]) fly(p, dt, (b, k) => still(b, min(1, k * 25)));
      fly(lines, dt, (b, k) => {
        still(b);
        tint.multiplyScalar(k * 0.8);
      });
      fly(flashes, dt, (b, k) => {
        still(b);
        tint.multiplyScalar(0.5 + k);
      });
      fly(sparks, dt, (b, k) => {
        const s = b.vel.length();
        q.setFromUnitVectors(FRONT, s > 0.1 ? v.copy(b.vel).divideScalar(s) : UP);
        m.compose(b.pos, q, w.set(0.009, 0.009, max(0.015, s * 0.022)));
        tint.copy(b.colour).multiplyScalar(min(1, k * 2));
      });
      let live = false;
      clouds.forEach((c, k) => {
        if (c.life <= 0) return;
        live = true;
        c.life -= dt;
        const t = 1 - max(0, c.life) / c.span;
        c.vel.multiplyScalar(Math.exp(-dt * 3.5));
        c.pos.addScaledVector(c.vel, dt);
        where.setXYZW(k, c.pos.x, c.pos.y, c.pos.z, c.from + (c.to - c.from) * Math.sqrt(t));
        look.setXYZW(k, c.colour.r, c.colour.g, c.colour.b, c.life > 0 ? c.alpha * (1 - t) * min(1, t * 12 + 0.3) : 0);
      });
      cloudMesh.visible = live;
      if (live) {
        where.needsUpdate = true;
        look.needsUpdate = true;
      }
    },
    reset() {
      for (const p of [solid, sparks, lines, flashes, shells, hulls, holes, dents])
        p.bits.forEach((b, k) => {
          b.life = 0;
          p.mesh.setMatrixAt(k, none);
          p.mesh.instanceMatrix.needsUpdate = true;
        });
      for (const c of clouds) c.life = 0;
    },
  };
};
