# Campaña: plan de implementación

**Objetivo:** cinco misiones para un jugador, con historia por radio, sobre los dos mapas que ya hay.

**Diseño:** [`../specs/2026-12-30-campana.md`](../specs/2026-12-30-campana.md). Rama: `feature/ARENA-F15-campaign`, desde `develop`. Versión `1.4.0`.

**Arquitectura:** las misiones son datos (`sim/missions.ts`) y un motor (`sim/mission.ts`) las convierte en un `Mode`. El estado va en `Game.mission`, que en las partidas de siempre no existe: así todo lo nuevo se salta con una sola pregunta.

Los números de enemigos y los tiempos se ajustan jugando.

## Reglas para todas las tareas

- Los modos de siempre no cambian: sus pruebas pasan sin tocarlas y, con la misma semilla, dan la misma partida. Ninguna rama nueva llama a `random(g)` fuera de una misión.
- `sim/` no usa `Math.random`, reloj ni pantalla, y nunca importa de `view/`.
- `sim/missions.ts` solo importa tipos: lo usa el menú, que no debe cargar con los mapas.
- Identificadores en inglés; pantalla y documentos en español.
- Primero la prueba, verla fallar y después el código.
- `npm run check` antes de cada commit. Se para al acabar cada tarea para que el usuario la pruebe.

## Ficheros

| Fichero | Qué cambia | Tarea |
|---|---|---|
| `.gitattributes`, `tests/assets.test.ts`, `scripts/build.ts` | Que el proyecto funcione en Windows | 0 |
| `sim/missions.ts` (nuevo) | Tipos y fichas | 1, 2 y 4 |
| `sim/mission.ts` (nuevo) | El motor | 1, 2 y 4 |
| `sim/game.ts` | `side`, `full` y `mission`; balas y ruido entre compañeros | 1 |
| `sim/bot.ts` | Compañeros y órdenes | 1 |
| `sim/match.ts` | `makeMission` y el final por resultado | 1 |
| `view/main.ts`, `view/cover.ts` | Empezar una misión y avisos nuevos | 1 y 3 |
| `view/screen/board.ts`, `view/screen/hud.ts` | Objetivo, radio, marca, jefe y final | 1, 3 y 4 |
| `view/screen/menu.ts`, `view/index.html`, `view/style.css` | Página de campaña y progreso | 3 |
| `view/fight/items.ts` | El maletín | 4 |
| `scripts/missions.ts` (nuevo) | Misiones enteras jugadas por un bot | 1 |
| `tests/mission.test.ts` (nuevo) | Pruebas | 1, 2 y 4 |

---

### Tarea 0: que las comprobaciones pasen en Windows

Medido el 30 de diciembre en este equipo, con Node 26.15.1: tipos bien, 165 de 168 pruebas bien, 2 fallos, una que se salta por faltar los datos originales de OpenStreetMap, y 102 ficheros con mal formato. En una copia con los finales de línea originales, el formato pasa entero y queda un solo fallo.

- [x] `.gitattributes` con `* text=auto eol=lf`, y sacar otra vez los ficheros. Hoy `core.autocrlf` los convierte a CRLF, y eso rompe el formato, la huella de `paths.json` y una prueba de la portada.
- [x] `tests/assets.test.ts`: comparar con `/`. En Windows busca `cover\hall.webp` y no lo encuentra en las licencias.
- [x] `scripts/build.ts`: `npm start` abre el juego con `open` o `xdg-open`, que en Windows no existen. Se añade `explorer`.
- [x] `npm run check` entero en verde, antes de tocar nada más.

### Tarea 1: bandos, órdenes, motor y misión 1

**Da:**

```ts
// sim/missions.ts
export type Order = { kind: 'guard'; at: Vec } | { kind: 'hunt' };
export interface Foes {
  /** Sin nombre son guardias. Nova, Kilo y Brasa van a su puesto: 1, 2 y 3. */
  name?: 'Nova' | 'Kilo' | 'Brasa';
  count: number;
  order: Order;
  /** Vivos a la vez de este grupo, y segundos entre uno y otro. */
  most?: number;
  every?: number;
  health?: number;
  armour?: number;
  gun?: Gun;
}
export type Goal = { text: string; radio?: string; foes?: Foes[] } & (
  | { kind: 'reach'; at: Vec; radius: number; carry?: 'take' | 'leave' }
  | { kind: 'clear'; /** Si se dice, basta con él. */ target?: Foes['name'] }
  | { kind: 'waves'; waves: number[]; rest: number }
);
export interface Mission {
  title: string;
  map: MapName;
  start: Spawn;
  goals: Goal[];
}

// sim/mission.ts
export interface MissionState {
  mission: Mission;
  goal: number;
  time: number;
  result: 'won' | 'lost' | null;
  // …y lo que lleva el objetivo: por salir, caídos, oleada y espera.
}
export const MOST = 5;
export const missionMode = (m: Mission): Mode;
```

- `Fighter` gana `side`, `full` (vida máxima, para la barra del jefe) y `order`. En las partidas de siempre, `side` es su `id`: cada uno, su bando.
- `Happening` gana `goal` y `radio`.

**Pruebas primero**, en `tests/mission.test.ts`:

- [x] Un tiro atraviesa a un compañero sin herirlo y da al jugador que está detrás.
- [x] Un bot no elige ni oye a un compañero.
- [x] Un guardia solo no se aleja más de 12 m de su puesto en un minuto; si oye un tiro, va, y luego vuelve.
- [x] Un perseguidor en la otra punta de la nave llega hasta un jugador quieto.
- [x] Los objetivos se cumplen en orden, y llegar antes de tiempo al siguiente no cuenta.
- [x] Al caer el jugador, el resultado es `lost`, una sola vez, y nada se mueve después.
- [x] La misma semilla da la misma misión.
- [x] Desde la salida se llega a cada objetivo, para todas las misiones de la lista.

**Código:**

- [x] `sim/game.ts`: `trace` se salta a los del mismo bando y `shoot` no avisa a los compañeros.
- [x] `sim/bot.ts`: `think` se salta a los del mismo bando. Con orden de perseguir, cada 5 segundos `last` pasa a ser donde está el jugador, con `age` a 2: con menos de 1,5 apuntaría a través de la pared. Con orden de vigilar, la ronda va a un punto de paso a menos de 10 m del puesto, en vez de a una aparición.
- [x] `sim/mission.ts`: cinco puestos creados al empezar, con `dead` a infinito hasta que se usan. Al ocuparlos se cambian nombre, vida, arma y orden, y se les da una mente nueva.
- [x] Un puesto no se vuelve a usar hasta pasado `RESPAWN`. Si se ocupara en el mismo paso, el dibujo no vería la muerte y el cuerpo no caería.
- [x] Dónde salen: los guardias, en puntos de paso a entre 4 y 10 m de su puesto; los demás, en las apariciones del mapa. De ellos, uno a más de 15 m y que el jugador no vea; si no hay, el más lejano.
- [x] `sim/match.ts`: si hay `mission.result`, fase `end`, con el jugador como ganador o nadie. `rules.time` y `goal`, infinitos.
- [x] `view/main.ts` y `board.ts`: el tiempo jugado en vez del que queda, el objetivo donde va el marcador, los textos de radio y un final mínimo.
- [x] Un botón provisional «Campaña» que empieza la misión 1. `menu.map` devuelve el mapa de la misión mientras haya una elegida: la portada y la carga ya se guían por él.
- [x] `scripts/missions.ts <dificultad> [veces] [misión]`: un bot en el sitio del jugador, sin poder morir, que va a cada objetivo. Avisa de atascos, de más de 5 vivos y de misiones que no acaban.
- [x] Comprobar: `npm run check`, `matches.ts` en los dos mapas, `missions.ts` y `look.ts`.
- [ ] **Parada: el usuario juega la misión 1.** Aquí se decide si pelear contra todos es divertido.

### Tarea 2: oleadas y misión 2

- [x] Pruebas: salen 3, 4, 5 y 5; la siguiente espera a que caiga el último y 10 segundos más; nunca hay más de 5 vivos.
- [x] El objetivo `waves` y su cuenta en pantalla.
- [x] Medir en los dos mapas, a 1600×900, con cinco enemigos disparando. Si no llega a 60 imágenes por segundo, `MOST` baja a 4. Mirar aparte lo que cuestan los caminos: cinco perseguidores los rehacen cada 0,8 segundos.
  Medido el 30 de diciembre en Chrome, con una Radeon RX 9060 XT: 60 imágenes por segundo en los dos mapas y, sin límite, 381 en la nave y 158 en Valencia. La simulación entera, con los caminos, cuesta 2,6 ms en la peor imagen. `MOST` se queda en 5.
- [ ] **Parada: el usuario juega la misión 2.**

### Tarea 3: menú, progreso y final

- [x] La página «Campaña», con la dificultad, las cinco misiones y su estado. Sale de la lista: añadir una misión no toca el menú.
- [x] Progreso en `arena.campaign`: por misión, la dificultad más alta y el mejor tiempo. Lo estropeado se ignora. La función que lo lee va aparte y con pruebas.
- [x] Si no se puede guardar, todas abiertas.
- [x] La marca de destino, pegada al borde si queda fuera de la vista o detrás.
- [x] El tabulador con los objetivos.
- [x] El final: «Siguiente misión» o «Reintentar», y «Volver a la campaña». La siguiente puede estar en un mapa sin cargar: pasa por la pantalla de carga.
- [x] Comprobar que «Jugar» conserva su mapa y su modo tras una misión.
- [ ] **Parada: el usuario prueba el menú.**

### Tarea 4: misiones de Valencia

- [x] Vida, armadura y arma de los jefes; no buscan botiquines; Nova y Brasa pasan a perseguir en cuanto ven al jugador.
- [x] Misión 3.
- [x] El maletín, que se coge y se entrega, y el puesto 2 reservado para Kilo aunque queden guardias. Misión 4.
- [x] Los refuerzos de Brasa al bajar de 200 y de 100, una vez cada uno aunque un tiro cruce los dos límites. La misión acaba al caer él. Misión 5.
- [x] La barra del jefe.

### Tarea 5: ajuste y versión

- [x] Las cinco misiones con veinte semillas en cada dificultad, sin atascos.
- [ ] El usuario las completa en normal; se ajustan enemigos y botiquines.
  Hecho sin paradas, a petición del usuario. Como referencia se probó un bot difícil que sí puede morir, sesenta veces por misión: en normal gana la 1 el 88 % de las veces, la 4 el 5 % y las demás nunca; con los enemigos de uno en uno, la 4 el 25 %, la 2 el 5 %, la 5 el 3 % y la 3 nunca. No se cubre ni espera a curarse, así que no sirve para ajustar. Los números son los del diseño.
  El usuario jugó la misión 2 y la encontró dificilísima incluso en fácil cuando se juntaban muchos. Los enemigos se reparten ahora los tiros (`SHARE`, en `sim/bot.ts`). El mismo bot, cuarenta veces, pasa en fácil de ganar 6 a ganar 38 en la misión 2 y de 3 a 39 en la 3; en normal, con cinco a la vez recibe 8 de daño por segundo en la última oleada en vez de 30.
- [x] `README.md`, `CHANGELOG.md`, `package.json` en `1.4.0` y la tabla de `docs/plans/README.md`.
