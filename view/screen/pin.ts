/** Dónde va en la pantalla la marca de destino. `x` e `y`, de -1 a 1 como las da la cámara, con y hacia arriba. Fuera de la vista o detrás se pega al borde, a `margin` píxeles. */
export const pin = (
  x: number,
  y: number,
  behind: boolean,
  width: number,
  height: number,
  margin: number,
): { x: number; y: number; off: boolean } => {
  const wide = 1 - (2 * margin) / width,
    tall = 1 - (2 * margin) / height,
    off = behind || Math.abs(x) > wide || Math.abs(y) > tall;
  if (behind) [x, y] = [-x, -y];
  // Justo detrás no hay lado: abajo.
  if (behind && Math.hypot(x, y) < 1e-6) y = -1;
  if (off) {
    const k = Math.min(wide / Math.max(Math.abs(x), 1e-9), tall / Math.max(Math.abs(y), 1e-9));
    x *= k;
    y *= k;
  }
  return { x: ((x + 1) / 2) * width, y: ((1 - y) / 2) * height, off };
};
