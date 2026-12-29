/** Muchas copias de un mismo modelo, cada una con el detalle que le toca según lo lejos que está. */
import * as T from 'three';

/** Dónde va una copia. `yaw` como en los datos del mapa; `size`, por eje. */
export interface Stand {
  at: readonly [number, number, number];
  yaw: number;
  size?: readonly [number, number, number];
}
export interface Level {
  shape: T.BufferGeometry;
  look: T.Material;
  /** Hasta qué distancia se usa. */ until: number;
}
/** Qué nivel toca: el primero que llega a esa distancia. Lo que queda a la espalda solo da sombra, y le basta el último. */
export const levelAt = (far: number, seen: boolean, until: number[]): number => {
  if (!seen) return until.length - 1;
  const k = until.findIndex(u => far < u);
  return k < 0 ? until.length - 1 : k;
};

/** Lo que se llama en cada imagen para cambiar el detalle. */
export type Step = (eye: T.Vector3, view: T.Frustum) => void;

const up = new T.Vector3(0, 1, 0);
export const matrixOf = ({ at, yaw, size = [1, 1, 1] }: Stand): T.Matrix4 =>
  new T.Matrix4().compose(new T.Vector3(...at), new T.Quaternion().setFromAxisAngle(up, -yaw), new T.Vector3(...size));

/** Pone las copias en la escena. Devuelve lo que hay que llamar en cada imagen, si el modelo tiene varios niveles. */
export const herd = (scene: T.Scene, name: string, levels: Level[], stands: Stand[], shadow = true): Step | null => {
  if (!stands.length) return null;
  const spots = stands.map(matrixOf),
    box = new T.Sphere(),
    balls = spots.map(m => {
      levels[0]!.shape.computeBoundingSphere();
      return box.copy(levels[0]!.shape.boundingSphere!).applyMatrix4(m).clone();
    });
  const all = new T.Sphere().copy(balls[0]!);
  for (const b of balls) all.union(b);
  const meshes = levels.map(({ shape, look }, k) => {
    const o = new T.InstancedMesh(shape, look, stands.length);
    o.name = `${name} ${k}`;
    o.castShadow = shadow;
    o.receiveShadow = true;
    o.boundingSphere = all.clone();
    o.count = k ? 0 : stands.length;
    spots.forEach((m, i) => o.setMatrixAt(i, m));
    scene.add(o);
    return o;
  });
  if (levels.length === 1) return null;
  const until = levels.map(l => l.until),
    had = new Int8Array(stands.length).fill(-1);
  return (eye, view) => {
    let changed = false;
    balls.forEach((b, i) => {
      const k = levelAt(eye.distanceTo(b.center) - b.radius, view.intersectsSphere(b), until);
      if (k !== had[i]) {
        had[i] = k;
        changed = true;
      }
    });
    if (!changed) return;
    meshes.forEach((o, k) => {
      let n = 0;
      for (let i = 0; i < spots.length; i++) if (had[i] === k) o.setMatrixAt(n++, spots[i]!);
      o.count = n;
      o.visible = n > 0;
      o.instanceMatrix.needsUpdate = true;
    });
  };
};
