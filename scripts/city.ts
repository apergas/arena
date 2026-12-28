/** Juega en Valencia en el juego de verdad y hace capturas desde los sitios de las fotos: node scripts/city.ts <carpeta> */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const dir = process.argv[2] ?? 'dist/capturas'; mkdirSync(dir, { recursive: true });
type Mob = { body: { pos: number[]; vel: number[] }; before: number[]; mind: unknown; dead: number; health: number; look: number };
type Hook = { world: { name: string }; match: { phase: string; left: number }; game: { fighters: Mob[] }; me: Mob; frames: number; camera: { fov: number }; look(at: number[], yaw: number, pitch: number): void; sound: { meter(): { peak: number } } };
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu'] }); let bad = 0; const fail = (what: string): void => { bad++; console.log('MAL', what); };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } }); page.on('pageerror', e => fail(e.message)); page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') fail(m.text()); });
  const url = pathToFileURL(join(import.meta.dirname, '../dist/arena.html')).href; await page.goto(url); await page.waitForSelector('#play:enabled', { timeout: 20000 });
  const before = Date.now(); await page.click('text=Valencia >> nth=0'); await page.evaluate(() => new Promise<void>(ok => requestAnimationFrame(() => requestAnimationFrame(() => ok())))); const swap = (Date.now() - before) / 1000;
  if (await page.evaluate(() => (window as unknown as { arena: Hook }).arena.world.name) !== 'valencia') fail('no se cambia de mapa'); if (!(await page.textContent('#menu'))?.includes('OpenStreetMap contributors')) fail('faltan los créditos'); await page.screenshot({ path: join(dir, 'valencia-menu.png') });
  // Al recargar se recuerda, y se puede jugar en menos de cinco segundos.
  const opened = Date.now(); await page.reload(); await page.waitForSelector('#play:enabled'); const ready = (Date.now() - opened) / 1000; if (ready > 5) fail(`tarda ${ready.toFixed(1)} s`); if (!await page.isChecked('[value=valencia]')) fail('no se recuerda el mapa');
  await page.click('#play'); await page.waitForTimeout(3600); await page.screenshot({ path: join(dir, 'valencia-salida.png') });
  const calm = () => page.evaluate(() => { const g = (window as unknown as { arena: Hook }).arena; g.match.phase = 'play'; g.match.left = 300; g.me.dead = 0; g.me.health = 100; g.game.fighters.slice(1).forEach((f, i) => { f.mind = null; f.dead = 0; const at = [-6 + i * 3, .01, 12]; f.body.pos.splice(0, 3, ...at); f.before = [...at]; f.look = Math.PI; }); });
  await calm(); const views = [['plaza-sur', [-6, .01, -36], Math.PI, .12], ['puerta', [-18, .01, 8], -2.45, .16], ['basilica', [-14, .01, -6], -1.9, .12], ['norte', [-4, .01, 20], 0, .1], ['micalet', [-24, .01, -30], 3.0, .16], ['almoina', [52, .01, -20], Math.PI, .05], ['jardin', [-34, .01, -30], 1.3, -.05], ['arco', [22, .01, 23], -1.55, .1], ['calle', [-52, .01, 48], -2.6, .05], ['foto2', [-26, .01, -4], -2.35, .2], ['foto3', [-9, .01, -52], Math.PI, .14], ['foto4', [-20, 14, -22], -2.45, .05], ['foto7', [8, .01, -32], -3.0, .16], ['foto5', [-2, .01, -40], 2.98, .1], ['apostoles', [-9, .01, 27], -2.4, .3], ['fuente', [-9, .01, -33], Math.PI + .1, -.02], ['palau', [-40, .01, -36], 1.55, .15], ['torre', [-14, .01, 24], 2.75, .5]] as const;
  for (const [name, at, yaw, pitch] of views) { await page.evaluate(([a, y, p]) => (window as unknown as { arena: Hook }).arena.look(a as number[], y as number, p as number), [[...at], yaw, pitch]); await page.waitForTimeout(150); await page.screenshot({ path: join(dir, `valencia-${name}.png`) }); }
  // Se oye la calle, y más el agua junto a la fuente que en una bocacalle.
  const hear = async (at: number[]): Promise<number[]> => { await page.evaluate(a => (window as unknown as { arena: Hook }).arena.look(a, 0, 0), at); await page.waitForTimeout(400); return page.evaluate(() => new Promise<number[]>(ok => { const g = (window as unknown as { arena: Hook }).arena; const heard: number[] = []; const f = (): void => { if (heard.push(g.sound.meter().peak) === 20) ok(heard); else requestAnimationFrame(f); }; f(); })); };
  // Las voces de la calle suben y bajan, y el agua no: se escucha doce veces en cada sitio, alternando, y se compara el cuarto más callado. Junto a la fuente da entre 1,3 y 1,5 veces más; sin agua daría 1.
  const near: number[] = [], away: number[] = [], quiet = (l: number[]): number => l.sort((a, b) => a - b)[l.length >> 2]!; for (let k = 0; k < 12; k++) { near.push(...await hear([-8, .01, -10])); away.push(...await hear([-52, .01, 48])); } const beside = quiet(near), apart = quiet(away); if (!(beside > apart * 1.15 && apart > .002 && beside < .3)) fail(`suena ${beside.toFixed(3)} junto a la fuente y ${apart.toFixed(3)} lejos`);
  // Se corre de verdad, se dispara a un edificio y al cielo.
  await page.evaluate(() => (window as unknown as { arena: Hook }).arena.look([-4, .01, 12], Math.PI, 0)); await page.keyboard.down('KeyW'); await page.waitForTimeout(700); const v = await page.evaluate(() => { const b = (window as unknown as { arena: Hook }).arena.me.body.vel; return Math.hypot(b[0]!, b[2]!); }); await page.keyboard.up('KeyW'); if (v < 9) fail(`corre a ${v}`);
  await page.evaluate(() => (window as unknown as { arena: Hook }).arena.look([16, .01, 0], -1.5, 0)); await page.waitForTimeout(150); await page.mouse.down(); await page.waitForTimeout(500); await page.mouse.up(); await page.screenshot({ path: join(dir, 'valencia-tiro.png') });
  // Diez segundos dando vueltas en la plaza, con los rivales a la vista y disparando.
  await page.mouse.down(); const [rate, gap] = await page.evaluate(() => new Promise<[number, number]>(ok => { const g = (window as unknown as { arena: Hook }).arena, t = performance.now(), n = g.frames; let last = t, worst = 0; const f = (now: number): void => { worst = Math.max(worst, now - last); last = now; const k = (now - t) / 10000; g.look([-6, .01, -10], k * Math.PI * 2, .05); if (k > 1) ok([(g.frames - n) / 10, worst]); else requestAnimationFrame(f); }; requestAnimationFrame(f); })); await page.mouse.up(); if (rate < 55) fail('va lento');
  console.log(`fondo: ${beside.toFixed(3)} junto a la fuente, ${apart.toFixed(3)} en la calle`);
  console.log(`Valencia: ${rate.toFixed(0)} imágenes por segundo, la más lenta ${gap.toFixed(0)} ms; lista en ${ready.toFixed(1)} s; cambiar de mapa, ${swap.toFixed(1)} s`);
} finally { await browser.close(); }
console.log(bad ? `${bad} fallos` : 'Todo bien'); process.exitCode = bad ? 1 : 0;
