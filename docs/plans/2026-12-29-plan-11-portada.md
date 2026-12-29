# Portada al instante y carga por mapa: plan

**Diseño:** [`../specs/2026-12-29-portada.md`](../specs/2026-12-29-portada.md). Rama: `feature/ARENA-F11-instant-cover`, desde `develop`.

Las reglas (`sim/`) no se tocan: las partidas simuladas no pueden cambiar.

- [x] **Recursos por mapa.** `scripts/build.ts` deja cada recurso en su bloque; `view/blocks.ts` los lee; `view/assets.ts` reparte por mapa; `view/maps.ts` une cada mapa con lo suyo.
- [x] **Portada.** `scripts/covers.ts` y `assets/cover/`; `view/cover.ts`, menú a la izquierda, barra, aviso de fallo y «Pulsa para empezar»; `view/main.ts` se pone en marcha al pulsar Jugar.
- [x] **Pruebas.** Cada mapa tiene su imagen, los bloques van en orden y la lectura espera a que lleguen. Los recorridos arrancan por la portada y prueban la vuelta atrás y el fallo.
- [x] **Medir y mirar.** Menú, espera de cada mapa e imágenes por segundo, antes y después, con capturas.
- [x] **Documentos.** README, CLAUDE.md, CHANGELOG y tabla de planes.

## Medidas

De abrir el fichero a poder jugar en 1.1.2, y de pulsar Jugar a jugar ahora, en el mismo ordenador:

| | 1.1.2 | Ahora |
|---|---|---|
| Menú útil | igual que el juego | 0,15 s |
| Arena | 2,3 s | 1,2 s |
| Valencia | 3,9 s | 4,0 s |
| Arena por la web, a 100 Mb/s | 8,4 s | 2 a 2,4 s |
| Valencia por la web, a 100 Mb/s | sin medir | 8,5 a 8,8 s |

Son medianas de cinco, con el Chromium de los recorridos y pulsando Jugar en cuanto se puede. La espera de Valencia desde el ordenador no baja: ahora incluye la primera imagen, que antes se hacía ya con el menú abierto. Las cifras del diseño (3,2 y 5,5 s) salen de otro navegador de pruebas y no se comparan con estas.
