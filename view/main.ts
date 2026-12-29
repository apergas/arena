/** Une teclado, ratón, movimiento y dibujo. */
import * as T from 'three';
import valencia from '../assets/valencia.json' with { type: 'json' };
import { makeArena } from '../sim/map.ts';
import type { Vec } from '../sim/map.ts';
import { SKILL } from '../sim/bot.ts';
import type { Fighter, Happening, Intent } from '../sim/game.ts';
import { GIVES, makeItems, offer } from '../sim/items.ts';
import { makeMatch, play } from '../sim/match.ts';
import type { Rivals } from '../sim/match.ts';
import { BODY, MAX, TICK, makeBody } from '../sim/move.ts';
import { makeNav } from '../sim/nav.ts';
import { makePlace } from '../sim/place.ts';
import type { Place } from '../sim/place.ts';
import { WEAPONS, isGun } from '../sim/weapons.ts';
import type { Weapon } from '../sim/weapons.ts';
import { loadKit } from './assets.ts';
import { makeBoard } from './board.ts';
import { makeCity } from './city.ts';
import { makeFight } from './fight.ts';
import { makeShelf } from './items.ts';
import { makeScene } from './scene.ts';
import { fill, hush, sound, wake } from './sound.ts';
import { surfaceAt } from './surface.ts';
import { makeTarget } from './target.ts';

const $ = <E extends HTMLElement>(q: string): E => document.querySelector<E>(q)!;
/** Hasta que no está todo cargado no se puede jugar. */
const kit = await loadKit(part => { $('#play').textContent = `Cargando ${Math.round(part * 100)} %`; }).catch((e: Error) => { $('#play').textContent = 'No se puede jugar'; $('#note').textContent = `${e.message}. Recarga la página para volver a intentarlo.`; throw e; });
const canvas = $<HTMLCanvasElement>('#screen'), note = $('#note');
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
const camera = new T.PerspectiveCamera(75, 1, .08, 420); camera.rotation.order = 'YXZ';

/** Se guarda lo que elige cada uno. Si el navegador no deja, se juega igual. */
const saved = (k: string, d: number): number => { try { const v = Number(localStorage.getItem(`arena.${k}`) ?? d); return Number.isFinite(v) ? v : d; } catch { return d; } };
const options = { sens: saved('sens', 3.5), fov: saved('fov', 100), volume: saved('volume', 80) }; fill(kit.sounds);
const resize = (): void => {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false);
  // El campo de visión se elige en horizontal, como en los juegos de este tipo, para una pantalla de 16:9.
  camera.aspect = w / h; camera.fov = 2 * Math.atan(Math.tan(options.fov * Math.PI / 360) * 9 / 16) * 180 / Math.PI; camera.updateProjectionMatrix();
};
for (const k of ['sens', 'fov', 'volume'] as const) {
  const input = $<HTMLInputElement>(`#${k}`), out = input.parentElement!.querySelector('output')!;
  const show = (): void => { out.textContent = k === 'fov' ? `${options.fov}°` : k === 'volume' ? `${options.volume} %` : options.sens.toFixed(2).replace('.', ','); sound.volume(Math.max(0, Math.min(100, options.volume)) / 100); };
  input.value = String(options[k]); show();
  input.addEventListener('input', () => { options[k] = Number(input.value); show(); resize(); try { localStorage.setItem(`arena.${k}`, input.value); } catch { /* se juega igual */ } });
}
addEventListener('resize', resize); resize();

const keys = new Set<string>(), held = (...codes: string[]): number => Number(codes.some(c => keys.has(c)));
const word = (): Rivals => { try { const v = localStorage.getItem('arena.level'); return v && (v === 'none' || v in SKILL) ? v as Rivals : 'normal'; } catch { return 'normal'; } };
let level = word();
const MAPS = ['hall', 'valencia'] as const; type MapName = typeof MAPS[number];
/** Cada mapa, con su escena y sus caminos. Se hace la primera vez que se elige. */
const makeWorld = (name: MapName) => {
  const place = valencia as unknown as Place, arena = name === 'hall' ? makeArena() : makePlace(place), { scene, frame, sunAt, settle } = name === 'hall' ? { ...makeScene(arena, kit), settle: undefined } : makeCity(place, arena, kit);
  if (name === 'hall') scene.add(makeTarget(arena.half));
  return { name, arena, scene, frame, nav: makeNav(arena), fight: makeFight(scene, camera, kit, arena, sunAt, settle), shelf: makeShelf(scene, makeItems(arena.items), kit) };
};
const worlds = new Map<MapName, ReturnType<typeof makeWorld>>(), enter = (name: MapName) => { let w = worlds.get(name); if (!w) worlds.set(name, w = makeWorld(name)); return w; };
let world = enter((() => { try { return MAPS.find(m => m === localStorage.getItem('arena.map')) ?? 'hall'; } catch { return 'hall'; } })());
const start = () => makeMatch(world.arena, world.nav, level, (Math.random() * 2 ** 31) | 0), board = makeBoard();
/** El fondo de cada sitio. En Valencia, el agua suena donde está la fuente. */
const listen = (): void => { const w = (valencia as unknown as Place).areas.find(a => a.kind === 'water')?.rings[0]; sound.move(world.name === 'valencia' && w ? { water: [w.reduce((s, p) => s + p[0], 0) / w.length, 1, w.reduce((s, p) => s + p[1], 0) / w.length] } : null); }; listen();
let match = start(), game = match.game, me = game.fighters[0]!;
let yaw = me.look, pitch = 0, playing = false, hold = false, tap = 0, swap = false, grasp = false, wheel = 0;
const release = (): void => { keys.clear(); hold = swap = grasp = false; tap = 0; document.body.classList.remove('tab'); };
/** Se ha empezado a jugar: hasta que acabe o se deje, ni el mapa ni la dificultad se tocan. */
const begun = (on: boolean): void => { document.body.classList.toggle('begun', on); document.querySelectorAll('fieldset').forEach(f => { f.disabled = on; }); $('#play').textContent = on ? 'Seguir' : 'Jugar'; };
const renew = (): void => { match = start(); game = match.game; me = game.fighters[0]!; game.news.length = 0; yaw = me.look; pitch = 0; eye = me.body.pos[1]; dip = 0; debt = 0; feed.replaceChildren(); world.fight.reset(); document.body.classList.remove('over'); begun(false); if (!playing) hush(); };
const set = (on: boolean): void => { playing = on; release(); document.body.classList.toggle('playing', on); if (on) { begun(true); wake(); } else if (match.phase !== 'end') hush(); };
for (const r of document.querySelectorAll<HTMLInputElement>('[name=level]')) { r.checked = r.value === level; r.addEventListener('change', () => { level = r.value as Rivals; renew(); try { localStorage.setItem('arena.level', level); } catch { /* se juega igual */ } }); }
for (const r of document.querySelectorAll<HTMLInputElement>('[name=map]')) { r.checked = r.value === world.name; r.addEventListener('change', () => { world.fight.reset(); world = enter(r.value as MapName); listen(); renew(); try { localStorage.setItem('arena.map', world.name); } catch { /* se juega igual */ } }); }
/** Las páginas del menú: solo se ve una. Al volver, el foco va al botón por el que se entró. */
const pages = [...document.querySelectorAll<HTMLElement>('#menu section')];
const turn = (to: string): void => { const from = pages.find(p => !p.hidden)!.id; for (const p of pages) p.hidden = p.id !== to; ($(`#${to}`).querySelector<HTMLElement>(`[data-page=${from}]:not(.back)`) ?? $(`#${to} h1`)).focus(); };
for (const b of document.querySelectorAll<HTMLButtonElement>('[data-page]')) b.addEventListener('click', () => turn(b.dataset.page!));
addEventListener('keydown', e => { if (e.code === 'Escape' && !playing) pages.find(p => !p.hidden)!.querySelector<HTMLButtonElement>('.back')?.click(); });
/** Los botones tardan un segundo en servir: quien acaba disparando no debe pulsarlos sin querer. */
const finish = (): void => { board.end(match); document.body.classList.add('over'); const buttons = document.querySelectorAll<HTMLButtonElement>('#end button'); buttons.forEach(b => { b.disabled = true; }); setTimeout(() => buttons.forEach(b => { b.disabled = false; }), 1000); document.exitPointerLock(); };

const grab = async (): Promise<void> => {
  note.textContent = '';
  try { await canvas.requestPointerLock({ unadjustedMovement: true }); }
  // Sin aceleración del ratón se apunta mejor, pero no todos los navegadores lo permiten.
  catch (e) { if ((e as Error).name === 'NotSupportedError') try { await canvas.requestPointerLock(); return; } catch { /* se avisa abajo */ } note.textContent = 'El navegador aún no deja coger el ratón. Espera un segundo y vuelve a pulsar.'; }
};
$('#play').addEventListener('click', () => void grab());
$('#leave').addEventListener('click', renew);
$('#change').addEventListener('click', () => { renew(); turn('options'); });
$('#other').addEventListener('click', () => { renew(); void grab(); });
document.addEventListener('pointerlockchange', () => set(document.pointerLockElement === canvas));
addEventListener('blur', release);
addEventListener('mousedown', e => { if (playing && e.button === 0) { hold = true; tap = .15; } });
addEventListener('mouseup', e => { if (e.button === 0) hold = false; });
// Un trackpad sigue mandando avisos después del gesto: cada gesto cuenta una vez.
addEventListener('wheel', e => { if (!playing) return; e.preventDefault(); if (e.timeStamp - wheel > 200) swap = true; wheel = e.timeStamp; }, { passive: false });
addEventListener('contextmenu', e => { if (playing) e.preventDefault(); });
addEventListener('mousemove', e => { if (!playing) return; const k = options.sens * .0022; yaw -= e.movementX * k; pitch = Math.max(-1.55, Math.min(1.55, pitch - e.movementY * k)); });
addEventListener('keydown', e => { if (!playing || e.metaKey || e.ctrlKey) return; e.preventDefault(); if (e.code === 'Tab') document.body.classList.add('tab'); if (!e.repeat) { if (e.code === 'KeyQ') swap = true; if (e.code === 'KeyE') grasp = true; } keys.add(e.code); });
addEventListener('keyup', e => { if (e.code === 'Tab') document.body.classList.remove('tab'); keys.delete(e.code); });

const input = (): Intent => ({ forward: held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown'), side: held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'), jump: keys.has('Space'), yaw, look: yaw, pitch, hold, tap: tap > 0, swap, take: grasp });
let last = 0, debt = 0, eye = me.body.pos[1], dip = 0, time = 0, frames = 0;
const meter = $('#speed b'), bar = $('#speed u'), mark = $('#mark'), from = $('#from'), blood = $('#blood'), life = $('#health'), feed = $('#feed');
const pulse = (el: HTMLElement, secs: number, top = 1): void => { el.getAnimations().forEach(a => a.cancel()); el.animate([{ opacity: top }, { opacity: 0 }], { duration: secs * 1000, easing: 'ease-in' }); };
/** De qué lado viene algo, visto desde el jugador: 0 es delante y positivo, a la izquierda. */
const bearing = (p: Vec): number => { const a = Math.atan2(me.body.pos[0] - p[0], me.body.pos[2] - p[2]) - yaw; return Math.atan2(Math.sin(a), Math.cos(a)); };
const NAMES: Record<Weapon, string> = { pistol: 'pistola', smg: 'ametralladora', shotgun: 'escopeta' }, arms = $('#arms'), ask = $('#offer');
const take = $('#take'), vest = $('#health span');
/** Dónde suena lo que le pasa a uno: `null` si es el propio jugador. */
const place = (id: number): Vec | null => { const [x, y, z] = game.fighters[id]!.body.pos; return id === me.id ? null : [x, y + 1.6, z]; };
const tell = (n: Happening): void => {
  if (n.type === 'shot') {
    const mine = n.who === me.id; world.fight.shot(n, me.id);
    sound.shot(mine ? null : n.from, n.weapon); const struck = new Set(n.rays.flatMap(r => r.hit ?? [])), head = n.rays.some(r => r.head); for (const id of struck) if (!game.fighters[id]!.dead) sound.hurt(place(id));
    if (mine && struck.size) { mark.classList.toggle('head', head); pulse(mark, .22); sound.hit(head); }
    if (struck.has(me.id)) { from.style.rotate = `${-bearing(n.from)}rad`; pulse(from, .9); pulse(blood, .5); }
  } else if (n.type === 'kill') {
    const line = document.createElement('div'); line.textContent = `${game.fighters[n.who]!.name} elimina a ${game.fighters[n.victim]!.name}${n.head ? ' (en la cabeza)' : ''}`.replace('Tú elimina a', 'Eliminas a').replace('elimina a Tú', 'te elimina'); feed.append(line); setTimeout(() => line.remove(), 4000);
    if (n.who === me.id) sound.kill(); sound.die(place(n.victim));
  } else if (n.type === 'take') {
    if (n.who === me.id && isGun(n.kind)) { take.textContent = `+${WEAPONS[n.kind].load} balas de ${NAMES[n.kind]}`; pulse(take, 1.3); sound.take(false); }
    else if (n.who === me.id && !isGun(n.kind)) { const g = GIVES[n.kind]; take.textContent = g.armour ? `+${g.armour} de armadura` : `+${g.health} de vida`; pulse(take, 1.3); sound.take(g.armour > 0); }
  } else if (n.who === me.id) { yaw = me.look; pitch = 0; eye = me.body.pos[1]; dip = 0; hold = swap = grasp = false; tap = 0; }
};
/** Metros que lleva cada uno desde su último paso. */
const tread = new Map<number, number>();
const step = (): void => {
  const old = game.fighters.map(f => ({ b: f.body, fall: f.body.vel[1], was: f.body.ground, up: f.body.launched })), shots = me.arms.since, stage = match.phase, sec = Math.ceil(match.left); play(match, input()); swap = grasp = false; tap = me.arms.since < shots ? 0 : Math.max(0, tap - TICK);
  for (const [i, f] of game.fighters.entries()) {
    const { b, fall, was, up } = old[i]!, mine = f === me, at = mine ? null : b.pos, floor = () => surfaceAt(world.arena.boxes, b.pos, world.arena.blocks); if (f.body !== b || f.dead) continue;
    if (b.ground && !was && fall < -6) { const k = Math.min(1, -fall / 18); sound.land(at, floor(), k); if (mine) { dip = Math.min(.22, -fall * .011); world.fight.land(b.pos, k); } }
    if (b.launched >= 0 && up < 0) { if (mine) sound.pad(); } else if (!b.ground && was && b.vel[1] > 5) sound.jump(at);
    if (b.ground) { const d = (tread.get(f.id) ?? 0) + Math.hypot(b.vel[0], b.vel[2]) * TICK; tread.set(f.id, d > 2.9 ? 0 : d); if (d > 2.9) sound.step(at, floor()); }
  }
  if (stage === 'ready' && (match.phase !== 'ready' || Math.ceil(match.left) !== sec)) sound.count(match.phase !== 'ready');
  for (const n of game.news.splice(0)) tell(n);
  if (match.phase === 'end') finish();
};
const between = (f: Fighter): Vec => { const k = debt / TICK; return f.body.pos.map((v, i) => f.before[i]! + (v - f.before[i]!) * k) as Vec; };
const draw = (dt: number): void => {
  const p = between(me);
  // Los escalones se suben de golpe; la vista los suaviza.
  eye = me.body.ground ? eye + (p[1] - eye) * (1 - Math.exp(-dt * 22)) : Math.abs(p[1] - eye) < .02 ? p[1] : eye + (p[1] - eye) * (1 - Math.exp(-dt * 60));
  if (Math.abs(p[1] - eye) > .6) eye = p[1] - Math.sign(p[1] - eye) * .6;
  dip *= Math.exp(-dt * 9); const down = me.dead ? 1.2 : 0;
  camera.position.set(p[0], eye + BODY.eye - dip - down, p[2]); camera.rotation.set(pitch, yaw, me.dead ? .25 : 0); sound.listen(camera.position.toArray(), yaw);
  const s = Math.hypot(me.body.vel[0], me.body.vel[2]); meter.textContent = String(Math.round(s * 3.6)); bar.style.transform = `scaleX(${Math.min(1, s / MAX)})`;
  life.querySelector('b')!.textContent = String(me.health); vest.textContent = me.armour ? `${me.armour} armadura` : ''; life.classList.toggle('low', me.health <= 25); document.body.classList.toggle('dead', me.dead > 0);
  const w = me.arms.held, extra = me.arms.gun && w === 'pistol' ? `${NAMES[me.arms.gun]} ${me.arms.ammo}` : '', other = playing ? offer(game.items, me) : null; arms.querySelector('b')!.textContent = w === 'pistol' ? '∞' : String(me.arms.ammo); arms.querySelector('span')!.textContent = NAMES[w]; arms.querySelector('small')!.textContent = extra; ask.textContent = other && isGun(other.kind) ? `E: cambiar por ${NAMES[other.kind]}` : '';
  const { fight, shelf, frame, scene } = world; fight.frame(game.fighters, me.id, between, dt, yaw, pitch, s, me.body.ground, dip); shelf(game.items, time); board.frame(match); frame(time, camera); renderer.render(scene, camera); fight.hands.render(renderer); frames++;
};
const tick = (now: number): void => {
  requestAnimationFrame(tick);
  // Tras una pausa larga no se recupera lo perdido.
  const dt = Math.min(.1, (now - last) / 1000); last = now; time += dt;
  if (playing) { debt += dt; while (debt >= TICK && match.phase !== 'end') { step(); debt -= TICK; } }
  draw(dt);
};
begun(false); $<HTMLButtonElement>('#play').disabled = false;
game.news.length = 0; requestAnimationFrame(t => { last = t; tick(t); });
// Para las pruebas en el navegador.
Object.assign(window, { arena: { sound, get fight() { return world.fight; }, get world() { return world; }, get camera() { return camera; }, get match() { return match; }, get game() { return game; }, get me() { return me; }, get yaw() { return yaw; }, get frames() { return frames; }, look(at: Vec, y: number, p: number): void { me.body = makeBody(at); me.before = [...at]; eye = at[1]; yaw = y; pitch = p; } } });
