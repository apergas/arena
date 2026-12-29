/** Mira una partida entera en el juego de verdad y dice cuál fue su peor segundo: node scripts/pace.ts [valencia]. Dura lo que la partida, algo más de un minuto. */
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

type Hook = {
  match: { phase: string; left: number };
  game: { fighters: { kills: number; mind: unknown }[] };
  me: { mind: unknown; look: number };
  yaw: number;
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
  await page.goto(pathToFileURL(join(import.meta.dirname, '../dist/arena.html')).href);
  await page.waitForSelector('#play:enabled', { timeout: 20000 });
  await page.click('[data-page=options]');
  if (process.argv[2] === 'valencia') await page.click('[value=valencia]');
  await page.click('text=Difícil');
  await page.click('#options .back');
  await page.click('#play');
  const seen = await page.evaluate(
    () =>
      new Promise<{ times: number[]; kills: number; over: boolean }>(ok => {
        const g = (window as unknown as { arena: Hook }).arena,
          times: number[] = [],
          start = performance.now();
        // El sitio del jugador lo lleva un bot, y la vista gira con él.
        g.me.mind = structuredClone(g.game.fighters[1]!.mind);
        const frame = (now: number): void => {
          times.push(now);
          const turn = g.me.look - g.yaw;
          dispatchEvent(
            new MouseEvent('mousemove', {
              movementX:
                -Math.atan2(Math.sin(turn), Math.cos(turn)) /
                (Number(document.querySelector<HTMLInputElement>('#sens')!.value) * 0.0022),
            }),
          );
          const over = g.match.phase === 'end';
          if (over || now - start > 330e3) ok({ times, kills: g.game.fighters.reduce((n, f) => n + f.kills, 0), over });
          else requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
      }),
  );
  const { times, kills, over } = seen,
    long = (times.at(-1)! - times[0]!) / 1000;
  let worst = Infinity,
    at = 0,
    gap = 0;
  // Cualquier segundo, no solo los que empiezan en punto.
  for (let i = 0, j = 0; i < times.length; i++) {
    if (i) gap = Math.max(gap, times[i]! - times[i - 1]!);
    while (j < times.length && times[j]! < times[i]! + 1000) j++;
    if (j === times.length) break;
    if (j - i < worst) {
      worst = j - i;
      at = (times[i]! - times[0]!) / 1000;
    }
  }
  console.log(
    `partida de ${long.toFixed(0)} s con ${kills} bajas: ${(times.length / long).toFixed(0)} imágenes por segundo de media; el peor segundo, ${worst} (en el ${at.toFixed(0)}); la imagen más lenta, ${gap.toFixed(0)} ms`,
  );
  if (!over) fail('la partida no acaba');
  if (worst < 50) fail('hay un segundo que va lento');
} finally {
  await browser.close();
}
console.log(bad ? `${bad} fallos` : 'Todo bien');
process.exitCode = bad ? 1 : 0;
