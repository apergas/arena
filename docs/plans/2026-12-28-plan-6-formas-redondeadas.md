# Formas redondeadas: plan de implementación

**Diseño:** [`../specs/2026-12-28-formas-redondeadas.md`](../specs/2026-12-28-formas-redondeadas.md). Rama: `feature/ARENA-F6-rounded-look`.

### Tarea 1: redondear lo que se ve

- [x] **Paso 1:** `view/round.ts`, sin pantalla: pilar, bidones y cofre dentro de su caja, y `settle`, que lleva un impacto a la superficie redonda. Pruebas en `tests/round.test.ts`: nada se sale de su caja, los huecos no pasan de lo escrito y la marca queda sobre lo dibujado.
- [x] **Paso 2:** `shell.ts` los usa en lugar de la caja lisa, con la luz de esa caja. Sin modelos, para calcular la luz, siguen saliendo las cajas.
- [x] **Paso 3:** `dressing.ts` y `scene.ts`: cantos de tubo, escalones de media caña, cerchas de tubo, anillos, bajantes, volantes, conductos y cables.
- [x] **Paso 4:** `npm run check`, `npm run build`, `look.ts` y capturas de antes y después.
- [x] **Paso 5:** commit `[ARENA-F6-T1]: Round the shapes of the hall`.
- [ ] **Parada: el usuario lo prueba.**

**Al hacerla.** 75 pruebas, 61 imágenes por segundo (60 con los cuatro disparando), una partida entera con 57 en su peor segundo, y 22,7 MB. `sim/` y `assets/` no cambian.

- La luz calculada tenía un corte entre las caras de cada caja, que en un bidón se veía como una raya. Ahora lo redondo mezcla la de dos caras.
- Donde estaba la caja el suelo no tiene luz: lo tapa un cubeto bajo los bidones.
- Quedan rectos los dos contenedores grandes y las dos cajas de madera de los balcones altos.

### Tarea 2: versión 0.6.0

- [ ] **Paso 1:** `pace.ts`, documentos y `CHANGELOG.md`.
- [ ] **Paso 2:** con el visto bueno del usuario, sacar la versión como dice el `README.md`.
