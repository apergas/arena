# Partida completa: plan de implementación

> **Para quien lo ejecute:** se hace tarea a tarea con boost:executing-plans. Los pasos llevan casilla (`- [ ]`) para seguirlos.

**Objetivo:** una partida con principio y final contra tres bots, con botiquines y armadura.

**Arquitectura:** dos ficheros puros nuevos, `sim/items.ts` (objetos) y `sim/match.ts` (fases, reloj y ganador). `sim/game.ts` sigue siendo solo la pelea y `sim/bot.ts` suma buscar objetos y elegir rival. `view/` dibuja lo que dice `sim/`.

**Técnica:** TypeScript que Node ejecuta sin compilar, Three.js, esbuild, `node --test` y Playwright.

**Diseño:** [`../specs/2026-12-27-partida-completa.md`](../specs/2026-12-27-partida-completa.md)

## Reglas para todas las tareas

- Partida: 3 s de salida, 5 minutos o 15 bajas, desempate hasta que alguien quede primero en solitario. Reaparición a los 1,5 s.
- Botiquín: 25 de vida, 20 s, 6. Grande: 50 de vida, 30 s, 1. Armadura: 50, 30 s, 1. Vida hasta 100, armadura hasta 50, siempre enteros.
- `sim/` no usa `Math.random`, reloj ni pantalla, y nunca importa de `view/`.
- Solo sintaxis de TypeScript que se pueda borrar; imports con `.ts`. Identificadores en inglés; pantalla y documentos en español.
- `npm run check` antes de cada commit. Commits `[ARENA-F3-T<n>]: Imperative…`, sin atribución a la IA.

Cada bloque marcado con `fichero` es el fichero entero. Los marcados con `cambio` llevan lo que se quita (tras `<<<<`) y lo que se pone (tras `====`).

---

### Tarea 1: objetos y armadura

**Ficheros:** crear `sim/items.ts` y `tests/items.test.ts`; cambiar `sim/game.ts` y `tests/game.test.ts`.

**Interfaces:**
- Usa: `Fighter`, `Game`, `Happening` y `advance` de `sim/game.ts`; `Vec` de `sim/map.ts`.
- Da: `ItemKind`, `Item { kind, at, wait }`, `GIVES`, `makeItems(): Item[]`, `wants(kind, who): boolean`, `collect(items, who): ItemKind[]`, `restock(items, dt)`; en `Fighter`, `armour`, `shots` y `hits`; en `Game`, `items`; la noticia `{ type: 'take', who, kind }`; `hurt(f, damage)`.

- [x] **Paso 1: escribir la prueba**

```ts fichero tests/items.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HEALTH, advance, hurt, makeGame } from '../sim/game.ts';
import type { Fighter, Game } from '../sim/game.ts';
import { ARMOUR, GIVES, makeItems } from '../sim/items.ts';
import { makeArena } from '../sim/map.ts';
import { TICK, blocked, makeBody } from '../sim/move.ts';
import { makeNav } from '../sim/nav.ts';

const arena = makeArena(), nav = makeNav(arena);
const alone = (): { g: Game; me: Fighter } => { const g = makeGame(arena, nav, [], 1); return { g, me: g.fighters[0]! }; };
const run = (g: Game, secs: number): void => { for (let k = 0; k < secs / TICK; k++) advance(g, null); };
const stand = (f: Fighter, at: readonly number[]): void => { f.body = makeBody([at[0]!, at[1]! + .01, at[2]!]); };

test('hay ocho objetos, simétricos, con suelo y fuera de las cajas', () => {
  const items = makeItems(), count = (k: string): number => items.filter(i => i.kind === k).length; assert.deepEqual([count('small'), count('big'), count('armour')], [6, 1, 1]);
  for (const i of items) {
    assert.ok(items.some(o => o.kind === i.kind && o.at[0] === -i.at[0] + 0 && o.at[1] === i.at[1] && o.at[2] === -i.at[2] + 0), `sin gemelo ${i.at}`);
    assert.equal(blocked([i.at[0], i.at[1] + .01, i.at[2]], arena.boxes), false, `${i.at}`); assert.ok(blocked([i.at[0], i.at[1] - .05, i.at[2]], arena.boxes), `en el aire ${i.at}`);
  }
});

test('cada objeto da lo suyo, desaparece y vuelve a su hora', () => {
  for (const kind of ['small', 'big', 'armour'] as const) {
    const { g, me } = alone(), item = g.items.find(i => i.kind === kind)!; me.health = 10; stand(me, item.at); g.news = []; run(g, .1);
    assert.equal(me.health, 10 + GIVES[kind].health); assert.equal(me.armour, GIVES[kind].armour); assert.ok(item.wait > 0); assert.deepEqual(g.news, [{ type: 'take', who: 0, kind }]);
    stand(me, [-14, 0, 9]); run(g, GIVES[kind].back - .3); assert.ok(item.wait > 0); run(g, .4); assert.equal(item.wait, 0);
  }
});

test('no pasa del máximo, y si no hace falta no se gasta', () => {
  const { g, me } = alone(), item = g.items.find(i => i.kind === 'big')!; stand(me, item.at); run(g, .1); assert.equal(item.wait, 0);
  me.health = 80; run(g, .1); assert.equal(me.health, HEALTH); assert.ok(item.wait > 0);
  const vest = g.items.find(i => i.kind === 'armour')!; me.armour = ARMOUR; stand(me, vest.at); run(g, .1); assert.equal(vest.wait, 0);
});

test('la armadura para dos tercios hasta gastarse, siempre en enteros', () => {
  const { me } = alone(); me.armour = 50; hurt(me, 25); assert.deepEqual([me.health, me.armour], [92, 33]); hurt(me, 50); assert.deepEqual([me.health, me.armour], [75, 0]); hurt(me, 25); assert.deepEqual([me.health, me.armour], [50, 0]);
});

test('un muerto no recoge nada', () => { const { g, me } = alone(), item = g.items[0]!; stand(me, item.at); me.health = 0; me.dead = 1; run(g, .5); assert.equal(item.wait, 0); });
```

- [x] **Paso 2:** `node --test tests/items.test.ts`. Tiene que fallar: no existe `sim/items.ts`.

- [x] **Paso 3: escribir los objetos y la armadura**

```ts fichero sim/items.ts
/** Lo que se recoge por el mapa: dónde está, qué da y cuándo vuelve. */
import type { Vec } from './map.ts';

export type ItemKind = 'small' | 'big' | 'armour';
/** `wait`: segundos que le faltan para volver; 0 si está. */
export interface Item { kind: ItemKind; at: Vec; wait: number }
export const FULL = 100, ARMOUR = 50;
export const GIVES: Record<ItemKind, { health: number; armour: number; back: number }> = {
  small: { health: 25, armour: 0, back: 20 }, big: { health: 50, armour: 0, back: 30 }, armour: { health: 0, armour: 50, back: 30 },
};
const REACH = .9, TALL = 1.2;

/** Los pequeños van por parejas, a los dos lados del mapa: suelo, balcón bajo y balcón alto. */
export const makeItems = (): Item[] => [
  ...([[15, 0, -6], [6, 3, -19.5], [19.5, 6, -12]] as Vec[]).flatMap(([x, y, z]): Item[] => [{ kind: 'small', at: [x, y, z], wait: 0 }, { kind: 'small', at: [-x, y, -z], wait: 0 }]),
  { kind: 'big', at: [0, 0, 0], wait: 0 }, { kind: 'armour', at: [0, 3, 0], wait: 0 },
];

interface Taker { health: number; armour: number; dead: number; body: { pos: Vec } }
/** Si a alguien le sirve de algo. */
export const wants = (kind: ItemKind, who: { health: number; armour: number }): boolean => kind === 'armour' ? who.armour < ARMOUR : who.health < FULL;
export const near = (i: Item, p: Vec): boolean => Math.hypot(i.at[0] - p[0], i.at[2] - p[2]) < REACH && Math.abs(i.at[1] - p[1]) < TALL;
/** Pasa el tiempo de los que faltan. */
export const restock = (items: Item[], dt: number): void => { for (const i of items) if (i.wait) i.wait = Math.max(0, i.wait - dt); };
/** Coge lo que tenga a los pies y le sirva. */
export const collect = (items: Item[], who: Taker): ItemKind[] => {
  const got: ItemKind[] = []; if (who.dead) return got;
  for (const i of items) if (!i.wait && near(i, who.body.pos) && wants(i.kind, who)) { const g = GIVES[i.kind]; who.health = Math.min(FULL, who.health + g.health); who.armour = Math.min(ARMOUR, who.armour + g.armour); i.wait = g.back; got.push(i.kind); }
  return got;
};
```

```ts cambio sim/game.ts
<<<<
import type { Arena, Box, Vec } from './map.ts';
====
import { FULL, collect, makeItems, restock } from './items.ts';
import type { Item, ItemKind } from './items.ts';
import type { Arena, Box, Vec } from './map.ts';
<<<<
export const HEALTH = 100, RESPAWN = 1.5;
/** Vida que da una baja, mientras no haya botiquines en el mapa. */
export const REWARD = 50;
====
export const HEALTH = FULL, RESPAWN = 1.5;
<<<<
health: number; /** Segundos desde
====
health: number; armour: number; /** Tiros hechos y acertados, para la puntería. */ shots: number; hits: number; /** Segundos desde
<<<<
  | { type: 'spawn'; who: number };
export interface Game { arena: Arena; nav: Nav; fighters: Fighter[];
====
  | { type: 'take'; who: number; kind: ItemKind }
  | { type: 'spawn'; who: number };
export interface Game { arena: Arena; nav: Nav; fighters: Fighter[]; items: Item[];
<<<<
f.health = HEALTH; f.dead = 0;
====
f.health = HEALTH; f.armour = 0; f.dead = 0;
<<<<
fighters: [], news: [], seed };
====
fighters: [], items: makeItems(), news: [], seed };
<<<<
health: HEALTH, since: 1, dead: 1,
====
health: HEALTH, armour: 0, shots: 0, hits: 0, since: 1, dead: 1,
<<<<
const shoot = (g: Game, f: Fighter): void => {
====
/** La armadura se lleva dos tercios del golpe mientras quede. */
export const hurt = (f: Fighter, damage: number): void => { const soak = Math.min(f.armour, Math.round(damage * 2 / 3)); f.armour -= soak; f.health -= damage - soak; };

const shoot = (g: Game, f: Fighter): void => {
<<<<
  f.since = 0; g.news.push(
====
  f.since = 0; f.shots++; if (hit) f.hits++; g.news.push(
<<<<
  hit.health -= head ? PISTOL.head : PISTOL.body; if
====
  hurt(hit, head ? PISTOL.head : PISTOL.body); if
<<<<
f.kills++; f.health = Math.min(HEALTH, f.health + REWARD); g.news
====
f.kills++; g.news
<<<<
export const advance = (g: Game, player: Intent | null): void => {
====
export const advance = (g: Game, player: Intent | null): void => {
  restock(g.items, TICK);
<<<<
move(f.body, want, g.arena);
====
move(f.body, want, g.arena);
    for (const kind of collect(g.items, f)) g.news.push({ type: 'take', who: f.id, kind });
<<<<
want = f.mind ? think(g, f) : player; if (!want) continue;
====
want = f.mind ? think(g, f) : player; if (!want) { for (const kind of collect(g.items, f)) g.news.push({ type: 'take', who: f.id, kind }); continue; }
```

- [x] **Paso 4:** `npm run check`. Todo tiene que pasar, también lo de los pasos 1 y 2.
- [x] **Paso 5:** commit `[ARENA-F3-T1]: Add health packs and armour`.

---

### Tarea 2: reglas y reloj de la partida

**Ficheros:** crear `sim/match.ts` y `tests/match.test.ts`.

**Interfaces:**
- Usa: `makeGame`, `advance`, `Game`, `Fighter`, `Intent` de `sim/game.ts`; `Level` de `sim/bot.ts`.
- Da: `Phase`, `Match { game, phase, left, rules, winner }`, `RULES`, `BOTS`, `makeMatch(arena, nav, level, seed, player?)`, `play(match, intent)`, `ranking(game): Fighter[]`, `accuracy(f): number`.

- [x] **Paso 1: escribir la prueba**

```ts fichero tests/match.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Intent } from '../sim/game.ts';
import { makeArena } from '../sim/map.ts';
import { RULES, accuracy, makeMatch, play, ranking } from '../sim/match.ts';
import type { Match } from '../sim/match.ts';
import { TICK } from '../sim/move.ts';
import { makeNav } from '../sim/nav.ts';

const arena = makeArena(), nav = makeNav(arena), go: Intent = { forward: 1, side: 0, jump: false, yaw: 0, look: .7, pitch: .2, hold: true, tap: true };
const run = (m: Match, secs: number, i: Intent = { ...go, forward: 0, hold: false, tap: false }): void => { for (let k = 0; k < Math.round(secs / TICK); k++) play(m, i); };
/** Sin bots que decidan: las bajas las pone la prueba. */
const calm = (): Match => { const m = makeMatch(arena, nav, 'easy', 1); for (const f of m.game.fighters) f.mind = null; run(m, RULES.ready + .05); assert.equal(m.phase, 'play'); return m; };

test('son cuatro y en la salida se mira, pero ni se anda ni se dispara', () => {
  const m = makeMatch(arena, nav, 'normal', 1), me = m.game.fighters[0]!, at = m.game.fighters.map(f => [...f.body.pos]); assert.deepEqual(m.game.fighters.map(f => f.name), ['Tú', 'Nova', 'Kilo', 'Brasa']);
  run(m, RULES.ready - .1, go); assert.equal(m.phase, 'ready'); assert.deepEqual(m.game.fighters.map(f => [...f.body.pos]), at); assert.equal(me.look, .7); assert.equal(me.shots, 0);
  run(m, .3, go); assert.equal(m.phase, 'play'); assert.ok(me.shots > 0); assert.ok(Math.abs(m.left - RULES.time) < .5);
});

test('acaba a las 15 bajas y ya no se mueve nada', () => {
  const m = calm(); m.game.fighters[2]!.kills = 14; run(m, .1); assert.equal(m.phase, 'play'); m.game.fighters[2]!.kills = 15; run(m, .1); assert.equal(m.phase, 'end'); assert.equal(m.winner, m.game.fighters[2]);
  const at = [...m.game.fighters[0]!.body.pos], left = m.left; run(m, 1, go); assert.deepEqual(m.game.fighters[0]!.body.pos, at); assert.equal(m.left, left);
});

test('acaba a los cinco minutos con quien va primero', () => {
  const m = calm(); m.game.fighters[1]!.kills = 3; run(m, RULES.time - 1); assert.equal(m.phase, 'play'); run(m, 1.1); assert.equal(m.phase, 'end'); assert.equal(m.winner!.name, 'Nova'); assert.equal(m.left, 0);
});

test('con empate en cabeza sigue hasta que alguien se adelanta', () => {
  for (const tie of [0, 4]) { const m = calm(); m.game.fighters[1]!.kills = m.game.fighters[3]!.kills = tie; m.left = .05; run(m, .2); assert.equal(m.phase, 'extra'); run(m, 20); assert.equal(m.phase, 'extra'); assert.equal(m.winner, null); m.game.fighters[3]!.kills++; run(m, .1); assert.equal(m.phase, 'end'); assert.equal(m.winner!.name, 'Brasa'); }
  const both = calm(); both.game.fighters[0]!.kills = both.game.fighters[1]!.kills = 15; run(both, .1); assert.equal(both.phase, 'extra');
});

test('la clasificación va por bajas y, a igualdad, por menos muertes', () => {
  const m = calm(), [a, b, c, d] = m.game.fighters; Object.assign(a!, { kills: 2, deaths: 5 }); Object.assign(b!, { kills: 2, deaths: 1 }); Object.assign(c!, { kills: 7, deaths: 9 }); d!.deaths = 1; assert.deepEqual(ranking(m.game), [c, b, a, d]);
  assert.equal(accuracy(a!), 0); Object.assign(a!, { shots: 3, hits: 2 }); assert.equal(accuracy(a!), 67);
});
```

- [x] **Paso 2:** `node --test tests/match.test.ts`. Tiene que fallar: no existe `sim/match.ts`.
- [x] **Paso 3: escribir la partida**

```ts fichero sim/match.ts
/** Una partida: salida, juego, desempate y final. */
import type { Level } from './bot.ts';
import { advance, makeGame } from './game.ts';
import type { Fighter, Game, Intent } from './game.ts';
import type { Arena } from './map.ts';
import { TICK } from './move.ts';
import type { Nav } from './nav.ts';

export type Phase = 'ready' | 'play' | 'extra' | 'end';
export const RULES = { ready: 3, time: 300, kills: 15 };
export const BOTS = ['Nova', 'Kilo', 'Brasa'];
/** `left`: lo que queda de la salida o del juego, en segundos. */
export interface Match { game: Game; phase: Phase; left: number; rules: typeof RULES; winner: Fighter | null }

/** Sin jugador, su sitio lo ocupa un cuarto bot: sirve para simular partidas. */
export const makeMatch = (arena: Arena, nav: Nav, level: Level, seed: number, player: string | null = 'Tú'): Match =>
  ({ game: makeGame(arena, nav, [...(player === null ? ['Eco'] : []), ...BOTS].map(name => ({ name, level })), seed, player), phase: 'ready', left: RULES.ready, rules: { ...RULES }, winner: null });

export const ranking = (g: Game): Fighter[] => [...g.fighters].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
/** Tiros acertados, en porcentaje. */
export const accuracy = (f: Fighter): number => f.shots ? Math.round(f.hits / f.shots * 100) : 0;

export const play = (m: Match, player: Intent | null): void => {
  if (m.phase === 'end') return;
  if (m.phase !== 'extra') m.left = Math.max(0, m.left - TICK);
  if (m.phase === 'ready') {
    for (const f of m.game.fighters) if (!f.mind && player) { f.look = player.look; f.pitch = player.pitch; }
    if (!m.left) { m.phase = 'play'; m.left = m.rules.time; }
    return;
  }
  advance(m.game, player);
  const [first, second] = ranking(m.game), alone = !second || first!.kills > second.kills;
  if (first!.kills < m.rules.kills && m.left && m.phase === 'play') return;
  if (alone) { m.phase = 'end'; m.winner = first!; } else m.phase = 'extra';
};
```

- [x] **Paso 4:** `npm run check`. Todo tiene que pasar.
- [x] **Paso 5:** commit `[ARENA-F3-T2]: Add the match rules and clock`.

---

### Tarea 3: bots que se cuidan y eligen rival

**Ficheros:** cambiar `sim/nav.ts` y `sim/bot.ts`; crear `tests/bots.test.ts` y `scripts/matches.ts`.

**Interfaces:**
- Usa: `Item`, `GIVES`, `near`, `wants` de `sim/items.ts`; `makeMatch`, `play`, `ranking` de `sim/match.ts`.
- Da: `survey(nav, from): { cost: Float64Array; path(to): Link[] }`; en `Mind`, `foe`, `fetch`, `gone` y `pick`.

- [x] **Paso 1: escribir la prueba**

```ts fichero tests/bots.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeMind } from '../sim/bot.ts';
import { advance, makeGame } from '../sim/game.ts';
import type { Fighter, Game } from '../sim/game.ts';
import { makeArena } from '../sim/map.ts';
import type { Vec } from '../sim/map.ts';
import { makeMatch, play } from '../sim/match.ts';
import { TICK, makeBody } from '../sim/move.ts';
import { makeNav, survey } from '../sim/nav.ts';

const arena = makeArena(), nav = makeNav(arena);
const put = (f: Fighter, at: Vec, look = 0): void => { f.body = makeBody(at); f.before = [...at]; f.look = look; };
const run = (g: Game, secs: number, until: () => boolean = () => false): number => { let k = 0; for (; k < secs / TICK && !until(); k++) advance(g, null); return k * TICK; };
const bots = (n: number, seed = 1): Game => makeGame(arena, nav, Array.from({ length: n }, (_, i) => ({ name: `B${i}`, level: 'normal' as const })), seed, null);

test('se llega andando a todos los objetos desde cualquier sitio donde se aparece', () => { const g = bots(1); for (const s of arena.spawns) { const from = nav.at.findIndex(p => Math.hypot(...p.map((v, i) => v - s.at[i]!)) < 1.2); assert.ok(from >= 0); const { cost } = survey(nav, from); for (const i of g.items) assert.ok(cost[nav.at.findIndex(p => Math.hypot(...p.map((v, k) => v - i.at[k]!)) < .1)]! < 1500, `${s.at} a ${i.at}`); } });

test('herido y a solas va a por un botiquín, y sano no lo busca', () => {
  for (let seed = 1; seed <= 6; seed++) { const g = bots(1, seed), it = g.fighters[0]!; it.health = 40; const t = run(g, 15, () => it.health > 40); assert.ok(t < 14, `semilla ${seed}: ${t} s`); }
  const g = bots(1), it = g.fighters[0]!; run(g, 3); assert.equal(it.health, 100); assert.ok(it.mind!.fetch < 0 || g.items[it.mind!.fetch]!.kind === 'armour');
});

test('si llega y no está, prueba con otro', () => { const g = bots(1, 2), it = g.fighters[0]!; it.health = 40; advance(g, null); const first = it.mind!.fetch; assert.ok(first >= 0); g.items[first]!.wait = 999; run(g, 30, () => it.health > 40); assert.ok(it.health > 40); assert.notEqual(it.mind!.fetch, first); });

test('muy herido deja la pelea, pero sigue disparando', () => {
  const g = bots(2, 4), [a, b] = g.fighters as [Fighter, Fighter]; put(a, [0, 3.01, -12], Math.PI); put(b, [0, 3.01, 4], 0); b.mind = null; b.health = 1e6; a.health = 30; run(g, .6); assert.ok(a.mind!.foe !== null); assert.ok(a.mind!.fetch >= 0); run(g, 1.5); assert.ok(a.shots > 0);
});

test('sigue con su rival salvo que otro esté a menos de la mitad', () => {
  const g = bots(3, 3), [a, b, c] = g.fighters as [Fighter, Fighter, Fighter]; for (const f of [b, c]) { f.mind = null; f.health = 1e6; }
  const pose = (z: number): void => { put(a, [0, 3.01, 14], 0); put(b, [0, 3.01, 2], 0); put(c, [.9, 3.01, z], 0); };
  a.mind = makeMind('normal'); pose(-10); advance(g, null); assert.equal(a.mind.foe, b.id); pose(6); advance(g, null); assert.equal(a.mind.foe, b.id); pose(9.5); advance(g, null); assert.equal(a.mind.foe, c.id);
});

test('con el jugador quieto, los bots también se matan entre ellos', () => { const m = makeMatch(arena, nav, 'normal', 8); for (let k = 0; k < 120 / TICK; k++) play(m, null); const [me, ...rest] = m.game.fighters; const between = rest.reduce((s, f) => s + f.kills, 0) - me!.deaths; console.log(`entre bots, ${between} bajas; al jugador quieto, ${me!.deaths}`); assert.ok(between >= 3); });
```

- [x] **Paso 2:** `node --test tests/bots.test.ts`. Tiene que fallar: no existe `survey`.
- [x] **Paso 3: escribir los cambios**

```ts cambio sim/nav.ts
<<<<
/** El camino más rápido, sin contar el punto de salida. Vacío si ya se está o no se llega. */
export const route = (nav: Nav, from: number, to: number): Link[] => {
====
/** Lo que cuesta llegar a cada punto desde uno, y cómo. */
export const survey = (nav: Nav, from: number): { cost: Float64Array; path: (to: number) => Link[] } => {
<<<<
    if (cost[k] !== c) continue; if (k === to) { c = buckets.length; break; }
====
    if (cost[k] !== c) continue;
<<<<
  const out: Link[] = []; for (let k = to; k !== from; ) { const b = by[k]; if (!b) return []; out.push(b.link); k = b.from; }
  return out.reverse();
};
====
  return { cost, path: to => { const out: Link[] = []; for (let k = to; k !== from; ) { const b = by[k]; if (!b) return []; out.push(b.link); k = b.from; } return out.reverse(); } };
};
/** El camino más rápido, sin contar el punto de salida. Vacío si ya se está o no se llega. */
export const route = (nav: Nav, from: number, to: number): Link[] => survey(nav, from).path(to);
```

```ts cambio sim/bot.ts
<<<<
import type { Vec } from './map.ts';
====
import { ARMOUR, near, wants } from './items.ts';
import type { Vec } from './map.ts';
<<<<
import { nearest, route } from './nav.ts';
====
import { nearest, route, survey } from './nav.ts';
<<<<
const VIEW = 1.05, HEARING = 32, MEMORY = 6;
====
const VIEW = 1.05, HEARING = 32, MEMORY = 6;
/** Con menos vida que HUNGRY busca un botiquín si está a solas; con menos que WEAK, aunque esté peleando. */
const HUNGRY = 60, WEAK = 35, FORGET = 10;
<<<<
/** Lo que lleva con el paso actual. */ spent: number }
====
/** Lo que lleva con el paso actual. */ spent: number; /** Con quién pelea. */ foe: number | null; /** Objeto al que va; -1 si a ninguno. */ fetch: number; /** Objetos que encontró vacíos, y cuánto falta para volver a probar. */ gone: Map<number, number>; pick: number }
<<<<
slow: 0, spent: 0 }
====
slow: 0, spent: 0, foe: null, fetch: -1, gone: new Map(), pick: 0 }
<<<<
export const think = (g: Game, me: Fighter): Intent => {
====
/** El objeto útil al que antes se llega, sin contar los que encontró vacíos. */
const choose = (g: Game, me: Fighter, armour: boolean): number => {
  const { cost } = survey(g.nav, nearest(g.nav, me.body.pos)); let best = -1, least = Infinity;
  g.items.forEach((i, k) => { if ((i.kind === 'armour') !== armour || me.mind!.gone.has(k) || !wants(i.kind, me)) return; const c = cost[nearest(g.nav, i.at)]!; if (c < least) { least = c; best = k; } });
  return best;
};

export const think = (g: Game, me: Fighter): Intent => {
<<<<
let foe: Fighter | null = null, dist = Infinity;
====
let foe: Fighter | null = null, dist = Infinity, kept: Fighter | null = null, far = 0;
<<<<
d = Math.hypot(dx, dz, f.body.pos[1] - p[1]); if (d >= dist) continue;
    if ((m.seen || Math.abs(wrap(Math.atan2(-dx, -dz) - me.look)) < VIEW) && sees(g, me, f)) { foe = f; dist = d; }
  }
====
d = Math.hypot(dx, dz, f.body.pos[1] - p[1]), mine = f.id === m.foe; if (d >= dist && !mine) continue;
    if ((mine || Math.abs(wrap(Math.atan2(-dx, -dz) - me.look)) < VIEW) && sees(g, me, f)) { if (mine) { kept = f; far = d; } if (d < dist) { foe = f; dist = d; } }
  }
  if (kept && dist >= far / 2) { foe = kept; dist = far; }
  // Con un rival nuevo hay que volver a reaccionar.
  if ((foe?.id ?? null) !== m.foe) { m.foe = foe?.id ?? null; m.seen = 0; }
<<<<
  m.rest -= TICK; m.jump -= TICK;
====
  m.rest -= TICK; m.jump -= TICK; m.pick -= TICK; for (const [k, t] of m.gone) if (t > TICK) m.gone.set(k, t - TICK); else m.gone.delete(k);

  // Objetos: si ya no le sirve lo olvida; si llega y no está, lo apunta y prueba con otro.
  const goal = g.items[m.fetch]; if (goal) { if (!wants(goal.kind, me)) m.fetch = -1; else if (goal.wait && near(goal, p)) { m.gone.set(m.fetch, FORGET); m.fetch = -1; } if (m.fetch < 0) m.path = []; }
  if (me.health < (foe ? WEAK : HUNGRY) && m.pick <= 0 && (m.fetch < 0 || g.items[m.fetch]!.kind === 'armour')) { const k = choose(g, me, false); m.pick = .5; if (k >= 0) { m.fetch = k; m.path = []; } }
  const flee = foe !== null && me.health < WEAK && m.fetch >= 0;
<<<<
  if (foe) {
    m.path = [];
====
  if (foe && !flee) {
    m.path = [];
<<<<
        const here = nearest(g.nav, p); let to = m.last ? nearest(g.nav, m.last) : -1; if (to === here) { m.last = null; to = -1; }
        if (to < 0) to = nearest(g.nav, g.arena.spawns[Math.floor(random(g) * g.arena.spawns.length)]!.at);
        if (m.last || !m.path.length) { m.path = route(g.nav, here, to); m.spent = 0; }
        m.plan = m.last ? .8 : 4;
====
        const here = nearest(g.nav, p); let to = m.fetch >= 0 ? nearest(g.nav, g.items[m.fetch]!.at) : m.last ? nearest(g.nav, m.last) : -1; if (to === here && m.fetch < 0) { m.last = null; to = -1; }
        if (to < 0) {
          // De ronda: una de cada tres veces, a por la armadura.
          if (!m.path.length && me.armour < ARMOUR && random(g) < 1 / 3) m.fetch = choose(g, me, true);
          to = nearest(g.nav, m.fetch >= 0 ? g.items[m.fetch]!.at : g.arena.spawns[Math.floor(random(g) * g.arena.spawns.length)]!.at);
        }
        if (m.last || m.fetch >= 0 || !m.path.length) { m.path = route(g.nav, here, to); m.spent = 0; }
        m.plan = m.fetch < 0 && m.last ? .8 : 4;
<<<<
  // A dónde mira. Apunta
====
  // El último trecho hasta el objeto, ya sin camino.
  if (!x && !z && m.fetch >= 0 && !m.path.length) { const q = g.items[m.fetch]!.at; x = q[0] - p[0]; z = q[2] - p[2]; }

  // A dónde mira. Apunta
```

```ts fichero scripts/matches.ts
/** Partidas enteras de cuatro bots, para ver que acaban y son justas: node scripts/matches.ts <easy|normal|hard> [partidas] */
import type { Level } from '../sim/bot.ts';
import { makeArena } from '../sim/map.ts';
import { makeMatch, play, ranking } from '../sim/match.ts';
import { TICK } from '../sim/move.ts';
import { makeNav } from '../sim/nav.ts';

const level = (process.argv[2] ?? 'normal') as Level, total = Number(process.argv[3] ?? 20), arena = makeArena(), nav = makeNav(arena);
const wins: Record<string, number> = {}, born = arena.spawns.map(() => ({ times: 0, kills: 0 })), took: Record<string, number> = {}; let secs = 0, kills = 0, extra = 0, stuck = 0, shots = 0, hits = 0, cost = 0;
for (let seed = 1; seed <= total; seed++) {
  const m = makeMatch(arena, nav, level, seed * 7919, null), g = m.game, home = g.fighters.map(() => -1), from = g.fighters.map(f => ({ at: [...f.body.pos], t: 0 })); let t = 0, over = false; const start = performance.now();
  for (; m.phase !== 'end' && t < 900; t += TICK) {
    play(m, null); if (m.phase === 'extra' && !over) { over = true; extra++; }
    for (const n of g.news.splice(0)) {
      if (n.type === 'spawn') { const f = g.fighters[n.who]!, k = arena.spawns.findIndex(s => Math.hypot(s.at[0] - f.body.pos[0], s.at[2] - f.body.pos[2]) < 1); home[n.who] = k; if (k >= 0) born[k]!.times++; from[n.who] = { at: [...f.body.pos], t }; }
      else if (n.type === 'kill') { kills++; const k = home[n.who]!; if (k >= 0) born[k]!.kills++; } else if (n.type === 'take') took[n.kind] = (took[n.kind] ?? 0) + 1;
    }
    // Atascado: cinco segundos vivo, a solas y sin salir de un metro.
    if (m.phase !== 'ready') for (const f of g.fighters) { const w = from[f.id]!; if (f.dead || f.mind!.foe !== null || Math.hypot(...f.body.pos.map((v, i) => v - w.at[i]!)) > 1) from[f.id] = { at: [...f.body.pos], t }; else if (t - w.t > 5) { stuck++; console.log('atascado', f.name, f.body.pos.map(v => v.toFixed(1)).join(' '), 'semilla', seed); from[f.id] = { at: [...f.body.pos], t }; } }
  }
  cost += performance.now() - start; if (m.phase !== 'end') { console.log('no acaba, semilla', seed); process.exitCode = 1; }
  const w = m.winner?.name ?? 'nadie'; wins[w] = (wins[w] ?? 0) + 1; secs += t; kills += 0; for (const f of ranking(g)) { shots += f.shots; hits += f.hits; }
}
const rate = born.map(b => b.kills / Math.max(1, b.times)), mean = rate.reduce((a, b) => a + b) / rate.length, share = Math.max(...born.map(b => b.times)) / born.reduce((a, b) => a + b.times, 0);
console.log(`${level}: ${total} partidas de ${(secs / total).toFixed(0)} s de media, ${(kills / total).toFixed(0)} bajas, ${extra} con desempate, puntería ${(hits / shots * 100).toFixed(0)} %`);
console.log('gana', JSON.stringify(wins), 'recogen por partida', JSON.stringify(Object.fromEntries(Object.entries(took).map(([k, v]) => [k, +(v / total).toFixed(1)]))));
console.log('bajas por vida según dónde se aparece', rate.map(r => r.toFixed(2)).join(' '), `· el sitio más usado, ${(share * 100).toFixed(0)} % · atascados ${stuck} · un segundo de juego cuesta ${(cost / secs).toFixed(2)} ms`);
if (stuck || share > .3 || rate.some(r => r > mean * 1.6)) process.exitCode = 1;
```

- [x] **Paso 4:** `npm run check` y, a la vez en tres terminales, `node scripts/matches.ts easy`, `… normal` y `… hard`. Todo tiene que pasar y ninguna partida quedarse sin acabar.
- [x] **Paso 5:** commit `[ARENA-F3-T3]: Make three bots look after themselves and pick targets`.

---

### Tarea 4: marcador, clasificación y final

**Ficheros:** crear `view/items.ts` y `view/board.ts`; cambiar `view/main.ts`, `view/index.html`, `view/style.css`, `view/sound.ts` y `scripts/look.ts`.

**Interfaces:**
- Usa: `Match`, `makeMatch`, `play`, `ranking`, `accuracy`, `RULES` de `sim/match.ts`; `Item`, `GIVES` de `sim/items.ts`.
- Da: `makeShelf(scene, items): (items, time) => void` y `makeBoard(): { frame(match), end(match) }`.

- [x] **Paso 1: ampliar la prueba del navegador** (`scripts/look.ts`)

```ts cambio scripts/look.ts
<<<<
type Hook = { game: { fighters: Mob[] }; me: Mob;
====
type Hook = { match: { phase: string; left: number; rules: { kills: number } }; game: { fighters: Mob[]; items: { kind: string; wait: number }[] }; me: Mob;
<<<<
  const shot = (name: string) =>
====
  /** Se salta la salida y manda a los demás a un rincón, sin cabeza. */
  const calm = () => page.evaluate(() => { const g = (window as unknown as { arena: Hook }).arena; g.match.phase = 'play'; g.match.left = 300; g.game.fighters.slice(1).forEach((f, i) => { f.mind = null; const at = [i % 2 ? 21 : -21, 6.01, i % 2 ? 6 + i : -6 - i]; f.body.pos.splice(0, 3, ...at); f.before = [...at]; }); });
  const shown = (q: string) => page.locator(q).isVisible();
  const shot = (name: string) =>
<<<<
  await pin([20, 6.01, 0], 0);
====
  await page.waitForTimeout(400); if ((await page.textContent('#count')) !== '3') fail('no sale la cuenta atrás'); await shot('salida'); await calm();
<<<<
  // Dificultad: se pone desde el menú, y el bot vuelve a jugar.
  await page.evaluate(() => document.exitPointerLock()); await page.waitForTimeout(1500); await page.evaluate(() => { const it = (window as unknown as { arena: Hook }).arena.game.fighters[1]!; it.mind = {}; });
  await page.click('text=Difícil'); await shot('menu'); await page.click('#play'); await page.waitForTimeout(300); await page.evaluate(() => { const g = (window as unknown as { arena: Hook }).arena; g.game.fighters[1]!.body.pos.splice(0, 3, 0, 3.01, -8); g.game.fighters[1]!.look = Math.PI; g.game.fighters[1]!.dead = 0; });
====
  // Botiquín, armadura y tabulador.
  await page.evaluate(() => { (window as unknown as { arena: Hook }).arena.me.health = 40; }); await go([0, .01, 5], 0, -.1); await page.waitForTimeout(300); await shot('botiquin'); await page.keyboard.down('KeyW'); await page.waitForTimeout(700); await page.keyboard.up('KeyW'); if ((await see()).health !== 90) fail(`el botiquín grande deja ${(await see()).health}`);
  await go([0, 3.01, 3], 0, -.2); await page.waitForTimeout(300); await shot('armadura'); await page.keyboard.down('KeyW'); await page.waitForTimeout(500); await page.keyboard.up('KeyW'); if (!(await page.textContent('#health'))?.includes('50 armadura')) fail('no se ve la armadura');
  await page.keyboard.down('Tab'); await page.waitForTimeout(100); if (!await shown('#table')) fail('el tabulador no enseña la clasificación'); await shot('tabulador'); await page.keyboard.up('Tab'); await page.waitForTimeout(100); if (await shown('#table')) fail('la clasificación no se quita');
  // Pausa: el reloj se para y la dificultad no se toca.
  await page.evaluate(() => document.exitPointerLock()); await page.waitForTimeout(200); const clock = await page.evaluate(() => (window as unknown as { arena: Hook }).arena.match.left); await page.waitForTimeout(1200); if (clock !== await page.evaluate(() => (window as unknown as { arena: Hook }).arena.match.left)) fail('el reloj sigue en pausa');
  if (await page.isEnabled('[value=hard]')) fail('la dificultad se puede cambiar a mitad'); await shot('pausa'); await page.click('#play'); await page.waitForTimeout(300);
  // Final con una baja, y otra partida.
  await page.evaluate(() => { const g = (window as unknown as { arena: Hook }).arena; g.match.rules.kills = 2; }); await go([0, 3.01, 4], 0, 0); await pin([0, 3.01, -1], Math.PI); await page.waitForTimeout(100);
  for (let k = 0; k < 2; k++) { await page.mouse.down(); await page.waitForTimeout(40); await page.mouse.up(); await page.waitForTimeout(170); } await page.waitForTimeout(300);
  if (!await shown('#end') || !(await page.textContent('#end'))?.includes('Has ganado')) fail('no sale el final'); await shot('final');
  await page.waitForTimeout(1100); await page.click('#other'); await page.waitForTimeout(500); if (!await page.evaluate(() => { const { arena: g } = window as unknown as { arena: Hook }; return document.body.classList.contains('playing') && g.match.phase === 'ready' && g.me.kills === 0; })) fail('«Otra partida» no empieza de cero');
  // Difícil: se deja la partida, se elige en el menú y un bot ataca.
  await page.evaluate(() => document.exitPointerLock()); await page.waitForTimeout(1400); await page.click('#leave'); await page.click('text=Difícil'); await shot('menu'); await page.click('#play'); await page.waitForTimeout(3400); await shot('partida');
  await page.evaluate(() => { const g = (window as unknown as { arena: Hook }).arena, it = g.game.fighters[1]!; it.body.pos.splice(0, 3, 0, 3.01, -8); it.look = Math.PI; it.dead = 0; g.me.health = 100; g.me.dead = 0; });
<<<<
 await page.screenshot({ path: join(dir, 'menu.png') });
====

```

- [x] **Paso 2:** `node scripts/look.ts dist/capturas`. Tiene que fallar: no hay cuenta atrás.
- [x] **Paso 3: escribir la pantalla**

```ts fichero view/items.ts
/** Dibuja botiquines y armadura: flotan y giran, y dejan la base cuando faltan. */
import * as T from 'three';
import type { Item, ItemKind } from '../sim/items.ts';

const white = new T.MeshLambertMaterial({ color: 0xf6f7f9, emissive: 0x30343a }), red = new T.MeshLambertMaterial({ color: 0xe0332e, emissive: 0x5a0d0b }), blue = new T.MeshLambertMaterial({ color: 0x2f7fe0, emissive: 0x0c2c5c }), steel = new T.MeshLambertMaterial({ color: 0xc3d0de, emissive: 0x1f2a36 });
const box = (w: number, h: number, d: number, skin: T.Material, x = 0, y = 0, z = 0): T.Mesh => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), skin); m.position.set(x, y, z); m.castShadow = true; return m; };
const kit = (s: number): T.Group => { const g = new T.Group(); g.add(box(.6, .42, .28, white), box(.3, .1, .3, red), box(.1, .3, .3, red), box(.24, .05, .08, red, 0, .25)); g.scale.setScalar(s); return g; };
const vest = (): T.Group => { const g = new T.Group(); g.add(box(.62, .6, .3, blue), box(.2, .16, .3, steel, -.28, .32), box(.2, .16, .3, steel, .28, .32), box(.34, .34, .34, steel, 0, .02)); return g; };
const MAKE: Record<ItemKind, () => T.Group> = { small: () => kit(.8), big: () => kit(1.35), armour: vest }, GLOW: Record<ItemKind, number> = { small: 0xff8a7a, big: 0xff4b3a, armour: 0x58a6ff };

export const makeShelf = (scene: T.Scene, items: Item[]): (items: Item[], time: number) => void => {
  const all = items.map(i => { const body = MAKE[i.kind](), base = new T.Mesh(new T.RingGeometry(.42, .52, 32), new T.MeshBasicMaterial({ color: GLOW[i.kind], transparent: true, opacity: .8 })); base.rotation.x = -Math.PI / 2; base.position.set(i.at[0], i.at[1] + .02, i.at[2]); scene.add(body, base); return { body, base }; });
  return (now, time) => now.forEach((i, k) => { const { body, base } = all[k]!; body.visible = !i.wait; body.position.set(i.at[0], i.at[1] + .75 + Math.sin(time * 2.2 + k) * .07, i.at[2]); body.rotation.y = time * 1.6 + k; base.material.opacity = i.wait ? .22 : .8; });
};
```

```ts fichero view/board.ts
/** Reloj, marcador, clasificación y final. */
import { accuracy, ranking } from '../sim/match.ts';
import type { Match } from '../sim/match.ts';

const $ = (q: string): HTMLElement => document.querySelector<HTMLElement>(q)!;
export const COLORS = ['#6db3f5', '#ff8a4f', '#bd8cff', '#4fd08d'];
const rows = (m: Match): HTMLElement => {
  const t = document.createElement('table'), line = (cells: string[], tag: 'th' | 'td', color = ''): void => { const r = t.insertRow(); cells.forEach((c, i) => { const e = document.createElement(tag); e.textContent = c; if (tag === 'th') e.setAttribute('scope', 'col'); if (color && i === 1) e.style.color = color; r.append(e); }); if (cells[1] === 'Tú') r.className = 'me'; };
  line(['', 'Jugador', 'Bajas', 'Muertes'], 'th'); ranking(m.game).forEach((f, i) => line([String(i + 1), f.name, String(f.kills), String(f.deaths)], 'td', COLORS[f.id % COLORS.length])); return t;
};

export const makeBoard = (): { frame: (m: Match) => void; end: (m: Match) => void } => {
  const clock = $('#clock'), score = $('#score'), count = $('#count'), table = $('#table'); let shown = '';
  const text = (e: HTMLElement, s: string): void => { if (e.textContent !== s) e.textContent = s; };
  return {
    frame: m => {
      const s = Math.ceil(m.phase === 'ready' ? m.rules.time : m.left), me = m.game.fighters[0]!, rival = ranking(m.game).find(f => f !== me)!;
      text(clock, m.phase === 'extra' ? 'Desempate' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`); clock.classList.toggle('late', m.phase === 'extra' || m.phase === 'play' && m.left < 30);
      text(score, `Tú ${me.kills}   ·   ${rival.name} ${rival.kills}`); text(count, m.phase === 'ready' ? String(Math.ceil(m.left)) : '');
      const now = m.game.fighters.map(f => `${f.kills},${f.deaths}`).join(); if (now !== shown) { shown = now; table.replaceChildren(rows(m)); }
    },
    end: m => { const me = m.game.fighters[0]!; text($('#result'), m.winner === me ? 'Has ganado' : `Gana ${m.winner!.name}`); $('#final').replaceChildren(rows(m)); text($('#aim'), `Tu puntería: ${accuracy(me)} % (${me.hits} de ${me.shots} tiros)`); },
  };
};
```

```ts cambio view/sound.ts
<<<<
  jump: (): void =>
====
  take: (armour: boolean): void => { beep(.3, .12, armour ? 420 : 620, armour ? 620 : 930, 'triangle'); setTimeout(() => beep(.3, .16, armour ? 620 : 930, armour ? 840 : 1240, 'triangle'), 70); },
  count: (go: boolean): void => beep(.35, go ? .4 : .14, go ? 880 : 440, go ? 880 : 440, 'triangle'),
  jump: (): void =>
```

```html cambio view/index.html
<<<<
<div id="health"><b>100</b> vida</div>
<div id="score"></div>
====
<div id="health"><b>100</b> vida<span></span></div>
<div id="top"><div id="clock"></div><div id="score"></div></div>
<div id="count"></div>
<div id="take" role="status"></div>
<div id="table"></div>
<<<<
<div id="menu">
====
<div id="end">
  <main>
    <h1 id="result"></h1>
    <div id="final"></div>
    <p id="aim"></p>
    <button id="other">Otra partida</button>
    <button id="change" class="plain">Cambiar dificultad</button>
  </main>
</div>
<div id="menu">
<<<<
    <p id="note" role="status"></p>
====
    <button id="leave" class="plain">Dejar esta partida</button>
    <p id="note" role="status"></p>
    <p id="goal">Todos contra todos. Gana quien llegue a 15 bajas o vaya primero a los 5 minutos.</p>
<<<<
      <dt>Esc</dt>
====
      <dt>Tab</dt><dd>Clasificación, mientras lo mantienes</dd>
      <dt>Esc</dt>
<<<<
<legend>Dificultad del bot</legend>
====
<legend>Dificultad de los bots <small>(se cambia entre partidas)</small></legend>
```

```css cambio view/style.css
<<<<
body:not(.playing) :is(#cross, #speed, #mark, #from, #health, #score, #feed, #dead) { display: none; }
====
body:not(.playing) :is(#cross, #speed, #mark, #from, #health, #top, #count, #take, #table, #feed, #dead) { display: none; }
<<<<
#score { position: fixed; top: 20px; left: 50%; translate: -50% 0; padding: 6px 18px; background: #101824b3; border-radius: 8px; font-size: 20px; font-weight: 700; font-variant-numeric: tabular-nums; white-space: pre; }
====
#health span:not(:empty) { margin-left: 16px; padding: 4px 12px; border-radius: 8px; background: #101824b3; font-size: 22px; font-weight: 700; color: #8cc4ff; }
#top { position: fixed; top: 16px; left: 50%; translate: -50% 0; padding: 6px 20px 8px; background: #101824b3; border-radius: 8px; text-align: center; font-variant-numeric: tabular-nums; }
#clock { font-size: 28px; font-weight: 700; line-height: 1.2; } #clock.late { color: #ff9d8f; }
#score { white-space: pre; }
#count { position: fixed; left: 50%; top: 26%; translate: -50% 0; font-size: 130px; font-weight: 800; line-height: 1; text-shadow: 0 3px 14px #0009; }
#take { position: fixed; left: 50%; bottom: 110px; translate: -50% 0; font-size: 20px; font-weight: 700; opacity: 0; text-shadow: 0 1px 4px #000c; }
#table { position: fixed; left: 50%; top: 50%; translate: -50% -50%; width: min(440px, 90vw); padding: 14px 20px; background: #101824e6; border-radius: 10px; visibility: hidden; } body.tab #table { visibility: visible; }
table { width: 100%; border-collapse: collapse; font-size: 18px; font-variant-numeric: tabular-nums; } th { font-size: 13px; color: #a9b8c9; } :is(th, td) { padding: 6px 8px; text-align: right; } :is(th, td):nth-child(2) { width: 60%; text-align: left; font-weight: 700; } tr.me { background: #ffffff14; }
#end { position: fixed; inset: 0; display: none; place-items: center; background: #101824a6; overflow: auto; } body.over #end { display: grid; } body.over #menu { display: none; }
#aim { margin: 14px 0; color: #c5d0dd; } #goal { margin-bottom: 14px; color: #c5d0dd; }
button.plain { margin-top: 10px; background: #2a3a50; color: #f3f6fa; } button.plain:hover { background: #35485f; } button:disabled { opacity: .55; cursor: default; }
#leave { display: none; } body.begun #leave { display: block; } fieldset:disabled { opacity: .5; } small { color: #a9b8c9; }
```

```ts cambio view/main.ts
<<<<
import { SKILL, makeMind } from '../sim/bot.ts';
====
import { SKILL } from '../sim/bot.ts';
<<<<
import { advance, makeGame } from '../sim/game.ts';
import type { Fighter, Happening, Intent } from '../sim/game.ts';
====
import type { Fighter, Happening, Intent } from '../sim/game.ts';
import { GIVES } from '../sim/items.ts';
import { makeMatch, play } from '../sim/match.ts';
<<<<
import { makeFight } from './fight.ts';
====
import { makeBoard } from './board.ts';
import { makeFight } from './fight.ts';
import { makeShelf } from './items.ts';
<<<<
const game = makeGame(arena, makeNav(arena), [{ name: 'Bot', level: word() }], (Math.random() * 2 ** 31) | 0), me = game.fighters[0]!, fight = makeFight(scene, camera);
for (const r of document.querySelectorAll<HTMLInputElement>('[name=level]')) { r.checked = r.value === word(); r.addEventListener('change', () => { for (const f of game.fighters) if (f.mind) f.mind = makeMind(r.value as Level); try { localStorage.setItem('arena.level', r.value); } catch { /* se juega igual */ } }); }
let yaw = me.look, pitch = 0, playing = false, hold = false, tap = 0;
const release = (): void => { keys.clear(); hold = false; tap = 0; };
const set = (on: boolean): void => { playing = on; release(); document.body.classList.toggle('playing', on); $('#play').textContent = 'Seguir'; if (on) wake(); else hush(); };
====
let level = word();
const nav = makeNav(arena), start = () => makeMatch(arena, nav, level, (Math.random() * 2 ** 31) | 0), fight = makeFight(scene, camera), board = makeBoard();
let match = start(), game = match.game, me = game.fighters[0]!; const shelf = makeShelf(scene, game.items);
let yaw = me.look, pitch = 0, playing = false, hold = false, tap = 0;
const release = (): void => { keys.clear(); hold = false; tap = 0; document.body.classList.remove('tab'); };
/** Se ha empezado a jugar: hasta que acabe o se deje, la dificultad no se toca. */
const begun = (on: boolean): void => { document.body.classList.toggle('begun', on); $<HTMLFieldSetElement>('fieldset').disabled = on; $('#play').textContent = on ? 'Seguir' : 'Jugar'; };
const renew = (): void => { match = start(); game = match.game; me = game.fighters[0]!; game.news.length = 0; yaw = me.look; pitch = 0; eye = me.body.pos[1]; dip = 0; debt = 0; feed.replaceChildren(); document.body.classList.remove('over'); begun(false); };
const set = (on: boolean): void => { playing = on; release(); document.body.classList.toggle('playing', on); if (on) { begun(true); wake(); } else if (match.phase !== 'end') hush(); };
for (const r of document.querySelectorAll<HTMLInputElement>('[name=level]')) { r.checked = r.value === level; r.addEventListener('change', () => { level = r.value as Level; renew(); try { localStorage.setItem('arena.level', level); } catch { /* se juega igual */ } }); }
/** Los botones tardan un segundo en servir: quien acaba disparando no debe pulsarlos sin querer. */
const finish = (): void => { board.end(match); document.body.classList.add('over'); const buttons = document.querySelectorAll<HTMLButtonElement>('#end button'); buttons.forEach(b => { b.disabled = true; }); setTimeout(() => buttons.forEach(b => { b.disabled = false; }), 1000); document.exitPointerLock(); };
<<<<
$('#play').addEventListener('click', () => void grab());
====
$('#play').addEventListener('click', () => void grab());
$('#leave').addEventListener('click', renew);
$('#change').addEventListener('click', renew);
$('#other').addEventListener('click', () => { renew(); void grab(); });
<<<<
e.preventDefault(); keys.add(e.code); });
addEventListener('keyup', e => keys.delete(e.code));
====
e.preventDefault(); if (e.code === 'Tab') document.body.classList.add('tab'); keys.add(e.code); });
addEventListener('keyup', e => { if (e.code === 'Tab') document.body.classList.remove('tab'); keys.delete(e.code); });
<<<<
const board = (): void => { $('#score').textContent = game.fighters.map(f => `${f.name} ${f.kills}`).join('   ·   '); };
====
const take = $('#take'), vest = $('#health span');
<<<<
sound.die(); board();
  } else if
====
sound.die();
  } else if (n.type === 'take') {
    if (n.who === me.id) { const g = GIVES[n.kind]; take.textContent = g.armour ? `+${g.armour} de armadura` : `+${g.health} de vida`; pulse(take, 1.3); sound.take(g.armour > 0); }
  } else if
<<<<
shots = me.since; advance(game, input()); tap
====
shots = me.since, stage = match.phase, sec = Math.ceil(match.left); play(match, input()); tap
<<<<
  for (const n of game.news.splice(0)) tell(n);
};
====
  if (stage === 'ready' && (match.phase !== 'ready' || Math.ceil(match.left) !== sec)) sound.count(match.phase !== 'ready');
  for (const n of game.news.splice(0)) tell(n);
  if (match.phase === 'end') finish();
};
<<<<
String(me.health); life.classList
====
String(me.health); vest.textContent = me.armour ? `${me.armour} armadura` : ''; life.classList
<<<<
me.body.ground); frame(time);
====
me.body.ground); shelf(game.items, time); board.frame(match); frame(time);
<<<<
while (debt >= TICK) { step(); debt -= TICK; } }
====
while (debt >= TICK && match.phase !== 'end') { step(); debt -= TICK; } }
<<<<
game.news.length = 0; board(); requestAnimationFrame
====
game.news.length = 0; requestAnimationFrame
<<<<
{ arena: { game, me, get yaw()
====
{ arena: { get match() { return match; }, get game() { return game; }, get me() { return me; }, get yaw()
```

- [x] **Paso 4:** `npm run check`, `npm run build` y `node scripts/look.ts dist/capturas`. «Todo bien», y mirar las capturas.
- [x] **Paso 5:** commit `[ARENA-F3-T4]: Add the scoreboard, the ending and the pickups on screen`.

---

### Tarea 5: documentos y versión 0.3.0

- [x] README (paso 3, tecla Tab, partidas simuladas y tabla de versiones), `CHANGELOG.md`, `docs/plans/README.md` y el diseño general.
- [x] Commit `[ARENA-F3-T5]: Record the full match`; integrar en `develop` con `--no-ff`; `develop` a `main` según el README; etiqueta `v0.3.0`; `main` vuelve a `develop`. Sin subir nada.
