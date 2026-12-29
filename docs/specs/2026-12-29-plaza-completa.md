# Paso 10: la plaza completa (versión 1.0.0)

Aprobado por el usuario el 29 de diciembre de 2026, con las cuatro decisiones del final.

Petición del usuario: rehacer la plaza de la Virgen para la 1.0.0 con los modelos, planos y objetos de `PlazaVirgen.zip`, más realistas que lo que hay.

## Qué trae el archivo

Un modelo entero de la plaza (`PlazaVirgen.glb`, 110 MB), el mismo partido en veinte piezas, un plano de montaje, dieciséis vistas y una nota de uso. Va en metros y parte de OpenStreetMap, como nuestro mapa.

| Piezas | Contenido | Triángulos en escena |
|---|---|---|
| 01–02 | Pavimento de mármol con cenefas, peldaños y calles | 2.300 |
| 03–05 | Catedral, Micalet, pasadizo, basílica y Casa del Vestuario | 139.000 |
| 06–08 | Casas de poniente, del norte y fondos de calle | 376.000 |
| 09 | Palau de la Generalitat | 6.800 |
| 10 | Jardín del Palau: parterres, naranjos, limoneros, pino y verja | 1.597.000 |
| 11–13 | Arbolado, trece farolas de cinco brazos y quince mesas dobles con sombrilla | 672.000 |
| 14 | Fuente del Turia, con dos surtidores laterales nuevos | 762.000 |
| 15–16 | Dieciséis palmeras en macetero y calzada curva del norte | 158.000 |
| 17–18 | Trasera de la basílica y jardín de la Escolanía | 413.000 |
| 19–20 | Plaza de l'Almoina, con su lámina de agua, y sus alrededores | 570.000 |
| **Todo** | 430 trozos de malla distintos y 117 materiales | **4.697.000** |

No trae choques, caminos para los bots, detalle según la distancia ni relieve en los materiales: solo color.

## Comparación con lo que hay

Las dos plantas encajan sin girar ni escalar nada. Basta con mover el modelo 8,98 m al oeste y 8,29 m al norte: así coinciden el centro de la fuente y las cuatro caras de la basílica, con menos de un metro de diferencia.

| Zona | Hoy | Modelo | Propuesta |
|---|---|---|---|
| Pavimento | Losas rosadas con bandas, todo a la misma altura | Mármol con cenefas y estrella; el centro queda 45 cm más bajo, con tres peldaños | Modelo |
| Basílica | Buena silueta, fachada sencilla | Pilastras, portadas, balcones, rejas, retablo y trasera | Modelo |
| Puerta de los Apóstoles y galería | Correctas, con poco relieve | Arquivoltas, gablete, rosetón y doble arcada | Modelo |
| Cimborrio y Micalet | En su sitio real | Más detalle, pero **mal colocados** | Modelo, llevado al sitio real |
| Casas de la plaza | Huecos hundidos, tiendas con interior y rótulo | Fachadas más ricas y parecidas a las fotos; locales oscuros y sin rótulo | Modelo, con nuestras tiendas dentro de sus locales |
| Palau | Según dos fotos: triples ventanas, ventanitas, balcón corrido y balaustrada | Caja simple con ventanas, unos 9 m más atrás de lo real | **El nuestro** |
| Jardín del Palau | Diseño anterior del usuario | Parterres radiales según el plano, pino y verja | Modelo |
| Escolanía | Setos y árboles sueltos | Jardín con verja baja, bancos y fuente | Modelo |
| Acceso norte | Árboles | Calzada curva, palmeras y aparcabicis | Modelo |
| L'Almoina | Terraza de losas con murete | Lámina de agua, rampa, escaleras y jardineras | Modelo |
| Fuente | Las mismas esculturas, ya aligeradas y con agua en marcha | Las mismas, con agua quieta | La nuestra, más los dos surtidores |
| Contenedores | Repartidos por sitios escondidos | No hay | Se quedan |
| Calles de alrededor | Completas | Faltan casi todas | Se quedan las nuestras |

### Lo que no se puede copiar tal cual

1. **El Micalet está unos 47 m demasiado cerca y el cimborrio, unos 17 m.** Taparían media catedral y se verían mucho más grandes que en las fotos. Son piezas sueltas: se llevan a donde los pone OpenStreetMap.
2. **El modelo solo cubre parte de la zona de juego.** De los 1.334 m de fachada que dan a la calle, el 47 % coincide con el modelo a menos de 30 cm y el 38 % queda a más de 2 m, casi todo por calles sin modelar. En cuatro de esas calles hay apariciones.
3. **Tres edificios del modelo ocupan suelo por donde hoy se juega.** Uno tapa la calle de l'Almodí, con un botiquín dentro. Otro cierra la calle que baja entre la catedral y la Casa del Punt de Ganxo, y deja aislada una aparición. El tercero estrecha esa misma calle, a un metro de la armadura. No se ponen así: ahí manda el trazado real.
4. **Es demasiado pesado.** Medido a 1600×900 en este Mac (M3 Pro), solo el modelo, sin juego ni rivales, tarda entre 9,6 y 11,9 ms por imagen, de los 16,7 que hay. Dibuja entre 6 y 9 millones de triángulos contando las sombras, en 2.700–3.900 tandas.

### Contraste con fotos

Mirado en las siete fotos del usuario y en miniaturas de Wikimedia Commons, solo como referencia:

- **Confirmado:** suelo de mármol pulido, pardo y rosado con bandas claras; peldaños en al menos un borde; palmeras en maceteros claros; farolas de cinco brazos; surtidores a los lados de la fuente; pino delante del Palau; lámina de agua y jardineras en l'Almoina.
- **Palau:** las fotos muestran ventanas de varias luces bajo frontón, ventanitas y balcón corrido. El nuestro se parece más.
- **Sin confirmar:** que los peldaños rodeen toda la plaza, el número exacto de palmeras y el dibujo exacto de las cenefas. Se toma lo que dice el modelo.
- **Alturas:** el Micalet mide unos 51 m sin contar la espadaña y el cimborrio, unos 40. El modelo concuerda.

## Opciones

| Opción | A favor | En contra |
|---|---|---|
| Cambiar todo por el modelo | Rápido de montar | Faltan calles, los monumentos quedan mal colocados y no cabe en el tiempo de dibujo |
| **Modelo donde es mejor, sobre el trazado real (elegida)** | Se ve como el modelo y se juega en el mapa completo | Hay que coser los bordes entre lo nuevo y lo viejo |
| Solo suelo, muebles y plantas | Poco riesgo | No es el renderizado completo que se pide |

## Diseño

### Preparar los modelos

- El original va a `assets/source/virgen/`, fuera de git. Un programa nuevo, `scripts/blender/plaza.py`, lo convierte en `assets/plaza.glb`.
- Ese programa coloca cada pieza en las coordenadas del juego, corrige Micalet y cimborrio, quita lo que no se usa, une las mallas por zona y material y prepara versiones ligeras para lejos.
- Los 117 materiales se reducen a los que ya tiene el juego (sillar, estuco, mármol, teja, hierro, madera, vidrio), que sí llevan relieve y brillo, con los colores del modelo. Las cenefas del pavimento conservan su dibujo.
- Naranjos y limoneros usan los modelos ya aligerados de `plants.glb`. Pino, palmeras y jardineras se añaden con tres detalles según la distancia, mediante `view/herd.ts`.

### Dos alturas

El centro de la plaza baja 45 cm respecto a las calles, con tres peldaños de 15 cm. Las calles se quedan a cota 0, así que casas y objetos conservan sus alturas. El juego ya sube solo hasta 55 cm, así que se cruzan corriendo, sin saltar. La fuente y lo que haya en el centro bajan con él.

### Choques

- Salen del propio modelo: el programa corta cada edificio a varias alturas y guarda su contorno. Así se choca con lo que se ve, también donde el modelo se separa de OpenStreetMap.
- Se mantiene la norma: a la altura de una persona, nada sobresale más de 10 cm de lo que choca.
- Los balcones paran los tiros, como ahora. La verja del Palau y la de la Escolanía dejan ver y disparar.
- Las copas de los árboles, las palmas y las flores no paran a nadie. Los maceteros, los bancos y las jardineras sí, y sirven de cobertura.
- `sim/` sigue sin saber nada de modelos: recibe los contornos dentro de `assets/valencia.json`.

### Zona de juego

- Se queda en 150 m de lado, con una excepción: la valla que hoy corta l'Almoina a 75 m partiría en dos la lámina de agua. Ahí se amplía hasta la marquesina del museo, unos 12 m más.
- La lámina de agua se puede pisar, como el vaso de la fuente: es un techo de cristal con un dedo de agua. Su borde levanta 34 cm y se sube andando; pararlo exigiría un muro invisible.
- Todas las apariciones y todos los objetos se vuelven a repartir con el programa de siempre. Son los mismos y en la misma cantidad.

### Bordes entre lo nuevo y lo viejo

Las casas que se conservan toman los colores y materiales de las nuevas. Donde un edificio del modelo es solo una fachada, detrás sigue nuestro cuerpo real, para que no haya huecos en las esquinas ni en los tejados.

### Tiendas

Los locales del modelo son cristales oscuros. Se les pone nuestro interior, género y rótulo, con la norma de siempre: con terraza, orxateria, café u horno; sin terraza, nunca orxateria.

## Qué no cambia

- La nave, los personajes, las armas, las reglas y los sonidos. Las partidas de la nave deben salir idénticas.
- Un solo fichero que funciona sin conexión.
- El crédito a OpenStreetMap, que también pide la nota del modelo.
- Sin descargas: todo sale del archivo del usuario y de lo que ya hay.

## Orden de trabajo

Se para tras cada tarea para que el usuario la pruebe.

1. **Plaza en bruto:** modelos colocados, dos alturas, choques y bots. Se juega, sin cuidar aún el aspecto.
2. **Edificios:** materiales, monumentos en su sitio, tiendas y costuras con las calles.
3. **Suelo, jardines y muebles:** pavimento, Palau, Escolanía, l'Almoina, palmeras, terrazas y surtidores.
4. **Versión 1.0.0:** velocidad, partidas de bots, documentos y capturas. Se publica solo con el visto bueno del usuario.

## Riesgos

- **Velocidad.** Es el mayor. Como objetivo de partida, la mitad de triángulos que el modelo original y menos de 1.000 tandas por imagen, contando sombras. Las sombras se dibujan con las versiones ligeras. Manda la medida de imágenes por segundo, no estas cifras.
- **Tiempo de carga.** El fichero pesa hoy 62 MB y crecerá. No tiene límite de tamaño, pero sí de 5 segundos hasta poder jugar.
- **Bots.** Peldaños, maceteros y jardineras añaden sitios donde atascarse. Se comprueba en la tarea 1, antes de invertir en el aspecto.

## Se da por bueno si

- 60 imágenes por segundo a 1600×900 con los cuatro disparando y menos de 5 segundos hasta poder jugar.
- `matches.ts` acaba al menos 72 partidas en Valencia sin atascos, y la nave da lo mismo que antes en las tres dificultades.
- Desde cada aparición se llega andando a las demás y a todos los objetos.
- Los peldaños se suben y bajan corriendo, sin frenarse ni saltar.
- Micalet, cimborrio y Palau quedan a menos de 50 cm de su sitio en OpenStreetMap.
- Ninguna fachada deja huecos, caras que parpadeen ni esquinas abiertas en un recorrido por todas las calles.
- El usuario reconoce la plaza en las capturas y las prefiere a las de la 0.9.3.

## Decisiones confirmadas por el usuario

1. Se conserva nuestro Palau en lugar del modelo.
2. Micalet y cimborrio van a su sitio real, aunque se vean más pequeños que en las vistas del archivo.
3. Las calles sin modelar siguen como están, con los colores ajustados.
4. L'Almoina se amplía unos 12 m hacia el museo.
