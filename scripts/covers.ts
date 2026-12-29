/** Las imágenes de la portada, hechas con el propio juego: node scripts/covers.ts. Antes, npm run build. Después, su huella en assets/LICENCIAS.md. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import type { MapName } from '../sim/maps.ts';
import { levelAt } from '../sim/place.ts';
import type { Place } from '../sim/place.ts';
import { start } from './start.ts';

type Mob = {
  body: { pos: number[]; vel: number[]; ground: boolean };
  before: number[];
  mind: unknown;
  look: number;
};
type Hook = {
  game: { fighters: Mob[] };
  match: { phase: string };
  fight: { hands: { render(): void } };
  camera: { fov: number; updateProjectionMatrix(): void };
  look(at: number[], yaw: number, pitch: number): void;
};
const root = join(import.meta.dirname, '..'),
  place = JSON.parse(readFileSync(join(root, 'assets/valencia.json'), 'utf8')) as Place;
/** Desde dónde se mira. El menú va a la izquierda: lo que importa, en el centro y a la derecha. */
const VIEWS: Record<MapName, { at: number[]; yaw: number }> = {
  hall: { at: [-14, 0, 16], yaw: -0.75 },
  valencia: { at: [-3, levelAt(place, -3, -38) + 0.01, -38], yaw: 3 },
};
/** Los soldados: a cuántos metros, cuánto a la derecha y cuánto se giran respecto a la cámara. */
const MEN = [
  [3.4, 1.5, -0.3],
  [8, 5, 0.3],
] as const;

const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu'] });
try {
  mkdirSync(join(root, 'assets/cover'), { recursive: true });
  for (const [name, view] of Object.entries(VIEWS)) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await page.addInitScript(m => localStorage.setItem('arena.map', m), name);
    await page.goto(pathToFileURL(join(root, 'dist/arena.html')).href);
    await start(page);
    await page.addStyleTag({ content: 'body > :not(canvas) { display: none !important; }' });
    await page.evaluate(
      ({ at, yaw, men }) => {
        const g = (window as unknown as { arena: Hook }).arena;
        // Sin ratón cogido, la partida está en pausa y nadie se mueve.
        document.exitPointerLock();
        g.fight.hands.render = () => {};
        g.look(at, yaw, 0.1);
        g.camera.fov = 52;
        g.camera.updateProjectionMatrix();
        g.game.fighters.slice(1).forEach((f, i) => {
          const m = men[i],
            [ahead, right, turn] = m ?? [0, 0, 0],
            spot = [
              at[0]! - Math.sin(yaw) * ahead + Math.cos(yaw) * right,
              m ? at[1]! : -50,
              at[2]! - Math.cos(yaw) * ahead - Math.sin(yaw) * right,
            ];
          f.mind = null;
          f.body.ground = true;
          f.body.vel.fill(0);
          f.body.pos.splice(0, 3, ...spot);
          f.before = [...spot];
          f.look = yaw + Math.PI + turn;
        });
      },
      { ...view, men: MEN },
    );
    await page.waitForTimeout(1500);
    // El propio navegador la guarda en webp.
    const png = (await page.screenshot()).toString('base64'),
      webp = await page.evaluate(async data => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const c = document.createElement('canvas');
        c.width = image.width;
        c.height = image.height;
        c.getContext('2d')!.drawImage(image, 0, 0);
        return c.toDataURL('image/webp', 0.8).split(',')[1]!;
      }, png);
    writeFileSync(join(root, `assets/cover/${name}.webp`), Buffer.from(webp, 'base64'));
    console.log(`${name}: ${((webp.length * 0.75) / 1e3).toFixed(0)} KB`);
    await page.close();
  }
} finally {
  await browser.close();
}
