# Paso 3: partida completa

Diseño del paso 3 de [Arena](2026-12-27-arena.md). Versión prevista: `0.3.0`. Aprobado por el usuario el 27 de diciembre de 2026.

## Qué se consigue

Una partida con principio y final: tú contra tres bots, todos contra todos, con botiquines y armadura por el mapa. Se juega solo con la pistola.

## La partida

| Fase | Qué pasa |
|---|---|
| Salida | Cuenta atrás de 3 segundos. Se puede mirar, pero no moverse ni disparar |
| Juego | 5 minutos o hasta que alguien llegue a 15 bajas |
| Desempate | Si el tiempo acaba con empate en cabeza, sigue hasta que alguien quede primero en solitario |
| Final | Todo se para y sale la clasificación |

- Se reaparece a los 1,5 segundos, lejos de los demás, como ahora.
- La pausa detiene todo, también el reloj.
- La baja ya no devuelve vida: para eso están los botiquines.

## Lo que se recoge

Se coge al pasar por encima. Si no hace falta (vida o armadura al máximo), se queda en su sitio.

| Objeto | Da | Vuelve a los | Cuántos y dónde |
|---|---|---|---|
| Botiquín | 25 de vida | 20 s | 6: dos en el suelo, dos en los balcones bajos y dos en los altos |
| Botiquín grande | 50 de vida | 30 s | 1, debajo del centro |
| Armadura | 50 de armadura | 30 s | 1, encima del centro, el sitio más expuesto |

- La vida llega a 100 y la armadura, a 50.
- La armadura para dos tercios de cada golpe hasta que se gasta. Con ella llena, un tiro al cuerpo (25) gasta 17 de armadura y 8 de vida. La vida y la armadura son siempre números enteros.
- Los sitios son simétricos, como el mapa.

## Los bots

- Tres, con nombre y color propios: Nova (naranja), Kilo (morado) y Brasa (verde). Los tres usan la dificultad del menú.
- También se atacan entre ellos: no hay nada que los empuje contra el jugador. Van a por quien ven más cerca, pero siguen con quien ya estaban peleando salvo que otro esté a menos de la mitad de distancia.
- Con menos de 60 de vida y nadie a la vista, buscan un botiquín. Con menos de 35, dejan la pelea y van a por él mientras siguen disparando.
- Sanos y sin nadie a la vista, una de cada tres rondas pasa por la armadura.
- Saben dónde sale cada cosa, porque el mapa es siempre el mismo, pero no si está en ese momento. Si llegan y no está, prueban con otra.

## En pantalla

- **Arriba:** el tiempo que queda y, debajo, tus bajas y las del primero de los demás.
- **Abajo a la izquierda:** vida y, si la hay, armadura.
- **Tabulador, mantenido:** clasificación con bajas y muertes.
- **Al recoger algo:** un aviso corto y un sonido.
- **Final:** «Has ganado» o quién ha ganado, la clasificación, tu puntería en porcentaje y los botones «Otra partida» y «Cambiar dificultad».
- La dificultad solo se cambia entre partidas. Hacerlo a mitad falsearía el resultado.

## Cómo se construye

Se han pensado tres maneras:

1. **Dos ficheros nuevos en `sim/`: `match.ts` y `items.ts`** (la elegida). `game.ts` sigue ocupándose solo de la pelea. Cada parte se prueba por separado.
2. Meterlo todo en `game.ts`. Menos ficheros, pero mezcla la pelea con el reloj y los objetos, y las armas futuras lo harían crecer más.
3. Llevar la partida en `view/`. Es más corto, pero no se podría probar sin navegador ni simular partidas enteras.

| Parte | Qué hace | De qué depende |
|---|---|---|
| `sim/items.ts` | Dónde está cada objeto, quién lo coge y cuándo vuelve | `map.ts` |
| `sim/match.ts` | Fases, reloj, quién gana y clasificación | `game.ts` |
| `sim/game.ts` | Suma armadura, puntería y el aviso de objeto recogido | `items.ts` |
| `sim/bot.ts` | Suma buscar objetos y elegir rival | `items.ts` |
| `view/` | Dibuja los objetos, el marcador, el tabulador y el final | `sim/` |

En `sim/` no entra el reloj del ordenador ni `Math.random`: la misma semilla da la misma partida.

## Qué se comprueba

- La cuenta atrás no deja moverse; la partida acaba a las 15 bajas y a los 5 minutos; con empate, sigue hasta que alguien se adelanta; al acabar, nada se mueve.
- Cada objeto da lo suyo, no pasa del máximo, no se gasta si no hace falta y vuelve a su hora.
- La armadura reparte el daño como dice la tabla.
- Un bot herido va a por un botiquín y llega.
- Veinte partidas enteras de cuatro bots en cada dificultad: todas acaban, nadie se queda atascado y ningún sitio de aparición sale favorecido.
- Con un jugador quieto, los bots también se matan entre ellos.
- En el navegador: una partida corta de principio a fin, «Otra partida» y 60 imágenes por segundo con los tres bots.

## Lo que no entra

Más armas, más mapas, equipos, guardar récords y los gráficos y sonidos definitivos (paso 4).
