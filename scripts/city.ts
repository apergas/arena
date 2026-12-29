/** Juega en Valencia en el juego de verdad y hace capturas desde los sitios de las fotos: node scripts/city.ts <carpeta> */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { enter, start } from './start.ts';
import { levelAt } from '../sim/place.ts';
import type { Place } from '../sim/place.ts';

const place = JSON.parse(readFileSync(join(import.meta.dirname, '../assets/valencia.json'), 'utf8')) as Place;
/** Un sitio sobre el suelo que haya ahí: el centro de la plaza está hundido y l'Almoina, en alto. */
const on = (x: number, z: number): number[] => [x, levelAt(place, x, z) + 0.01, z];
const dir = process.argv[2] ?? 'dist/capturas';
mkdirSync(dir, { recursive: true });
type Mob = {
  body: { pos: number[]; vel: number[] };
  before: number[];
  mind: unknown;
  dead: number;
  health: number;
  look: number;
};
type Hook = {
  world: { name: string };
  match: { phase: string; left: number };
  game: { fighters: Mob[] };
  me: Mob;
  frames: number;
  camera: { fov: number };
  look(at: number[], yaw: number, pitch: number): void;
  sound: { meter(): { peak: number } };
};
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu'] });
let bad = 0;
const fail = (what: string): void => {
  bad++;
  console.log('MAL', what);
};
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', e => fail(e.message));
  page.on('console', m => {
    // La música del menú intenta sonar al abrir, y el navegador avisa de que aún no puede.
    if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('AudioContext was not allowed'))
      fail(m.text());
  });
  const url = pathToFileURL(join(import.meta.dirname, '../dist/arena.html')).href;
  await page.goto(url);
  // Primero la nave: así se prueba también el cambio de mapa, con lo común ya leído.
  await enter(page);
  await page.click('[data-page=options]');
  await page.click('[value=hall]');
  await page.click('#options .back');
  await start(page);
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForTimeout(1400);
  await page.click('#leave');
  await page.click('[data-page=options]');
  await page.click('[value=valencia]');
  if (!(await page.textContent('#menu'))?.includes('OpenStreetMap contributors')) fail('faltan los créditos');
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(dir, 'valencia-menu.png') });
  await page.click('#options .back');
  const starting = start(page);
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(dir, 'valencia-cargando.png') });
  const swap = await starting;
  if ((await page.evaluate(() => (window as unknown as { arena: Hook }).arena.world.name)) !== 'valencia')
    fail('no se cambia de mapa');
  // Al recargar se recuerda, y se puede jugar en menos de cinco segundos.
  await page.evaluate(() => document.exitPointerLock());
  await page.reload();
  if (!(await page.isChecked('[value=valencia]'))) fail('no se recuerda el mapa');
  const ready = await start(page);
  if (ready > 5) fail(`tarda ${ready.toFixed(1)} s`);
  await page.waitForTimeout(3600);
  await page.screenshot({ path: join(dir, 'valencia-salida.png') });
  const calm = () =>
    page.evaluate(
      spots => {
        const g = (window as unknown as { arena: Hook }).arena;
        g.match.phase = 'play';
        g.match.left = 300;
        g.me.dead = 0;
        g.me.health = 100;
        g.game.fighters.slice(1).forEach((f, i) => {
          f.mind = null;
          f.dead = 0;
          const at = spots[i]!;
          f.body.pos.splice(0, 3, ...at);
          f.before = [...at];
          f.look = Math.PI;
        });
      },
      [on(-6, 12), on(-3, 12), on(0, 12)],
    );
  await calm();
  const views = [
    ['plaza-sur', on(-6, -36), Math.PI, 0.12],
    ['puerta', on(-18, 8), -2.45, 0.16],
    ['basilica', on(-14, -6), -1.9, 0.12],
    ['norte', on(-4, 20), 0, 0.1],
    ['micalet', on(-24, -30), 3.0, 0.16],
    ['almoina', on(62, -9), -2.6, 0.05],
    ['museo', on(63, 1), -2, 0],
    ['girola', on(24, 24), -2.3, 0.15],
    ['bajada', on(-34, 4), -1.3, -0.12],
    ['jardin', on(-34, -30), 1.3, -0.05],
    ['arco', on(22, 23), -1.55, 0.1],
    ['calle', on(-58, 50), -2.6, 0.05],
    ['foto2', on(-26, -4), -2.35, 0.2],
    ['foto3', on(-9, -52), Math.PI, 0.14],
    ['foto4', [-20, 14, -22], -2.45, 0.05],
    ['foto7', on(8, -32), -3.0, 0.16],
    ['foto5', on(-2, -40), 2.98, 0.1],
    ['apostoles', on(-9, 27), -2.4, 0.3],
    ['fuente', on(-9, -33), Math.PI + 0.1, -0.02],
    ['palau', on(-40, -36), 1.55, 0.15],
    ['torre', on(-14, 24), 2.75, 0.5],
  ] as const;
  for (const [name, at, yaw, pitch] of views) {
    await page.evaluate(
      ([a, y, p]) => (window as unknown as { arena: Hook }).arena.look(a as number[], y as number, p as number),
      [[...at], yaw, pitch] as const,
    );
    await page.waitForTimeout(150);
    await page.screenshot({ path: join(dir, `valencia-${name}.png`) });
  }
  // Se oye la calle, y más el agua junto a la fuente que en una bocacalle.
  const hear = async (at: number[]): Promise<number[]> => {
    await page.evaluate(a => (window as unknown as { arena: Hook }).arena.look(a, 0, 0), at);
    await page.waitForTimeout(400);
    return page.evaluate(
      () =>
        new Promise<number[]>(ok => {
          const g = (window as unknown as { arena: Hook }).arena;
          const heard: number[] = [];
          const f = (): void => {
            if (heard.push(g.sound.meter().peak) === 20) ok(heard);
            else requestAnimationFrame(f);
          };
          f();
        }),
    );
  };
  // Las voces de la calle suben y bajan, y el agua no: se escucha doce veces en cada sitio, alternando, y se compara el cuarto más callado. Junto a la fuente da entre 1,3 y 1,5 veces más; sin agua daría 1.
  const near: number[] = [],
    away: number[] = [],
    quiet = (l: number[]): number => l.sort((a, b) => a - b)[l.length >> 2]!;
  for (let k = 0; k < 12; k++) {
    near.push(...(await hear(on(-8, -10))));
    away.push(...(await hear(on(-58, 50))));
  }
  const beside = quiet(near),
    apart = quiet(away);
  if (!(beside > apart * 1.15 && apart > 0.002 && beside < 0.3))
    fail(`suena ${beside.toFixed(3)} junto a la fuente y ${apart.toFixed(3)} lejos`);
  // Se corre de verdad, se dispara a un edificio y al cielo.
  await page.evaluate(a => (window as unknown as { arena: Hook }).arena.look(a, Math.PI, 0), on(-4, 12));
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(700);
  const v = await page.evaluate(() => {
    const b = (window as unknown as { arena: Hook }).arena.me.body.vel;
    return Math.hypot(b[0]!, b[2]!);
  });
  await page.keyboard.up('KeyW');
  if (v < 9) fail(`corre a ${v}`);
  await page.evaluate(a => (window as unknown as { arena: Hook }).arena.look(a, -1.5, 0), on(16, 0));
  await page.waitForTimeout(150);
  await page.mouse.down();
  await page.waitForTimeout(500);
  await page.mouse.up();
  await page.screenshot({ path: join(dir, 'valencia-tiro.png') });
  // Diez segundos dando vueltas en la plaza, con los rivales a la vista y disparando.
  await page.mouse.down();
  const [rate, gap] = await page.evaluate(
    spot =>
      new Promise<[number, number]>(ok => {
        const g = (window as unknown as { arena: Hook }).arena,
          t = performance.now(),
          n = g.frames;
        let last = t,
          worst = 0;
        const f = (now: number): void => {
          worst = Math.max(worst, now - last);
          last = now;
          const k = (now - t) / 10000;
          g.look(spot, k * Math.PI * 2, 0.05);
          if (k > 1) ok([(g.frames - n) / 10, worst]);
          else requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      }),
    on(-6, -10),
  );
  await page.mouse.up();
  if (rate < 55) fail('va lento');
  console.log(`fondo: ${beside.toFixed(3)} junto a la fuente, ${apart.toFixed(3)} en la calle`);
  console.log(
    `Valencia: ${rate.toFixed(0)} imágenes por segundo, la más lenta ${gap.toFixed(0)} ms; lista en ${ready.toFixed(1)} s; cambiar de mapa, ${swap.toFixed(1)} s`,
  );
} finally {
  await browser.close();
}
console.log(bad ? `${bad} fallos` : 'Todo bien');
process.exitCode = bad ? 1 : 0;
