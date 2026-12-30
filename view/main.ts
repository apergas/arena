/** Une los controles, las reglas y el dibujo, y lleva el reloj del juego. Lo pone en marcha la portada (`cover.ts`). */
import * as T from 'three';
import type { Arena, Vec } from '../sim/map.ts';
import { MAPS, navOf } from '../sim/maps.ts';
import type { MapName } from '../sim/maps.ts';
import { MODES } from '../sim/modes.ts';
import { dropOf, sees } from '../sim/game.ts';
import type { Fighter, Happening } from '../sim/game.ts';
import { GIVES, makeItems } from '../sim/items.ts';
import { makeMatch, makeMission, play } from '../sim/match.ts';
import type { Match } from '../sim/match.ts';
import { bagAt, headTo } from '../sim/mission.ts';
import { MISSIONS } from '../sim/missions.ts';
import type { Nav } from '../sim/nav.ts';
import { BODY, TICK, makeBody } from '../sim/move.ts';
import { isGun, kicked } from '../sim/weapons.ts';
import { makeBoard } from './screen/board.ts';
import { makeControls } from './screen/controls.ts';
import { $ } from './screen/dom.ts';
import { makeFight } from './fight/fight.ts';
import { makeHud } from './screen/hud.ts';
import { makeShelf } from './fight/items.ts';
import { DRAW } from './maps.ts';
import type { Drawn } from './maps.ts';
import type { Menu } from './screen/menu.ts';
import { fill, hush, sound, wake } from './sound/sound.ts';
import { surfaceAt } from './surface.ts';

export interface Game {
  /** Ese mapa ya está listo para jugar. */
  has(name: MapName): boolean;
  /** Lee y monta un mapa. `show` recibe cuánto va, de 0 a 1. */
  load(name: MapName, signal: AbortSignal, show: (done: number) => void): Promise<void>;
  /** Coge el ratón y empieza, o sigue la partida que hubiera. El mapa elegido tiene que estar cargado. */
  play(): Promise<void>;
  /** Prepara una partida nueva, sin empezarla. */
  renew(): void;
  /** Han cambiado el campo de visión o el volumen. */
  tune(): void;
}
/** Deja que se vea lo que ha cambiado en pantalla. Con la pestaña oculta no se dibuja: se sigue igual. */
const breath = (): Promise<void> =>
  new Promise(ok => {
    const go = (): void => void setTimeout(ok);
    requestAnimationFrame(go);
    setTimeout(ok, 200);
  });

export const makeGame = (menu: Menu): Game => {
  const canvas = $<HTMLCanvasElement>('#screen');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const camera = new T.PerspectiveCamera(75, 1, 0.08, 420);
  camera.rotation.order = 'YXZ';

  const controls = makeControls(canvas, () => menu.options.sens, {
    playing: on => {
      if (on) {
        begun = true;
        menu.begun(true);
        wake();
      } else if (match.phase !== 'end') hush();
    },
    say: menu.say,
  });
  const hud = makeHud(),
    board = makeBoard();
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

  /** Cada mapa, con su escena y sus caminos. Se hace la primera vez que se juega en él. */
  interface World {
    name: MapName;
    arena: Arena;
    nav: Nav;
    scene: T.Scene;
    frame: Drawn['frame'];
    spot: Drawn['spot'];
    fight: ReturnType<typeof makeFight>;
    shelf: ReturnType<typeof makeShelf>;
  }
  const worlds = new Map<MapName, World>();
  /** Dibuja una vez la escena entera, también lo oculto y lo que queda fuera de la vista. Las luces no se tocan: cambiarían los materiales. */
  const drawAll = (scene: T.Scene): void => {
    const were: [T.Object3D, boolean, boolean][] = [];
    scene.traverse(o => {
      if (o instanceof T.Light) return;
      were.push([o, o.visible, o.frustumCulled]);
      o.visible = true;
      o.frustumCulled = false;
    });
    renderer.render(scene, camera);
    for (const [o, visible, culled] of were) {
      o.visible = visible;
      o.frustumCulled = culled;
    }
  };
  /** Leer los ficheros es más o menos la mitad de la espera; el resto son los pasos de montar el mapa. */
  const READING = 0.5;
  const load: Game['load'] = async (name, signal, show) => {
    const look = DRAW[name];
    let read = 0;
    const { kit, draw: build } = await look.read(bytes => {
      read += bytes;
      if (!signal.aborted) show((read / look.size) * READING);
    });
    /** Un paso de montarlo. Si se ha vuelto al menú, se deja aquí: lo leído ya está leído. */
    const step = async <R>(done: number, make: () => R): Promise<R> => {
      signal.throwIfAborted();
      const made = make();
      show(READING + done * (1 - READING));
      await breath();
      return made;
    };
    await step(0, () => fill(kit.sounds));
    const arena = await step(0.25, MAPS[name].make),
      nav = await step(0.35, () => navOf(name, arena)),
      { scene, frame, sunAt, settle, spot } = await step(0.6, () => build(arena)),
      fight = await step(0.7, () => makeFight(scene, camera, kit, arena, sunAt, settle)),
      shelf = await step(0.75, () => makeShelf(scene, makeItems(arena.items), kit)),
      made: World = { name, arena, nav, scene, frame, spot, fight, shelf };
    // Los materiales y las texturas de todo el mapa se preparan aquí: si no, cada zona nueva para el juego un momento al verla.
    signal.throwIfAborted();
    await renderer.compileAsync(scene, camera);
    await step(1, () => {
      enter(made);
      draw(0);
      drawAll(scene);
    });
    worlds.set(name, made);
  };
  let world!: World, match!: Match, game!: Match['game'], me!: Fighter;
  let begun = false,
    last = 0,
    debt = 0,
    eye = 0,
    dip = 0,
    stoop = 0,
    kick: [number, number] = [0, 0],
    time = 0,
    frames = 0;
  const enter = (to: World): void => {
    if (world !== to) {
      world?.fight.reset();
      world = to;
      sound.move(world.spot);
    }
    renew();
  };
  /** Prepara una partida nueva, sin empezarla. */
  const renew = (): void => {
    begun = false;
    menu.begun(false);
    // La misión siguiente puede ser en otro mapa: se prepara al entrar en él.
    if (!world || (menu.mission !== null && MISSIONS[menu.mission]!.map !== world.name)) return;
    const { arena, nav } = world,
      seed = (Math.random() * 2 ** 31) | 0;
    match =
      menu.mission === null
        ? makeMatch(arena, nav, menu.level, seed, 'Tú', MODES[menu.mode])
        : makeMission(arena, nav, menu.level, seed, MISSIONS[menu.mission]!);
    game = match.game;
    me = game.fighters[0]!;
    game.news.length = 0;
    controls.face(me.look);
    eye = me.body.pos[1];
    dip = 0;
    debt = 0;
    known.clear();
    hud.clear();
    world.fight.reset();
    if (!controls.playing) hush();
  };
  const finish = (): void => {
    board.end(match);
    menu.over(game.mission);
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
        hud.take(n.kind, n.ammo);
        sound.take(!isGun(n.kind) && GIVES[n.kind].armour > 0);
      }
    } else if (n.type === 'goal') {
      hud.goal();
      sound.take(true);
    } else if (n.type === 'radio') hud.radio(n.text);
    else if (n.who === me.id) {
      controls.face(me.look);
      controls.drop();
      eye = me.body.pos[1];
      dip = 0;
    }
  };
  /** Los jefes que el jugador ya ha visto. */
  const known = new Set<number>(),
    spot = new T.Vector3();
  /** Lo de la campaña que va encima del juego: a dónde ir y el jefe. Con la cámara ya en su sitio. */
  const guide = (): void => {
    const to = game.mission && headTo(game.mission);
    let head: Parameters<typeof hud.head>[0] = null;
    if (to) {
      const far = Math.hypot(to[0] - me.body.pos[0], to[1] - me.body.pos[1], to[2] - me.body.pos[2]);
      // Si hay que eliminar, la marca solo lleva hasta la zona.
      if (game.mission!.mission.goals[game.mission!.goal]!.kind === 'reach' || far > 18) {
        camera.updateMatrixWorld();
        spot.set(to[0], to[1] + 1.6, to[2]).applyMatrix4(camera.matrixWorldInverse);
        const behind = spot.z > 0;
        spot.applyMatrix4(camera.projectionMatrix);
        head = { x: spot.x, y: spot.y, behind, far };
      }
    }
    hud.head(head);
    const boss = game.fighters.find(f => f.boss && !f.dead);
    if (boss && !known.has(boss.id) && Math.abs(bearing(boss.body.pos)) < 0.8 && sees(game, me, boss))
      known.add(boss.id);
    if (boss && known.has(boss.id)) hud.boss(boss.name, boss.health / boss.full);
    else hud.boss(null);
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
    // La mira enseña adónde irá el siguiente tiro, y llega en un par de imágenes.
    for (const i of [0, 1] as const) kick[i] += (me.arms.kick[i] - kick[i]) * (1 - Math.exp(-dt * 40));
    const [aim, rise] = kicked(kick, yaw, pitch);
    camera.rotation.set(rise, aim, me.dead ? 0.25 : 0);
    sound.listen(camera.position.toArray(), yaw);
    const s = Math.hypot(me.body.vel[0], me.body.vel[2]);
    hud.frame(me, s);
    const { fight, shelf, frame, scene } = world;
    fight.frame(game.fighters, me.id, between, dt, yaw, pitch, s, me.body.ground, dip);
    shelf(game.items, game.drops, time, game.mission ? bagAt(game.mission) : null);
    guide();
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
    // Sin partida se ve la portada: no hay nada que dibujar debajo.
    if (begun) draw(dt);
  };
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
  return {
    has: name => worlds.has(name),
    load,
    play: () => {
      if (!begun) enter(worlds.get(menu.map)!);
      return controls.grab();
    },
    renew,
    tune,
  };
};
