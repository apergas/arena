# Paso 4: aspecto realista

Diseño del paso 4 de [Arena](2026-12-27-arena.md). Versión prevista: `0.4.0`. Aprobado por el usuario el 27 de diciembre de 2026.

## Qué se consigue

El mismo juego, con aspecto y sonido realistas, en la línea de Counter-Strike o Quake: soldados humanos que andan, corren, disparan y caen de forma creíble, en una nave industrial gastada. Las reglas y el mapa no cambian; de los bots cambian la velocidad y el tamaño, por decisión del usuario (ver más abajo).

Decisiones del usuario, 27 de diciembre de 2026: estilo industrial gastado, lo más realista posible, recursos libres en vez de todo original y el soldado probado en vídeo. Sustituyen a «formas sencillas, colores vivos» y «todo original» del diseño general.

El listón es un juego clásico con buena luz, no uno actual de gran presupuesto.

## Los soldados

| Qué | Cómo |
|---|---|
| Modelo | El soldado de Grab3D, aligerado a unos 18.000 triángulos |
| Colores | Chaleco y casco en naranja (Nova), morado (Kilo) y verde (Brasa), con bordes limpios. El resto, camuflaje |
| Andar y correr | La animación se acompasa a la velocidad real para que los pies no patinen |
| De lado y hacia atrás | Las piernas van hacia donde se mueve y el torso, hacia donde apunta |
| Salto y caída | En el aire, postura de salto; al caer, una flexión corta |
| Disparo e impacto | Retroceso en los brazos; al recibir un tiro, sacudida de pecho o de cabeza, sin dejar de correr |
| Muerte | Cae y se queda 5 segundos en el suelo, aunque ya haya reaparecido en otro sitio |
| Manos | Cerradas sobre la pistola. El modelo no tiene dedos: la postura se modela en Blender |

- Decisión del usuario tras probarlo, 27 de diciembre de 2026: los bots iban demasiado rápido y se veían pequeños. Ahora `sim/` sí cambia: van más despacio que el jugador según la dificultad (`SKILL`, en `bot.ts`) y son más grandes que él, dibujados y para los tiros (`BIG`, en `game.ts`).
- Sin nadie a la vista, corren con el arma baja.
- Se pasa de un movimiento a otro mezclando, sin saltos.
- Por encima de 13 m/s la zancada deja de acelerarse: a esas velocidades casi siempre se va por el aire.
- Lo que se ve coincide con lo que cuenta como impacto. En la prueba, el centro de la cabeza queda siempre dentro de la zona de cabeza actual, también corriendo. Las zonas no se tocan.

## Tu vista

- Brazos con guantes y una pistola detallada, hechos en Blender. La pistola es un diseño propio, sin marca ni modelo real.
- Balanceo al andar, retraso al girar, bajada al caer y retroceso con corredera y casquillo.
- La pistola no tapa el centro de la pantalla ni atraviesa las paredes.

## El mapa

Las cajas de `sim/map.ts` siguen mandando en los choques; solo cambia lo que se dibuja encima.

| Pieza | Aspecto |
|---|---|
| Suelo | Hormigón pulido con manchas y juntas |
| Paredes y pilares | Hormigón y chapa, con zócalo |
| Balcones bajos y centro | Placa de acero |
| Balcones altos | Metal pintado en ocre gastado, para distinguir la altura |
| Escaleras | Metal con el borde marcado en amarillo |
| Cajas | Contenedores y cajas de madera |
| Plataformas de salto | Base mecánica con aro de luz |

- Adornos en paredes y techo: vigas, tubos, focos y rejillas. Nada sobresale más de 10 cm donde se pueda chocar o disparar, para que no haya obstáculos falsos.
- El techo queda por encima de los 14 m de las paredes, con claraboyas por las que entra el sol.
- Para `sim/` no hay techo. Los tiros hacia arriba se cortan en él solo al dibujar: trazadora, chispas y agujero.
- Paredes y suelo, apagados; los colores vivos quedan para rivales, objetos y plataformas.

## Luz y efectos

- Sol por las claraboyas con sombras, relleno frío y reflejos en el metal. La luz fija se calcula antes en Blender y se guarda en una textura.
- Fogonazo, humo breve, trazadora, casquillos, polvo o chispas según el material, agujeros de bala y polvo al caer.
- Al dar a un rival, una salpicadura breve y oscura, sin charcos ni heridas.
- Botiquines y armadura con modelo realista y el mismo aro de color en el suelo.
- Las piezas rígidas (cajas, contenedores, plataformas, focos, rejillas, botiquín y chaleco) se modelan con Sculta. Blender queda para lo que Sculta no hace: esqueleto y animaciones, texturas calculadas y luz.

## Sonido

- Disparo, impactos, pasos sobre hormigón y metal, salto, caída, casquillo, golpes y muerte, con grabaciones libres. Varias tomas de cada uno, para que no se repita igual.
- Se oyen con distancia y dirección, también los pasos de los rivales.
- Un eco corto de nave y un ambiente de fondo muy bajo.
- Los avisos (acierto, baja, cuenta atrás y recogida) siguen hechos con código: deben oírse claros.
- En el menú, un control de volumen.

## Recursos y licencias

| Para | De dónde | Licencia | Estado |
|---|---|---|---|
| Soldado | [Grab3D](https://grab3d.com/models/characters/soldier/) | CC0 | Probado. La web avisa de que sus modelos detallados parten de mallas hechas con IA |
| Animaciones | [Quaternius, versión gratuita](https://quaternius.itch.io/universal-animation-library) | CC0 | Probado |
| Texturas y reflejos | [Poly Haven](https://polyhaven.com/license) | CC0 | Elegidos; constan en [LICENCIAS.md](../../assets/LICENCIAS.md) |
| Sonidos | [OpenGameArt](https://opengameart.org/content/the-free-firearm-sound-library) y similares | CC0 | Elegidos y comprobados; constan en [LICENCIAS.md](../../assets/LICENCIAS.md) |

- Solo se admiten CC0 o licencias que permitan usarlo citando al autor. Cada recurso queda en `assets/LICENCIAS.md` con autor, página, licencia, fecha y huella del fichero.
- Antes de cada descarga se da al usuario la lista exacta con tamaños y se espera su permiso.
- Los originales no se guardan en git; sí los ficheros ya preparados y los programas que los preparan.

## Cómo se construye

Se han pensado tres maneras:

1. **Preparar los recursos en Blender con programas y meterlos en el único fichero** (la elegida). Se repite igual cuando haga falta y sigue abriéndose sin servidor ni conexión.
2. Dejar los recursos en ficheros aparte. El fichero principal pesa menos, pero el navegador no deja leerlos al abrir el juego sin servidor.
3. Pasar a un motor como Unity o Godot. Trae más hecho, pero obliga a rehacer lo que ya funciona y está probado.

| Parte | Qué hace |
|---|---|
| `assets/` | Modelos, texturas y sonidos preparados, y `LICENCIAS.md` |
| `scripts/blender/` | Aligerar, pasar animaciones, modelar la pistola y calcular la luz |
| `scripts/sculta/` | Modelar las piezas rígidas del mapa, el botiquín y el chaleco |
| `view/assets.ts` | Carga todo una vez, con barra de progreso |
| `view/soldier.ts` | Un soldado: mezcla de movimientos, torso, color y muerte |
| `view/hands.ts` | Brazos y pistola del jugador |
| `view/effects.ts` | Humo, chispas, casquillos y agujeros |
| `view/fight.ts` | Se queda en repartir los avisos de la pelea entre las tres anteriores |
| `view/scene.ts`, `view/items.ts`, `view/sound.ts` | Mapa y luz, objetos y sonidos nuevos |

`sim/` no se toca, salvo la velocidad y el tamaño de los bots. Si algo de lo visual lo pidiera, se para y se pregunta.

## Límites

- 60 imágenes por segundo a 1600×900 en este Mac con los tres bots a la vista, como ahora.
- `dist/arena.html`, 30 MB como mucho. Ahora pesa 0,6.
- De abrir el fichero a poder jugar, 5 segundos como mucho.
- Si un recurso no carga, sale un aviso claro en vez de una pantalla en blanco.

## Orden

Tras cada parte el juego sigue funcionando. El usuario prueba al final de la 1 y de la 3.

1. Carga de recursos y soldados.
2. Brazos, pistola y efectos.
3. Mapa, objetos y luz.
4. Sonido.
5. Ajuste de peso y velocidad, y versión `0.4.0`.

## Qué se comprueba

- Las 35 pruebas actuales siguen pasando sin cambiarlas.
- Pies: apoyados, van a menos de un 10 % de la velocidad del suelo, hacia delante, atrás y de lado.
- Impactos: en cada movimiento, el centro de la cabeza dibujada está dentro de la zona de cabeza.
- Mapa: ningún adorno pasa de los 10 cm.
- Licencias: todo fichero de `assets/` aparece en `LICENCIAS.md`.
- En el navegador: `scripts/look.ts` ampliado con capturas de cada movimiento, muerte, disparo y zonas del mapa, además de peso, tiempo de carga e imágenes por segundo.

## Lo que no entra

Más armas o mapas, recarga, agacharse, apuntar con mira, caras distintas, voces, música, física de cuerpos al caer y opciones de calidad gráfica.
