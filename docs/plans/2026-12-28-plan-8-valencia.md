# Valencia: plan de implementación

**Diseño:** [`../specs/2026-12-28-valencia.md`](../specs/2026-12-28-valencia.md). Rama: `feature/ARENA-F8-valencia`.

Para todas las tareas: la nave no cambia, `sim/` sigue sin importar nada de `view/`, y cada una acaba con `npm run check`, `npm run build` y `look.ts`. Al terminar se mezcla la rama en `test/test-arena`.

### Tarea 1: muros en cualquier ángulo

**Ficheros:** `sim/map.ts`, `sim/move.ts`, `sim/game.ts`, `sim/nav.ts`, `sim/items.ts`, `view/surface.ts`; pruebas nuevas en `tests/blocks.test.ts`.

Lo que se añade a `Arena` es opcional: la nave y los mapas de las pruebas actuales no lo llevan y siguen valiendo tal cual.

```ts
/** Prisma vertical de base convexa. `open` dice qué lados dan a la calle: los demás son juntas con otro bloque y no empujan. */
export interface Block { base: [number, number][]; open: boolean[]; low: number; high: number; kind: Kind; /** Se puede andar por encima. */ walk: boolean }
export interface Arena { /* lo de ahora */ blocks?: Block[]; items?: { kind: ItemKind; at: Vec }[] }
```

- [x] **Paso 1:** en `tests/blocks.test.ts`, un barrio inventado: plaza, calles a 17° y 41°, una manzana que se rodea, un callejón y un edificio en L partido en dos bloques.
- [x] **Paso 2:** pruebas de choque, que deben fallar. Contra una fachada en 24 ángulos y a 10, 13 y 20 m/s: nunca queda dentro, y conserva la velocidad que va a lo largo de la pared (5 % de margen). Por la junta de la L pasa sin frenarse. En una esquina hacia dentro se para sin temblar. A un bloque de 0,5 m se sube andando y a uno de 1,2 m, saltando.
- [x] **Paso 3:** `move.ts`. Tras mover por ejes contra las cajas, se saca el cuerpo de cada bloque por el lado abierto en el que menos ha entrado y se quita solo la velocidad que va contra ese lado. El escalón y la caída usan también los bloques. `blocked` los tiene en cuenta.
- [x] **Paso 4:** pruebas de tiros y visión: distancia y dirección de la cara en paredes torcidas, y no ver a través. Después, `wall` en `game.ts`.
- [x] **Paso 5:** `nav.ts` crea puntos sobre los bloques con `walk` y nunca en azoteas. Prueba: de cualquier punto de la calle se llega a los demás.
- [x] **Paso 6:** los objetos salen de `arena.items` y, si no los hay, de los sitios de la nave.
- [x] **Paso 7:** comprobar que la nave es la misma. Antes de tocar nada se guarda el resultado de 20 partidas con `matches.ts`; después tiene que salir idéntico.
- [x] **Paso 8:** commit `[ARENA-F8-T1]: Let walls stand at any angle`.
- [x] **Parada.** En pantalla no hay nada nuevo que probar.

**Al hacerla.** 83 pruebas. Las partidas de la nave salen idénticas, coordenada a coordenada, en las tres dificultades. Un barrio inventado de 150 m con 125 bloques calcula sus caminos en 0,33 s.

- Partir un edificio y chocar con sus trozos está en `sim/blocks.ts`.
- Para no engancharse hacen falta también las esquinas: cada bloque apunta cuáles paran de frente a quien viene por un eje.
- Los bloques se buscan por casillas de 4 m, para que los caminos se calculen deprisa.

### Tarea 2: Valencia en gris

**Ficheros:** nuevos `scripts/place.ts`, `sim/place.ts`, `assets/valencia.json`, `tests/place.test.ts` y `view/city.ts`; cambian `view/main.ts`, `view/index.html`, `view/assets.ts`, `view/fight.ts`, `scripts/matches.ts`, `scripts/look.ts` y `assets/LICENCIAS.md`.

- [x] **Paso 1: permiso del usuario** para descargar los datos de OpenStreetMap: edificios, calles, plazas, árboles y mobiliario de la zona, con 100 m más alrededor. Una sola petición a `overpass-api.de`; se estima menos de 5 MB.
- [x] **Paso 2:** mirar lo descargado antes de seguir: cuántos edificios traen altura o plantas, si los monumentos vienen por partes y si hay patios. Con eso se fijan el centro y el lado. Si faltan muchas alturas, se lee la licencia del Catastro y se propone.
- [x] **Paso 3:** pruebas de `tests/place.test.ts` con un fichero pequeño escrito a mano: metros y orientación, patio, altura conocida, altura por plantas y altura estimada, edificio cortado por el borde y mismo resultado con la misma semilla.
- [x] **Paso 4:** `scripts/place.ts`: convierte, recorta, parte los edificios en bloques convexos, cierra pasos de menos de 2 m, pone vallas en los bordes y reparte apariciones y objetos. Falla si algo queda sin camino.
- [x] **Paso 5:** `sim/place.ts`: `makePlace(data): Arena`. Prueba con el fichero de verdad: esquinas a menos de 5 cm de los datos y caminos entre todas las apariciones y todos los objetos.
- [x] **Paso 6:** `view/city.ts`: suelo, edificios grises, los de alrededor que solo se ven, cielo liso, sol y sombras.
- [x] **Paso 7:** en el menú, «Mapa: Arena / Valencia», que se recuerda y se cambia entre partidas. La escena y los caminos de cada mapa se hacen la primera vez que se elige. Créditos de OpenStreetMap con su enlace.
- [x] **Paso 8:** `matches.ts` y `look.ts` admiten el mapa. Veinte partidas sin atascos y menos de 15 segundos de media hasta encontrar a otro. Si no se cumple, se reduce el lado.
- [x] **Paso 9:** huella y licencia ODbL en `assets/LICENCIAS.md`; commit `[ARENA-F8-T2]: Add the streets of Valencia`.
- [x] **Parada: el usuario lo prueba** y confirma la zona, el tamaño y el ritmo.

**Al hacerla.** 89 pruebas; la nave juega idéntica. En Valencia, 60 partidas de bots (20 por dificultad) sin atascos, entre 5 y 9 segundos de media hasta ver a otro, y 60 imágenes por segundo. `arena.html` pasa a 24,9 MB. Las comprobaciones en el juego de verdad están en `scripts/city.ts`.

- La descarga pesó 5,9 MB, algo más de lo estimado. Los monumentos vienen por partes y con altura; también hay árboles y bancos uno a uno. Farolas no: las 46 de la descarga caen fuera de la zona.
- **349 edificios no traen altura** y la llevan estimada, entre 3 y 5 plantas. En las fotos, los del lado oeste de la plaza tienen unas 7: se corrige en la tarea 3.
- Los edificios pegados comparten pared, y en cada junta había que cerrar la costura para no engancharse (`seam`, en `sim/place.ts`).
- L'Almoina tenía un patio hundido del que no se podía salir: ahora es una terraza de 1,2 m. Se han quitado sus barandillas.
- Los parterres del jardín son macizos, y los caminos de los bots saben saltar setos y muretes.
- No se han cerrado los pasos estrechos: los puntos a los que no se llega se quitan de los caminos.

### Tarea 3: la ciudad

**Ficheros:** `view/city.ts`, `view/sound.ts`; nuevos `sim/facade.ts`, `view/street.ts`, `view/pictures.ts`, `scripts/day.py` y `scripts/loops.ts`; pruebas en `tests/facade.test.ts`.

- [x] **Paso 1: permiso del usuario** para la lista de descargas, con fuente, licencia y tamaño de cada una: un cielo de día y, si las que hay no sirven, texturas de revoco, piedra, teja y pavimento. Se le piden también fotos suyas de la zona.
- [x] **Paso 2:** `facade.ts`, sin pantalla: a partir de un lado abierto, su altura y la semilla, dónde van plantas, balcones, ventanas, puertas y locales. Pruebas: nada se sale de la fachada, nada sobresale más de 10 cm sin chocar y la misma semilla da lo mismo.
- [x] **Paso 3:** fachadas y tejados al estilo de Ciutat Vella. Las piezas repetidas se dibujan juntas.
- [x] **Paso 4:** pavimento, naranjos, farolas, bancos, terrazas y contenedores con Sculta. Los grandes entran en el mapa como bloques, y se vuelven a pasar las pruebas de caminos.
- [x] **Paso 5:** sol de Valencia a la hora elegida, cielo y sombras que siguen al jugador.
- [x] **Paso 6:** sonido de exterior y tiros al cielo sin marca.
- [x] **Paso 7:** capturas, 60 imágenes por segundo, tamaño y tiempo de carga; commit `[ARENA-F8-T3]: Dress the streets of Valencia`.
- [ ] **Parada: el usuario lo prueba** y confirma que se siga con los monumentos en esa zona.

**Al hacerla.** 94 pruebas; la nave juega idéntica. En Valencia, 36 partidas de bots (12 por dificultad) sin atascos, entre 5 y 9 segundos de media hasta ver a otro, y 60 imágenes por segundo. `arena.html` pesa 27,7 MB: quedan 2,3 para los monumentos, que son 1,7 de ficheros, porque dentro del HTML ocupan un tercio más.

- `facade.ts` está en `sim/` y no en `view/`: los balcones vuelan 45 cm, así que chocan, y eso es cosa de las reglas.
- El mobiliario se hace con código en `street.ts`, sin Sculta, y puertas, ventanas y hojas se dibujan al cargar en `pictures.ts`. Así no ocupan sitio en el fichero.
- Con los balcones, los bloques pasan de 591 a unos 1.200. Para que mirar y disparar no cueste más, solo se comprueban las casillas del camino (`along`, en `sim/blocks.ts`).
- Las sombras no siguen al jugador: una sola imagen de 4096 cubre toda la zona, a 5 cm por punto, y no se nota.
- **A ojo, por las fotos:** el sitio de las 9 farolas de la plaza, la altura de cuatro edificios y el color de tres de ellos. Las terrazas salen junto a los bares de OpenStreetMap, y los contenedores, donde caben.
- La basílica, la catedral, el Micalet y la fuente siguen siendo volúmenes lisos: son la tarea 4.

### Tarea 4: los monumentos

**Ficheros:** nuevos `scripts/blender/valencia.py` y `assets/valencia.glb`; cambian `view/city.ts`, `scripts/place.ts` y `assets/LICENCIAS.md`.

- [ ] **Paso 1:** reunir medidas publicadas y fotos de referencia, y apuntar de dónde sale cada una. Nada de Street View.
- [ ] **Paso 2:** basílica, catedral con la puerta de los Apóstoles y el cimborrio, Micalet, Palau de la Generalitat y fuente del Turia, cada uno sobre su planta real.
- [ ] **Paso 3:** prueba de que lo dibujado encaja con lo que choca: ningún hueco por el que se dispare a través de una pared visible, ni muro que no se vea.
- [ ] **Paso 4:** capturas desde los puntos de vista de las fotos, una al lado de otra. Se repasa hasta que se parezcan.
- [ ] **Paso 5:** velocidad, tamaño y carga. Si no cabe en 30 MB, se pregunta al usuario.
- [ ] **Paso 6:** commit `[ARENA-F8-T4]: Add the landmarks of the square`.
- [ ] **Parada: el usuario lo prueba.**

### Tarea 5: versión 0.8.0

- [ ] **Paso 1:** revisar las pautas de OpenStreetMap y que los créditos se lean en el menú.
- [ ] **Paso 2:** `pace.ts` y `matches.ts` en los dos mapas, `README.md` y `CHANGELOG.md`.
- [ ] **Paso 3:** con el visto bueno del usuario, sacar la versión como dice el `README.md` y comprobar la web publicada.
