/** Dibuja el mapa. En este paso son cajas grises con cuadrícula de un metro, para notar la velocidad y las distancias. */
import * as T from 'three';
import type { Arena, Kind, Vec } from '../sim/map.ts';

const TINT: Record<Kind, number> = { floor: 0x8d949c, wall: 0xa9b0b8, low: 0xb9c4d1, high: 0xd6cdbf, step: 0xc3c7cc, crate: 0x7b8794 };

const grid = (): T.Texture => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!;
  // Dos metros por lado, con la línea par más marcada.
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#ececec'; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128);
  g.fillStyle = '#c4c4c4'; g.fillRect(127, 0, 2, 256); g.fillRect(0, 127, 256, 2); g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, 3, 256); g.fillRect(0, 0, 256, 3);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
};

export const makeScene = (arena: Arena): { scene: T.Scene; frame: (time: number) => void; sunAt: (p: Vec) => number } => {
  const scene = new T.Scene(); scene.background = new T.Color(0xaebccb); scene.fog = new T.Fog(0xaebccb, 45, 120);
  const map = grid(), skins = new Map<Kind, T.MeshLambertMaterial>();
  for (const b of arena.boxes) {
    const size = b.max.map((v, i) => v - b.min[i]!) as [number, number, number], shape = new T.BoxGeometry(...size), uv = shape.attributes.uv!, at = shape.attributes.position!, up = shape.attributes.normal!;
    // La cuadrícula sigue al mundo, no a la caja: así casa entre piezas.
    for (let k = 0; k < uv.count; k++) {
      const x = at.getX(k) + (b.min[0] + b.max[0]) / 2, y = at.getY(k) + (b.min[1] + b.max[1]) / 2, z = at.getZ(k) + (b.min[2] + b.max[2]) / 2;
      if (Math.abs(up.getY(k)) > .5) uv.setXY(k, x / 2, z / 2); else uv.setXY(k, (Math.abs(up.getX(k)) > .5 ? z : x) / 2, y / 2);
    }
    let skin = skins.get(b.kind); if (!skin) skins.set(b.kind, skin = new T.MeshLambertMaterial({ map, color: TINT[b.kind] }));
    const mesh = new T.Mesh(shape, skin); mesh.position.set((b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2);
    mesh.castShadow = b.kind !== 'floor' && size[1] < arena.top; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.updateMatrix(); scene.add(mesh);
  }
  const rings: T.Mesh[] = [];
  for (const p of arena.pads) {
    const base = new T.Mesh(new T.CylinderGeometry(p.half, p.half * 1.1, .08, 32), new T.MeshLambertMaterial({ color: 0x1d5f73, emissive: 0x0e3f50 })); base.position.set(p.at[0], p.at[1] + .04, p.at[2]); base.receiveShadow = true; scene.add(base);
    for (let k = 0; k < 3; k++) { const ring = new T.Mesh(new T.TorusGeometry(p.half * .8, .045, 8, 40), new T.MeshBasicMaterial({ color: 0x3fe0ff, transparent: true, depthWrite: false })); ring.rotation.x = Math.PI / 2; ring.position.set(p.at[0], p.at[1], p.at[2]); ring.userData = { y: p.at[1], phase: k / 3 }; rings.push(ring); scene.add(ring); }
  }
  scene.add(new T.HemisphereLight(0xe4efff, 0x8b8478, 2.1));
  const sun = new T.DirectionalLight(0xfff1d8, 2.3); sun.position.set(18, 40, 12); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 90 }); scene.add(sun);
  /** Si entre el punto y el sol hay algo del mapa, está a la sombra. */
  const to = sun.position.clone().normalize().toArray(), sunAt = (p: Vec): number => arena.boxes.some(b => { let near = 0, far = 99; for (let i = 0; i < 3; i++) { const x = (b.min[i]! - p[i]!) / to[i]!, y = (b.max[i]! - p[i]!) / to[i]!; near = Math.max(near, Math.min(x, y)); far = Math.min(far, Math.max(x, y)); } return near < far; }) ? 0 : 1;
  return { scene, sunAt, frame: time => { for (const r of rings) { const f = (time * .7 + r.userData.phase) % 1; r.position.y = r.userData.y + .1 + f * 1.3; r.scale.setScalar(1 - f * .35); (r.material as T.MeshBasicMaterial).opacity = (1 - f) * .85; } } };
};
