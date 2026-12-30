# Arena

Juego de disparos en primera persona, rápido y arcade, en el navegador, sin conexión y contra bots. Nombre provisional. Hay una campaña de cinco misiones y una partida completa contra tres bots, con Desert Eagle, UMP, SPAS-12, AK-47, botiquines y armadura, en dos modos (todos contra todos y último en pie) y dos mapas: una nave industrial y la plaza de la Virgen de Valencia. El diseño está en [docs/specs/2026-12-27-arena.md](docs/specs/2026-12-27-arena.md) y el estado de cada paso, en [docs/plans/README.md](docs/plans/README.md).

## Jugar

En el navegador, sin instalar nada: <https://apergas.github.io/arena/>. Hace falta teclado y ratón.

O desde el código:

```bash
npm install      # solo la primera vez
npm start        # prepara dist/arena.html y lo abre
```

También se puede abrir `dist/arena.html` directamente: no necesita servidor ni conexión.

| Tecla | Qué hace |
|---|---|
| W A S D o flechas | Moverse |
| Ratón | Mirar |
| Clic | Disparar; con la pistola, pulsar varias veces va más rápido que mantener |
| Q o rueda | Alternar entre la pistola y la otra arma |
| E | Soltar el arma, que se queda en el suelo con sus balas; con el hueco libre, se coge otra al pasar por encima |
| Espacio | Saltar; mantenido, encadena saltos y coge velocidad |
| Control o C | Agacharse, mientras se mantiene: se va más despacio y las cajas bajas cubren. En Windows, mejor C: Control y W cierran la pestaña |
| Tab | Clasificación, mientras se mantiene; en la campaña, los objetivos |
| Esc | Pausa |

Para ir aún más rápido: en el aire, suelta W, mantén A o D y gira el ratón hacia ese mismo lado.

## Comprobar

```bash
npm run format                   # pone todo el código con el mismo formato (Prettier)
npm run check                    # formato, tipos y pruebas
node scripts/look.ts <carpeta>   # abre el juego de verdad, lo maneja y hace capturas
node scripts/city.ts <carpeta>   # lo mismo en Valencia, con capturas de la plaza
node scripts/soldier.ts <carpeta> # mide pies, cabeza y caída de los soldados, con capturas
node scripts/pace.ts             # una partida entera en el juego de verdad: su peor segundo; con «valencia» detrás, en Valencia
node scripts/matches.ts normal 20 valencia # partidas de bots en Valencia; sin lo último, en la nave
node scripts/matches.ts normal   # detrás, partidas, mapa y modo: veinte partidas enteras de cuatro bots: que acaben, que nadie se atasque y que sean justas
node scripts/missions.ts normal 20 # las misiones enteras, con un bot que no puede morir; detrás, el número de una sola
```

## Cómo está hecho

- `sim/`: las reglas, sin pantalla. `map.ts`, la nave; `place.ts`, Valencia, desde `assets/valencia.json`, que prepara `scripts/place.ts`; `blocks.ts`, los muros en cualquier ángulo; `facade.ts`, dónde van ventanas y balcones; `move.ts`, el movimiento y los choques; `game.ts`, disparos, daño y muertes; `weapons.ts`, las armas, sus balas y el cambio de una a otra; `items.ts`, botiquines, armadura y armas del mapa; `match.ts`, fases, reloj y quién gana; `modes.ts`, los modos de juego; `missions.ts`, las misiones de la campaña, y `mission.ts`, el motor que las lleva; `maps.ts`, la lista de mapas; `bot.ts`, lo que decide el bot; `nav.ts`, por dónde puede ir. Los números que cambian el tacto están al principio de `move.ts`; los de cada arma, en `WEAPONS` (`weapons.ts`); el tamaño de los bots, en `BIG` (`game.ts`), y los de cada dificultad, en `SKILL` (`bot.ts`); cuánto aprietan juntos los enemigos de la campaña, en `SHARE` (`bot.ts`).
- `view/`: dibujo con Three.js y sonidos. `cover.ts` es la portada: el menú y la carga del mapa elegido al pulsar Jugar. `main.ts`, el juego, lo une todo y lleva el reloj; `assets.ts` dice qué recursos pide cada mapa, `blocks.ts` los saca del HTML y `maps.ts` dice cómo se dibuja cada uno. Lo demás, por carpetas: `screen/`, menú, controles y marcador; `fight/`, armas, manos, soldados y efectos; `sound/`, que incluye la música y los botones del menú (`lobby.ts`); `hall/`, la nave, y `valencia/`. Las formas redondas (`round.ts`) van dentro de las cajas rectas con las que se choca. En Valencia, la plaza son modelos: `plaza.ts`, los edificios y el pavimento; `yard.ts`, los jardines, las palmeras y los muebles, y `fountain.ts`, la fuente. Lo de alrededor se dibuja con código: `city.ts`, la ciudad; `front.ts`, las casas de cerca, con los huecos hundidos en la pared, y los locales; `street.ts`, lo que hay en la calle; `herd.ts`, los modelos repetidos y su detalle según la distancia, y `landmarks.ts`, los monumentos que no trae el modelo.
- `scripts/`: empaquetar, probar y preparar los recursos (modelos, texturas, luz y sonidos) desde `assets/source/`. Soldado, brazos, armas, luz, mobiliario, plantas y la fuente salen de Blender (`scripts/blender/`); la plaza y sus jardines, de `plaza.py` y `yard.py`, en la misma carpeta, que solo necesitan Python; cajas, plataformas, focos, botiquín y chaleco, de Sculta: `node scripts/sculta.ts` los rehace desde `scripts/sculta/`. Si cambian, hay que poner su huella nueva en `assets/LICENCIAS.md`.

### Añadir un modo, un arma o un mapa

El menú, el marcador, los bots y las pruebas recorren estas listas. Si falta algo, lo dicen los tipos o `tests/lists.test.ts`.

- **Modo:** una entrada en `LIST`, en `sim/modes.ts`. Obligatorio: título, texto y por qué se puntúa. Opcional: tiempo y puntos, arma con la que se aparece, qué objetos hay, si se vuelve tras caer, qué pasa con cada baja y cuándo acaba. Con dos o más, el menú enseña los botones para elegir. Los bandos (`side`) y las órdenes de los bots (`order`) ya existen, pero solo los usa la campaña.
- **Misión:** una ficha en `MISSIONS`, en `sim/missions.ts`: mapa, salida y objetivos, que son llegar a un sitio, eliminar o aguantar oleadas. Va detrás de las que hay, porque el progreso se guarda por su orden. `tests/mission.test.ts` cuenta cuántas son y comprueba que se llega a todo.
- **Arma:** sus números, cómo la usan los bots y, si tiene retroceso, su patrón en `kick`, en `LIST` (`sim/weapons.ts`); cómo se ve y suena, en `LOOK` (`view/fight/armoury.ts`); su modelo, en `guns.glb` (`scripts/blender/`), con los nodos que dice `Look`; y dónde aparece, en `makeItems` (`sim/items.ts`) para la nave y en `scripts/place.ts` para Valencia. Puede usar un sonido que ya haya; uno nuevo se apunta en `view/sound/takes.ts` y en `NOISES` (`view/assets.ts`).
- **Mapa:** su nombre y sus cajas, apariciones y objetos, en `LIST` (`sim/maps.ts`), qué recursos pide, en `KITS` (`view/assets.ts`), y cómo se dibuja, en `DRAW` (`view/maps.ts`). La imagen de la portada, `assets/cover/<mapa>.webp`, la hace `node scripts/covers.ts` con un punto de vista en `VIEWS`; para la primera vez vale cualquier imagen con ese nombre. Los caminos de los bots se calculan al abrirlo; si tarda, se guardan como los de Valencia.

Si cambian Valencia o el movimiento, hay que rehacer los caminos guardados: `node scripts/paths.ts`, y su huella en `assets/LICENCIAS.md`. Si se olvida, falla `tests/paths.test.ts`.

Identificadores en inglés; pantalla y documentos en español.

El mapa de Valencia sale de datos de [OpenStreetMap](https://www.openstreetmap.org/copyright) (© OpenStreetMap contributors), con licencia [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). `assets/valencia.json` se publica con esa misma licencia. El origen de todo lo demás está en [assets/LICENCIAS.md](assets/LICENCIAS.md).

## Ramas (GitFlow)

| Rama | Sale de | Se integra en |
|---|---|---|
| `main` | Base inicial | Es la que manda: solo recibe versiones, cada una con su etiqueta |
| `develop` | `main` | `main`, al sacar una versión; `main` vuelve a `develop` |
| `feature/ARENA-F3-full-match` | `develop` | `develop` |
| `hotfix/ARENA-F3-fix-clock` | `main` | `main`, y `main` vuelve a `develop` |
| `test/test-arena` | La rama de trabajo | Nunca se integra: es para probar |

- Una rama `feature/*` por plan, con descripción corta en inglés y guiones. Las features nunca se integran en `main`.
- Commits: `[ARENA-F3-T1]: Add the match clock` (tarea) o `[ARENA-F3]: …` (plan, integración, versión). En inglés, verbo en imperativo, sin atribución a la IA.
- Se integra con `--no-ff`.
- Las ramas `test/*` no llevan ticket. `test/test-arena` es el juego con la opción «Sin bots» y una diana; al acabar cada tarea se le mezcla la rama de trabajo, nunca al revés.
- Las ramas `feature/*` ya integradas se borran. Se conservan `main`, `develop` y todas las etiquetas. No hay ramas `release/*`: de una versión queda su etiqueta (decisión del usuario, 2026-12-27).

## Versiones

La etiqueta anotada `vX.Y.Z` es la referencia de cada versión. Cada paso que se puede jugar es una versión: sube Y con cada capacidad nueva y Z con cada corrección.

| Versión | Qué se puede jugar |
|---|---|
| `v0.1.0` | Mapa de cajas grises y movimiento |
| `v0.2.0` | Pistola y un bot |
| `v0.3.0` | Partida completa contra tres bots, con botiquines y armadura |
| `v0.4.0` | Lo mismo, con soldados, nave, luz y sonido realistas |
| `v0.5.0` | Ametralladora y escopeta, que se recogen del mapa |
| `v0.6.0` | Lo mismo, con la nave y sus objetos redondeados |
| `v0.7.0` | Tres rivales distintos, uno por personaje |
| `v0.8.0` | Valencia, un segundo mapa sacado de la ciudad real |
| `v0.8.1` | Lo mismo, con las fachadas de varias partes corregidas |
| `v0.9.0` | Valencia con relieve, el jardín del Palau, terrazas y contenedores |
| `v0.9.1` | Lo mismo, con las tiendas, las terrazas y los setos corregidos |
| `v0.9.2` | Lo mismo, con la fuente del Turia nueva |
| `v0.9.3` | Lo mismo, con el ratón menos sensible de partida |
| `v1.0.0` | La plaza de la Virgen completa, con sus edificios, su suelo, sus jardines y l'Almoina, y la calle del Micalet hasta la plaza de la Reina |
| `v1.0.1` | Lo mismo, con el menú repartido en páginas |
| `v1.1.0` | Un segundo modo, último en pie, y agacharse |
| `v1.1.1` | Lo mismo, con la caída de los bots corregida |
| `v1.1.2` | Lo mismo, con Valencia más rápida de cargar |
| `v1.2.0` | Entrada y portada al instante, carga solo del mapa elegido, y música y botones con sonido en el menú |
| `v1.3.0` | La AK-47, con retroceso que se aprende, y la UMP, la SPAS-12 y la Desert Eagle |
| `v1.4.0` | Una campaña de cinco misiones, contra enemigos que van juntos |

Cómo sale una versión:

1. En `develop` se pone la versión en `package.json` y se cierran los cambios en `CHANGELOG.md`.
2. Se pasa `npm run check` y se prueba el juego con `node scripts/look.ts <carpeta>`.
3. `develop` se integra en `main` con `--no-ff`: `[ARENA-F<n>]: Release Arena X.Y.Z`.
4. Se etiqueta ese commit: `git tag -a vX.Y.Z -m "Release X.Y.Z"`.
5. `main` vuelve a `develop`.
6. Se suben `main`, `develop` y la etiqueta. Al llegar a `main`, `.github/workflows/pages.yml` pasa las pruebas y publica el juego en GitHub Pages.
