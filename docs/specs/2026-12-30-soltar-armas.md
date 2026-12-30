# Soltar el arma: diseño

Pedido por el usuario el 30 de diciembre de 2026 y aprobado el mismo día. La E deja de cambiar un arma por otra: suelta la que se lleva, que se queda en el suelo con sus balas, como en Counter-Strike.

## Soltar

- La E suelta el arma del mapa (UMP, SPAS-12 o AK-47), también si en ese momento se empuña la pistola. La Desert Eagle no se suelta.
- Sale hacia delante, choca con lo mismo que una persona y cae: a un paso, más cerca si hay una pared, y abajo si hay un borde. Las plataformas no la lanzan.
- Se queda la Desert Eagle en la mano.
- Solo se suelta con la E. Al morir, el arma desaparece, como antes.

## Coger

- Con el hueco libre se coge al pasar por encima, sin pulsar nada, igual que las del mapa.
- Si al pulsar la E hay otra a los pies, se suelta la propia y se coge esa en el mismo instante.
- Quien la suelta no puede volver a cogerla hasta que pase un segundo y se haya apartado de ella.
- Da solo las balas que tenía. A quien lleva una igual se le suman, hasta el máximo.
- Los bots las cogen si pasan por encima, pero ni las buscan ni sueltan la suya.

## En el suelo

- Se quedan hasta que alguien las coja o acabe la partida, con 12 como máximo: si se pasa, desaparece la más antigua.
- Se dibujan tumbadas, sin girar ni aro, para distinguirlas de las del mapa.
- Las del mapa vuelven a los 25 segundos, como antes. Por eso puede llegar a haber dos AK-47.

## En pantalla

Nada nuevo, por decisión del usuario: ningún aviso habla de la E durante la partida, y se quita el que había («E: cambiar por…»). La tecla solo consta en la página de controles del menú.

## Cómo se construye

Las soltadas van en `g.drops` (`sim/drops.ts`), aparte de `g.items`: los bots recuerdan los objetos del mapa por su posición en esa lista. Cada una cae con `move`, el mismo movimiento que las personas. Mientras nadie suelte nada, las partidas no cambian.
