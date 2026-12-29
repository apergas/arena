/** Una diana pintada en la pared del fondo, a la altura de los ojos desde el puente. Solo se ve: para los tiros sigue siendo pared. */
import * as T from 'three';

/** Centro y radio, en metros. */
export const TARGET = { x: 0, y: 4.7, radius: 1 };
/** De fuera adentro; cada color son dos anillos de 10 cm. */
const COLOURS = ['#e9e8e2', '#1b1d1f', '#2d6fb5', '#c4241c', '#f0c22e'];

const paint = (): T.Texture => {
  const n = 1024,
    c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!,
    disc = (r: number): void => {
      g.beginPath();
      g.arc(n / 2, n / 2, (r * n) / 2, 0, Math.PI * 2);
    };
  for (let k = 0; k < 10; k++) {
    const colour = COLOURS[k >> 1]!;
    disc(1 - k / 10);
    g.fillStyle = colour;
    g.fill();
    g.strokeStyle = k >> 1 === 1 ? '#8d9296' : '#1b1d1f';
    g.lineWidth = 2;
    g.stroke();
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `bold ${n * 0.03}px sans-serif`;
  for (let k = 0; k < 9; k++) {
    g.fillStyle = k >> 1 === 1 ? '#e9e8e2' : '#1b1d1f';
    const r = ((0.95 - k / 10) * n) / 2;
    for (const [x, y] of [
      [r, 0],
      [-r, 0],
      [0, r],
      [0, -r],
    ] as const)
      g.fillText(String(k + 1), n / 2 + x, n / 2 + y);
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};

/** `half` es la distancia del centro a la pared. Va por debajo de las marcas de bala, que se separan 4 mm. */
export const makeTarget = (half: number): T.Mesh => {
  const map = paint(),
    m = new T.Mesh(
      new T.CircleGeometry(TARGET.radius, 64),
      new T.MeshStandardMaterial({
        map,
        roughness: 0.9,
        emissive: 0xffffff,
        emissiveMap: map,
        emissiveIntensity: 0.25,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
  m.position.set(TARGET.x, TARGET.y, -half + 0.002);
  m.receiveShadow = true;
  return m;
};
