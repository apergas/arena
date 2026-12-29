/** Une el menú, los controles, las reglas y el dibujo, y lleva el reloj del juego. */
import * as T from 'three';
import type { Vec } from '../sim/map.ts';
import { MAPS, navOf } from '../sim/maps.ts';
import type { MapName } from '../sim/maps.ts';
import { MODES } from '../sim/modes.ts';
import { dropOf } from '../sim/game.ts';
import type { Fighter, Happening } from '../sim/game.ts';
import { GIVES, makeItems, offer } from '../sim/items.ts';
import { makeMatch, play } from '../sim/match.ts';
import { BODY, TICK, makeBody } from '../sim/move.ts';
import { isGun } from '../sim/weapons.ts';
import { loadKit } from './assets.ts';
import { makeBoard } from './screen/board.ts';
import { makeControls } from './screen/controls.ts';
import { $ } from './screen/dom.ts';
import { makeFight } from './fight/fight.ts';
import { makeHud } from './screen/hud.ts';
import { makeShelf } from './fight/items.ts';
import { DRAW } from './maps.ts';
import { makeMenu } from './screen/menu.ts';
import { fill, hush, sound, wake } from './sound/sound.ts';
import { surfaceAt } from './surface.ts';
import { makeTarget } from './target.ts';

/** Hasta que no está todo cargado no se puede jugar. */
const kit = await loadKit(part => {
  $('#play').textContent = `Cargando ${Math.round(part * 100)} %`;
}).catch((e: Error) => {
  $('#play').textContent = 'No se puede jugar';
  $('#note').textContent = `${e.message}. Recarga la página para volver a intentarlo.`;
  throw e;
});
const canvas = $<HTMLCanvasElement>('#screen');
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
const camera = new T.PerspectiveCamera(75, 1, 0.08, 420);
camera.rotation.order = 'YXZ';

const menu = makeMenu({
  tune: () => tune(),
  choose: () => choose(),
  renew: () => renew(),
  play: () => void controls.grab(),
});
const controls = makeControls(canvas, () => menu.options.sens, {
  playing: on => {
    if (on) {
      menu.begun(true);
      wake();
    } else if (match.phase !== 'end') hush();
  },
  say: menu.say,
});
const hud = makeHud(),
  board = makeBoard();
fill(kit.sounds);
const resize = (): void => {
  const w = innerWidth,
    h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h, false);
  // El campo de visión se elige en horizontal, como en los juegos de este tipo, para una pantalla de 16:9.
  camera.aspect = w / h;
  camera.fov = (2 * Math.atan((Math.tan((menu.options.fov * Math.PI) / 360) * 9) / 16) * 180) / Math.PI;
  camera.updateProjectionMatrix();
};
const tune = (): void => {
  sound.volume(Math.max(0, Math.min(100, menu.options.volume)) / 100);
  resize();
};
addEventListener('resize', resize);
tune();

/** Cada mapa, con su escena y sus caminos. Se hace la primera vez que se elige. */
const makeWorld = (name: MapName) => {
  const arena = MAPS[name].make(),
    { scene, frame, sunAt, settle, spot } = DRAW[name](arena, kit);
  if (name === 'hall') scene.add(makeTarget(arena.half));
  return {
    name,
    arena,
    scene,
    frame,
    spot,
    nav: navOf(name, arena),
    fight: makeFight(scene, camera, kit, arena, sunAt, settle),
    shelf: makeShelf(scene, makeItems(arena.items), kit),
  };
};
const worlds = new Map<MapName, ReturnType<typeof makeWorld>>(),
  enter = (name: MapName) => {
    let w = worlds.get(name);
    if (!w) worlds.set(name, (w = makeWorld(name)));
    return w;
  };
let world = enter(menu.map);
const start = () =>
  makeMatch(world.arena, world.nav, menu.level, (Math.random() * 2 ** 31) | 0, 'Tú', MODES[menu.mode]);
const listen = (): void => sound.move(world.spot);
listen();
let match = start(),
  game = match.game,
  me = game.fighters[0]!;
let last = 0,
  debt = 0,
  eye = me.body.pos[1],
  dip = 0,
  stoop = 0,
  time = 0,
  frames = 0;
controls.face(me.look);
/** Prepara una partida nueva, sin empezarla. */
const renew = (): void => {
  match = start();
  game = match.game;
  me = game.fighters[0]!;
  game.news.length = 0;
  controls.face(me.look);
  eye = me.body.pos[1];
  dip = 0;
  debt = 0;
  hud.clear();
  world.fight.reset();
  menu.begun(false);
  if (!controls.playing) hush();
};
const choose = (): void => {
  if (menu.map !== world.name) {
    world.fight.reset();
    world = enter(menu.map);
    listen();
  }
  renew();
};
const finish = (): void => {
  board.end(match);
  menu.over();
  document.exitPointerLock();
};

/** De qué lado viene algo, visto desde el jugador: 0 es delante y positivo, a la izquierda. */
const bearing = (p: Vec): number => {
  const a = Math.atan2(me.body.pos[0] - p[0], me.body.pos[2] - p[2]) - controls.yaw;
  return Math.atan2(Math.sin(a), Math.cos(a));
};
/** Dónde suena lo que le pasa a uno: `null` si es el propio jugador. */
const place = (id: number): Vec | null => {
  const [x, y, z] = game.fighters[id]!.body.pos;
  return id === me.id ? null : [x, y + 1.6, z];
};
const tell = (n: Happening): void => {
  if (n.type === 'shot') {
    const mine = n.who === me.id;
    world.fight.shot(n, me.id);
    sound.shot(mine ? null : n.from, n.weapon);
    const struck = new Set(n.rays.flatMap(r => r.hit ?? [])),
      head = n.rays.some(r => r.head);
    for (const id of struck) if (!game.fighters[id]!.dead) sound.hurt(place(id));
    if (mine && struck.size) {
      hud.hit(head);
      sound.hit(head);
    }
    if (struck.has(me.id)) hud.struck(bearing(n.from));
  } else if (n.type === 'kill') {
    hud.kill(game.fighters[n.who]!.name, game.fighters[n.victim]!.name, n.head);
    if (n.who === me.id) sound.kill();
    sound.die(place(n.victim));
  } else if (n.type === 'take') {
    if (n.who === me.id) {
      hud.take(n.kind);
      sound.take(!isGun(n.kind) && GIVES[n.kind].armour > 0);
    }
  } else if (n.who === me.id) {
    controls.face(me.look);
    controls.drop();
    eye = me.body.pos[1];
    dip = 0;
  }
};
/** Metros que lleva cada uno desde su último paso. */
const tread = new Map<number, number>();
const step = (): void => {
  const old = game.fighters.map(f => ({ b: f.body, fall: f.body.vel[1], was: f.body.ground, up: f.body.launched })),
    shots = me.arms.since,
    stage = match.phase,
    sec = Math.ceil(match.left);
  play(match, controls.read());
  controls.spend(me.arms.since < shots);
  for (const [i, f] of game.fighters.entries()) {
    const { b, fall, was, up } = old[i]!,
      mine = f === me,
      at = mine ? null : b.pos,
      floor = () => surfaceAt(world.arena.boxes, b.pos, world.arena.blocks);
    if (f.body !== b || f.dead) continue;
    if (b.ground && !was && fall < -6) {
      const k = Math.min(1, -fall / 18);
      sound.land(at, floor(), k);
      if (mine) {
        dip = Math.min(0.22, -fall * 0.011);
        world.fight.land(b.pos, k);
      }
    }
    if (b.launched >= 0 && up < 0) {
      if (mine) sound.pad();
    } else if (!b.ground && was && b.vel[1] > 5) sound.jump(at);
    if (b.ground) {
      const d = (tread.get(f.id) ?? 0) + Math.hypot(b.vel[0], b.vel[2]) * TICK;
      tread.set(f.id, d > 2.9 ? 0 : d);
      if (d > 2.9) sound.step(at, floor());
    }
  }
  if (stage === 'ready' && (match.phase !== 'ready' || Math.ceil(match.left) !== sec))
    sound.count(match.phase !== 'ready');
  for (const n of game.news.splice(0)) tell(n);
  if (match.phase === 'end') finish();
};
const between = (f: Fighter): Vec => {
  const k = debt / TICK;
  return f.body.pos.map((v, i) => f.before[i]! + (v - f.before[i]!) * k) as Vec;
};
const draw = (dt: number): void => {
  const p = between(me),
    { yaw, pitch, playing } = controls;
  // Los escalones se suben de golpe; la vista los suaviza.
  eye = me.body.ground
    ? eye + (p[1] - eye) * (1 - Math.exp(-dt * 22))
    : Math.abs(p[1] - eye) < 0.02
      ? p[1]
      : eye + (p[1] - eye) * (1 - Math.exp(-dt * 60));
  if (Math.abs(p[1] - eye) > 0.6) eye = p[1] - Math.sign(p[1] - eye) * 0.6;
  dip *= Math.exp(-dt * 9);
  stoop += (dropOf(me) - stoop) * (1 - Math.exp(-dt * 16));
  const down = me.dead ? 1.2 : 0;
  camera.position.set(p[0], eye + BODY.eye - stoop - dip - down, p[2]);
  camera.rotation.set(pitch, yaw, me.dead ? 0.25 : 0);
  sound.listen(camera.position.toArray(), yaw);
  const s = Math.hypot(me.body.vel[0], me.body.vel[2]);
  hud.frame(me, s, playing ? offer(game.items, me) : null);
  const { fight, shelf, frame, scene } = world;
  fight.frame(game.fighters, me.id, between, dt, yaw, pitch, s, me.body.ground, dip);
  shelf(game.items, time);
  board.frame(match);
  frame(time, camera);
  renderer.render(scene, camera);
  fight.hands.render(renderer);
  frames++;
};
const tick = (now: number): void => {
  requestAnimationFrame(tick);
  // Tras una pausa larga no se recupera lo perdido.
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += dt;
  if (controls.playing) {
    debt += dt;
    while (debt >= TICK && match.phase !== 'end') {
      step();
      debt -= TICK;
    }
  }
  draw(dt);
};
menu.begun(false);
$<HTMLButtonElement>('#play').disabled = false;
game.news.length = 0;
requestAnimationFrame(t => {
  last = t;
  tick(t);
});
// Para las pruebas en el navegador.
Object.assign(window, {
  arena: {
    sound,
    get fight() {
      return world.fight;
    },
    get world() {
      return world;
    },
    get camera() {
      return camera;
    },
    get match() {
      return match;
    },
    get game() {
      return game;
    },
    get me() {
      return me;
    },
    get yaw() {
      return controls.yaw;
    },
    get frames() {
      return frames;
    },
    look(at: Vec, y: number, p: number): void {
      me.body = makeBody(at);
      me.before = [...at];
      eye = at[1];
      controls.face(y, p);
    },
  },
});
