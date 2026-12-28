/** Dibujos hechos con código al cargar: puertas, ventanas, hojas y el tinte del suelo. No pesan nada en el fichero. */
import * as T from 'three';
import type { Place } from '../sim/place.ts';
import { CARVED } from './relief.ts';

const canvas = (w: number, h: number): CanvasRenderingContext2D => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d')!; };
const texture = (g: CanvasRenderingContext2D, colour: boolean): T.CanvasTexture => { const t = new T.CanvasTexture(g.canvas); if (colour) t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
/** Azar propio, para que los dibujos salgan siempre iguales. */
const dicer = (seed: number) => (): number => { seed = Math.imul(seed ^ seed >>> 15, 0x2c1b3c6d) + 0x6d2b79f5 | 0; return ((seed ^ seed >>> 14) >>> 0) / 4294967296; };

/** Cada casilla del dibujo de puertas y ventanas: x, y, ancho y alto, de 0 a 1. */
const cell = (x: number, y: number, w = 1): [number, number, number, number] => [x / 8, y / 2, w / 8, 1 / 2];
export const LEAF = {
  window: [cell(0, 0), cell(1, 0), cell(2, 0), cell(3, 0), cell(4, 0)], balcony: [cell(5, 0), cell(2, 0), cell(3, 0), cell(4, 0), cell(6, 0)],
  door: [cell(7, 0), cell(6, 1)], shop: [cell(0, 1, 2), cell(2, 1, 2), cell(4, 1, 2)], grille: [cell(7, 1)],
};
/** Puertas, ventanas y escaparates en una sola imagen: el color y, aparte, el brillo, para que el cristal refleje el cielo. */
export const makeLeaves = (): { map: T.Texture; rough: T.Texture } => {
  const S = 256, H = 512, g = canvas(S * 8, H * 2), r = canvas(S * 8, H * 2), dice = dicer(7);
  r.fillStyle = 'rgb(0,200,0)'; r.fillRect(0, 0, S * 8, H * 2);
  const box = (x: number, y: number, w: number, h: number, c: string): void => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  /** Un listón con su canto claro y su sombra. */
  const slat = (x: number, y: number, w: number, h: number, c: string): void => { box(x, y, w, h, c); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x, y, w, Math.max(1, h * .2)); g.fillStyle = 'rgba(0,0,0,.38)'; g.fillRect(x, y + h * .75, w, h * .25); };
  const glass = (x: number, y: number, w: number, h: number, drape = 0): void => {
    const s = g.createLinearGradient(x, y, x, y + h); s.addColorStop(0, '#2c363d'); s.addColorStop(1, '#14191d'); g.fillStyle = s; g.fillRect(x, y, w, h);
    if (drape) { g.fillStyle = `rgba(225,218,203,${drape})`; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(60,50,40,.16)'; for (let k = x; k < x + w; k += 11) g.fillRect(k, y, 4, h); }
    r.fillStyle = 'rgb(0,22,0)'; r.fillRect(x, y, w, h);
  };
  /** La sombra del hueco: lo de arriba y los lados quedan más oscuros, como si estuviera metido en la pared. */
  const sunk = (x: number, y: number, w: number, h: number): void => { for (const [a, b, c, d, n] of [[0, 0, 0, 1, 46], [0, 0, 1, 0, 20], [w, 0, -1, 0, 20]] as const) { const s = g.createLinearGradient(x + a, y + b, x + a + c * n, y + b + d * n); s.addColorStop(0, 'rgba(0,0,0,.62)'); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(x, y, w, h); } };
  const sash = (x: number, y: number, frame: string, rows: number, drape: number): void => { box(x, y, S, H, frame); for (const k of [0, 1]) for (let j = 0; j < rows; j++) { const h = (H - 32) / rows; glass(x + 18 + k * (S / 2 - 6), y + 16 + j * h + 5, S / 2 - 30, h - 10, drape); } box(x + S / 2 - 2, y + 10, 4, H - 20, 'rgba(0,0,0,.45)'); sunk(x, y, S, H); };
  const shutters = (x: number, y: number, c: string): void => { box(x, y, S, H, c); for (const k of [0, 1]) for (const [a, b] of [[22, 232], [262, 490]] as const) for (let j = a; j < b; j += 12) slat(x + 18 + k * (S / 2 - 4), y + j, S / 2 - 32, 10, c); box(x + S / 2 - 2, y, 4, H, 'rgba(0,0,0,.5)'); sunk(x, y, S, H); };
  const blind = (x: number, y: number, c: string, to: number, frame: string): void => { sash(x, y, frame, 2, .35); for (let j = 0; j < H * to; j += 13) slat(x + 8, y + j, S - 16, 12, c); sunk(x, y, S, H); };
  sash(0, 0, '#e2ddd0', 3, .55); sash(S, 0, '#5c3d27', 3, 0); shutters(S * 2, 0, '#2f4a38'); shutters(S * 3, 0, '#6a4a30'); blind(S * 4, 0, '#c9c2b0', .62, '#e2ddd0'); sash(S * 5, 0, '#e9e4d8', 4, .3); blind(S * 6, 0, '#41604a', .8, '#5c3d27');
  const door = (x: number, y: number, c: string, dark: string): void => {
    box(x, y, S, H, c); for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(0,0,0,${dice() * .09})`; g.fillRect(x + dice() * S, y, 1 + dice() * 3, H); }
    for (const k of [0, 1]) for (const [a, h] of [[26, 110], [156, 150], [326, 160]] as const) { box(x + 18 + k * (S / 2 - 8), y + a, S / 2 - 28, h, dark); box(x + 25 + k * (S / 2 - 8), y + a + 8, S / 2 - 42, h - 14, c); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + 25 + k * (S / 2 - 8), y + a + 8, S / 2 - 42, 3); }
    box(x + S / 2 - 2, y, 4, H, 'rgba(0,0,0,.6)'); g.fillStyle = '#b08d4a'; for (const k of [-1, 1]) { g.beginPath(); g.arc(x + S / 2 + k * 16, y + 262, 7, 0, 7); g.fill(); } sunk(x, y, S, H);
  }; door(S * 7, 0, '#5a3a22', '#3a2413'); door(S * 6, H, '#34483a', '#1f2d24');
  const shop = (x: number, sign: string, frame: string): void => { box(x, H, S * 2, H, frame); box(x + 10, H + 10, S * 2 - 20, 82, sign); g.fillStyle = 'rgba(255,255,255,.75)'; for (let k = 0, at = x + 90; k < 9; k++) { const w = 14 + dice() * 26; g.fillRect(at, H + 38, w, 24); at += w + 7; } glass(x + 14, H + 106, 316, H - 160); glass(x + 350, H + 106, 146, H - 124); const warm = g.createRadialGradient(x + 170, H + 250, 10, x + 170, H + 250, 210); warm.addColorStop(0, 'rgba(255,205,130,.5)'); warm.addColorStop(1, 'rgba(255,205,130,0)'); g.fillStyle = warm; g.fillRect(x + 14, H + 106, 316, H - 160); for (let k = 0; k < 11; k++) box(x + 26 + k * 27, H + 400 - dice() * 90, 19, 100, `hsla(${dice() * 360},35%,${30 + dice() * 30}%,.65)`); box(x + 14, H + H - 54, 316, 54, frame); sunk(x, H, S * 2, H); };
  shop(0, '#5b2323', '#2b2725'); shop(S * 2, '#1f3d4a', '#d8d2c4');
  box(S * 4, H, S * 2, H, '#8b8f90'); for (let j = 0; j < H; j += 15) slat(S * 4, H + j, S * 2, 14, j % 60 ? '#8f9394' : '#878b8c'); g.fillStyle = 'rgba(90,60,30,.12)'; for (let k = 0; k < 30; k++) g.fillRect(S * 4 + dice() * S * 2, H + dice() * H, 3 + dice() * 30, 40 + dice() * 120); sunk(S * 4, H, S * 2, H);
  sash(S * 7, H, '#4a382a', 2, .25); for (let k = 0; k < 8; k++) box(S * 7 + 12 + k * 33, H, 8, H, '#17191a'); for (const y of [90, 250, 410]) box(S * 7, H + y, S, 9, '#17191a');
  return { map: texture(g, true), rough: texture(r, false) };
};

/** Un ramo de hojas con naranjas, con el fondo transparente; y un seto tupido. */
export const makeGreen = (): { spray: T.Texture; hedge: T.Texture } => {
  const dice = dicer(11), leaf = (g: CanvasRenderingContext2D, x: number, y: number, size: number, light: number): void => { g.save(); g.translate(x, y); g.rotate(dice() * 7); g.fillStyle = `hsl(${88 + dice() * 26},${34 + dice() * 20}%,${light}%)`; g.beginPath(); g.ellipse(0, 0, size, size * .42, 0, 0, 7); g.fill(); g.strokeStyle = 'rgba(210,230,160,.22)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-size, 0); g.lineTo(size, 0); g.stroke(); g.restore(); };
  const a = canvas(256, 256); for (let k = 0; k < 150; k++) { const t = dice() * 7, d = Math.sqrt(dice()) * 100; leaf(a, 128 + Math.cos(t) * d, 128 + Math.sin(t) * d, 13 + dice() * 10, 13 + k / 150 * 20); }
  for (let k = 0; k < 3; k++) { const x = 60 + dice() * 136, y = 60 + dice() * 136, s = a.createRadialGradient(x - 4, y - 4, 1, x, y, 12); s.addColorStop(0, '#ffb347'); s.addColorStop(1, '#d4690c'); a.fillStyle = s; a.beginPath(); a.arc(x, y, 11, 0, 7); a.fill(); }
  const b = canvas(256, 256); b.fillStyle = '#1c2a14'; b.fillRect(0, 0, 256, 256); for (let k = 0; k < 900; k++) { const x = dice() * 256, y = dice() * 256, size = 6 + dice() * 5, light = 14 + k / 900 * 18; for (const [i, j] of [[0, 0], [x < 20 ? 256 : x > 236 ? -256 : 0, 0], [0, y < 20 ? 256 : y > 236 ? -256 : 0]] as const) leaf(b, x + i, y + j, size, light); }
  const hedge = texture(b, true); hedge.wrapS = hedge.wrapT = T.RepeatWrapping; return { spray: texture(a, true), hedge };
};

/** El suelo visto desde arriba: `tint` lo tiñe, con las franjas de la plaza y la sombra al pie de las paredes; `mask` dice qué hay en cada sitio, mármol en rojo y tierra en verde. */
export const makeGround = (d: Place, half: number): { tint: T.Texture; mask: T.Texture } => {
  const N = 2048, k = N / (half * 2), dice = dicer(3), at = (v: number): number => (v + half) * k;
  const path = (g: CanvasRenderingContext2D, rings: [number, number][][]): void => { g.beginPath(); for (const r of rings) { r.forEach(([x, z], i) => { if (i) g.lineTo(at(x), at(z)); else g.moveTo(at(x), at(z)); }); g.closePath(); } };
  const t = canvas(N, N), m = canvas(N, N); t.fillStyle = 'rgb(128,127,125)'; t.fillRect(0, 0, N, N); m.fillStyle = '#000'; m.fillRect(0, 0, N, N);
  const squares = d.areas.filter(a => a.kind === 'square'), water = d.areas.find(a => a.kind === 'water')?.rings[0] ?? [[0, 0]], fx = water.reduce((s, p) => s + p[0], 0) / water.length, fz = water.reduce((s, p) => s + p[1], 0) / water.length;
  for (const a of squares) { path(m, a.rings); m.fillStyle = '#f00'; m.fill('evenodd'); path(t, a.rings); t.fillStyle = 'rgb(136,121,113)'; t.fill('evenodd'); }
  // La plaza: paños rosados y grises entre franjas claras, en abanico alrededor de la fuente.
  t.save(); t.beginPath(); for (const a of squares) for (const r of a.rings) { r.forEach(([x, z], i) => { if (i) t.lineTo(at(x), at(z)); else t.moveTo(at(x), at(z)); }); t.closePath(); } t.clip();
  t.translate(at(fx), at(fz)); const rays = 16;
  for (let j = 0; j < 7; j++) for (let i = 0; i < rays; i++) if ((i + j) % 2) { t.beginPath(); t.ellipse(0, 0, (11 + j * 7) * k, (9 + j * 7) * k, 0, i / rays * Math.PI * 2, (i + 1) / rays * Math.PI * 2); t.ellipse(0, 0, (18 + j * 7) * k, (16 + j * 7) * k, 0, (i + 1) / rays * Math.PI * 2, i / rays * Math.PI * 2, true); t.closePath(); t.fillStyle = 'rgba(92,88,92,.55)'; t.fill(); }
  t.strokeStyle = 'rgb(168,160,146)'; t.lineWidth = .7 * k; for (let j = 0; j < 8; j++) { t.beginPath(); t.ellipse(0, 0, (11 + j * 7) * k, (9 + j * 7) * k, 0, 0, 7); t.stroke(); } for (let i = 0; i < rays; i++) { const a = i / rays * Math.PI * 2; t.beginPath(); t.moveTo(Math.cos(a) * 11 * k, Math.sin(a) * 9 * k); t.lineTo(Math.cos(a) * 60 * k, Math.sin(a) * 58 * k); t.stroke(); } t.restore();
  for (const a of d.areas) if (a.kind === 'garden') { path(m, a.rings); m.fillStyle = '#0f0'; m.fill('evenodd'); path(t, a.rings); t.fillStyle = 'rgb(150,126,92)'; t.fill('evenodd'); }
  // Manchas y desgaste, para que no se note que la piedra se repite.
  for (let i = 0; i < 700; i++) { const x = dice() * N, y = dice() * N, r = (.4 + dice() ** 3 * 9) * k, s = t.createRadialGradient(x, y, 0, x, y, r), v = dice() < .6 ? '20,16,12' : '255,250,240'; s.addColorStop(0, `rgba(${v},${.03 + dice() * .07})`); s.addColorStop(1, `rgba(${v},0)`); t.fillStyle = s; t.fillRect(x - r, y - r, r * 2, r * 2); }
  t.lineJoin = 'round'; for (const s of d.solids) if (s.low < .1) { path(t, s.rings); for (const [w, a] of [[3.2, .07], [2, .09], [1.1, .12], [.5, .16]] as const) { t.lineWidth = w * k; t.strokeStyle = `rgba(14,12,12,${a})`; t.stroke(); } }
  return { tint: texture(t, false), mask: texture(m, false) };
};

/** El agua que cae: hilos blancos sobre transparente, que casan por arriba y por abajo. */
export const makeWater = (): T.Texture => {
  const g = canvas(256, 256), dice = dicer(21); g.fillStyle = 'rgba(190,212,220,.2)'; g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 210; k++) { const x = dice() * 256, y = dice() * 256, h = 30 + dice() * 110, w = 1 + dice() * 4; for (const o of [0, -256]) { const s = g.createLinearGradient(0, y + o, 0, y + o + h); s.addColorStop(0, 'rgba(255,255,255,0)'); s.addColorStop(.5, `rgba(250,253,255,${.25 + dice() * .5})`); s.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = s; g.fillRect(x, y + o, w, h); } }
  const t = texture(g, true); t.wrapS = t.wrapT = T.RepeatWrapping; return t;
};

/** Tracerías, puertas y relieves de los monumentos, cada uno en su casilla de `CARVED`. */
export const makeCarved = (): { map: T.Texture; rough: T.Texture } => {
  const [W, H] = CARVED.size, g = canvas(W, H), r = canvas(W, H), dice = dicer(17), STONE = '#d9ccb2', DARK = '#1a1d20'; r.fillStyle = 'rgb(0,210,0)'; r.fillRect(0, 0, W, H);
  type Name = Exclude<keyof typeof CARVED, 'size'>;
  /** Trabaja en una casilla, con el origen en su esquina y sin salirse. */
  const inside = (name: Name, work: (w: number, h: number) => void): void => { const [x, y, w, h] = CARVED[name]; g.save(); g.beginPath(); g.rect(x * W, y * H, w * W, h * H); g.clip(); g.translate(x * W, y * H); work(w * W, h * H); g.restore(); };
  const shine = (name: Name): void => { const [x, y, w, h] = CARVED[name]; r.fillStyle = 'rgb(0,120,0)'; r.fillRect(x * W, y * H, w * W, h * H); };
  const pane = (w: number, h: number): void => { const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#3a4650'); s.addColorStop(1, DARK); g.fillStyle = s; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(10,12,14,.55)'; g.lineWidth = 1; for (let k = -h; k < w; k += 9) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.moveTo(k + h, 0); g.lineTo(k, h); g.stroke(); } };
  /** Un trazo de piedra: sombra, cuerpo y canto claro. */
  const carve = (wide: number, path: () => void): void => { for (const [o, c, k] of [[3, 'rgba(0,0,0,.5)', 1.15], [0, STONE, 1], [-1.5, 'rgba(255,250,238,.55)', .3]] as const) { g.save(); g.translate(o, o); g.strokeStyle = c; g.lineWidth = wide * k; g.beginPath(); path(); g.stroke(); g.restore(); } };
  const ring = (x: number, y: number, a: number) => (): void => { g.moveTo(x + a, y); g.arc(x, y, a, 0, 7); };
  /** Un arco apuntado con sus dos lados. */
  const point = (x: number, w: number, foot: number, spring: number, top: number) => (): void => { g.moveTo(x - w, foot); g.lineTo(x - w, spring); g.quadraticCurveTo(x - w * .95, top + (spring - top) * .35, x, top); g.quadraticCurveTo(x + w * .95, top + (spring - top) * .35, x + w, spring); g.lineTo(x + w, foot); };

  inside('rose', w => { pane(w, w); const c = w / 2; carve(26, ring(c, c, c - 10)); carve(12, ring(c, c, c * .62)); const star = (a0: number, a: number) => (): void => { for (let k = 0; k < 4; k++) { const t = a0 + k * Math.PI * 2 / 3; g[k ? 'lineTo' : 'moveTo'](c + Math.cos(t) * a, c + Math.sin(t) * a); } }; carve(13, star(-Math.PI / 2, c - 18)); carve(13, star(Math.PI / 2, c - 18)); for (let k = 0; k < 12; k++) { const t = k * Math.PI / 6 + Math.PI / 12; carve(8, ring(c + Math.cos(t) * c * .76, c + Math.sin(t) * c * .76, c * .13)); } for (let k = 0; k < 6; k++) { const t = k * Math.PI / 3 + Math.PI / 6; carve(8, ring(c + Math.cos(t) * c * .3, c + Math.sin(t) * c * .3, c * .14)); } carve(12, ring(c, c, c * .13)); }); shine('rose');
  inside('tracery', (w, h) => { pane(w, h); const c = w / 2; for (const x of [.25, .5, .75]) carve(x === .5 ? 15 : 10, () => { g.moveTo(w * x, h); g.lineTo(w * x, h * .4); }); for (const x of [.125, .375, .625, .875]) carve(8, point(w * x, w * .125, h, h * .46, h * .37)); for (const x of [.25, .75]) { carve(10, point(w * x, w * .25, h, h * .42, h * .2)); carve(8, ring(w * x, h * .315, w * .1)); for (let k = 0; k < 4; k++) carve(4, ring(w * x + Math.cos(k * Math.PI / 2) * w * .05, h * .315 + Math.sin(k * Math.PI / 2) * w * .05, w * .038)); } carve(13, ring(c, h * .155, w * .17)); for (let k = 0; k < 6; k++) carve(6, ring(c + Math.cos(k * Math.PI / 3) * w * .1, h * .155 + Math.sin(k * Math.PI / 3) * w * .1, w * .048)); carve(12, () => { g.moveTo(0, h * .72); g.lineTo(w, h * .72); }); carve(20, () => { g.moveTo(0, h); g.lineTo(0, 0); g.moveTo(w, 0); g.lineTo(w, h); }); }); shine('tracery');
  inside('door', (w, h) => { g.fillStyle = '#4a2f1c'; g.fillRect(0, 0, w, h); for (let k = 0; k < 130; k++) { g.fillStyle = `rgba(0,0,0,${dice() * .13})`; g.fillRect(dice() * w, 0, 1 + dice() * 4, h); } for (let j = 0; j < 9; j++) for (let i = 0; i < 8; i++) { const x = (i + .5) * w / 8, y = (j + .5) * h / 9; g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 3; g.strokeRect(x - w / 16 + 4, y - h / 18 + 4, w / 8 - 8, h / 9 - 8); g.fillStyle = '#8b7443'; g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.5)'; g.beginPath(); g.arc(x + 2, y + 3, 4.5, 0, 7); g.globalCompositeOperation = 'destination-over'; g.fill(); g.globalCompositeOperation = 'source-over'; } g.fillStyle = 'rgba(0,0,0,.75)'; g.fillRect(w / 2 - 3, 0, 6, h); const s = g.createLinearGradient(0, 0, 0, h * .4); s.addColorStop(0, 'rgba(0,0,0,.6)'); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(0, 0, w, h * .4); });
  /** Una figura de piedra dibujada: cabeza y túnica con pliegues. */
  const figure = (x: number, foot: number, tall: number): void => { const w = tall * .17; g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.ellipse(x + w * .5, foot - tall * .42, w * 1.25, tall * .46, 0, 0, 7); g.fill(); const s = g.createLinearGradient(x - w, 0, x + w, 0); s.addColorStop(0, '#efe4cc'); s.addColorStop(.6, '#c4b697'); s.addColorStop(1, '#8b7d64'); g.fillStyle = s; g.beginPath(); g.moveTo(x - w, foot); g.quadraticCurveTo(x - w * .7, foot - tall * .5, x - w * .95, foot - tall * .72); g.quadraticCurveTo(x, foot - tall * .88, x + w * .95, foot - tall * .72); g.quadraticCurveTo(x + w * .7, foot - tall * .5, x + w, foot); g.fill(); g.beginPath(); g.arc(x, foot - tall * .9, tall * .085, 0, 7); g.fill(); g.strokeStyle = 'rgba(70,58,40,.4)'; g.lineWidth = Math.max(1, tall * .012); for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x + k * w * .35, foot); g.lineTo(x + k * w * .22, foot - tall * .5); g.stroke(); } };
  inside('tympanum', (w, h) => { g.fillStyle = '#a89a7e'; g.fillRect(0, 0, w, h); for (const [k, tall, y] of [[7, .3, .98], [4, .28, .66]] as const) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, h * (y - tall - .04), w, h * tall); carve(6, () => { g.moveTo(0, h * y); g.lineTo(w, h * y); }); for (let i = 0; i < k; i++) figure(w * (y > .9 ? .08 : .27) + (w * (y > .9 ? .84 : .46)) * i / (k - 1), h * y - 3, h * tall); } figure(w / 2, h * .36, h * .32); });
  inside('casement', (w, h) => { g.fillStyle = '#6b5238'; g.fillRect(0, 0, w, h); for (const x of [0, 1]) for (let j = 0; j < 4; j++) { const a = 16 + x * (w / 2 - 4), b = 14 + j * (h - 24) / 4, s = g.createLinearGradient(0, b, 0, b + h / 4); s.addColorStop(0, '#33404a'); s.addColorStop(1, '#171b1f'); g.fillStyle = s; g.fillRect(a, b, w / 2 - 28, (h - 24) / 4 - 9); } const s = g.createLinearGradient(0, 0, 0, 60); s.addColorStop(0, 'rgba(0,0,0,.6)'); s.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = s; g.fillRect(0, 0, w, 60); }); shine('casement');
  inside('ogee', (w, h) => { g.fillStyle = '#cbbd9f'; g.fillRect(0, 0, w, h); for (const x of [1 / 6, .5, 5 / 6]) { g.fillStyle = DARK; g.beginPath(); const c = w * x, a = w * .13; g.moveTo(c - a, h); g.lineTo(c - a, h * .3); g.arc(c - a * .45, h * .27, a * .55, Math.PI, Math.PI * 1.7); g.arc(c, h * .2, a * .5, Math.PI * .9, Math.PI * .1); g.arc(c + a * .45, h * .27, a * .55, Math.PI * 1.3, 0); g.lineTo(c + a, h); g.fill(); } for (const x of [1 / 3, 2 / 3]) { carve(9, () => { g.moveTo(w * x, h); g.lineTo(w * x, h * .32); }); g.fillStyle = '#ded2b8'; g.fillRect(w * x - 13, h * .29, 26, 16); g.fillRect(w * x - 11, h - 18, 22, 18); } carve(8, () => { g.moveTo(8, h * .06); g.lineTo(w - 8, h * .06); }); });
  inside('saints', (w, h) => { g.fillStyle = '#8d8068'; g.fillRect(0, 0, w, h); const n = 11; for (let k = 0; k < n; k++) { const x = (k + .5) * w / n; g.fillStyle = '#5a5040'; g.beginPath(); g.moveTo(x - 17, h); g.lineTo(x - 17, h * .4); g.quadraticCurveTo(x - 15, h * .15, x, h * .1); g.quadraticCurveTo(x + 15, h * .15, x + 17, h * .4); g.lineTo(x + 17, h); g.fill(); figure(x, h - 5, h * .7); } for (let k = 0; k <= n; k++) carve(6, () => { g.moveTo(k * w / n, h); g.lineTo(k * w / n, 0); }); for (let k = 0; k < n; k++) carve(4, () => { g.moveTo(k * w / n, h * .3); g.lineTo((k + .5) * w / n, 3); g.lineTo((k + 1) * w / n, h * .3); }); });
  // Suciedad en la piedra, para que no parezca recién tallada.
  for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(40,30,18,${dice() * .05})`; g.fillRect(dice() * W, dice() * H, 4 + dice() * 40, 10 + dice() * 90); } return { map: texture(g, true), rough: texture(r, false) };
};
