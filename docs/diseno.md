# Arena: diseño

Juego de disparos en primera persona, rápido y arcade, en el navegador, sin conexión y contra bots. Aprobado el 27 de diciembre de 2026. «Arena» es un nombre provisional.

## Movimiento

- Correr rápido, saltar y ganar velocidad encadenando saltos.
- Sin agacharse, sin cansancio y sin apuntar con mira.
- Plataformas de salto. Las caídas no hacen daño.

## Armas

De momento hay solo una pistola: cuatro tiros al cuerpo o dos a la cabeza, sin recarga ni límite de balas, y cada baja devuelve 50 de vida mientras no haya botiquines. Lo pidió el usuario tras probar el paso 1. Las armas de abajo son lo previsto al principio y se decidirán más adelante.

Sin recarga, con munición que se recoge por el mapa.

| Arma | Para qué |
|---|---|
| Ametralladora | La inicial, para media distancia |
| Escopeta | De cerca |
| Lanzacohetes | Daño en zona; impulsa a quien dispara al suelo |
| Rayo | De lejos, un disparo lento y muy fuerte |

## Partida

- Todos contra todos: el jugador y 3 bots. Gana quien llegue a 15 bajas o vaya primero a los 5 minutos.
- Se reaparece casi al momento.
- Vida, armadura y armas salen en sitios fijos cada cierto tiempo.

## Bots

- Fácil, normal y difícil: cambian la puntería, los reflejos y cómo se mueven.
- Buscan vida si están mal, van a por las armas buenas y esquivan mientras disparan.
- Sin trampas: no ven a través de las paredes. Son código normal, sin IA de pago.

## Mapa y aspecto

- Una arena de dos o tres alturas, sin callejones sin salida.
- Formas sencillas, colores vivos y buena luz. Todo original.

## Técnica

- TypeScript y Three.js. Los modelos se harán en Blender.
- `sim/` es puro: sin pantalla, reloj ni azar propio. Avanza a pasos fijos de 1/120 s y se prueba en Node. `view/` dibuja y lee el teclado y el ratón.
- Los choques son nuestros, contra cajas rectas. El diseño hablaba de una librería de físicas, pero el movimiento de este tipo de juego no sigue la física real y con cajas basta.
- El juego entero es un solo fichero, `dist/arena.html`, que se abre sin servidor.

## Pasos

Se para tras cada uno para que el usuario lo pruebe.

1. Mapa de cajas grises y movimiento.
2. Pistola y un bot.
3. Partida completa, con 3 bots; las armas, por decidir.
4. Modelos de Blender, efectos y sonido.
