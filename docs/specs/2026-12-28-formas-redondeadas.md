# Paso 6: formas redondeadas

Diseño del paso 6 de [Arena](2026-12-27-arena.md). Versión prevista: `0.6.0`. El usuario aprobó el 28 de diciembre de 2026 redondear solo lo que se ve.

## Qué se consigue

La nave deja de parecer hecha de bloques. No cambian las cajas de las reglas: ni los choques, ni los tiros, ni los bots, ni el tacto.

## Qué se redondea

| Qué | Cómo |
|---|---|
| Pilares | Esquinas de 24 cm de radio, con anillo abajo y arriba |
| Balcones, puentes y centro | Tubo redondo en los cantos, en vez de perfil recto |
| Escalones | Borde amarillo de media caña |
| Cerchas del techo | De tubo, en vez de barra cuadrada |
| Los dos contenedores bajos y las cajas del centro | Bidones: seis en los primeros y cuatro en las segundas, dentro de un cubeto |
| Las cajas de encima de los contenedores | Cofres de transporte con los cantos redondos |
| Paredes y techo | Bajantes con codos y volantes, conductos de aire redondos y cables colgando |

## Reglas

- Se redondea **hacia dentro** de cada caja. Entre lo dibujado y la caja no quedan más de 10 cm en los pilares, ni más de 15 en los picos de cofres y bidones.
- Ningún adorno sobresale más de 10 cm, salvo por encima de las paredes.
- Las marcas de los tiros se llevan a la superficie redonda, para que no floten.
- La luz calculada no se rehace: las cajas y su reparto en la textura son los mismos.
- No se descarga nada y no hay ficheros nuevos en `assets/`: las formas se hacen con código.

## Lo que no entra

Formas curvas para chocar, mapas nuevos, barandillas (taparían los tiros sin pararlos) y la variante de monstruos.

## Límites

Los de siempre: 60 imágenes por segundo a 1600×900 con tres bots, 30 MB y 5 segundos hasta poder jugar.
