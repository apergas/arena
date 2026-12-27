/** Une teclado, ratón, movimiento y dibujo. */
import * as T from 'three';
import { makeArena } from '../sim/map.ts';
import type { Vec } from '../sim/map.ts';
import { SKILL, makeMind } from '../sim/bot.ts';
import type { Level } from '../sim/bot.ts';
import { advance, makeGame } from '../sim/game.ts';
import type { Fighter, Happening, Intent } from '../sim/game.ts';
import { BODY, MAX, TICK, makeBody } from '../sim/move.ts';
import { makeNav } from '../sim/nav.ts';
import { makeFight } from './fight.ts';
import { makeScene } from './scene.ts';
import { hush, sound, wake } from './sound.ts';

const $ = <E extends HTMLElement>(q: string): E => document.querySelector<E>(q)!;
const arena = makeArena(), { scene, frame } = makeScene(arena), canvas = $<HTMLCanvasElement>('#screen'), note = $('#note');
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = .95;
const camera = new T.PerspectiveCamera(75, 1, .08, 200); camera.rotation.order = 'YXZ';

/** Se guarda lo que elige cada uno. Si el navegador no deja, se juega igual. */
const saved = (k: string, d: number): number => { try { const v = Number(localStorage.getItem(`arena.${k}`) ?? d); return Number.isFinite(v) ? v : d; } catch { return d; } };
const options = { sens: saved('sens', 5), fov: saved('fov', 100) };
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
const word = (): Level => { try { const v = localStorage.getItem('arena.level'); return v && v in SKILL ? v as Level : 'normal'; } catch { return 'normal'; } };
const game = makeGame(arena, makeNav(arena), [{ name: 'Bot', level: word() }], (Math.random() * 2 ** 31) | 0), me = game.fighters[0]!, fight = makeFight(scene, camera);
for (const r of document.querySelectorAll<HTMLInputElement>('[name=level]')) { r.checked = r.value === word(); r.addEventListener('change', () => { for (const f of game.fighters) if (f.mind) f.mind = makeMind(r.value as Level); try { localStorage.setItem('arena.level', r.value); } catch { /* se juega igual */ } }); }
let yaw = me.look, pitch = 0, playing = false, hold = false, tap = 0;
const release = (): void => { keys.clear(); hold = false; tap = 0; };
const set = (on: boolean): void => { playing = on; release(); document.body.classList.toggle('playing', on); $('#play').textContent = 'Seguir'; if (on) wake(); else hush(); };

const grab = async (): Promise<void> => {
  note.textContent = '';
  try { await canvas.requestPointerLock({ unadjustedMovement: true }); }
  // Sin aceleración del ratón se apunta mejor, pero no todos los navegadores lo permiten.
  catch (e) { if ((e as Error).name === 'NotSupportedError') try { await canvas.requestPointerLock(); return; } catch { /* se avisa abajo */ } note.textContent = 'El navegador aún no deja coger el ratón. Espera un segundo y vuelve a pulsar.'; }
};
$('#play').addEventListener('click', () => void grab());
document.addEventListener('pointerlockchange', () => set(document.pointerLockElement === canvas));
addEventListener('blur', release);
addEventListener('mousedown', e => { if (playing && e.button === 0) { hold = true; tap = .15; } });
addEventListener('mouseup', e => { if (e.button === 0) hold = false; });
addEventListener('contextmenu', e => { if (playing) e.preventDefault(); });
addEventListener('mousemove', e => { if (!playing) return; const k = options.sens * .0022; yaw -= e.movementX * k; pitch = Math.max(-1.55, Math.min(1.55, pitch - e.movementY * k)); });
addEventListener('keydown', e => { if (!playing || e.metaKey || e.ctrlKey) return; e.preventDefault(); keys.add(e.code); });
addEventListener('keyup', e => keys.delete(e.code));

const input = (): Intent => ({ forward: held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown'), side: held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'), jump: keys.has('Space'), yaw, look: yaw, pitch, hold, tap: tap > 0 });
let last = 0, debt = 0, eye = me.body.pos[1], dip = 0, time = 0, tread = 0, frames = 0;
const meter = $('#speed b'), bar = $('#speed u'), mark = $('#mark'), from = $('#from'), blood = $('#blood'), life = $('#health'), feed = $('#feed');
const pulse = (el: HTMLElement, secs: number, top = 1): void => { el.getAnimations().forEach(a => a.cancel()); el.animate([{ opacity: top }, { opacity: 0 }], { duration: secs * 1000, easing: 'ease-in' }); };
/** De qué lado viene algo, visto desde el jugador: 0 es delante y positivo, a la izquierda. */
const bearing = (p: Vec): number => { const a = Math.atan2(me.body.pos[0] - p[0], me.body.pos[2] - p[2]) - yaw; return Math.atan2(Math.sin(a), Math.cos(a)); };
const board = (): void => { $('#score').textContent = game.fighters.map(f => `${f.name} ${f.kills}`).join('   ·   '); };
const tell = (n: Happening): void => {
  if (n.type === 'shot') {
    const mine = n.who === me.id; fight.shot(n.from, n.to, n.normal, n.hit !== null, mine, n.who, n.hit === me.id);
    sound.shot(mine ? 0 : Math.hypot(...n.from.map((v, i) => v - me.body.pos[i]!)), mine ? 0 : -Math.sin(bearing(n.from)) * .8);
    if (mine && n.hit !== null) { mark.classList.toggle('head', n.head); pulse(mark, .22); sound.hit(n.head); }
    if (n.hit === me.id) { from.style.rotate = `${-bearing(n.from)}rad`; pulse(from, .9); pulse(blood, .5); sound.hurt(); }
  } else if (n.type === 'kill') {
    const line = document.createElement('div'); line.textContent = `${game.fighters[n.who]!.name} elimina a ${game.fighters[n.victim]!.name}${n.head ? ' (en la cabeza)' : ''}`.replace('Tú elimina a', 'Eliminas a').replace('elimina a Tú', 'te elimina'); feed.append(line); setTimeout(() => line.remove(), 4000);
    if (n.who === me.id) sound.kill(); if (n.victim === me.id) sound.die(); board();
  } else if (n.who === me.id) { yaw = me.look; pitch = 0; eye = me.body.pos[1]; dip = 0; hold = false; tap = 0; }
};
const step = (): void => {
  const b = me.body, fall = b.vel[1], was = b.ground, up = b.launched, shots = me.since; advance(game, input()); tap = me.since < shots ? 0 : Math.max(0, tap - TICK);
  if (me.body === b && !me.dead) {
    if (b.ground && !was && fall < -6) { dip = Math.min(.22, -fall * .011); sound.land(Math.min(1, -fall / 18)); }
    if (b.launched >= 0 && up < 0) sound.pad(); else if (!b.ground && was && b.vel[1] > 5) sound.jump();
    if (b.ground) { tread += Math.hypot(b.vel[0], b.vel[2]) * TICK; if (tread > 2.9) { tread = 0; sound.step(); } }
  }
  for (const n of game.news.splice(0)) tell(n);
};
const between = (f: Fighter): Vec => { const k = debt / TICK; return f.body.pos.map((v, i) => f.before[i]! + (v - f.before[i]!) * k) as Vec; };
const draw = (dt: number): void => {
  const p = between(me);
  // Los escalones se suben de golpe; la vista los suaviza.
  eye = me.body.ground ? eye + (p[1] - eye) * (1 - Math.exp(-dt * 22)) : Math.abs(p[1] - eye) < .02 ? p[1] : eye + (p[1] - eye) * (1 - Math.exp(-dt * 60));
  if (Math.abs(p[1] - eye) > .6) eye = p[1] - Math.sign(p[1] - eye) * .6;
  dip *= Math.exp(-dt * 9); const down = me.dead ? 1.2 : 0;
  camera.position.set(p[0], eye + BODY.eye - dip - down, p[2]); camera.rotation.set(pitch, yaw, me.dead ? .25 : 0);
  const s = Math.hypot(me.body.vel[0], me.body.vel[2]); meter.textContent = String(Math.round(s * 3.6)); bar.style.transform = `scaleX(${Math.min(1, s / MAX)})`;
  life.querySelector('b')!.textContent = String(me.health); life.classList.toggle('low', me.health <= 25); document.body.classList.toggle('dead', me.dead > 0);
  fight.frame(game.fighters, me.id, between, dt, yaw, pitch, s, me.body.ground); frame(time); renderer.render(scene, camera); frames++;
};
const tick = (now: number): void => {
  requestAnimationFrame(tick);
  // Tras una pausa larga no se recupera lo perdido.
  const dt = Math.min(.1, (now - last) / 1000); last = now; time += dt;
  if (playing) { debt += dt; while (debt >= TICK) { step(); debt -= TICK; } }
  draw(dt);
};
game.news.length = 0; board(); requestAnimationFrame(t => { last = t; tick(t); });
// Para las pruebas en el navegador.
Object.assign(window, { arena: { game, me, get yaw() { return yaw; }, get frames() { return frames; }, look(at: Vec, y: number, p: number): void { me.body = makeBody(at); me.before = [...at]; eye = at[1]; yaw = y; pitch = p; } } });
