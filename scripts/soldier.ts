/** Mide al soldado en el juego de verdad y le hace capturas: node scripts/soldier.ts <carpeta> */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import { start } from './start.ts';

const dir = process.argv[2] ?? 'dist/capturas';
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu'] });
let bad = 0;
const fail = (what: string): void => {
  bad++;
  console.log('MAL', what);
};
type V3 = { x: number; y: number; z: number };
type Bone = { getWorldPosition(v: V3): V3; position: { clone(): V3 } };
type Body = { pos: number[]; vel: number[]; ground: boolean; air: number };
type Mob = {
  body: Body;
  before: number[];
  look: number;
  pitch: number;
  dead: number;
  mind: unknown;
  arms: { held: string };
};
type Hook = {
  game: { fighters: Mob[] };
  look(at: number[], yaw: number, pitch: number): void;
  fight: {
    soldier(id: number): {
      frame(f: Mob, at: number[] | null, dt: number): void;
      bone(n: string): Bone;
      die(): void;
      rise(): void;
      shoot(): void;
      flinch(h: boolean): void;
      muzzle(v: V3): V3;
    };
  };
};
interface Case {
  name: string;
  vel: [number, number, number];
  pitch?: number;
  air?: boolean;
  slip?: number;
  /** Sin nadie a la vista: corre con los brazos. */ calm?: boolean;
}
/** Las velocidades a las que van los bots; a 10 m/s solo corren al tirarse de un balcón. Mira hacia -z. `slip` es lo que puede resbalar el pie apoyado, en m/s. */
const CASES: Case[] = [
  { name: 'quieto', vel: [0, 0, 0], slip: 0.05 },
  { name: 'arriba', vel: [0, 0, 0], pitch: 1.2 },
  { name: 'abajo', vel: [0, 0, 0], pitch: -1.2 },
  { name: 'andando', vel: [0, 0, -1.5], slip: 0.3 },
  { name: 'trotando', vel: [0, 0, -5], slip: 0.5 },
  { name: 'corriendo', vel: [0, 0, -10], slip: 1.4 },
  { name: 'atras', vel: [0, 0, 5.5], slip: 0.6 },
  { name: 'izquierda', vel: [-5.5, 0, 0], slip: 0.6 },
  { name: 'derecha', vel: [5.5, 0, 0], slip: 0.6 },
  { name: 'diagonal', vel: [3.9, 0, -3.9], slip: 0.6 },
  { name: 'diagonal-atras', vel: [-3.9, 0, 3.9], slip: 0.6 },
  { name: 'ronda-facil', vel: [0, 0, -5.4], slip: 0.6, calm: true },
  { name: 'ronda-normal', vel: [0, 0, -6.6], slip: 0.7, calm: true },
  { name: 'ronda-dificil', vel: [0, 0, -7.8], slip: 0.8, calm: true },
  { name: 'pelea-facil', vel: [3.4, 0, 0], slip: 0.5 },
  { name: 'pelea-normal', vel: [4.8, 0, 0], slip: 0.5 },
  { name: 'pelea-dificil', vel: [6.2, 0, 0], slip: 0.7 },
  { name: 'saltando', vel: [0, 5, -10], air: true },
  { name: 'cayendo', vel: [0, -9, -10], air: true },
];
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
  page.on('pageerror', e => fail(e.message));
  await page.goto(pathToFileURL(join(import.meta.dirname, '../dist/arena.html')).href);
  await start(page);
  // En pausa: los soldados se mueven solo cuando se les dice.
  await page.evaluate(() => document.exitPointerLock());
  await page.addStyleTag({ content: 'body > :not(canvas) { display: none !important; }' });
  const view = (x: number, y: number, z: number, yaw: number, pitch: number) =>
    page.evaluate(
      ([a, w, p]) => (window as unknown as { arena: Hook }).arena.look(a as number[], w as number, p as number),
      [[x, y, z], yaw, pitch] as [number[], number, number],
    );
  // Los tres personajes, uno detrás de otro: el que toca, en el centro, y los demás lejos.
  for (const who of [1, 2, 3]) {
    await page.evaluate(who => {
      const g = (window as unknown as { arena: Hook }).arena;
      g.game.fighters.forEach((f, i) => {
        f.mind = null;
        const at = i === who ? [0, 0, 11] : [i * 6 - 15, 6, -20];
        if (i) {
          f.body.pos.splice(0, 3, ...at);
          f.before = [...at];
          f.body.vel = [0, 0, 0];
          f.body.ground = true;
          f.look = 0;
          f.dead = 0;
          f.pitch = 0;
        }
      });
    }, who);
    for (const held of ['pistol', 'shotgun'])
      for (const c of CASES) {
        const name = `${who}-${held === 'pistol' ? '' : 'largo-'}${c.name}`;
        const r = await page.evaluate(
          ({ vel, pitch, air, calm, held, who }) => {
            const { game, fight } = (window as unknown as { arena: Hook }).arena,
              f = game.fighters[who]!,
              s = fight.soldier(who),
              dt = 1 / 120,
              at = [0, 0, 11];
            s.rise();
            f.arms.held = held;
            f.body.vel = [...vel];
            f.pitch = pitch ?? 0;
            f.mind = calm ? { foe: null, last: null, age: 99 } : null;
            f.body.ground = !air;
            f.body.air = air ? 0.5 : 0;
            const feet = ['LeftToeBase', 'RightToeBase'].map(n => s.bone(n)),
              top = s.bone('Head'),
              end = s.bone('head_end'),
              where = (b: Bone): V3 => b.getWorldPosition(b.position.clone());
            const marks: { y: number; v: number }[] = [],
              head = { side: 0, low: 9, high: 0 };
            let was: V3[] | null = null;
            for (let k = 0; k < 480; k++) {
              if (!air) {
                at[0]! += vel[0]! * dt;
                at[2]! += vel[2]! * dt;
              }
              s.frame(f, at, dt);
              const now = feet.map(where);
              if (k > 120) {
                if (was)
                  now.forEach((p, i) => marks.push({ y: p.y, v: Math.hypot(p.x - was![i]!.x, p.z - was![i]!.z) / dt }));
                const a = where(top),
                  b = where(end),
                  mid = [(a.x + b.x) / 2 - at[0]!, (a.y + b.y) / 2 - at[1]!, (a.z + b.z) / 2 - at[2]!];
                head.side = Math.max(head.side, Math.abs(mid[0]!), Math.abs(mid[2]!));
                head.low = Math.min(head.low, mid[1]!);
                head.high = Math.max(head.high, mid[1]!);
              }
              was = now;
            }
            const floor = Math.min(...marks.map(m => m.y)),
              down = marks
                .filter(m => m.y < floor + 0.02)
                .map(m => m.v)
                .sort((a, b) => a - b);
            return { slip: down[down.length >> 1]!, floor, head };
          },
          { ...c, held, who },
        );
        console.log(
          `${name.padEnd(20)} resbala ${r.slip.toFixed(2)} m/s · pie más bajo ${r.floor.toFixed(3)} m · cabeza a ${r.head.side.toFixed(2)} m del eje, de ${r.head.low.toFixed(2)} a ${r.head.high.toFixed(2)} m`,
        );
        if (c.slip !== undefined && r.slip > c.slip) fail(`${name}: el pie resbala ${r.slip.toFixed(2)} m/s`);
        if (r.head.side > 0.3 || r.head.low < 1.56 || r.head.high > 2.06)
          fail(`${name}: la cabeza se sale de donde cuenta el impacto`);
        if (!c.air && (r.floor < -0.03 || r.floor > 0.06))
          fail(`${name}: el pie más bajo está a ${r.floor.toFixed(3)} m`);
        await view(2.4, 0, 9, 2.25, -0.18);
        await page.waitForTimeout(250);
        await page.screenshot({ path: join(dir, `soldado-${name}.png`) });
      }
    // Muerte: queda tumbado, ni hundido ni flotando.
    const death = await page.evaluate(who => {
      const { game, fight } = (window as unknown as { arena: Hook }).arena,
        f = game.fighters[who]!,
        s = fight.soldier(who);
      f.body.vel = [0, 0, 0];
      f.pitch = 0;
      f.body.ground = true;
      s.rise();
      s.frame(f, [0, 0, 11], 0.01);
      s.die();
      for (let k = 0; k < 400; k++) s.frame(f, null, 1 / 120);
      return ['Head', 'Hips', 'Spine', 'LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'LeftLeg', 'RightLeg'].map(
        n => {
          const b = s.bone(n);
          return [n, b.getWorldPosition(b.position.clone()).y] as const;
        },
      );
    }, who);
    for (const [n, y] of death) if (y < -0.02 || y > 0.35) fail(`al morir, ${n} queda a ${y.toFixed(2)} m`);
    await view(2.4, 0, 9, 2.25, -0.35);
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(dir, `soldado-${who}-muerto.png`) });
    console.log('muerte', who, death.map(([n, y]) => `${n} ${y.toFixed(2)}`).join(' · '));
  }
} finally {
  await browser.close();
}
console.log(bad ? `${bad} fallos` : 'Todo bien');
process.exitCode = bad ? 1 : 0;
