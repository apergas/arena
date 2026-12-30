/** Abre el juego de verdad, lo maneja con teclado y ratón y hace capturas: node scripts/look.ts <carpeta> */
import { mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { enter, start } from './start.ts';

const dir = process.argv[2] ?? 'dist/capturas';
mkdirSync(dir, { recursive: true });
const url = pathToFileURL(join(import.meta.dirname, '../dist/arena.html')).href;
// El Chromium recortado que se usa por defecto no sabe coger el ratón.
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu'] });
let bad = 0;
const fail = (what: string): void => {
  bad++;
  console.log('MAL', what);
};
const weight = statSync(fileURLToPath(url)).size / 1e6;
type Mob = {
  body: { pos: number[]; vel: number[] };
  before: number[];
  look: number;
  pitch: number;
  health: number;
  dead: number;
  kills: number;
  shots: number;
  mind: unknown;
  arms: { gun: string | null; ammo: number; held: string; busy: number };
};
type Hook = {
  match: { phase: string; left: number; rules: { goal: number } };
  game: {
    fighters: Mob[];
    items: { kind: string; wait: number; at: number[] }[];
    drops: { kind: string; ammo: number; body: { pos: number[] } }[];
  };
  me: Mob;
  camera: { position: { y: number; clone(): object }; rotation: { x: number } };
  yaw: number;
  frames: number;
  sound: { meter(): { peak: number; voices: number }; shot(at: number[] | null, weapon: string): void };
  fight: {
    soldier(id: number): {
      fallen: boolean;
      root: { position: { y: number } };
      bone(name: string): { getWorldPosition(v: object): { y: number } };
    };
    hands: { clearance(height: number): number };
    shot(n: object, me: number): void;
  };
  look(at: number[], yaw: number, pitch: number): void;
};
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', e => fail(e.message));
  page.on('console', m => {
    // El fallo que se provoca a propósito también sale en la consola, y la música que aún no puede sonar.
    if (
      (m.type() === 'error' || m.type() === 'warning') &&
      !/No se ha podido cargar|AudioContext was not allowed/.test(m.text())
    )
      fail(m.text());
  });
  const opened = Date.now();
  await page.goto(url, { waitUntil: 'commit' });
  /** Lo más alto que suena en el menú en los próximos milisegundos. */
  const lobby = (ms: number) =>
    page.evaluate(
      ms =>
        new Promise<number>(ok => {
          const { lobby } = window as unknown as { lobby: { meter(): number } };
          let top = 0;
          const id = setInterval(() => (top = Math.max(top, lobby.meter())), 15);
          setTimeout(() => {
            clearInterval(id);
            ok(top);
          }, ms);
        }),
      ms,
    );
  // Al abrir solo está la entrada; con cualquier tecla salen el menú y la música.
  await page.waitForSelector('#enter');
  if (await page.isVisible('#menu')) fail('el menú sale antes de pulsar');
  await page.screenshot({ path: join(dir, 'entrada.png') });
  await page.keyboard.press('Escape');
  if (!(await page.isVisible('#enter'))) fail('Esc pasa la entrada, y no deja sonar nada');
  await page.keyboard.press('Enter');
  if ((await page.isVisible('#enter')) || !(await page.isVisible('#play')) || (await page.isVisible('#load')))
    fail('la entrada no lleva al menú');
  // La portada responde enseguida, con todas sus opciones.
  await page.click('[data-page=options]');
  if (!(await page.isVisible('#options'))) fail('la portada no responde');
  const greeted = (Date.now() - opened) / 1000;
  if (greeted > 1) fail(`la portada tarda ${greeted.toFixed(1)} s`);
  await page.click('[value=valencia]');
  if (!(await page.isVisible('.cover[data-map=valencia].on'))) fail('no cambia la imagen de la portada');
  await page.click('[value=hall]');
  await page.click('#options .back');
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(dir, 'portada.png') });
  await page.waitForTimeout(2000);
  const music = await lobby(1000);
  // Sin música quedan los botones.
  await page.click('[data-page=options]');
  await page.click('[data-page=tuning]');
  await page.locator('#music').fill('0');
  await page.waitForTimeout(300);
  const none = await lobby(300),
    pressing = lobby(300);
  await page.click('#tuning .back');
  const clack = await pressing;
  if (!(music > 0.02 && music < 0.4 && none < 1e-4 && clack > 0.05 && clack < 0.8))
    fail(`en el menú, música a ${music.toFixed(3)}, sin ella ${none.toFixed(4)} y un botón a ${clack.toFixed(3)}`);
  await page.click('[data-page=tuning]');
  await page.locator('#music').fill('60');
  await page.click('#tuning .back');
  await page.click('#options .back');
  // A mitad de carga se puede volver al menú, y luego cargar otra vez.
  await page.click('#play');
  await page.keyboard.press('Escape');
  await page.click('#play');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  if (await page.evaluate(() => document.body.matches('.playing, .loading, .begun')))
    fail('no se vuelve al menú a mitad de carga');
  // Si falta un recurso se dice, y al volver a intentarlo se puede jugar.
  await page.reload();
  await enter(page);
  await page.evaluate(() => {
    const lost = document.getElementById('props.glb')!;
    lost.id = 'perdido';
  });
  await page.click('#play');
  await page.waitForSelector('#load.bad', { timeout: 20000 });
  if (!(await page.textContent('#what'))?.includes('props.glb')) fail('no se dice qué ha fallado');
  await page.screenshot({ path: join(dir, 'fallo.png') });
  await page.click('#load .home');
  await page.evaluate(() => {
    document.getElementById('perdido')!.id = 'props.glb';
    // Como si la carga hubiera durado tanto que el navegador pide otra pulsación.
    const screen = document.querySelector('canvas')!,
      real = screen.requestPointerLock.bind(screen);
    screen.requestPointerLock = async () => {
      screen.requestPointerLock = real;
      throw new DOMException('', 'NotAllowedError');
    };
  });
  await page.click('#play');
  await page.waitForSelector('#load.ready', { timeout: 20000 });
  await page.screenshot({ path: join(dir, 'pulsa-para-empezar.png') });
  await page.click('#load .go');
  await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 5000 });
  // Y desde cero, que es como se mide la espera.
  await page.evaluate(() => document.exitPointerLock());
  await page.reload();
  const ready = await start(page);
  if (ready > 5) fail(`tarda ${ready.toFixed(1)} s en poder jugarse`);
  const see = () =>
    page.evaluate(() => {
      const g = (window as unknown as { arena: Hook }).arena,
        it = g.game.fighters[1]!;
      return {
        pos: [...g.me.body.pos],
        speed: Math.hypot(g.me.body.vel[0]!, g.me.body.vel[2]!),
        yaw: g.yaw,
        health: g.me.health,
        kills: g.me.kills,
        bot: it.health,
        dead: it.dead,
      };
    });
  const go = (at: number[], yaw: number, pitch = 0) =>
    page.evaluate(
      ([a, y, p]) => (window as unknown as { arena: Hook }).arena.look(a as number[], y as number, p as number),
      [at, yaw, pitch],
    );
  /** Quita la cabeza al bot, para probar lo demás sin que dispare, y lo deja donde se diga. */
  const pin = (at: number[], look: number) =>
    page.evaluate(
      ([a, l]) => {
        const it = (window as unknown as { arena: Hook }).arena.game.fighters[1]!;
        it.mind = null;
        it.dead = 0;
        it.health = 100;
        it.look = l as number;
        it.body.pos.splice(0, 3, ...(a as number[]));
        it.before = [...(a as number[])];
      },
      [at, look],
    );
  /** Se salta la salida y manda a los demás a un rincón, sin cabeza. */
  const calm = () =>
    page.evaluate(() => {
      const g = (window as unknown as { arena: Hook }).arena;
      g.match.phase = 'play';
      g.match.left = 300;
      g.game.fighters.slice(1).forEach((f, i) => {
        f.mind = null;
        const at = [i % 2 ? 21 : -21, 6.01, i % 2 ? 6 + i : -6 - i];
        f.body.pos.splice(0, 3, ...at);
        f.before = [...at];
      });
    });
  /** Lo más alto que suena en los próximos milisegundos. */
  const hear = (ms: number) =>
    page.evaluate(
      ms =>
        new Promise<number>(ok => {
          const g = (window as unknown as { arena: Hook }).arena,
            t = performance.now();
          let top = 0;
          const id = setInterval(() => {
            top = Math.max(top, g.sound.meter().peak);
            if (performance.now() - t > ms) {
              clearInterval(id);
              ok(top);
            }
          }, 15);
        }),
      ms,
    );
  const shown = (q: string) => page.locator(q).isVisible();
  const shot = (name: string) => page.screenshot({ path: join(dir, `${name}.png`) });
  if ((await page.textContent('#count')) !== '3') fail('no sale la cuenta atrás');
  await shot('salida');
  await page.waitForTimeout(700);
  if (await lobby(300)) fail('la música del menú sigue al jugar');
  await calm();
  await go([-20, 0, 14.9], -Math.PI / 2);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(500);
  const a = await see();
  if (a.speed < 9) fail(`W no corre: ${a.speed}`);
  await page.keyboard.down('Space');
  await page.waitForTimeout(1400);
  const b = await see();
  if (b.speed < 11) fail(`encadenar saltos no acelera: ${b.speed}`);
  await page.screenshot({ path: join(dir, 'corriendo.png') });
  await page.keyboard.up('KeyW');
  await page.keyboard.up('Space');
  const y0 = (await see()).yaw;
  await page.mouse.move(700, 400);
  await page.mouse.move(900, 400, { steps: 5 });
  if (Math.abs((await see()).yaw - y0) < 0.05) fail('el ratón no gira la vista');
  await go([13.3, 0.05, 10.5], -Math.PI / 2, -0.2);
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(dir, 'plataforma.png') });
  await page.waitForTimeout(1300);
  const c = await see();
  if (Math.abs(c.pos[1]! - 6) > 0.05) fail(`la plataforma no sube al balcón: ${c.pos}`);
  // Pistola: contra un bot quieto a cinco metros, al pecho.
  await go([0, 3.01, 4], 0, -0.1);
  await pin([0, 3.01, -1], Math.PI * 0.85);
  await page.waitForTimeout(250);
  await shot('rival');
  // Se suelta antes de la captura: tarda más que la cadencia y saldría otro tiro.
  await page.mouse.down();
  await page.waitForTimeout(25);
  await page.mouse.up();
  await shot('disparo');
  await page.waitForTimeout(150);
  const h = await see();
  if (h.bot !== 75) fail(`un tiro al pecho deja ${h.bot}`);
  for (let k = 0; k < 3; k++) {
    await page.mouse.down();
    await page.waitForTimeout(40);
    await page.mouse.up();
    await page.waitForTimeout(170);
  }
  await shot('baja');
  const e = await see();
  if (e.kills !== 1 || !e.dead) fail(`cuatro tiros no eliminan: ${JSON.stringify(e)}`);
  await go([0, 3.01, 4], Math.PI / 2, -0.4);
  await page.mouse.down();
  await page.waitForTimeout(1000);
  await page.mouse.up();
  await shot('agujeros');
  // Los brazos: no tapan el centro ni se meten en la pared. Y un tiro a cada material.
  const clear = async (what: string) => {
    const gap = await page.evaluate(() =>
      (window as unknown as { arena: Hook }).arena.fight.hands.clearance(innerHeight),
    );
    if (gap < 40) fail(`${what} pasa a ${gap.toFixed(0)} píxeles del centro`);
  };
  await clear('la pistola');
  await go([-21.6, 0.01, 9], Math.PI / 2);
  await page.waitForTimeout(200);
  await shot('pegado');
  for (const [name, at, yaw, pitch] of [
    ['hormigon', [0, 0.01, 19], Math.PI, 0],
    ['metal', [10, 0.01, -1.5], 0, -0.4],
    ['madera', [10, 1.21, -2], 0, 0],
  ] as const) {
    await go([...at], yaw, pitch);
    await page.waitForTimeout(150);
    await page.mouse.down();
    await page.waitForTimeout(40);
    await page.mouse.up();
    await shot(`tiro-${name}`);
    await page.waitForTimeout(200);
  }
  // La nave, desde las esquinas, el centro y los balcones.
  for (const [name, at, yaw, pitch] of [
    ['esquina-1', [-20.5, 0.01, 14.5], -0.9, 0.05],
    ['esquina-2', [20.5, 0.01, -14.5], 2.3, 0.05],
    ['esquina-3', [-20.5, 3.01, -20.5], -2.5, -0.05],
    ['esquina-4', [20.8, 6.01, 12.5], 0.95, -0.15],
    ['centro', [0, 3.01, 4.4], 0, 0.05],
    ['debajo', [0, 0.01, 9], 0, 0],
    ['balcon-este', [20.5, 6.01, 0], 1.57, -0.12],
    ['balcon-oeste', [-20.5, 6.01, 0], -1.57, -0.12],
  ] as const) {
    await go([...at], yaw, pitch);
    await page.waitForTimeout(200);
    await shot(`nave-${name}`);
  }
  // Botiquín, armadura y tabulador.
  await page.evaluate(() => {
    (window as unknown as { arena: Hook }).arena.me.health = 40;
  });
  await go([0, 0.01, 5], 0, -0.1);
  await page.waitForTimeout(300);
  await shot('botiquin');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(700);
  await page.keyboard.up('KeyW');
  if ((await see()).health !== 90) fail(`el botiquín grande deja ${(await see()).health}`);
  await go([-1.5, 3.01, 3], 0, -0.2);
  await page.waitForTimeout(300);
  await shot('armadura');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyW');
  if (!(await page.textContent('#health'))?.includes('50 armadura')) fail('no se ve la armadura');
  await page.keyboard.down('Tab');
  await page.waitForTimeout(100);
  if (!(await shown('#table'))) fail('el tabulador no enseña la clasificación');
  await shot('tabulador');
  await page.keyboard.up('Tab');
  await page.waitForTimeout(100);
  if (await shown('#table')) fail('la clasificación no se quita');
  // Agacharse: con Control y con C baja la vista, y con Control también se dispara.
  for (const key of ['ControlLeft', 'KeyC']) {
    await go([-9, 0.01, 14], Math.PI / 2, 0);
    await page.waitForTimeout(300);
    const height = () => page.evaluate(() => (window as unknown as { arena: Hook }).arena.camera.position.y),
      up = await height();
    await page.keyboard.down(key);
    await page.waitForTimeout(400);
    const low = await height();
    if (Math.abs(up - low - 0.6) > 0.03) fail(`con ${key} la vista baja ${(up - low).toFixed(2)}`);
    await shot(`agachado-${key}`);
    const shots = () => page.evaluate(() => (window as unknown as { arena: Hook }).arena.me.shots),
      was = await shots();
    await page.mouse.down();
    await page.waitForTimeout(40);
    await page.mouse.up();
    await page.waitForTimeout(700);
    if ((await shots()) !== was + 1) fail(`agachado con ${key}, un clic hace ${(await shots()) - was} tiros`);
    await page.keyboard.up(key);
    await page.waitForTimeout(400);
    if (Math.abs((await height()) - up) > 0.03) fail('no se levanta');
  }
  // Armas: se cogen al pasar, se alternan con Q y con la rueda, y se cambian con E.
  const arms = () =>
      page.evaluate(() => {
        const { gun, ammo, held } = (window as unknown as { arena: Hook }).arena.me.arms;
        return `${gun} ${ammo} ${held}`;
      }),
    is = async (want: string, when: string) => {
      const got = await arms();
      if (got !== want) fail(`${when}: ${got}, y no ${want}`);
    };
  await go([0, 3.01, 19.2], 0, -0.2);
  await page.waitForTimeout(200);
  await shot('ametralladora-mapa');
  await go([0, 3.01, 16.5], 0, 0);
  await page.waitForTimeout(500);
  await is('smg 60 smg', 'al coger la ametralladora');
  await shot('ametralladora');
  await clear('la ametralladora');
  await page.keyboard.press('KeyQ');
  await page.waitForTimeout(500);
  await is('smg 60 pistol', 'con Q');
  await page.mouse.wheel(0, 100);
  await page.waitForTimeout(500);
  await is('smg 60 smg', 'con la rueda');
  await go([0, 3.01, 4], Math.PI / 2, 0);
  await page.mouse.down();
  await page.waitForTimeout(700);
  /* Antes de la captura, que tarda y sigue disparando. */ const left = await page.evaluate(
    () => (window as unknown as { arena: Hook }).arena.me.arms.ammo,
  );
  await shot('rafaga');
  await page.mouse.up();
  if (left > 53 || left < 44) fail(`tras una ráfaga quedan ${left}`);
  await go([16.5, 0.01, 6], 0, 0);
  await page.waitForTimeout(300);
  if (/E:/.test(await page.evaluate(() => document.body.innerText))) fail('sale un aviso de la E');
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(500);
  await is('shotgun 8 shotgun', 'con E');
  await clear('la escopeta');
  // La soltada queda delante, con sus balas, y se vuelve a coger cuando se suelta la otra.
  const lying = () =>
    page.evaluate(() =>
      (window as unknown as { arena: Hook }).arena.game.drops.map(d => ({
        kind: d.kind,
        ammo: d.ammo,
        at: d.body.pos,
      })),
    );
  await page.waitForTimeout(800);
  const [left1] = await lying();
  if (left1?.kind !== 'smg' || left1.ammo > left) fail(`en el suelo queda ${JSON.stringify(left1)}`);
  await go([16.5, 0.01, 6.6], 0, -0.6);
  await page.waitForTimeout(200);
  await shot('soltada');
  await go([0, 0.01, 14], Math.PI, 0);
  await page.waitForTimeout(100);
  await page.mouse.down();
  await page.waitForTimeout(30);
  await page.mouse.up();
  await shot('escopetazo');
  await is('shotgun 7 shotgun', 'tras un tiro');
  await page.waitForTimeout(900);
  await page.mouse.down();
  await page.waitForTimeout(30);
  await page.mouse.up();
  await page.waitForTimeout(400);
  await shot('escopeta-bombeo');
  // La AK: sobre ella, la E suelta la que se lleva y la coge; la vista sube al mantener y vuelve al soltar.
  await go([1.5, 3.01, 3.5], 0, -0.25);
  await page.waitForTimeout(300);
  await shot('ak-mapa');
  await go([1.5, 3.01, 0], 0, 0);
  await page.waitForTimeout(300);
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(500);
  await is('ak 30 ak', 'con E en la AK');
  await clear('la AK');
  await go([0, 3.01, 14], 0, 0);
  await page.waitForTimeout(300);
  await shot('ak');
  const tilt = () => page.evaluate(() => (window as unknown as { arena: Hook }).arena.camera.rotation.x);
  await page.mouse.down();
  await page.waitForTimeout(900);
  const high = await tilt();
  await shot('ak-rafaga');
  await page.mouse.up();
  await page.waitForTimeout(600);
  const back = await tilt();
  if (high < 0.06 || Math.abs(back) > 0.002) fail(`la vista sube ${high.toFixed(3)} y vuelve a ${back.toFixed(3)}`);
  // Un rival a cuatro metros con cada arma. Sin cabeza mira siempre a -z: se le clava la mirada de medio lado.
  for (const [held, name] of [
    ['smg', 'ametralladora'],
    ['shotgun', 'escopeta'],
    ['ak', 'ak'],
  ] as const) {
    await go([0, 3.01, 4], 0, -0.1);
    await pin([0, 3.01, 0], Math.PI * 0.85);
    await page.evaluate(h => {
      const f = (window as unknown as { arena: Hook }).arena.game.fighters[1]!,
        a = f.arms;
      a.gun = a.held = h;
      a.ammo = 5;
      Object.defineProperty(f, 'look', { configurable: true, get: () => 2.3, set: () => {} });
    }, held);
    await page.waitForTimeout(300);
    await shot(`rival-${name}`);
  }
  await page.evaluate(() => {
    Object.defineProperty((window as unknown as { arena: Hook }).arena.game.fighters[1]!, 'look', {
      value: 0,
      writable: true,
      enumerable: true,
      configurable: true,
    });
  });
  await go([0, 0.01, 14], Math.PI, 0);
  await page.evaluate(() => {
    (window as unknown as { arena: Hook }).arena.me.arms.ammo = 1;
  });
  await page.waitForTimeout(900);
  await page.mouse.down();
  await page.waitForTimeout(30);
  await page.mouse.up();
  await page.waitForTimeout(500);
  await is('null 0 pistol', 'sin balas');
  // Sonido: el disparo se oye bien por encima del ambiente, y nada satura.
  await go([0, 0.01, 14], Math.PI, 0);
  await page.waitForTimeout(1800);
  const calmly = await hear(400);
  await page.mouse.down();
  await page.waitForTimeout(30);
  await page.mouse.up();
  const bang = await hear(300);
  if (calmly <= 0 || calmly > 0.06) fail(`el ambiente suena a ${calmly}`);
  if (bang < 0.2 || bang < calmly * 5 || bang > 1) fail(`el disparo suena a ${bang}`);
  const bangs = [bang];
  for (const [held, name] of [
    ['smg', 'ametralladora'],
    ['shotgun', 'escopeta'],
    ['ak', 'ak'],
  ] as const) {
    await page.evaluate(h => {
      const a = (window as unknown as { arena: Hook }).arena.me.arms;
      a.gun = a.held = h;
      a.ammo = 8;
      a.busy = 0;
    }, held);
    await page.waitForTimeout(1500);
    await page.mouse.down();
    const loud = await hear(300);
    await page.mouse.up();
    bangs.push(loud);
    if (loud < 0.2 || loud > 1) fail(`la ${name} suena a ${loud}`);
    // El cartucho sale al bombear.
    if (held === 'shotgun') {
      await page.waitForTimeout(120);
      await shot('cartucho');
    }
  }
  await page.evaluate(() => {
    const a = (window as unknown as { arena: Hook }).arena.me.arms;
    a.gun = null;
    a.held = 'pistol';
    a.ammo = 0;
  });
  await page.waitForTimeout(400);
  // Pausa: el reloj se para y la dificultad no se toca.
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForTimeout(200);
  const clock = await page.evaluate(() => (window as unknown as { arena: Hook }).arena.match.left);
  await page.waitForTimeout(1200);
  if (clock !== (await page.evaluate(() => (window as unknown as { arena: Hook }).arena.match.left)))
    fail('el reloj sigue en pausa');
  if (await page.isEnabled('[value=hard]')) fail('la dificultad se puede cambiar a mitad');
  await shot('pausa');
  await page.click('#play');
  await page.waitForTimeout(300);
  // Final con una baja, y otra partida.
  await page.evaluate(() => {
    const g = (window as unknown as { arena: Hook }).arena;
    g.match.rules.goal = 2;
  });
  await go([0, 3.01, 4], 0, 0);
  await pin([0, 3.01, -1], Math.PI);
  await page.waitForTimeout(100);
  for (let k = 0; k < 2; k++) {
    await page.mouse.down();
    await page.waitForTimeout(40);
    await page.mouse.up();
    await page.waitForTimeout(170);
  }
  await page.waitForTimeout(300);
  if (!(await shown('#end')) || !(await page.textContent('#end'))?.includes('Has ganado')) fail('no sale el final');
  await shot('final');
  // Quien sigue muerto no vuelve a caerse: pasados los cinco segundos del cuerpo, la cabeza no se levanta del suelo.
  const risen = await page.evaluate(
    () =>
      new Promise<number>(ok => {
        const { arena: g } = window as unknown as { arena: Hook },
          s = g.fight.soldier(1),
          start = performance.now();
        let top = s.fallen ? 0 : 9;
        const id = setInterval(() => {
          const t = performance.now() - start;
          if (t > 1500)
            top = Math.max(top, s.bone('Head').getWorldPosition(g.camera.position.clone()).y - s.root.position.y);
          if (t > 7000) {
            clearInterval(id);
            ok(top);
          }
        }, 30);
      }),
  );
  if (risen > 0.6) fail(`el muerto vuelve a caerse: la cabeza sube a ${risen.toFixed(2)} m`);
  await page.click('#other');
  await page.waitForTimeout(500);
  if (
    !(await page.evaluate(() => {
      const { arena: g } = window as unknown as { arena: Hook };
      return document.body.classList.contains('playing') && g.match.phase === 'ready' && g.me.kills === 0;
    }))
  )
    fail('«Otra partida» no empieza de cero');
  // Difícil: se deja la partida, se elige en el menú y un bot ataca.
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForTimeout(1400);
  await page.click('#leave');
  await page.click('[data-page=options]');
  await page.click('text=Difícil');
  await shot('menu-opciones');
  for (const [name, holds] of [
    ['controls', 'dl'],
    ['tuning', '#sens'],
  ] as const) {
    await page.click(`[data-page=${name}]`);
    if (!(await shown(holds)) || (await shown('#options'))) fail(`no se abre la página ${name}`);
    await shot(`menu-${name}`);
    await page.keyboard.press('Escape');
    if (!(await shown('#options'))) fail(`no se vuelve de ${name}`);
  }
  await page.click('#options .back');
  if (!(await shown('#play')) || (await shown('#options'))) fail('no se vuelve al menú');
  await shot('menu');
  await page.click('#play');
  await page.waitForTimeout(3400);
  await shot('partida');
  await page.evaluate(() => {
    const g = (window as unknown as { arena: Hook }).arena,
      it = g.game.fighters[1]!;
    it.body.pos.splice(0, 3, 0, 3.01, -8);
    it.look = Math.PI;
    it.dead = 0;
    g.me.health = 100;
    g.me.dead = 0;
  });
  await go([0, 3.01, 4], 0, 0);
  let hurt = 0;
  for (let k = 0; k < 60 && !hurt; k++) {
    await page.waitForTimeout(100);
    if ((await see()).health < 100) {
      hurt = 1;
      await shot('herido');
    }
  }
  if (!hurt) fail('el bot no acierta en seis segundos a quien se queda quieto');
  // Con los tres rivales a la vista.
  await page.evaluate(() => {
    const g = (window as unknown as { arena: Hook }).arena;
    g.game.fighters.slice(1).forEach((f, i) => {
      f.mind = null;
      f.dead = 0;
      f.health = 100;
      f.look = Math.PI;
      const at = [i * 1.6 - 1.6, 3.01, -1];
      f.body.pos.splice(0, 3, ...at);
      f.before = [...at];
    });
    g.me.dead = 0;
    g.me.health = 100;
  });
  await go([0, 3.01, 4], 0, 0);
  await page.waitForTimeout(400);
  await shot('tres-rivales');
  const rate = await page.evaluate(
    () =>
      new Promise<number>(ok => {
        let n = 0;
        const t = performance.now();
        const f = () => {
          n++;
          if (performance.now() - t > 2000) ok(n / 2);
          else requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      }),
  );
  console.log(
    `${rate.toFixed(0)} imágenes por segundo a 1600×900; saltando, ${(b.speed * 3.6).toFixed(0)} km/h; lista en ${ready.toFixed(1)} s; ${weight.toFixed(1)} MB`,
  );
  if (rate < 55) fail('va lento');
  // Los cuatro disparando a la vez durante diez segundos.
  const [busy, voices] = await page.evaluate(
    () =>
      new Promise<[number, number]>(ok => {
        let most = 0;
        const { arena: g } = window as unknown as { arena: Hook },
          t = performance.now(),
          n = g.frames;
        const id = setInterval(() => {
          for (let k = 0; k < 4; k++) {
            const a = Math.random() * 6.3;
            g.fight.shot(
              {
                type: 'shot',
                who: k,
                weapon: k % 2 ? 'shotgun' : 'smg',
                from: [0, 4.6, 0],
                rays: Array.from({ length: k % 2 ? 10 : 1 }, () => ({
                  to: [Math.cos(a) * 21.9 + Math.random(), 1 + Math.random() * 8, Math.sin(a) * 21.9 + Math.random()],
                  normal: [-Math.sign(Math.cos(a)), 0, 0],
                  hit: null,
                  head: false,
                })),
              },
              0,
            );
            g.sound.shot(k ? [0, 4.6, 0] : null, k % 2 ? 'shotgun' : 'smg');
          }
          most = Math.max(most, g.sound.meter().voices);
          if (performance.now() - t > 10000) {
            clearInterval(id);
            ok([(g.frames - n) / 10, most]);
          }
        }, 150);
      }),
  );
  console.log(`${busy.toFixed(0)} con los cuatro disparando`);
  if (busy < 55) fail('los disparos lo hacen ir lento');
  if (voices > 24) fail(`${voices} sonidos a la vez`);
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForTimeout(200);
  if (await page.evaluate(() => document.body.classList.contains('playing'))) fail('no se pausa');
  // Con el volumen a cero no suena nada, y se recuerda al recargar.
  await page.click('[data-page=options]');
  await page.click('[data-page=tuning]');
  await page.locator('#volume').fill('0');
  await page.click('#tuning .back');
  await page.click('#options .back');
  await page.waitForTimeout(1300);
  await page.click('#play');
  await page.waitForTimeout(500);
  await page.mouse.down();
  await page.waitForTimeout(30);
  await page.mouse.up();
  const mute = await hear(300);
  if (mute > 1e-6) fail(`a cero suena a ${mute}`);
  await page.reload();
  if ((await page.inputValue('#volume')) !== '0') fail('el volumen no se guarda');
  console.log(
    `ambiente ${calmly.toFixed(3)} · disparos ${bangs.map(v => v.toFixed(2)).join(', ')} · ${voices} a la vez como mucho · a cero ${mute.toFixed(3)}`,
  );
} finally {
  await browser.close();
}
console.log(bad ? `${bad} fallos` : 'Todo bien');
process.exitCode = bad ? 1 : 0;
