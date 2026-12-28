# Paso 9: relieve en Valencia

Petición del usuario (2026-12-28), al probar la 0.8.1: las paredes, los escaparates y los cristales se ven planos y rectangulares; las plantas de delante del Palau, falsas; el Palau y l'Almoina necesitan un repaso, y hay que encontrar el tirón de 217 ms.

## Qué cambia

- **Casas en juego:** los huecos se hunden en la pared, con sus cantos, su marco y su alféizar. Unas casas llevan arcos y otras dinteles; las hay con esquinas de sillares, bajos de piedra, contraventanas abiertas y bajantes. Cornisas y zócalos con perfil, no listones.
- **Cristales:** una hoja aparte que refleja el cielo, cada una un poco torcida, sobre visillos o interior.
- **Escaparates:** un interior de verdad, con fondo, estantes y género detrás del cristal.
- **Balcones:** barrotes con barriga, ménsulas y losa moldurada, dentro de lo que ya choca.
- **Paredes:** manchas y suciedad al pie, para que no parezcan un color liso.
- **Setos de junto a la catedral:** los mismos del jardín, en lugar de una verja con hojas (petición del usuario tras la 0.9.0).
- **Rótulos:** los locales con terraza son orxateria, café u horno; sin terraza no hay orxateria. Una mesa sola no se pone.
- **Palau de la Generalitat:** según dos fotos del usuario, que solo son referencia. Torres con ventanas de tres luces bajo frontón, ventanitas, balcón corrido de hierro y balaustrada con bolas y pináculos; cuerpo central con galería de arquillos y alero de teja.
- **L'Almoina:** la plaza elevada pasa de caja lisa a suelo de losas con murete y lucernario; el museo, de piedra. La casa vecina (Casa del Punt de Ganxo) lleva ventanas en todos sus salientes.

## Los modelos del usuario

El usuario diseñó veintiún modelos: cuatro contenedores, naranjos y limonero, mesas, sillas, sombrilla, toldo, banco, farola, verja y un jardín entero para delante del Palau. Sustituyen a lo que se hacía con código.

- **Preparación:** `street.py` y `plants.py` los aligeran sin cambiar cómo se ven. Las plantas tienen varios detalles, y `view/herd.ts` elige según la distancia; lo que queda a la espalda usa el mínimo, porque solo da sombra.
- **Jardín:** entero, con la colocación del diseño, dentro del recinto real y con la entrada principal hacia el Palau. Sustituye a los setos, bancos y árboles que daba OpenStreetMap en ese recinto. A los parterres se puede subir; flores y rosales no paran a nadie.
- **Verja:** no deja pasar, pero sí ver y disparar. Es la clase `bars` de `sim/map.ts`. El zócalo sí para los tiros.
- **Contenedores:** cuatro grupos como mucho, repartidos por los fondos de calle, contra las vallas de obra o muros ciegos. Nunca en un monumento, junto a una terraza ni delante de una puerta, un escaparate o una ventana (petición del usuario al probarlo).
- **Terrazas y toldos:** mesas de dos estilos con su sombrilla, y toldos abiertos en algunos locales. Por debajo se pasa.
- **Bots:** el jardín descubrió dos fallos. Tomaban como salida el punto más cercano aunque estuviera tras una verja, y no saltaban entre dos puntos igual de altos. Corregidos solo para la calle.

## Qué no cambia

- En las casas, lo que choca y por dónde se anda. Nada sobresale más de 10 cm a la altura de una persona. Solo son nuevas las ventanas de los salientes estrechos, que no chocan.
- La nave.
- Las marcas de los tiros van a la superficie que se ve, también dentro de los huecos.
- Límites: 60 imágenes por segundo a 1600×900 y 5 segundos hasta poder jugar. El usuario ha quitado el límite de 30 MB. Sin descargas: sale de código o de los modelos del usuario.
