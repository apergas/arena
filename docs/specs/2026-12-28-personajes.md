# Paso 7: tres personajes

El usuario ha hecho tres modelos con otra IA (Antiterrorista, Asalto e Irregular) y quiere que sean los rivales, sin el arma que traen, empezando con la pistola y pudiendo coger las del suelo.

## Qué cambia

- Cada bot es siempre el mismo personaje: uno por modelo. Sustituyen al soldado único que se teñía de un color.
- Ya no hay color de equipo: se les distingue por el aspecto.
- El arma del modelo desaparece. En la mano llevan la del juego: pistola al aparecer, y ametralladora o escopeta si las recogen. Esas reglas ya existen y no se tocan.

## Qué no cambia

`sim/` entero: tamaño, zonas de impacto, velocidad, puntería y armas. Tampoco los brazos en primera persona, los sonidos ni las animaciones.

## Cómo

Los modelos son de 224 a 361 piezas sueltas, sin huesos, con los brazos doblados sobre un fusil. `scripts/blender/squad.py`:

1. Quita las piezas del arma.
2. Lleva cada parte del cuerpo a la postura de reposo del esqueleto que ya hay, y la une a sus huesos. Las manos se colocan por el arma que agarraban: donde estaba su empuñadura va la nuestra.
3. Quita lo que queda tapado por dentro y aligera la malla hasta unos 26 000 triángulos.
4. Guarda color, brillo y sombra de los rincones en cada vértice. Solo la tela conserva su imagen.

Los tres van en `assets/squad.glb`, con un solo esqueleto y un solo juego de animaciones. El soldado anterior deja de ir en el juego, pero sigue haciendo falta para rehacer los brazos y para sacar de él las animaciones: pasa a `assets/source/`.

## Se da por bueno si

- `scripts/soldier.ts` pasa con los tres: pies, cabeza y caída, con pistola y con arma larga.
- En las capturas, las manos agarran el arma y no hay piezas sueltas ni agujeros.
- 60 imágenes por segundo con los cuatro disparando y menos de 30 MB.
