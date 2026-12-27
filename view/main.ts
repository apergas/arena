/** Une teclado, ratón, movimiento y dibujo. */
import * as T from 'three';
import { makeArena } from '../sim/map.ts';
import type { Vec } from '../sim/map.ts';
import { BODY, MAX, TICK, makeBody, move } from '../sim/move.ts';
import type { Input } from '../sim/move.ts';
import { makeScene } from './scene.ts';

const $ = <E extends HTMLElement>(q: string): E => document.querySelector<E>(q)!;
const arena = makeArena(), { scene, frame } = makeScene(arena), canvas = $<HTMLCanvasElement>('#screen'), note = $('#note');
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = .95;
// Nada de lo que da sombra se mueve todavía.
renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
const camera = new T.PerspectiveCamera(75, 1, .08, 200); camera.rotation.order = 'YXZ';

/** Se guarda lo que elige cada uno. Si el navegador no deja, se juega igual. */
const saved = (k: string, d: number): number => { try { const v = Number(localStorage.getItem(`arena.${k}`) ?? d); return Number.isFinite(v) ? v : d; } catch { return d; } };
const options = { sens: saved('sens', 1), fov: saved('fov', 100) };
const resize = (): void => {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false);
  // El campo de visión se elige en horizontal, como en los juegos de este tipo, para una pantalla de 16:9.
  camera.aspect = w / h; camera.fov = 2 * Math.atan(Math.tan(options.fov * Math.PI / 360) * 9 / 16) * 180 / Math.PI; camera.updateProjectionMatrix();
};
for (const k of ['sens', 'fov'] as const) {
  const input = $<HTMLInputElement>(`#${k}`), out = input.parentElement!.querySelector('output')!;
  const show = (): void => { out.textContent = k === 'fov' ? `${options.fov}°` : options.sens.toFixed(2).replace('.', ','); };
  input.value = String(options[k]); show();
  input.addEventListener('input', () => { options[k] = Number(input.value); show(); resize(); try { localStorage.setItem(`arena.${k}`, input.value); } catch { /* se juega igual */ } });
}
addEventListener('resize', resize); resize();

const keys = new Set<string>(), held = (...codes: string[]): number => Number(codes.some(c => keys.has(c)));
let yaw = 0, pitch = 0, place = 0, body = makeBody([0, 0, 0]), before: Vec = [0, 0, 0], playing = false;
const appear = (): void => { const s = arena.spawns[place++ % arena.spawns.length]!; body = makeBody(s.at); before = [...s.at]; yaw = s.yaw; pitch = 0; eye = s.at[1]; dip = 0; };
const set = (on: boolean): void => { playing = on; keys.clear(); document.body.classList.toggle('playing', on); $('#play').textContent = 'Seguir'; };

const grab = async (): Promise<void> => {
  note.textContent = '';
  try { await canvas.requestPointerLock({ unadjustedMovement: true }); }
  // Sin aceleración del ratón se apunta mejor, pero no todos los navegadores lo permiten.
  catch (e) { if ((e as Error).name === 'NotSupportedError') try { await canvas.requestPointerLock(); return; } catch { /* se avisa abajo */ } note.textContent = 'El navegador aún no deja coger el ratón. Espera un segundo y vuelve a pulsar.'; }
};
$('#play').addEventListener('click', () => void grab());
document.addEventListener('pointerlockchange', () => set(document.pointerLockElement === canvas));
addEventListener('blur', () => keys.clear());
addEventListener('mousemove', e => { if (!playing) return; const k = options.sens * .0022; yaw -= e.movementX * k; pitch = Math.max(-1.55, Math.min(1.55, pitch - e.movementY * k)); });
addEventListener('keydown', e => { if (!playing || e.metaKey || e.ctrlKey) return; e.preventDefault(); if (e.code === 'KeyR' && !e.repeat) appear(); keys.add(e.code); });
addEventListener('keyup', e => keys.delete(e.code));

const input = (): Input => ({ forward: held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown'), side: held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'), jump: keys.has('Space'), yaw });
let last = 0, debt = 0, eye = 0, dip = 0, time = 0;
const meter = $('#speed b'), bar = $('#speed u');
const step = (): void => {
  before = [...body.pos]; const fall = body.vel[1], was = body.ground; move(body, input(), arena);
  if (body.ground && !was && fall < -6) dip = Math.min(.22, -fall * .011);
};
const draw = (dt: number): void => {
  const f = debt / TICK, p = body.pos.map((v, i) => before[i]! + (v - before[i]!) * f) as Vec;
  // Los escalones se suben de golpe; la vista los suaviza.
  eye = body.ground ? eye + (p[1] - eye) * (1 - Math.exp(-dt * 22)) : Math.abs(p[1] - eye) < .02 ? p[1] : eye + (p[1] - eye) * (1 - Math.exp(-dt * 60));
  if (Math.abs(p[1] - eye) > .6) eye = p[1] - Math.sign(p[1] - eye) * .6;
  dip *= Math.exp(-dt * 9);
  camera.position.set(p[0], eye + BODY.eye - dip, p[2]); camera.rotation.set(pitch, yaw, 0);
  const s = Math.hypot(body.vel[0], body.vel[2]); meter.textContent = String(Math.round(s * 3.6)); bar.style.transform = `scaleX(${Math.min(1, s / MAX)})`;
  frame(time); renderer.render(scene, camera);
};
const tick = (now: number): void => {
  requestAnimationFrame(tick);
  // Tras una pausa larga no se recupera lo perdido.
  const dt = Math.min(.1, (now - last) / 1000); last = now; time += dt;
  if (playing) { debt += dt; while (debt >= TICK) { step(); debt -= TICK; } }
  draw(dt);
};
appear(); requestAnimationFrame(t => { last = t; tick(t); });
// Para las pruebas en el navegador.
Object.assign(window, { arena: { get body() { return body; }, get yaw() { return yaw; }, renderer, look(at: Vec, y: number, p: number): void { body = makeBody(at); before = [...at]; eye = at[1]; yaw = y; pitch = p; } } });
