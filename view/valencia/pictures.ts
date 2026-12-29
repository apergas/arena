/** Dibujos hechos con código al cargar: puertas, ventanas, hojas y el tinte del suelo. No pesan nada en el fichero. */
import * as T from 'three';
import type { Place } from '../../sim/place.ts';
import { WORDS } from './front.ts';
import { CARVED } from './relief.ts';

const canvas = (w: number, h: number): CanvasRenderingContext2D => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d')!;
};
const texture = (g: CanvasRenderingContext2D, colour: boolean): T.CanvasTexture => {
  const t = new T.CanvasTexture(g.canvas);
  if (colour) t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
/** Azar propio, para que los dibujos salgan siempre iguales. */
const dicer = (seed: number) => (): number => {
  seed = (Math.imul(seed ^ (seed >>> 15), 0x2c1b3c6d) + 0x6d2b79f5) | 0;
  return ((seed ^ (seed >>> 14)) >>> 0) / 4294967296;
};

/** El relieve que sugiere un dibujo: lo claro sobresale y lo oscuro se hunde. */
const bumps = (g: CanvasRenderingContext2D, strength: number): T.CanvasTexture => {
  const { width: W, height: H } = g.canvas,
    a = g.getImageData(0, 0, W, H).data,
    out = canvas(W, H),
    to = out.createImageData(W, H),
    b = to.data,
    lum = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) lum[i] = (a[i * 4]! * 0.3 + a[i * 4 + 1]! * 0.6 + a[i * 4 + 2]! * 0.1) / 255;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x,
        dx = (lum[x ? i - 1 : i]! - lum[x < W - 1 ? i + 1 : i]!) * strength,
        dy = (lum[y < H - 1 ? i + W : i]! - lum[y ? i - W : i]!) * strength,
        k = 127 / Math.sqrt(dx * dx + dy * dy + 1);
      b[i * 4] = 128 + dx * k;
      b[i * 4 + 1] = 128 - dy * k;
      b[i * 4 + 2] = 128 + k;
      b[i * 4 + 3] = 255;
    }
  out.putImageData(to, 0, 0);
  return texture(out, false);
};
/** Puertas, ventanas y escaparates en una sola imagen: el color y, aparte, el brillo, para que el cristal refleje el cielo. */
export const makeLeaves = (): { map: T.Texture; rough: T.Texture; bump: T.Texture } => {
  const S = 256,
    H = 512,
    g = canvas(S * 8, H * 4),
    r = canvas(S * 8, H * 4),
    dice = dicer(7);
  r.fillStyle = 'rgb(0,200,0)';
  r.fillRect(0, 0, S * 8, H * 4);
  const box = (x: number, y: number, w: number, h: number, c: string): void => {
    g.fillStyle = c;
    g.fillRect(x, y, w, h);
  };
  /** Un listón con su canto claro y su sombra. */
  const slat = (x: number, y: number, w: number, h: number, c: string): void => {
    box(x, y, w, h, c);
    g.fillStyle = 'rgba(255,255,255,.18)';
    g.fillRect(x, y, w, Math.max(1, h * 0.2));
    g.fillStyle = 'rgba(0,0,0,.38)';
    g.fillRect(x, y + h * 0.75, w, h * 0.25);
  };
  const glass = (x: number, y: number, w: number, h: number, drape = 0): void => {
    const s = g.createLinearGradient(x, y, x, y + h);
    s.addColorStop(0, '#2c363d');
    s.addColorStop(1, '#14191d');
    g.fillStyle = s;
    g.fillRect(x, y, w, h);
    if (drape) {
      g.fillStyle = `rgba(225,218,203,${drape})`;
      g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(60,50,40,.16)';
      for (let k = x; k < x + w; k += 11) g.fillRect(k, y, 4, h);
    }
    r.fillStyle = 'rgb(0,22,0)';
    r.fillRect(x, y, w, h);
  };
  /** La sombra del hueco: lo de arriba y los lados quedan más oscuros, como si estuviera metido en la pared. */
  const sunk = (x: number, y: number, w: number, h: number): void => {
    for (const [a, b, c, d, n] of [
      [0, 0, 0, 1, 46],
      [0, 0, 1, 0, 20],
      [w, 0, -1, 0, 20],
    ] as const) {
      const s = g.createLinearGradient(x + a, y + b, x + a + c * n, y + b + d * n);
      s.addColorStop(0, 'rgba(0,0,0,.62)');
      s.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = s;
      g.fillRect(x, y, w, h);
    }
  };
  const sash = (x: number, y: number, frame: string, rows: number, drape: number): void => {
    box(x, y, S, H, frame);
    for (const k of [0, 1])
      for (let j = 0; j < rows; j++) {
        const h = (H - 32) / rows;
        glass(x + 18 + k * (S / 2 - 6), y + 16 + j * h + 5, S / 2 - 30, h - 10, drape);
      }
    box(x + S / 2 - 2, y + 10, 4, H - 20, 'rgba(0,0,0,.45)');
    sunk(x, y, S, H);
  };
  const shutters = (x: number, y: number, c: string): void => {
    box(x, y, S, H, c);
    for (const k of [0, 1])
      for (const [a, b] of [
        [22, 232],
        [262, 490],
      ] as const)
        for (let j = a; j < b; j += 12) slat(x + 18 + k * (S / 2 - 4), y + j, S / 2 - 32, 10, c);
    box(x + S / 2 - 2, y, 4, H, 'rgba(0,0,0,.5)');
    sunk(x, y, S, H);
  };
  const blind = (x: number, y: number, c: string, to: number, frame: string): void => {
    sash(x, y, frame, 2, 0.35);
    for (let j = 0; j < H * to; j += 13) slat(x + 8, y + j, S - 16, 12, c);
    sunk(x, y, S, H);
  };
  sash(0, 0, '#e2ddd0', 3, 0.55);
  sash(S, 0, '#5c3d27', 3, 0);
  shutters(S * 2, 0, '#2f4a38');
  shutters(S * 3, 0, '#6a4a30');
  blind(S * 4, 0, '#c9c2b0', 0.62, '#e2ddd0');
  sash(S * 5, 0, '#e9e4d8', 4, 0.3);
  blind(S * 6, 0, '#41604a', 0.8, '#5c3d27');
  const door = (x: number, y: number, c: string, dark: string): void => {
    box(x, y, S, H, c);
    for (let k = 0; k < 90; k++) {
      g.fillStyle = `rgba(0,0,0,${dice() * 0.09})`;
      g.fillRect(x + dice() * S, y, 1 + dice() * 3, H);
    }
    for (const k of [0, 1])
      for (const [a, h] of [
        [26, 110],
        [156, 150],
        [326, 160],
      ] as const) {
        box(x + 18 + k * (S / 2 - 8), y + a, S / 2 - 28, h, dark);
        box(x + 25 + k * (S / 2 - 8), y + a + 8, S / 2 - 42, h - 14, c);
        g.fillStyle = 'rgba(255,255,255,.12)';
        g.fillRect(x + 25 + k * (S / 2 - 8), y + a + 8, S / 2 - 42, 3);
      }
    box(x + S / 2 - 2, y, 4, H, 'rgba(0,0,0,.6)');
    g.fillStyle = '#b08d4a';
    for (const k of [-1, 1]) {
      g.beginPath();
      g.arc(x + S / 2 + k * 16, y + 262, 7, 0, 7);
      g.fill();
    }
    sunk(x, y, S, H);
  };
  door(S * 7, 0, '#5a3a22', '#3a2413');
  door(S * 6, H, '#34483a', '#1f2d24');
  const shop = (x: number, sign: string, frame: string): void => {
    box(x, H, S * 2, H, frame);
    box(x + 10, H + 10, S * 2 - 20, 82, sign);
    g.fillStyle = 'rgba(255,255,255,.75)';
    for (let k = 0, at = x + 90; k < 9; k++) {
      const w = 14 + dice() * 26;
      g.fillRect(at, H + 38, w, 24);
      at += w + 7;
    }
    glass(x + 14, H + 106, 316, H - 160);
    glass(x + 350, H + 106, 146, H - 124);
    const warm = g.createRadialGradient(x + 170, H + 250, 10, x + 170, H + 250, 210);
    warm.addColorStop(0, 'rgba(255,205,130,.5)');
    warm.addColorStop(1, 'rgba(255,205,130,0)');
    g.fillStyle = warm;
    g.fillRect(x + 14, H + 106, 316, H - 160);
    for (let k = 0; k < 11; k++)
      box(x + 26 + k * 27, H + 400 - dice() * 90, 19, 100, `hsla(${dice() * 360},35%,${30 + dice() * 30}%,.65)`);
    box(x + 14, H + H - 54, 316, 54, frame);
    sunk(x, H, S * 2, H);
  };
  shop(0, '#5b2323', '#2b2725');
  shop(S * 2, '#1f3d4a', '#d8d2c4');
  box(S * 4, H, S * 2, H, '#8b8f90');
  for (let j = 0; j < H; j += 15) slat(S * 4, H + j, S * 2, 14, j % 60 ? '#8f9394' : '#878b8c');
  g.fillStyle = 'rgba(90,60,30,.12)';
  for (let k = 0; k < 30; k++) g.fillRect(S * 4 + dice() * S * 2, H + dice() * H, 3 + dice() * 30, 40 + dice() * 120);
  sunk(S * 4, H, S * 2, H);
  sash(S * 7, H, '#4a382a', 2, 0.25);
  for (let k = 0; k < 8; k++) box(S * 7 + 12 + k * 33, H, 8, H, '#17191a');
  for (const y of [90, 250, 410]) box(S * 7, H + y, S, 9, '#17191a');
  // Lo que se ve detrás de los cristales: visillos, un cuarto a oscuras y el fondo de una tienda.
  const V = H * 2;
  box(0, V, S, H, '#6f6a62');
  for (let k = 0; k < S; k += 2) {
    const t = Math.sin(k * 0.19) * 0.5 + Math.sin(k * 0.43 + 1) * 0.3;
    g.fillStyle = `rgba(${t > 0 ? '250,244,230' : '40,36,30'},${Math.abs(t) * 0.55})`;
    g.fillRect(k, V, 2, H);
  }
  const veil = g.createLinearGradient(0, V, 0, V + H);
  veil.addColorStop(0, 'rgba(0,0,0,.55)');
  veil.addColorStop(0.35, 'rgba(0,0,0,.1)');
  veil.addColorStop(1, 'rgba(0,0,0,.35)');
  g.fillStyle = veil;
  g.fillRect(0, V, S, H);
  const gap = g.createLinearGradient(S * 0.3, 0, S * 0.7, 0);
  gap.addColorStop(0, 'rgba(12,12,14,0)');
  gap.addColorStop(0.35, 'rgba(12,12,14,.95)');
  gap.addColorStop(0.65, 'rgba(12,12,14,.95)');
  gap.addColorStop(1, 'rgba(12,12,14,0)');
  g.fillStyle = gap;
  g.fillRect(S * 0.3, V, S * 0.4, H);
  const room = g.createLinearGradient(S, V, S, V + H);
  room.addColorStop(0, '#0d0e10');
  room.addColorStop(1, '#2a2622');
  g.fillStyle = room;
  g.fillRect(S, V, S, H);
  box(S + 40, V + 300, 90, 130, '#1a1714');
  box(S + 150, V + 90, 60, 80, '#3a332a');
  box(S + 156, V + 96, 48, 68, '#4b4a44');
  const back = g.createLinearGradient(0, V, 0, V + H);
  back.addColorStop(0, '#d8b98a');
  back.addColorStop(0.6, '#9c7c55');
  back.addColorStop(1, '#4e3b28');
  g.fillStyle = back;
  g.fillRect(S * 2, V, S * 2, H);
  for (let j = 0; j < 4; j++) {
    const y = V + 120 + j * 98;
    for (let x = S * 2 + 14; x < S * 4 - 34;) {
      const w = 14 + dice() * 26,
        h = 26 + dice() * 46;
      box(x, y - h, w, h, `hsl(${dice() * 360},${18 + dice() * 30}%,${32 + dice() * 34}%)`);
      g.fillStyle = 'rgba(0,0,0,.25)';
      g.fillRect(x + w - 4, y - h, 4, h);
      x += w + 3 + dice() * 9;
    }
    box(S * 2, y, S * 2, 9, '#5d4329');
    g.fillStyle = 'rgba(0,0,0,.35)';
    g.fillRect(S * 2, y + 9, S * 2, 12);
  }
  for (const x of [0.25, 0.75]) {
    const l = g.createRadialGradient(S * (2 + x * 2), V + 6, 4, S * (2 + x * 2), V + 6, 190);
    l.addColorStop(0, 'rgba(255,236,190,.85)');
    l.addColorStop(1, 'rgba(255,236,190,0)');
    g.fillStyle = l;
    g.fillRect(S * 2, V, S * 2, H);
  }
  // Los rótulos: comercios corrientes, sin nombre propio.
  WORDS.forEach((word, k) => {
    const [x, y] =
        k < 8 ? [S * (4 + (k % 2) * 2), V + ((k >> 1) * H) / 4] : [S * 2 * (k % 4), H * 3 + (((k - 8) >> 2) * H) / 4],
      [c, ink] = [
        ['#5b2323', '#e9d9a8'],
        ['#1f3d4a', '#f0ece0'],
        ['#e6dcc6', '#4a2f1c'],
        ['#26382c', '#d9c48a'],
        ['#2b2725', '#e6ddc8'],
      ][k % 5]!;
    box(x, y, S * 2, H / 4, c!);
    g.strokeStyle = ink!;
    g.lineWidth = 3;
    g.strokeRect(x + 9, y + 9, S * 2 - 18, H / 4 - 18);
    g.fillStyle = ink!;
    g.font = `${k % 3 ? 'italic ' : ''}600 70px Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(word, x + S, y + H / 8 + 3, S * 2 - 60);
  });
  return { map: texture(g, true), rough: texture(r, false), bump: bumps(g, 2.2) };
};

/** El suelo visto desde arriba: `tint` lo tiñe, con las franjas de la plaza y la sombra al pie de las paredes; `mask` dice qué hay en cada sitio, mármol en rojo y tierra en verde. */
export const makeGround = (d: Place, half: number): { tint: T.Texture; mask: T.Texture } => {
  const N = Math.min(4096, Math.round(half * 21.8)),
    k = N / (half * 2),
    dice = dicer(3),
    at = (v: number): number => (v + half) * k;
  const path = (g: CanvasRenderingContext2D, rings: [number, number][][]): void => {
    g.beginPath();
    for (const r of rings) {
      r.forEach(([x, z], i) => {
        if (i) g.lineTo(at(x), at(z));
        else g.moveTo(at(x), at(z));
      });
      g.closePath();
    }
  };
  const t = canvas(N, N),
    m = canvas(N, N);
  t.fillStyle = 'rgb(128,127,125)';
  t.fillRect(0, 0, N, N);
  m.fillStyle = '#000';
  m.fillRect(0, 0, N, N);
  for (const a of d.areas)
    if (a.kind === 'square') {
      path(m, a.rings);
      m.fillStyle = '#f00';
      m.fill('evenodd');
      path(t, a.rings);
      t.fillStyle = 'rgb(136,121,113)';
      t.fill('evenodd');
    }
  // Con la plaza del modelo, todo lo que se pisa alrededor es de losa clara; el mármol de colores va en el hueco del centro.
  if (d.pit) {
    m.fillStyle = '#f00';
    m.fillRect(0, 0, N, N);
    t.fillStyle = 'rgb(137,134,128)';
    t.fillRect(0, 0, N, N);
  }
  for (const a of d.areas)
    if (a.kind === 'garden') {
      path(m, a.rings);
      m.fillStyle = '#0f0';
      m.fill('evenodd');
      path(t, a.rings);
      t.fillStyle = 'rgb(150,126,92)';
      t.fill('evenodd');
    }
  // Manchas y desgaste, para que no se note que la piedra se repite.
  for (let i = 0; i < 700; i++) {
    const x = dice() * N,
      y = dice() * N,
      r = (0.4 + dice() ** 3 * 9) * k,
      s = t.createRadialGradient(x, y, 0, x, y, r),
      v = dice() < 0.6 ? '20,16,12' : '255,250,240';
    s.addColorStop(0, `rgba(${v},${0.03 + dice() * 0.07})`);
    s.addColorStop(1, `rgba(${v},0)`);
    t.fillStyle = s;
    t.fillRect(x - r, y - r, r * 2, r * 2);
  }
  t.lineJoin = 'round';
  for (const s of [...d.solids, ...(d.shells ?? [])])
    if (s.low < 0.1) {
      path(t, s.rings);
      for (const [w, a] of [
        [3.2, 0.07],
        [2, 0.09],
        [1.1, 0.12],
        [0.5, 0.16],
      ] as const) {
        t.lineWidth = w * k;
        t.strokeStyle = `rgba(14,12,12,${a})`;
        t.stroke();
      }
    }
  return { tint: texture(t, false), mask: texture(m, false) };
};

/** Puertas y ventanas de los monumentos, cada uno en su casilla de `CARVED`. */
export const makeCarved = (): { map: T.Texture; rough: T.Texture; bump: T.Texture } => {
  const [W, H] = CARVED.size,
    g = canvas(W, H),
    r = canvas(W, H),
    dice = dicer(17),
    STONE = '#d9ccb2',
    DARK = '#1a1d20';
  r.fillStyle = 'rgb(0,210,0)';
  r.fillRect(0, 0, W, H);
  type Name = Exclude<keyof typeof CARVED, 'size'>;
  /** Trabaja en una casilla, con el origen en su esquina y sin salirse. */
  const inside = (name: Name, work: (w: number, h: number) => void): void => {
    const [x, y, w, h] = CARVED[name];
    g.save();
    g.beginPath();
    g.rect(x * W, y * H, w * W, h * H);
    g.clip();
    g.translate(x * W, y * H);
    work(w * W, h * H);
    g.restore();
  };
  const shine = (name: Name): void => {
    const [x, y, w, h] = CARVED[name];
    r.fillStyle = 'rgb(0,120,0)';
    r.fillRect(x * W, y * H, w * W, h * H);
  };
  /** Un trazo de piedra: sombra, cuerpo y canto claro. */
  const carve = (wide: number, path: () => void): void => {
    for (const [o, c, k] of [
      [3, 'rgba(0,0,0,.5)', 1.15],
      [0, STONE, 1],
      [-1.5, 'rgba(255,250,238,.55)', 0.3],
    ] as const) {
      g.save();
      g.translate(o, o);
      g.strokeStyle = c;
      g.lineWidth = wide * k;
      g.beginPath();
      path();
      g.stroke();
      g.restore();
    }
  };

  inside('door', (w, h) => {
    g.fillStyle = '#4a2f1c';
    g.fillRect(0, 0, w, h);
    for (let k = 0; k < 130; k++) {
      g.fillStyle = `rgba(0,0,0,${dice() * 0.13})`;
      g.fillRect(dice() * w, 0, 1 + dice() * 4, h);
    }
    for (let j = 0; j < 9; j++)
      for (let i = 0; i < 8; i++) {
        const x = ((i + 0.5) * w) / 8,
          y = ((j + 0.5) * h) / 9;
        g.strokeStyle = 'rgba(0,0,0,.45)';
        g.lineWidth = 3;
        g.strokeRect(x - w / 16 + 4, y - h / 18 + 4, w / 8 - 8, h / 9 - 8);
        g.fillStyle = '#8b7443';
        g.beginPath();
        g.arc(x, y, 4.5, 0, 7);
        g.fill();
        g.fillStyle = 'rgba(0,0,0,.5)';
        g.beginPath();
        g.arc(x + 2, y + 3, 4.5, 0, 7);
        g.globalCompositeOperation = 'destination-over';
        g.fill();
        g.globalCompositeOperation = 'source-over';
      }
    g.fillStyle = 'rgba(0,0,0,.75)';
    g.fillRect(w / 2 - 3, 0, 6, h);
    const s = g.createLinearGradient(0, 0, 0, h * 0.4);
    s.addColorStop(0, 'rgba(0,0,0,.6)');
    s.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = s;
    g.fillRect(0, 0, w, h * 0.4);
  });
  inside('casement', (w, h) => {
    g.fillStyle = '#6b5238';
    g.fillRect(0, 0, w, h);
    for (const x of [0, 1])
      for (let j = 0; j < 4; j++) {
        const a = 16 + x * (w / 2 - 4),
          b = 14 + (j * (h - 24)) / 4,
          s = g.createLinearGradient(0, b, 0, b + h / 4);
        s.addColorStop(0, '#33404a');
        s.addColorStop(1, '#171b1f');
        g.fillStyle = s;
        g.fillRect(a, b, w / 2 - 28, (h - 24) / 4 - 9);
      }
    const s = g.createLinearGradient(0, 0, 0, 60);
    s.addColorStop(0, 'rgba(0,0,0,.6)');
    s.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = s;
    g.fillRect(0, 0, w, 60);
  });
  shine('casement');
  inside('ogee', (w, h) => {
    g.fillStyle = '#cbbd9f';
    g.fillRect(0, 0, w, h);
    for (const x of [1 / 6, 0.5, 5 / 6]) {
      g.fillStyle = DARK;
      g.beginPath();
      const c = w * x,
        a = w * 0.13;
      g.moveTo(c - a, h);
      g.lineTo(c - a, h * 0.3);
      g.arc(c - a * 0.45, h * 0.27, a * 0.55, Math.PI, Math.PI * 1.7);
      g.arc(c, h * 0.2, a * 0.5, Math.PI * 0.9, Math.PI * 0.1);
      g.arc(c + a * 0.45, h * 0.27, a * 0.55, Math.PI * 1.3, 0);
      g.lineTo(c + a, h);
      g.fill();
    }
    for (const x of [1 / 3, 2 / 3]) {
      carve(9, () => {
        g.moveTo(w * x, h);
        g.lineTo(w * x, h * 0.32);
      });
      g.fillStyle = '#ded2b8';
      g.fillRect(w * x - 13, h * 0.29, 26, 16);
      g.fillRect(w * x - 11, h - 18, 22, 18);
    }
    carve(8, () => {
      g.moveTo(8, h * 0.06);
      g.lineTo(w - 8, h * 0.06);
    });
  });
  // Suciedad en la piedra, para que no parezca recién tallada.
  for (let k = 0; k < 900; k++) {
    g.fillStyle = `rgba(40,30,18,${dice() * 0.05})`;
    g.fillRect(dice() * W, dice() * H, 4 + dice() * 40, 10 + dice() * 90);
  }
  return { map: texture(g, true), rough: texture(r, false), bump: bumps(g, 1.6) };
};
