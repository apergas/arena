# Plan 9: relieve en Valencia

**Diseño:** [`../specs/2026-12-28-relieve-valencia.md`](../specs/2026-12-28-relieve-valencia.md). Rama: `feature/ARENA-F9-valencia-depth`.

### Tarea 1: el tirón

- [x] **Paso 1:** partidas enteras con el rastro del navegador. Los 217 ms son del juego: montaba todo el motor de audio al pulsar jugar.
- [x] **Paso 2:** `view/sound.ts` lo monta durante la carga, en silencio, y al jugar solo lo reanuda. Al empezar, de 150-267 ms a ninguna imagen lenta.

### Tarea 2: Palau, l'Almoina, plantas y fachadas

- [x] **Paso 1:** el Palau según las fotos, en `view/landmarks.ts`.
- [x] **Paso 2:** `view/front.ts`: las casas en juego, con huecos hundidos, y sus pruebas.
- [x] **Paso 3:** escaparates con interior, cristales que reflejan y balcones con forma.
- [x] **Paso 4:** plantas con volumen.
- [x] **Paso 5:** l'Almoina y la casa vecina.
- [x] **Paso 6:** mirar capturas, medir con `city.ts`, `look.ts` y `pace.ts`, y partidas de bots.

### Tarea 3: los modelos del usuario

- [x] **Paso 1:** analizarlos, renderizarlos y aligerarlos: `scripts/blender/street.py` y `plants.py`.
- [x] **Paso 2:** el jardín, los contenedores, las terrazas y los toldos en el mapa, con sus choques y la reja que deja ver.
- [x] **Paso 3:** dibujarlos, con el detalle de las plantas según la distancia (`view/herd.ts`).
- [x] **Paso 4:** los bots, sin atascos en 108 partidas; la nave, idéntica.
- [x] **Parada:** el usuario lo prueba.

### Tarea 4: versión 0.9.0

- [x] **Paso 1:** con el visto bueno del usuario, documentos, versión, `main` y etiqueta.

### Tarea 5: la fuente del Turia del usuario

- [x] **Paso 1:** analizar el modelo y renderizarlo: 713.000 triángulos, dos tercios de ellos de agua quieta. Mide lo mismo que la fuente del mapa y mira hacia el mismo lado.
- [x] **Paso 2:** `scripts/blender/fountain.py`: 162.000 triángulos, con sus materiales y la sombra propia en los vértices. Los sillares van enteros, para no perder las juntas.
- [x] **Paso 3:** `view/fountain.ts`: el agua en marcha. Los hilos de la cascada pasan a ser un dibujo que baja; las láminas ondean, la espuma hierve y cada chorro levanta ondas.
- [x] **Paso 4:** los choques, en `sim/place.ts`: vaso, agua que se vadea, anillo, pedestal y figuras. `tests/fountain.test.ts` comprueba que encajan con lo que se ve.
- [x] **Paso 5:** 72 partidas de bots sin atascos, la nave idéntica, 60 imágenes por segundo y 3,8 s hasta poder jugar.
- [x] **Parada:** el usuario da el visto bueno; sale en la 0.9.2.
