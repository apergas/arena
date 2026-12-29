# La plaza completa: plan de implementación

**Diseño:** [`../specs/2026-12-29-plaza-completa.md`](../specs/2026-12-29-plaza-completa.md). Rama: `feature/ARENA-F10-plaza`, desde `develop`.

**Meta:** Valencia con los modelos de la plaza del usuario, sobre el trazado real, y publicada como 1.0.0.

**Cómo:** un programa de Blender coloca, limpia y aligera los modelos, y saca de ellos los contornos con los que se choca. `scripts/place.ts` mete esos contornos en `valencia.json` en lugar de los edificios que sustituyen. El juego dibuja `plaza.glb` con los materiales que ya tiene.

## Para todas las tareas

- La nave no cambia: sus partidas salen idénticas en las tres dificultades.
- `sim/` no importa nada de `view/`. Solo `view/assets.ts` importa recursos.
- A la altura de una persona, nada sobresale más de 10 cm de lo que choca. Sin muros invisibles.
- 60 imágenes por segundo a 1600×900 y menos de 5 segundos hasta poder jugar. Sin límite de tamaño.
- Sin descargas. Las fotos son solo referencia.
- Cada fichero de `assets/` lleva su huella en `assets/LICENCIAS.md`.
- Cada tarea acaba con `npm run check`, `npm run build` y `city.ts`; luego se mezcla en `test/test-arena` y se construye allí.
- `look.ts`, `city.ts` y `pace.ts` miden velocidad: van solos. Las pruebas y las partidas de cada dificultad sí pueden ir a la vez.

## Medidas de partida

| Qué | Valor |
|---|---|
| Del modelo al juego | restar 8,98 en x, 0,45 en y, 8,29 en z |
| Suelo de la calle | 0,45 en el modelo, **0 en el juego** |
| Centro de la plaza | 0 en el modelo, **−0,45 en el juego** |
| Peldaños en el juego | −0,30, −0,15 y 0 |
| Hueco de la plaza, con peldaños | x de −29,1 a 13,1; z de −39,7 a 19,3 |
| Suelo de l'Almoina en el juego | 0,57: se sube por rampa o escalera, o de un salto |
| Cristal y borde de la lámina de agua | 0,79 y 0,91 |
| Micalet, del modelo al sitio real | unos 47,5 m |
| Cimborrio, del modelo al sitio real | unos 17,1 m |

La calle se queda a cota 0 y es el centro el que baja. Se ve y se juega igual que en el diseño, pero casas, objetos y mobiliario conservan sus alturas.

### Tarea 1: la plaza en bruto

**Ficheros:** nuevos `scripts/blender/plaza.py`, `assets/plaza.glb`, `view/plaza.ts` y `tests/plaza.test.ts`; cambian `scripts/place.ts`, `sim/place.ts`, `view/assets.ts`, `view/city.ts`, `view/fountain.ts`, `assets/valencia.json`, `assets/LICENCIAS.md`, `tests/place.test.ts`, `tests/fountain.test.ts`, `tests/landmarks.test.ts` y `scripts/city.ts`.

**Lo que se añade a `Place`**, todo opcional para que los mapas de las pruebas sigan valiendo:

```ts
/** Lo que choca de un modelo: su contorno entre dos alturas. */
export interface Shell { zone: Zone; rings: Ring[]; low: number; high: number; kind: Kind; walk: boolean }
export type Zone = 'cathedral' | 'cimborrio' | 'micalet' | 'basilica' | 'vestuari' | 'west' | 'north' | 'almoina' | 'garden' | 'choir' | 'street';
export interface Place { /* lo de ahora */
  shells?: Shell[];
  /** El centro hundido: los bordes de cada peldaño, de fuera a dentro, y lo que baja en total. */
  pit?: { rings: Ring[]; deep: number };
  /** Un trozo de juego más allá del lado: l'Almoina, hasta el museo. */
  annex?: { x: [number, number]; z: [number, number] };
}
```

- [x] **Paso 1: guardar el punto de partida.** Copiar las capturas `valencia-*.png` de la 0.9.3 a `dist/capturas/antes/` y las partidas de la nave en las tres dificultades. Copiar el archivo del usuario a `assets/source/virgen/`.
- [x] **Paso 2: `plaza.py`, colocar y limpiar.** Lee las veinte piezas y pasa todo a coordenadas del juego. Lleva `Micalet` y `Catedral_Cimborrio` al centro de sus contornos en OpenStreetMap. Quita:
  - la pieza 09 (Palau) y las esculturas de la 14, de la que solo quedan los surtidores;
  - los tres edificios que invaden calles: x 67–88, z −33 a −17; x 48–89, z 54–72; x 66–78, z 32–51;
  - los fondos de la pieza 08 que caen fuera de la zona de juego, donde ya está la ciudad real;
  - las caras que nadie puede ver: bases, traseras pegadas a otro edificio y repetidas.
- [x] **Paso 3: `plaza.py`, contornos.** Corta cada edificio a 0,2, 0,6, 1, 1,4 y 1,8 m del suelo y une los cortes: es lo que choca a la altura de una persona. Por encima, un contorno cada 3 m hasta el alero. Los dibuja en una rejilla de 2,5 cm, sigue el borde y lo simplifica a 4 cm como mucho. Deja el resultado en `assets/source/virgen/shells.json`.
- [x] **Paso 4: pruebas que deben fallar**, en `tests/plaza.test.ts`:

```ts
test('a la plaza se baja y se sube corriendo, sin frenarse ni saltar', () => {
  for (const [from, yaw] of [[[-8, .001, 24], 0], [[-34, .001, -10], -Math.PI / 2], [[18, .001, -10], Math.PI / 2]] as const) {
    const b = makeBody([...from]); let low = 0, least = 99;
    for (let k = 0; k < 1.2 / TICK; k++) { move(b, { forward: 1, side: 0, jump: false, yaw }, arena); low = Math.min(low, b.pos[1]); if (k > 60) least = Math.min(least, Math.hypot(b.vel[0], b.vel[2])); }
    assert.ok(Math.abs(low + .45) < .02, `baja hasta ${low}`); assert.ok(least > RUN * .8, `frena hasta ${least}`);
    for (let k = 0; k < 2 / TICK; k++) move(b, { forward: 1, side: 0, jump: false, yaw: yaw + Math.PI }, arena);
    assert.ok(b.pos[1] > -.02, `no sube: ${b.pos}`);
  }
});

test('Micalet y cimborrio están en su sitio real', () => {
  const mid = (r: [number, number][]) => [0, 1].map(k => (Math.min(...r.map(p => p[k]!)) + Math.max(...r.map(p => p[k]!))) / 2);
  for (const [zone, x, z] of [['micalet', -36.65, 105.75], ['cimborrio', 21.85, 56.1]] as const) { const [a, b] = mid(real.shells!.find(s => s.zone === zone)!.rings[0]!); assert.ok(Math.hypot(a! - x, b! - z) < .5, `${zone}: ${a}, ${b}`); }
});

test('ningún edificio del modelo cierra una calle', () => {
  for (const [x, z] of [[78, -28], [69, -27], [55, 63], [51, 69]] as const) assert.ok(!blocked([x, .001, z], arena.boxes, arena.blocks), `${x}, ${z}`);
});
```

  Y otra que recorre los contornos cada 50 cm, a 1 y a 1,7 m de alto: lanza un rayo contra `plaza.glb` con `makeProbe` y otro contra los bloques, y exige menos de 10 cm de diferencia.
- [x] **Paso 5: `scripts/place.ts`.** Lee `shells.json`. Un edificio de OpenStreetMap cubierto en más de la mitad por un contorno se quita; los demás se quedan, y no se dibujan sus paredes tapadas. El Palau no se toca. Cambia el suelo de `furnish`: la altura de cada aparición y de cada objeto es la del punto, no siempre 0. Mueve las vallas del borde este de l'Almoina al anexo.
- [x] **Paso 6: `sim/place.ts`.** El suelo de abajo pasa a −0,45 y encima va una losa transitable con el hueco de la plaza y sus peldaños. La fuente baja 45 cm con el centro. Con anexo, `half` crece hasta 88 y las vallas siguen marcando el límite.
- [x] **Paso 7: regenerar el mapa** con `node scripts/place.ts`, poner al día las huellas y ajustar las pruebas que contaban con el suelo a 0 o con los edificios sustituidos. La de OpenStreetMap sigue exigiendo 5 cm a todo lo que se conserva.
- [x] **Paso 8: dibujarla en bruto.** `view/plaza.ts` pone cada zona con sus colores planos y devuelve su `settle` para las marcas de los tiros, con `makeProbe`. `city.ts` deja de levantar los monumentos y las casas sustituidos.
- [x] **Paso 9: primera medida.** `city.ts` con capturas en `dist/capturas/bruto/`. Si ya baja de 60 imágenes por segundo, se aligera antes de seguir.
- [x] **Paso 10: bots.** 24 partidas por dificultad en Valencia sin atascos, y la nave idéntica:

```bash
node scripts/matches.ts easy 24 valencia
node scripts/matches.ts normal 24 valencia
node scripts/matches.ts hard 24 valencia
```

- [x] **Paso 11:** commit `[ARENA-F10-T1]: Lay out the square from the user's models`.
- [x] **Parada: el usuario lo prueba.** Se mira el recorrido, los peldaños y el tamaño, no el aspecto.

**Al hacerla:**

- Los contornos los saca `scripts/shells.ts`, con la rejilla y el seguimiento de bordes de `scripts/outline.ts`; `plaza.py` solo coloca, limpia y escribe el modelo.
- Además de los tres edificios previstos, se quitan otros dos que cerraban una calle por la que hoy se pasa: uno en x 44–64, z −48 a −36, y otro junto al Micalet, en x −27 a −14, z 60–69. También la nave del modelo: se queda la real, que ya dibuja `landmarks.ts`.
- En l'Almoina se abre el pretil que cerraba el rellano de la rampa. La terraza se pisa entera, también la lámina de agua, y se sube por la rampa sin saltar.
- Los peldaños del norte de l'Almoina se alargan un metro hasta tocar el rellano: en ese hueco se atascaban los bots en difícil. Después, 24 partidas por dificultad sin ningún atasco.
- Lo que sobra de una casa real detrás de un edificio del modelo se conserva recortado, para que no queden huecos en esquinas ni tejados.
- La prueba de lo que se ve contra lo que choca exige 10 cm hacia fuera. Hacia dentro admite 60 cm, por los huecos de puertas y escaparates.
- `plaza.glb` pesa 21,5 MB, con 451.414 triángulos. Va a 60 imágenes por segundo y se puede jugar en 3,1 segundos.
- Quedan para la tarea 2 los rótulos de los locales del modelo: sus terrazas están puestas, pero no dicen de qué son.

### Tarea 2: los edificios

**Ficheros:** `scripts/blender/plaza.py`, `view/plaza.ts`, `view/city.ts`, `view/front.ts`, `view/landmarks.ts`; pruebas en `tests/plaza.test.ts` y `tests/front.test.ts`.

- [x] **Paso 1: materiales.** `plaza.py` reparte los 117 materiales del modelo entre los del juego y guarda el tono de cada uno en los vértices:

| En el juego | Del modelo |
|---|---|
| Sillar (`ashlar`) | sillar, dorado, galeria, piedra, caliza |
| Estuco (`stucco`) | estucado, crema, Marfil, Arena, Albero, Salvia, Terracota, Gris, Blanco, Azul ceniza, Barro |
| Ladrillo | ladrillo, con su propia imagen y relieve sacado de ella |
| Teja (`tile`) y esmalte | teja; esmalte, para las cúpulas |
| Madera | madera, Madera, Contraventanas, teca |
| Hierro | hierro, Reja, Forja, Metal, Cobre |
| Cristal (`glass`) | Cristal, Vidrio, Lucernario |

  Cada imagen se mide en metros, como en `cover`, para que la piedra tenga el mismo tamaño en todas partes.
- [x] **Paso 2: unir por zona y material**, y guardar una versión ligera de cada zona para las sombras y para lo que queda a más de 60 m.
- [x] **Paso 3: monumentos.** Basílica con su trasera, puerta de los Apóstoles, galería y pasadizo. Cimborrio y Micalet, en su sitio, sobre la nave y la cabecera que ya dibuja `landmarks.ts`. El Palau sigue siendo el nuestro.
- [x] **Paso 4: tiendas.** `plaza.py` apunta dónde está cada escaparate del modelo. `front.ts` pone ahí su interior, su género y su rótulo, con `signs`. Prueba: con terraza, orxateria, café u horno; sin terraza, nunca orxateria.
- [x] **Paso 5: costuras.** Las casas conservadas que tocan una nueva toman su color. Prueba: un rayo cada 25 cm a lo largo de cada fachada de la calle, a 1, 5 y 10 m de alto, siempre da en algo dibujado antes que en el cielo si ahí hay muro.
- [x] **Paso 6: comparar.** Capturas desde los sitios de `city.ts` junto a las de la 0.9.3 y a las vistas del archivo. Se repasa hasta que mejoren.
- [x] **Paso 7:** velocidad y carga; commit `[ARENA-F10-T2]: Dress the buildings of the square`.
- [x] **Parada: el usuario lo prueba.**

**Al hacerla:**

- La trasera de la basílica venía dentro de otra pieza y se quedaba fuera: `plaza.py` reparte ahora esas fachadas al edificio que tienen pegado, y la basílica ya no tiene paredes ciegas. Han cambiado los contornos que chocan, así que se rehicieron `shells.json` y `valencia.json`.
- No hay versión ligera para lo lejano ni para las sombras: con todo dibujado va a 60 imágenes por segundo, y habría sido peso sin ganancia.
- Los 76 locales tienen interior. Los escaparates con terraza nunca están cerrados y son de comer o beber.
- El color de las casas conservadas va en `paint`, aparte de `tone`, porque `tone` cambia también sus balcones, y con ellos los choques.
- La carga se fue a 5,5 s. La gastaba `merge`, en `sim/blocks.ts`, que repetía parejas ya descartadas; sin repetirlas da los mismos bloques en la cuarta parte del tiempo.
- Siguen lisos los muros que el modelo trae lisos: el cuerpo claro junto al Vestuari y las medianeras altas.

### Tarea 3: suelo, jardines y muebles

**Ficheros:** `scripts/blender/plaza.py`, `scripts/blender/plants.py`, `assets/plants.glb`, `scripts/place.ts`, `sim/place.ts`, `view/plaza.ts`, `view/street.ts`, `view/pictures.ts`, `view/fountain.ts`, `tests/garden.test.ts`.

- [x] **Paso 1: pavimento.** Mármol con sus cenefas y su estrella, pulido como en las fotos, y los peldaños. El suelo general deja libre el hueco. Nada parpadea donde se juntan.
- [x] **Paso 2: plantas nuevas.** `plants.py` prepara pino, tres palmeras y las dos jardineras de madera, con tres detalles según la distancia. Naranjos, limoneros, setos y rosales son los que ya hay.
- [x] **Paso 3: jardín del Palau** según el plano del modelo: nueve parterres, verja, pilares, bancos y pino. Sustituye al anterior. Pruebas: se entra andando por sus puertas, por la verja no se pasa pero se ve y se dispara, y nadie queda encerrado.
- [x] **Paso 4: Escolanía**, con verja baja, bancos y fuente de piedra. Sustituye a los setos de junto a la catedral.
- [x] **Paso 5: l'Almoina.** Terraza con rampa y escaleras, jardineras y lámina de agua. Prueba: se sube andando por la rampa y por la escalera, y del agua se sale.
- [x] **Paso 6: acceso norte.** Calzada curva, dieciséis palmeras, aparcabicis, señales y bolardos. Los maceteros sirven de cobertura.
- [x] **Paso 7: farolas, papeleras y terrazas** del modelo, en su sitio. Los contenedores siguen lejos de puertas, ventanas y monumentos, con su prueba de siempre.
- [x] **Paso 8: surtidores.** Los dos de los lados de la fuente, con el agua en marcha y sin parar a nadie.
- [x] **Paso 9:** regenerar el mapa, 24 partidas por dificultad, capturas y velocidad; commit `[ARENA-F10-T3]: Furnish the square and its gardens`.
- [x] **Parada: el usuario lo prueba.**

**Al hacerla:**

- Las plantas y los muebles no salen de `plants.py` con Blender, sino de `scripts/blender/yard.py`, que solo necesita Python y tarda poco más de un segundo. Escribe `yard.glb` (19,3 MB) y `yard.json`, con el sitio de cada pieza y lo que choca. Lo que comparte con `plaza.py` está en `scripts/blender/glb.py`.
- El jardín del Palau tiene dos puertas, una al norte y otra al sur. Hay una prueba para las tres escaleras de l'Almoina, además de la de la rampa.
- El suelo de alrededor del hueco es de losa clara, como en el modelo; el abanico de colores de antes se ha quitado. Las hojas de las palmeras se oscurecen, porque con el sol del juego salían demasiado claras.
- Las sillas chocan como cilindros: con las esquinas se enganchaban los bots.
- El jardín es más estrecho que los puntos de paso de los bots, cada metro y medio. Donde uno cae en un seto o en una verja se prueba ahora medio metro al lado, y un bot enganchado sale a veces de lado. Con eso queda un atasco en 184 partidas, en difícil, en una esquina de x 41, z −39. Las partidas de la nave no cambian.
- Va a 60 imágenes por segundo, la más lenta de 17 ms, y se puede jugar en 3,2 segundos. El fichero pesa 138 MB.

### Tarea 4: versión 1.0.0

- [x] **Paso 1: velocidad.** `city.ts` y `pace.ts valencia`. Se mide también con los cuatro disparando en los tres sitios más cargados: norte mirando a la catedral, entrada del Palau y l'Almoina.
- [x] **Paso 2: la nave.** `look.ts` y sus partidas, idénticas a las guardadas en la tarea 1.
- [x] **Paso 3: repaso a pie** por todas las calles, con capturas, buscando huecos, parpadeos y esquinas abiertas.
- [x] **Paso 4: limpieza.** Fuera el código y los recursos que ya no se usan: monumentos sustituidos, suelo antiguo y jardín anterior.
- [x] **Paso 5: documentos.** `README.md`, `CHANGELOG.md`, `assets/LICENCIAS.md` con el origen de `plaza.glb` y su crédito a OpenStreetMap, y el índice de planes.
- [x] **Parada: el usuario lo prueba.** Pide rehacer la calle del Micalet: es la tarea 5, y va antes de publicar.
- [ ] **Paso 6: publicar** la 1.0.0 como dice el `README.md` y comprobar la web.

**Al hacerla:**

- Todos los sitios van a 60 imágenes por segundo, también los tres más cargados con los cuatro disparando. Sin tope llegan a 115 en el norte, 102 en la entrada del Palau y 117 en l'Almoina. Una partida entera en difícil: 60 de media, 56 en el peor segundo y una imagen suelta de 67 ms. Se puede jugar en 3,8 segundos y el fichero pesa 136,4 MB.
- El último atasco era un bolardo pegado a la esquina de una casa, en x 41, z −39, que dejaba un bolsillo sin salida. Sin él, 192 partidas en las tres dificultades y ningún atasco.
- Las partidas de la nave siguen idénticas.
- El repaso fue de 24 vistas repartidas por todas las calles y otras cuatro de la plaza y el jardín. No hay huecos, esquinas abiertas ni superficies que parpadeen.
- Se han quitado de `landmarks.ts` la girola, la portada, el cimborrio, el Micalet, la basílica y las terrazas de piedra, con sus dibujos; de `street.glb`, la farola y los tres suelos del jardín viejo, y de `plants.glb`, las flores. En `scripts/place.ts` siguen los nombres de esos monumentos, porque sirven para quitarlos de los datos de OpenStreetMap.

### Tarea 5: la calle del Micalet, hasta la plaza de la Reina

El usuario entrega `Ampliacion_Basilica_Micalet.zip`, porque el costado de la catedral no estaba bien, y pide que el seto que había allí siga como estaba. Los modelos van en `assets/source/ampliacion/`, fuera de git.

**Ficheros:** `scripts/blender/glb.py`, `plaza.py` y `yard.py`, `scripts/shells.ts`, `scripts/place.ts`, `sim/place.ts`, `view/city.ts`, `view/yard.ts`, `view/plaza.ts`, `view/landmarks.ts`.

- [x] **Paso 1: edificios.** Las piezas de la ampliación ganan a las de antes. Salen del mapa la nave, la cabecera y las capillas de OpenStreetMap.
- [x] **Paso 2: zona de juego.** `annex` pasa a ser una lista: l'Almoina y, por el sur, la calle del Micalet hasta la plaza de la Reina.
- [x] **Paso 3: suelo y muebles.** Pavimento, farolas, bolardos y naranjos del modelo, y las diecinueve piezas del seto donde estaban en la 0.9.3.
- [x] **Paso 4: pruebas, partidas, velocidad y capturas.**
- [ ] **Parada: el usuario da el visto bueno**, y después, el paso 6 de la tarea 4.

**Al hacerla:**

- La pared blanca que tapaba el sitio del seto era una valla de OpenStreetMap que se quedó al rehacer la plaza.
- Los escalones de los portales chocan a su altura y se pisan. Los poyos de los lados chocan enteros: quien se subía se quedaba encajado. Sin eso, 132 partidas en las tres dificultades y ningún atasco.
- El mapa es más grande, y con cuatro jugadores se tarda más en ver a otro desde que se aparece: 6,6 segundos en difícil, 8,3 en normal y 10,7 en fácil; antes eran 5,2, 6,3 y 8,3.
- La cámara de las sombras se ajusta a la zona de juego, para que no pierdan detalle al crecer el mapa.
- `shells.ts` guarda los cortes de cada zona y solo repite los que cambian.
- La plaza de la Reina es la del modelo, que no coincide con OpenStreetMap: en el mapa real, una manzana de casas ocupa el lado oeste, y la plaza sigue hacia el sur donde el modelo pone una fila de fachadas.
- El patio de detrás del carrer dels Bordadors, del que no hay fotos, se cierra con una casa en su boca, porque no llevaba a ninguna parte. La espalda de la Casa Vestuari, lisa en el modelo, lleva la fachada de su lado oeste. Las dos cosas son inventadas. Las salidas de la plaza de la Reina siguen con valla de obra.
- El azar de cada hueco (`dice`, en `sim/facade.ts`) sale ahora solo de su casa: antes, quitar una ventana cambiaba tiendas y toldos en el resto de la ciudad.
- Va a 60 imágenes por segundo, la más lenta de 17 ms, y se puede jugar en unos 4,3 segundos; una carga suelta, justo después de otras pruebas pesadas, tardó 5,5. El fichero pesa 184,8 MB.
