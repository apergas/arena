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
type Game = { body: { pos: number[]; vel: number[]; ground: boolean; launched: number }; yaw: number; look(at: number[], yaw: number, pitch: number): void };
try {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  page.on('pageerror', e => fail(e.message)); page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') fail(m.text()); });
  await page.goto(url); await page.waitForTimeout(600); await page.screenshot({ path: join(dir, 'menu.png') });
  const see = () => page.evaluate(() => { const g = (window as unknown as { arena: Game }).arena; return { pos: [...g.body.pos], speed: Math.hypot(g.body.vel[0]!, g.body.vel[2]!), yaw: g.yaw }; });
  const go = (at: number[], yaw: number, pitch = 0) => page.evaluate(([a, y, p]) => (window as unknown as { arena: Game }).arena.look(a as number[], y as number, p as number), [at, yaw, pitch]);
  await page.click('#play'); await page.waitForTimeout(300);
  if (!await page.evaluate(() => document.body.classList.contains('playing'))) fail('no empieza al pulsar Jugar');
  await go([-20, 0, 14.9], -Math.PI / 2); await page.keyboard.down('KeyW'); await page.waitForTimeout(500); const a = await see(); if (a.speed < 9) fail(`W no corre: ${a.speed}`);
  await page.keyboard.down('Space'); await page.waitForTimeout(1400); const b = await see(); if (b.speed < 11) fail(`encadenar saltos no acelera: ${b.speed}`); await page.screenshot({ path: join(dir, 'corriendo.png') });
  await page.keyboard.up('KeyW'); await page.keyboard.up('Space');
  const y0 = (await see()).yaw; await page.mouse.move(700, 400); await page.mouse.move(900, 400, { steps: 5 }); if (Math.abs((await see()).yaw - y0) < .05) fail('el ratón no gira la vista');
  await go([13.3, .05, 10.5], -Math.PI / 2, -.2); await page.waitForTimeout(500); await page.screenshot({ path: join(dir, 'plataforma.png') }); await page.waitForTimeout(1300);
  const c = await see(); if (Math.abs(c.pos[1]! - 6) > .05) fail(`la plataforma no sube al balcón: ${c.pos}`);
  for (const [name, at, yaw, pitch] of [['suelo', [-14, 0, 9], -.9, 0], ['balcon-bajo', [-13, 3, -19], -2.3, -.1], ['balcon-alto', [20, 6, 5], 1.3, -.3], ['centro', [0, 3, 3], .4, 0]] as const) { await go([...at], yaw, pitch); await page.waitForTimeout(250); await page.screenshot({ path: join(dir, `${name}.png`) }); }
  const rate = await page.evaluate(() => new Promise<number>(ok => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t > 2000) ok(n / 2); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  console.log(`${rate.toFixed(0)} imágenes por segundo a 1600×900; saltando, ${(b.speed * 3.6).toFixed(0)} km/h`); if (rate < 55) fail('va lento');
  await page.keyboard.press('KeyR'); await page.evaluate(() => document.exitPointerLock()); await page.waitForTimeout(200); if (await page.evaluate(() => document.body.classList.contains('playing'))) fail('no se pausa');
} finally { await browser.close(); }
console.log(bad ? `${bad} fallos` : 'Todo bien'); process.exitCode = bad ? 1 : 0;
