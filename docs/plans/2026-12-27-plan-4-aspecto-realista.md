# Aspecto realista: plan de implementación

> **Para quien lo ejecute:** se hace tarea a tarea con boost:executing-plans. Los pasos llevan casilla (`- [ ]`) para seguirlos.

**Objetivo:** el mismo juego con soldados, arma, mapa, luz y sonido realistas.

**Arquitectura:** los originales se preparan una vez con programas de Blender y el resultado se guarda en `assets/`. `esbuild` lo mete en `dist/arena.html`. Lo que se puede calcular sin pantalla (zancada, superficies, adornos, tomas de sonido) va en ficheros puros de `view/`, con pruebas en Node; el resto se comprueba en el navegador.

**Técnica:** TypeScript que Node ejecuta sin compilar, Three.js 0.188, Blender 5.3, esbuild, `node --test` y Playwright.

**Diseño:** [`../specs/2026-12-27-aspecto-realista.md`](../specs/2026-12-27-aspecto-realista.md)

## Reglas para todas las tareas

- `sim/` no se toca. Las 35 pruebas actuales siguen pasando sin cambiarlas. Excepción pedida por el usuario tras probarlo: velocidad y tamaño de los bots (`bot.ts`, `game.ts`, `move.ts`), con dos pruebas nuevas.
- 60 imágenes por segundo a 1600×900 con tres bots; `dist/arena.html`, 30 MB como mucho; 5 segundos hasta poder jugar.
- Nada se descarga sin permiso del usuario para esa lista. Solo CC0 o licencias que baste con citar.
- Los originales van a `assets/source/`, fuera de git. Todo fichero de `assets/` consta en `assets/LICENCIAS.md`.
- Los ficheros puros no importan Three.js ni recursos: Node no sabe leerlos.
- Solo sintaxis de TypeScript que se pueda borrar; imports con `.ts`. Identificadores en inglés; pantalla y documentos en español.
- `npm run check` antes de cada commit. Commits `[ARENA-F4-T<n>]: Imperative…`, sin atribución a la IA.
- El arte se da por bueno mirando capturas del juego, no solo porque pasen las pruebas.

## Ficheros

| Fichero | Qué hace |
|---|---|
| `assets/LICENCIAS.md` | Autor, página, licencia, fecha y huella de cada recurso |
| `scripts/blender/soldier.py`, `hands.py`, `light.py` | Preparan soldado, brazos, pistola y luz |
| `scripts/sculta.ts`, `scripts/sculta/*.sculta`, `view/props.ts` | Modelan las piezas rígidas y las colocan. Sustituyen a `items.py` |
| `view/assets.ts`, `view/files.d.ts` | Leen los recursos una vez y avisan del progreso o del fallo |
| `view/gait.ts` (puro) | De velocidad y mirada a mezcla de zancadas y giro de piernas |
| `view/soldier.ts` | Un soldado en pantalla |
| `view/hands.ts` | Brazos y pistola del jugador |
| `view/surface.ts` (puro) | De qué material es lo que se pisa o recibe un tiro |
| `view/effects.ts` | Humo, chispas, casquillos, polvo, sangre y agujeros |
| `view/dressing.ts` (puro) | Lista de adornos del mapa |
| `view/atlas.ts` (puro) | Reparto de las caras del mapa en la textura de luz |
| `view/takes.ts` (puro) | Elegir toma de sonido sin repetir la anterior |

---

### Tarea 1: recursos dentro del fichero único

**Ficheros:** crear `assets/LICENCIAS.md`, `view/assets.ts`, `view/files.d.ts`, `scripts/blender/soldier.py`, `tests/assets.test.ts`; cambiar `scripts/build.ts`, `view/index.html`, `view/style.css`, `view/main.ts` y `.gitignore`.

**Interfaces:**
- Da: `interface Kit { soldier: GLTF }`, que crece en las tareas 3, 5 y 6; `loadKit(progress: (part: number) => void): Promise<Kit>`.
- Da: `assets/soldier.glb`, con los clips `Idle_Loop`, `Walk_Loop`, `Jog_Fwd_Loop`, `Sprint_Loop`, `Jump_Start`, `Jump_Loop`, `Jump_Land`, `Pistol_Idle_Loop`, `Pistol_Shoot`, `Pistol_Aim_Up`, `Pistol_Aim_Neutral`, `Pistol_Aim_Down`, `Hit_Chest`, `Hit_Head` y `Death01`, y la máscara de equipo en `emissiveTexture`.

- [x] **Paso 1: escribir la prueba**

```ts fichero tests/assets.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '../assets');
const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter(f => f.isFile() && !f.name.startsWith('.')).map(f => join(f.parentPath, f.name).slice(root.length + 1)).filter(f => f !== 'LICENCIAS.md' && !f.startsWith('source/'));

test('todo recurso consta en LICENCIAS.md con la huella del fichero que hay', () => {
  const text = readFileSync(join(root, 'LICENCIAS.md'), 'utf8'); assert.ok(files.length > 0, 'no hay recursos');
  for (const f of files) { const line = text.split('\n').find(l => l.includes(`\`${f}\``)); assert.ok(line, `sin licencia: ${f}`); assert.ok(line.includes(createHash('sha256').update(readFileSync(join(root, f))).digest('hex').slice(0, 16)), `huella vieja: ${f}`); assert.match(line, /CC0|CC BY|Propio/); }
});

test('el soldado trae todos los movimientos y no pesa de más', () => {
  const b = readFileSync(join(root, 'soldier.glb')), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { animations: { name: string }[]; accessors: { count: number }[]; materials: { emissiveTexture?: object }[]; meshes: { primitives: { indices: number }[] }[] };
  const names = j.animations.map(a => a.name);
  for (const n of ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Jump_Start', 'Jump_Loop', 'Jump_Land', 'Pistol_Idle_Loop', 'Pistol_Shoot', 'Pistol_Aim_Up', 'Pistol_Aim_Neutral', 'Pistol_Aim_Down', 'Hit_Chest', 'Hit_Head', 'Death01']) assert.ok(names.includes(n), `falta ${n}`);
  const parts = j.meshes.flatMap(m => m.primitives); assert.ok(parts.reduce((n, p) => n + j.accessors[p.indices]!.count / 3, 0) <= 20000); assert.ok(j.materials.some(m => m.emissiveTexture), 'falta la máscara de equipo'); assert.ok(b.length < 4e6);
});
```

- [x] **Paso 2:** `node --test tests/assets.test.ts`. Debe fallar: no existe `assets/`.
- [x] **Paso 3:** pasar los dos programas de la prueba (aligerar y pasar animaciones) a `scripts/blender/soldier.py`, que se llama así: `blender -b --factory-startup -P scripts/blender/soldier.py -- assets/source assets/soldier.glb`. Cambios sobre la prueba:
  - Chaleco y casco se marcan en una textura, píxel a píxel. El plan decía por piezas y por vértices, pero la malla original es una sola pieza.
  - La malla ligera lleva textura nueva, proyectada desde la original: la de origen se astillaba al aligerarla.
  - La mano derecha se cierra sobre una empuñadura de 3 cm, y la izquierda, sobre la derecha, moviendo los vértices de los dedos alrededor de los nudillos.
  - Solo se guardan los clips de la lista, a 30 imágenes por segundo.
- [x] **Paso 4:** cargar los recursos.

```ts fichero view/files.d.ts
declare module '*.glb' { const data: Uint8Array<ArrayBuffer>; export default data; }
declare module '*.jpg' { const data: Uint8Array<ArrayBuffer>; export default data; }
declare module '*.hdr' { const data: Uint8Array<ArrayBuffer>; export default data; }
declare module '*.wav' { const data: Uint8Array<ArrayBuffer>; export default data; }
declare module '*.ogg' { const data: Uint8Array<ArrayBuffer>; export default data; }
```

```ts fichero view/assets.ts
/** Lee una vez todo lo que se dibuja y se oye. Va dentro del propio fichero del juego. */
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import soldier from '../assets/soldier.glb';

export interface Kit { soldier: GLTF }
export const bytes = (d: Uint8Array<ArrayBuffer>): ArrayBuffer => d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength);
const model = (d: Uint8Array<ArrayBuffer>): Promise<GLTF> => new GLTFLoader().parseAsync(bytes(d), '');

/** `progress` va de 0 a 1. Si algo falla, dice qué. */
export const loadKit = async (progress: (part: number) => void): Promise<Kit> => {
  const jobs = { soldier: () => model(soldier) }, names = Object.keys(jobs) as (keyof typeof jobs)[], kit: Partial<Kit> = {}; let done = 0;
  await Promise.all(names.map(async n => { try { kit[n] = await jobs[n](); } catch (e) { throw new Error(`No se ha podido cargar «${n}»`, { cause: e }); } progress(++done / names.length); }));
  return kit as Kit;
};
```

  En `scripts/build.ts`: `loader: { '.glb': 'binary', '.jpg': 'binary', '.hdr': 'binary', '.wav': 'binary', '.ogg': 'binary' }`, `format: 'esm'` y `<script type="module">` en `index.html`, porque `main.ts` pasa a esperar a `loadKit` antes de crear la escena. El botón «Jugar» sale desactivado, con el texto «Cargando 40 %». Si falla, `#note` enseña el mensaje del error.
- [x] **Paso 5:** `npm run check` y `npm run build`. Todo pasa y `arena.html` pesa menos de 8 MB. Con `soldier.glb` estropeado a propósito, el menú enseña «No se ha podido cargar «soldier»».
- [x] **Paso 6:** commit `[ARENA-F4-T1]: Load the models inside the single file`.

### Tarea 2: soldados que andan, corren y caen

**Ficheros:** crear `view/gait.ts`, `view/soldier.ts`, `tests/gait.test.ts` y `scripts/soldier.ts`; cambiar `view/fight.ts`, `view/main.ts` y `scripts/look.ts`.

**Interfaces:**
- Usa: `Kit` de `view/assets.ts`; `Fighter` de `sim/game.ts`.
- Da: `gait(vx, vz, look, back): Gait`.
- Da: `makeSoldier(kit, team: number): Soldier`, con `root: Group`, `frame(f: Fighter, at: Vec, dt: number): void`, `shoot(): void`, `flinch(head: boolean): void`, `die(): void`, `rise(): void`, `muzzle(out: Vector3): Vector3` y `bone(name: string): Object3D`.
- `fight.shot` recibe el aviso entero de `sim/`; `fight.reset()` quita los cuerpos al empezar otra partida. Quién cae y quién vuelve se sabe por `Fighter.dead`, sin avisos aparte.

- [x] **Paso 1: escribir la prueba**

```ts fichero tests/gait.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STRIDE, TOP_PACE, gait } from '../view/gait.ts';

const near = (a: number, b: number, e = 1e-6): void => assert.ok(Math.abs(a - b) < e, `${a} no es ${b}`);
/** Lo que avanza el pie apoyado por segundo con esa mezcla. */
const pace = (g: ReturnType<typeof gait>): number => Math.abs(g.beat) * (g.walk * STRIDE.walk + g.jog * STRIDE.jog + g.sprint * STRIDE.sprint);

test('los pies van a la velocidad del cuerpo, a cualquier paso', () => { for (const s of [.3, .975, 2, 5.357, 7, 8.25, 10, TOP_PACE]) near(pace(gait(0, -s, 0, false)), s); });
test('por encima del tope la zancada no se acelera más', () => near(pace(gait(0, -20, 0, false)), TOP_PACE));
test('las mezclas suman uno y quieto no da pasos', () => { for (const s of [0, .5, 3, 9]) { const g = gait(0, -s, 0, false); near(g.idle + g.walk + g.jog + g.sprint, 1); } const g = gait(0, 0, 0, false); near(g.idle, 1); near(g.beat, 0); });
test('las piernas giran hacia donde va', () => {
  near(gait(0, -10, 0, false).turn, 0); near(gait(-10, 0, 0, false).turn, Math.PI / 2); near(gait(10, 0, 0, false).turn, -Math.PI / 2);
  const b = gait(0, 10, 0, false); assert.equal(b.back, true); assert.ok(b.beat < 0); near(Math.sin(b.turn), 0);
  // Mirando a la izquierda (90°) y yendo a la izquierda, va de frente.
  near(gait(-10, 0, Math.PI / 2, false).turn, 0);
});
test('yendo justo de lado no cambia de adelante a atrás en cada paso', () => { for (const s of [-.3, .3]) { assert.equal(gait(-10, s, 0, false).back, false); assert.equal(gait(-10, s, 0, true).back, true); } });
```

- [x] **Paso 2:** `node --test tests/gait.test.ts`. Debe fallar: no existe `view/gait.ts`.
- [x] **Paso 3: escribirlo**

```ts fichero view/gait.ts
/** De cómo se mueve un cuerpo a cómo mueve las piernas. Sin pantalla. */
/** Metros por vuelta de cada animación, medidos en su versión con movimiento de raíz. */
export const STRIDE = { walk: .975 * 4 / 3, jog: 5.357 * 14 / 15, sprint: 8.25 * 2 / 3 };
const PACE = { walk: .975, jog: 5.357, sprint: 8.25 };
/** Más deprisa que esto casi siempre se va por el aire. */
export const TOP_PACE = 13;
export interface Gait { idle: number; walk: number; jog: number; sprint: number; /** Vueltas por segundo; negativas, hacia atrás. */ beat: number; /** Giro de las piernas respecto a la mirada; positivo, a la izquierda. */ turn: number; back: boolean }

/** `back` es lo que devolvió la vez anterior: evita dudar yendo justo de lado. */
export const gait = (vx: number, vz: number, look: number, back: boolean): Gait => {
  const s = Math.min(TOP_PACE, Math.hypot(vx, vz)), g: Gait = { idle: 0, walk: 0, jog: 0, sprint: 0, beat: 0, turn: 0, back: false };
  if (s < .05) { g.idle = 1; return g; }
  if (s < PACE.walk) { g.walk = s / PACE.walk; g.idle = 1 - g.walk; }
  else if (s < PACE.jog) { g.jog = (s - PACE.walk) / (PACE.jog - PACE.walk); g.walk = 1 - g.jog; }
  else { g.sprint = Math.min(1, (s - PACE.jog) / (PACE.sprint - PACE.jog)); g.jog = 1 - g.sprint; }
  g.beat = s / (g.walk * STRIDE.walk + g.jog * STRIDE.jog + g.sprint * STRIDE.sprint);
  const ahead = -vx * Math.sin(look) - vz * Math.cos(look), left = -vx * Math.cos(look) + vz * Math.sin(look), a = Math.atan2(left, ahead);
  g.back = Math.abs(a) > (back ? 1.25 : 1.9); g.turn = g.back ? a - Math.sign(a) * Math.PI : a; if (g.back) g.beat = -g.beat;
  return g;
};
```

- [x] **Paso 4:** `node --test tests/gait.test.ts`. Debe pasar.
- [x] **Paso 5: `view/soldier.ts`.** Cada clip se parte en piernas (`Hips`, `UpLeg`, `Leg`, `Foot`, `ToeBase`) y torso (lo demás). Por orden, en cada imagen:
  1. Piernas: los pesos de `gait` se suavizan a 12 por segundo. Andar, trotar y correr comparten fase, que avanza `beat * dt`; no usan el tiempo del mezclador. Al cargar se busca en cada uno en qué fase apoya el pie izquierdo y se corrige, para que casen.
  2. En el aire, tras 0,08 s, entra `Jump_Loop`; al caer a más de 6 m/s, `Jump_Land` durante 0,25 s.
  3. `Hips` gira `turn` alrededor de la vertical y `Spine02` recupera la orientación de apuntar, dejando un 15 % del vaivén de la carrera (nada, si va de lado).
  4. Altura de la mirada: mezcla de `Pistol_Aim_Up`, `Neutral` y `Down` según `pitch`, más un giro de torso y hombros con lo que falte.
  5. `shoot` y `flinch` se suman encima, solo en el torso.
  6. La raíz se gira `look + π`: el modelo mira hacia +Z y el juego, hacia -Z.
  - `die` lanza `Death01` a cuerpo entero, a 1,6 veces su velocidad. `rise` lo devuelve a la postura de apuntar sin mezcla.
  - El color de equipo entra en el sombreador con esa máscara.
- [x] **Paso 6: `view/fight.ts`.** Cada bot tiene dos soldados. Al morir cae el que se ve y se queda 5 segundos en el suelo; al reaparecer se usa el otro. Se borran `makeDoll` y lo que solo usaba él.
- [x] **Paso 7: `scripts/soldier.ts`**, que abre el juego y falla si no se cumple:
  - Pie apoyado (el más bajo, a menos de 2 cm de su mínimo) a menos de 1 m/s del suelo a 10 m/s, hacia delante, atrás, a los dos lados y en diagonal; y a menos de 0,2 m/s a 1,5 m/s.
  - Centro de la cabeza, a menos de 0,24 m del eje y entre 1,42 y 1,84 m de alto, en esos casos, quieto y mirando arriba y abajo. En salto y caída se mide y se anota: si no cumple, se corrige la postura, no la zona.
  - Al caer, ningún hueso queda por debajo del suelo ni a más de 0,35 m.
  - Capturas de cada caso en la carpeta que se le pase.
- [x] **Paso 8:** `npm run check`, `node scripts/look.ts dist/capturas` y `node scripts/soldier.ts dist/capturas`. Todo bien y al menos 60 imágenes por segundo. Mirar las capturas.
- [x] **Paso 9:** commit `[ARENA-F4-T2]: Replace the boxes with animated soldiers`.
- [x] **Parada: el usuario lo prueba.**

### Tarea 3: brazos y pistola

**Ficheros:** crear `scripts/blender/hands.py`, `assets/hands.glb` y `view/hands.ts`; cambiar `view/assets.ts`, `view/fight.ts`, `view/soldier.ts`, `scripts/look.ts`, `tests/assets.test.ts` y `assets/LICENCIAS.md`.

**Interfaces:**
- Usa: `Kit`.
- Da: `Kit.hands: GLTF`, con los nodos `Gun`, `Slide`, `Trigger`, `Muzzle` y `Eject`.
- Da: `makeHands(kit, camera): Hands`, con `frame(dt, yaw, pitch, speed, ground, dip)`, `shoot()`, `muzzle(out)`, `eject(out)` y `show(on: boolean)`.

- [x] **Paso 1:** ampliar `tests/assets.test.ts`: `hands.glb` tiene los cinco nodos, 25.000 triángulos como mucho y menos de 3 MB. Debe fallar.
- [x] **Paso 2: `hands.py`.** Pistola propia de 19 cm de largo, 13 de alto y 3 de ancho: corredera con estrías, cañón, armazón, guardamonte, gatillo, empuñadura con textura y miras de tres puntos, con cantos biselados a 0,6 mm. Sin marcas ni copia de un modelo real. Brazos con manga de camuflaje y guantes con dedos de tres falanges, agarrando con las dos manos.
- [x] **Paso 3: `hands.ts`.** Balanceo con los pasos (0,7 cm), retraso al girar (5 cm como mucho), bajada al caer y retroceso de 7 cm y 18° que vuelve en 0,15 s. La corredera retrocede 3 cm en 0,04 s. Se dibuja en una capa aparte, después de borrar la profundidad, para no atravesar paredes, y con campo de visión fijo de 55°.
- [x] **Paso 4:** los soldados llevan la misma pistola en la mano derecha.
- [x] **Paso 5:** en `look.ts`, capturas quieto, corriendo, disparando y pegado a una pared; y comprobar que ningún vértice de la pistola cae a menos de 40 píxeles del centro.
- [x] **Paso 6:** `npm run check`, `look.ts`, mirar capturas y commit `[ARENA-F4-T3]: Add first person arms and a detailed pistol`.

### Tarea 4: efectos

**Ficheros:** crear `view/surface.ts`, `view/effects.ts` y `tests/surface.test.ts`; cambiar `view/fight.ts`, `view/main.ts` y `scripts/look.ts`.

**Interfaces:**
- Da: `type Surface = 'concrete' | 'metal' | 'wood'`; `SURFACE: Record<Kind, Surface>`; `surfaceAt(boxes: Box[], p: Vec): Surface`, la de la caja más cercana al punto.
- Da: `makeEffects(scene): Effects`, con `muzzle(at, dir)`, `trace(from, to)`, `impact(at, normal, surface)`, `blood(at, dir)`, `casing(at, vel, floor)`, `dust(at, force)` y `frame(dt)`.

- [x] **Paso 1: escribir la prueba**

```ts fichero tests/surface.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeArena } from '../sim/map.ts';
import { surfaceAt } from '../view/surface.ts';

const { boxes } = makeArena();
test('cada sitio suena y salta como lo que es', () => {
  assert.equal(surfaceAt(boxes, [0, 0, 8]), 'concrete'); assert.equal(surfaceAt(boxes, [0, 3, 0]), 'metal'); assert.equal(surfaceAt(boxes, [20, 6, 5]), 'metal');
  assert.equal(surfaceAt(boxes, [-22, 5, 0]), 'concrete'); assert.equal(surfaceAt(boxes, [10, .375, 10.9]), 'metal'); assert.equal(surfaceAt(boxes, [10, 1, -6]), 'metal'); assert.equal(surfaceAt(boxes, [10, 2.2, -5]), 'wood');
});
```

- [x] **Paso 2:** ejecutarla; debe fallar.
- [x] **Paso 3: escribirlo**

```ts fichero view/surface.ts
/** De qué material es cada parte del mapa: decide el polvo, las chispas y el sonido. */
import type { Box, Kind, Vec } from '../sim/map.ts';

export type Surface = 'concrete' | 'metal' | 'wood';
export const SURFACE: Record<Kind, Surface> = { floor: 'concrete', wall: 'concrete', low: 'metal', high: 'metal', step: 'metal', crate: 'wood' };
export const surfaceAt = (boxes: Box[], p: Vec): Surface => {
  let best: Surface = 'concrete', near = Infinity;
  for (const b of boxes) { const d = Math.hypot(...p.map((v, i) => Math.max(b.min[i]! - v, 0, v - b.max[i]!))); if (d < near) { near = d; best = SURFACE[b.kind]; } }
  return best;
};
```

- [x] **Paso 4:** ejecutarla; debe pasar.
- [x] **Paso 5: `effects.ts`.** Todo sale de reservas fijas, como ahora: disparar no crea nada. Texturas de humo, polvo y agujeros dibujadas con código. Cantidades:

| Efecto | Qué se ve | Dura |
|---|---|---|
| Fogonazo | Tres láminas cruzadas y luz de 9 m | 0,05 s |
| Humo | 3 nubes | 0,5 s |
| Hormigón | 6 trozos, 3 nubes de polvo y agujero | 0,6 s; agujero, 25 s |
| Metal | 10 chispas que rebotan y marca brillante | 0,4 s; marca, 25 s |
| Madera | 7 astillas y agujero | 0,6 s; agujero, 25 s |
| Sangre | 8 gotas oscuras y una nube pequeña, sin marcas | 0,35 s |
| Casquillo | Sale a la derecha, rebota dos veces | 3 s |

  Los tiros que pasan de 14 m de alto se cortan ahí, donde estará el techo.
- [x] **Paso 6:** capturas de un tiro a hormigón, metal, madera y rival. Con los cuatro disparando a la vez durante 10 segundos, 60 imágenes por segundo.
- [x] **Paso 7:** commit `[ARENA-F4-T4]: Add smoke, sparks, casings and dust`.

### Tarea 5: nave industrial

**Ficheros:** crear `view/dressing.ts`, `tests/dressing.test.ts`, `scripts/blender/items.py`, `assets/items.glb` y `assets/map/*.jpg`; cambiar `view/scene.ts`, `view/items.ts`, `view/assets.ts` y `assets/LICENCIAS.md`.

**Interfaces:**
- Da: `interface Dress { min: Vec; max: Vec; skin: 'beam' | 'pipe' | 'lamp' | 'grate' | 'trim' | 'edge' }`; `makeDressing(arena: Arena): Dress[]`.
- Da: `Kit.maps: Record<'floor' | 'wall' | 'sheet' | 'plate' | 'paint' | 'container' | 'planks', { map: Texture; normalMap: Texture; arm: Texture }>`, `Kit.sky: DataTexture` y `Kit.items: GLTF`, con los nodos `small`, `big` y `armour`.

- [x] **Paso 1: escribir la prueba**

```ts fichero tests/dressing.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeArena } from '../sim/map.ts';
import { makeDressing } from '../view/dressing.ts';

const arena = makeArena(), all = makeDressing(arena), OUT = .1 + 1e-6;
test('ningún adorno sobresale más de 10 cm, salvo por encima de las paredes', () => {
  assert.ok(all.length > 40, 'el mapa sigue pelado');
  for (const d of all) assert.ok(d.min[1] >= arena.top || arena.boxes.some(b => d.min.every((v, i) => v >= b.min[i]! - OUT) && d.max.every((v, i) => v <= b.max[i]! + OUT)), `${d.skin} en ${d.min}`);
});
test('los adornos son simétricos, como el mapa', () => {
  const key = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, s: string): string => [x0, x1, y0, y1, z0, z1].map(v => (v + 0).toFixed(3).replace('-0.000', '0.000')).join() + s, set = new Set(all.map(d => key(d.min[0], d.max[0], d.min[1], d.max[1], d.min[2], d.max[2], d.skin)));
  for (const d of all) assert.ok(set.has(key(-d.max[0], -d.min[0], d.min[1], d.max[1], -d.max[2], -d.min[2], d.skin)), `sin gemelo: ${d.skin} en ${d.min}`);
});
```

- [x] **Paso 2:** ejecutarla; debe fallar.
- [x] **Paso 3: `dressing.ts`.** Zócalo de 25 cm y pilastras cada 5,5 m en las paredes; dos tubos de 9 cm a 8 y 8,4 m; cantoneras en los bordes de balcones y losa; borde amarillo de 4 cm en cada escalón; rejillas bajo los balcones. Por encima de 14 m: siete cerchas, techo a 17 m, seis claraboyas de 3 × 8 m y doce focos.
- [x] **Paso 4: `scene.ts`.** `MeshStandardMaterial` con color, relieve y rugosidad; las texturas siguen al mundo, como ahora: suelo 3 m, paredes 4 m, chapa 2 m. Manchas grandes por código para que no se note la repetición. Las cajas de más de 1,5 m de ancho son contenedor y el resto, madera; `SURFACE` se ajusta con el tamaño si el contenedor suena a metal. Adornos de un mismo tipo, en una sola malla repetida.
- [x] **Paso 5: `items.py` e `items.ts`** (después rehecho con Sculta, sin `items.py`)**.** Botiquín cerrado pintado de blanco con cruz roja, el grande un 60 % mayor, y chaleco con placas sacado del soldado. Mismo aro en el suelo, giro y flotación.
- [x] **Paso 6:** `npm run check` y capturas de las cuatro esquinas, el centro, debajo del centro y los dos balcones. Los tres rivales se distinguen a 30 m en cada una; si no, se apaga el mapa.
- [x] **Paso 7:** commit `[ARENA-F4-T5]: Turn the grey boxes into an industrial hall`.

### Tarea 6: luz

**Ficheros:** crear `view/atlas.ts`, `tests/atlas.test.ts`, `scripts/atlas.ts`, `scripts/blender/light.py` y `assets/light.jpg`; cambiar `view/scene.ts`, `view/assets.ts`, `scripts/look.ts` y `assets/LICENCIAS.md`.

**Interfaces:**
- Da: `interface Patch { box: number; face: 0 | 1 | 2 | 3 | 4 | 5; u: number; v: number; w: number; h: number }` (fracciones de 0 a 1; caras en el orden de `BoxGeometry`: +x, -x, +y, -y, +z, -z); `makeAtlas(boxes: Box[], size: number): Patch[]`.
- Da: `Kit.light: Texture`.

- [x] **Paso 1: escribir la prueba**

```ts fichero tests/atlas.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeArena } from '../sim/map.ts';
import { makeAtlas } from '../view/atlas.ts';

const { boxes } = makeArena(), SIZE = 2048, all = makeAtlas(boxes, SIZE);
test('cada cara tiene su trozo, dentro y con dos píxeles de margen', () => {
  assert.equal(all.length, boxes.length * 6); assert.equal(new Set(all.map(p => `${p.box}/${p.face}`)).size, all.length); const gap = 2 / SIZE - 1e-9;
  for (const p of all) assert.ok(p.w > 0 && p.h > 0 && p.u >= 0 && p.v >= 0 && p.u + p.w <= 1 && p.v + p.h <= 1);
  for (let i = 0; i < all.length; i++) for (let k = i + 1; k < all.length; k++) { const a = all[i]!, b = all[k]!; assert.ok(a.u + a.w + gap <= b.u || b.u + b.w + gap <= a.u || a.v + a.h + gap <= b.v || b.v + b.h + gap <= a.v, `se pisan ${i} y ${k}`); }
});
```

- [x] **Paso 2:** ejecutarla; debe fallar.
- [x] **Paso 3: `atlas.ts`.** Caras ordenadas de más alta a más baja y puestas en filas; la escala, igual para todas, es la mayor con la que caben, buscada por mitades; mínimo, 4 píxeles por lado.
- [x] **Paso 4: `light.py`.** `scripts/atlas.ts` escribe cajas, trozos y claraboyas en un JSON. Blender monta el mapa y calcula con Cycles solo la luz rebotada del sol, el cielo por las claraboyas y los focos: 256 muestras y limpieza de ruido. Sale `light.jpg` de 2048.
- [x] **Paso 5: `scene.ts`.** `light.jpg` como `lightMap` en un segundo juego de coordenadas. El sol sigue en directo, para que soldados y mapa den sombra, y no se cuenta dos veces. El reflejo sale de `Kit.sky`. Aro y luz de las plataformas, igual que ahora.
- [x] **Paso 6:** repetir las capturas de la tarea 5 y medir: 60 imágenes por segundo y arranque de menos de 5 s. Ninguna zona de paso queda tan oscura que esconda a un rival.
- [x] **Paso 7:** commit `[ARENA-F4-T6]: Bake the light of the hall`.
- [x] **Parada: el usuario lo prueba.**


**Cambios al hacerlas (tareas 3 a 6):**
- Los brazos salen de la malla fina del soldado, en la postura de apuntar, no modelados aparte: `soldier.py` la deja en `assets/source/soldier/fine.blend`. La muñeca respecto a la pistola va en el nodo `Grip`.
- Los contenedores (cajas de más de 1,5 m) cuentan como metal, y `surfaceAt` ya no usa solo el tipo. Un tiro que no da en nada acaba en el techo, a 17 m, o en lo alto de la pared (`stopShot`).
- La piel del mapa se decide en `makeShell` (`view/dressing.ts`) y su malla, con las coordenadas de la luz, en `view/shell.ts`: la comparten el juego y `scripts/atlas.ts`. Las texturas se tiñen con `scripts/maps.py`.
- `makeAtlas` admite qué caras se ven, para no gastar textura en las de fuera. Se añadieron tubos de luz bajo los balcones y luz calculada con 768 muestras.
- El botiquín es blanco con cruz blanca en círculo rojo, como su modelo original, y no con la cruz roja sola, que es un emblema protegido.
- Las tareas 3 y 4 van en un commit, y las 5 y 6 en otro.

### Tarea 7: sonido

**Ficheros:** crear `view/takes.ts`, `tests/takes.test.ts`, `scripts/sounds.ts` y `assets/sound/*`; cambiar `view/sound.ts`, `view/main.ts`, `view/index.html`, `view/assets.ts` y `assets/LICENCIAS.md`.

**Interfaces:**
- Usa: `Surface` y `surfaceAt`.
- Da: `makePicker(random: () => number): (name: string, count: number) => number`.
- `sound` conserva sus avisos (`hit`, `kill`, `take`, `count`, `pad`) y cambia: `shot(at: Vec | null)`, `impact(at, surface)`, `step(at: Vec | null, surface)`, `land(at, surface, k)`, `jump(at)`, `casing(at)`, `hurt(at)`, `die(at)`; suma `listen(at: Vec, yaw: number)` y `volume(v: number)`. `null` es el propio jugador.

- [x] **Paso 1: escribir la prueba**

```ts fichero tests/takes.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePicker } from '../view/takes.ts';

test('no repite la misma toma seguida, usa todas y no mezcla sonidos', () => {
  let s = 1; const pick = makePicker(() => (s = s * 16807 % 2147483647) / 2147483647), seen = new Set<number>(); let last = -1;
  for (let k = 0; k < 200; k++) { const n = pick('step', 4); assert.ok(Number.isInteger(n) && n >= 0 && n < 4); assert.notEqual(n, last); last = n; seen.add(n); pick('shot', 3); }
  assert.equal(seen.size, 4); assert.equal(pick('solo', 1), 0); assert.equal(pick('solo', 1), 0);
});
```

- [x] **Paso 2:** ejecutarla; debe fallar.
- [x] **Paso 3: escribirlo**

```ts fichero view/takes.ts
/** Elige toma de cada sonido sin repetir la anterior. */
export const makePicker = (random: () => number): (name: string, count: number) => number => {
  const last = new Map<string, number>();
  return (name, count) => { const was = last.get(name); let n = was === undefined ? Math.floor(random() * count) : Math.floor(random() * (count - 1)); if (count < 2) n = 0; else if (was !== undefined && n >= was) n++; last.set(name, n); return n; };
};
```

- [x] **Paso 4:** ejecutarla; debe pasar.
- [x] **Paso 5: `scripts/sounds.ts`.** Corta, iguala el volumen y guarda en WAV mono de 16 bits a 44,1 kHz: 4 disparos, 3 impactos por material, 5 pasos de hormigón y 5 de metal, 2 caídas, 4 casquillos, 4 quejidos y 3 muertes. El ambiente se queda en OGG. No se usa AAC: el navegador de las pruebas no lo lee.
- [x] **Paso 6: `sound.ts`.** Un `PannerNode` HRTF por sonido con sitio (referencia, 4 m; máximo, 60 m); eco de nave de 1,1 s hecho con código, al 18 %; ambiente a -32 dB; compresor a la salida, como ahora. Pasos cada 2,9 m, propios y de los rivales; los de los rivales no se oyen a más de 25 m. Como mucho, 24 sonidos a la vez.
- [x] **Paso 7:** control «Volumen» de 0 a 100 en el menú, guardado como `arena.volume`, 80 por defecto.
- [x] **Paso 8:** en `look.ts`, con un `AnalyserNode` a la salida: hay señal al disparar, ninguna con el volumen a 0 y el valor se conserva al recargar.
- [x] **Paso 9:** commit `[ARENA-F4-T7]: Replace the synthetic sounds with recordings`. El usuario tiene que oírlo: ninguna prueba dice si suena bien.

**Cambios al hacerla:**
- Cada sonido va en un solo fichero, con sus tomas seguidas en huecos iguales (`TAKES`, en `view/takes.ts`). Hay además 5 pasos de madera.
- El disparo junta la toma cercana de una Walther PPQ con el cuerpo de otra pistola algo más lejana, y se comprime: grabado al aire libre era solo un chasquido.
- `scripts/sounds.ts` descodifica con el navegador de las pruebas. `afconvert`, al pasar a mono los de Kenney, casi los anulaba.
- Las voces suenan algo más graves que la grabación, y lo lejano pierde agudos.

### Tarea 8: ajuste y versión 0.4.0

**Ficheros:** cambiar `package.json`, `CHANGELOG.md`, `README.md`, `docs/plans/README.md`, `docs/specs/2026-12-27-arena.md` y `scripts/look.ts`.

- [x] **Paso 1:** `look.ts` falla si `arena.html` pasa de 30 MB, si se tarda más de 5 s en poder jugar o si baja de 55 imágenes por segundo con los tres bots a la vista. Se mira también el peor segundo de una partida entera, con `scripts/pace.ts`. Medido: 19,1 MB y, en una partida de 80 s, 60 imágenes por segundo de media y 58 en el peor segundo.
- [x] **Paso 2:** no ha hecho falta, todo cumple. Si algo no cumple, por este orden: texturas de 1K a 512 en lo que menos se ve, sombras de 2048 a 1536, `setPixelRatio` a 1,5 como mucho.
- [x] **Paso 3:** `npm run check`, `look.ts`, `soldier.ts` y `matches.ts` en las tres dificultades. `look.ts` va solo, porque mide la velocidad. `git diff develop -- sim tests/bots.test.ts tests/game.test.ts tests/items.test.ts tests/match.test.ts tests/move.test.ts` solo enseña la excepción de los bots.
- [x] **Paso 4:** documentos: cambios, cómo se preparan los recursos, tabla de versiones, y en el diseño general, lo que sustituye el paso 4.
- [x] **Paso 5:** commit `[ARENA-F4-T8]: Record the realistic look`.
- [x] **Paso 6:** con el visto bueno del usuario, sacar la versión como dice el `README.md`.

---

## Descargas

Todas CC0, comprobado en la página de cada una el 27 de diciembre de 2026. El soldado y las animaciones ya están descargados.

### Para la tarea 5 y la 6: Poly Haven, 15,0 MB

Cada textura son tres JPG de 1K: color, relieve y rugosidad.

| Recurso | Para | MB |
|---|---|---|
| [concrete_floor_02](https://polyhaven.com/a/concrete_floor_02) | Suelo | 1,1 |
| [concrete_wall_007](https://polyhaven.com/a/concrete_wall_007) | Paredes y pilares | 1,9 |
| [corrugated_iron_02](https://polyhaven.com/a/corrugated_iron_02) | Chapa de la parte alta y techo | 2,0 |
| [metal_plate](https://polyhaven.com/a/metal_plate) | Centro, balcones bajos y escaleras | 2,5 |
| [green_metal_rust](https://polyhaven.com/a/green_metal_rust) | Balcones altos, repintado en ocre | 0,4 |
| [container_side](https://polyhaven.com/a/container_side) | Contenedores | 1,6 |
| [weathered_planks](https://polyhaven.com/a/weathered_planks) | Cajas de madera | 1,8 |
| [medical_box](https://polyhaven.com/a/medical_box) | Botiquín (modelo); al final no se usa, se rehízo con Sculta | 2,0 |
| [empty_warehouse_01](https://polyhaven.com/a/empty_warehouse_01) | Reflejos (HDR) | 1,7 |

### Para la tarea 7: sonidos, 201,0 MB más Kenney

| Recurso | Para | MB |
|---|---|---|
| [Free Firearm Sound Library](https://opengameart.org/content/the-free-firearm-sound-library) | Disparos | 194,0 |
| [Impact Sounds, de Kenney](https://kenney.nl/assets/impact-sounds) | Pasos e impactos | La página no lo dice |
| [Metal footsteps on concrete](https://opengameart.org/content/metal-footsteps-on-concrete) | Pasos de metal | 0,7 |
| [Casquillos de 9 mm, 1 a 4](https://bigsoundbank.com/bullet-case-9-mm-on-concrete-1-s1355.html) | Casquillos | 0,5 |
| [Grunts of male death and pain](https://opengameart.org/content/grunts-male-death-and-pain) | Quejidos y muerte | 4,4 |
| [Technical room of an industry](https://bigsoundbank.com/technical-room-of-an-industry-s0504.html) | Ambiente | 1,5 |

La biblioteca de disparos viene en un solo paquete; al juego llegan menos de 1 MB. Hay [otra de 5,5 MB](https://opengameart.org/content/gunshot-sounds), pero su autor avisa de que la grabadora no llevaba bien el volumen.
