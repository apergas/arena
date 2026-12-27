/** Abre el juego de verdad, lo maneja con teclado y ratón y hace capturas: node scripts/look.ts <carpeta> */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const dir = process.argv[2] ?? 'dist/capturas'; mkdirSync(dir, { recursive: true });
const url = pathToFileURL(join(import.meta.dirname, '../dist/arena.html')).href;
// El Chromium recortado que se usa por defecto no sabe coger el ratón.
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu'] });
let bad = 0; const fail = (what: string): void => { bad++; console.log('MAL', what); };
type Mob = { body: { pos: number[]; vel: number[] }; before: number[]; look: number; pitch: number; health: number; dead: number; kills: number; mind: unknown };
type Hook = { game: { fighters: Mob[] }; me: Mob; yaw: number; look(at: number[], yaw: number, pitch: number): void };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', e => fail(e.message)); page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') fail(m.text()); });
  await page.goto(url); await page.waitForTimeout(600); await page.screenshot({ path: join(dir, 'menu.png') });
  const see = () => page.evaluate(() => { const g = (window as unknown as { arena: Hook }).arena, it = g.game.fighters[1]!; return { pos: [...g.me.body.pos], speed: Math.hypot(g.me.body.vel[0]!, g.me.body.vel[2]!), yaw: g.yaw, health: g.me.health, kills: g.me.kills, bot: it.health, dead: it.dead }; });
  const go = (at: number[], yaw: number, pitch = 0) => page.evaluate(([a, y, p]) => (window as unknown as { arena: Hook }).arena.look(a as number[], y as number, p as number), [at, yaw, pitch]);
  /** Quita la cabeza al bot, para probar lo demás sin que dispare, y lo deja donde se diga. */
  const pin = (at: number[], look: number) => page.evaluate(([a, l]) => { const it = (window as unknown as { arena: Hook }).arena.game.fighters[1]!; it.mind = null; it.dead = 0; it.health = 100; it.look = l as number; it.body.pos.splice(0, 3, ...a as number[]); it.before = [...a as number[]]; }, [at, look]);
  const shot = (name: string) => page.screenshot({ path: join(dir, `${name}.png`) });
  await page.click('#play'); await page.waitForTimeout(300);
  if (!await page.evaluate(() => document.body.classList.contains('playing'))) fail('no empieza al pulsar Jugar');
  await pin([20, 6.01, 0], 0);
  await go([-20, 0, 14.9], -Math.PI / 2); await page.keyboard.down('KeyW'); await page.waitForTimeout(500); const a = await see(); if (a.speed < 9) fail(`W no corre: ${a.speed}`);
  await page.keyboard.down('Space'); await page.waitForTimeout(1400); const b = await see(); if (b.speed < 11) fail(`encadenar saltos no acelera: ${b.speed}`); await page.screenshot({ path: join(dir, 'corriendo.png') });
  await page.keyboard.up('KeyW'); await page.keyboard.up('Space');
  const y0 = (await see()).yaw; await page.mouse.move(700, 400); await page.mouse.move(900, 400, { steps: 5 }); if (Math.abs((await see()).yaw - y0) < .05) fail('el ratón no gira la vista');
  await go([13.3, .05, 10.5], -Math.PI / 2, -.2); await page.waitForTimeout(500); await page.screenshot({ path: join(dir, 'plataforma.png') }); await page.waitForTimeout(1300);
  const c = await see(); if (Math.abs(c.pos[1]! - 6) > .05) fail(`la plataforma no sube al balcón: ${c.pos}`);
  // Pistola: contra un bot quieto a cinco metros, al pecho.
  await go([0, 3.01, 4], 0, -.1); await pin([0, 3.01, -1], Math.PI * .85); await page.waitForTimeout(250); await shot('rival');
  await page.mouse.down(); await page.waitForTimeout(25); await shot('disparo'); await page.mouse.up(); await page.waitForTimeout(150); const h = await see(); if (h.bot !== 75) fail(`un tiro al pecho deja ${h.bot}`);
  for (let k = 0; k < 3; k++) { await page.mouse.down(); await page.waitForTimeout(40); await page.mouse.up(); await page.waitForTimeout(170); } await shot('baja');
  const e = await see(); if (e.kills !== 1 || !e.dead) fail(`cuatro tiros no eliminan: ${JSON.stringify(e)}`);
  await go([0, 3.01, 4], Math.PI / 2, -.4); await page.mouse.down(); await page.waitForTimeout(1000); await page.mouse.up(); await shot('agujeros');
  // Dificultad: se pone desde el menú, y el bot vuelve a jugar.
  await page.evaluate(() => document.exitPointerLock()); await page.waitForTimeout(1500); await page.evaluate(() => { const it = (window as unknown as { arena: Hook }).arena.game.fighters[1]!; it.mind = {}; });
  await page.click('text=Difícil'); await shot('menu'); await page.click('#play'); await page.waitForTimeout(300); await page.evaluate(() => { const g = (window as unknown as { arena: Hook }).arena; g.game.fighters[1]!.body.pos.splice(0, 3, 0, 3.01, -8); g.game.fighters[1]!.look = Math.PI; g.game.fighters[1]!.dead = 0; });
  await go([0, 3.01, 4], 0, 0); let hurt = 0; for (let k = 0; k < 60 && !hurt; k++) { await page.waitForTimeout(100); if ((await see()).health < 100) { hurt = 1; await shot('herido'); } } if (!hurt) fail('el bot no acierta en seis segundos a quien se queda quieto');
  const rate = await page.evaluate(() => new Promise<number>(ok => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t > 2000) ok(n / 2); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  console.log(`${rate.toFixed(0)} imágenes por segundo a 1600×900; saltando, ${(b.speed * 3.6).toFixed(0)} km/h`); if (rate < 55) fail('va lento');
  await page.evaluate(() => document.exitPointerLock()); await page.waitForTimeout(200); if (await page.evaluate(() => document.body.classList.contains('playing'))) fail('no se pausa');
} finally { await browser.close(); }
console.log(bad ? `${bad} fallos` : 'Todo bien'); process.exitCode = bad ? 1 : 0;
