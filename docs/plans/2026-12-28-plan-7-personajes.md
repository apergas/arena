# Plan 7: tres personajes

**Diseño:** [`../specs/2026-12-28-personajes.md`](../specs/2026-12-28-personajes.md). Rama: `feature/ARENA-F7-squad`.

### Tarea 1: los tres modelos en el juego

- [x] **Paso 1:** `scripts/blender/squad.py`: quitar el arma, llevar las piezas al esqueleto, aligerar y exportar `assets/squad.glb`.
- [x] **Paso 2:** `view/soldier.ts`, `view/fight.ts` y `view/assets.ts`: un personaje por bot y su material.
- [x] **Paso 3:** pruebas de recursos, `LICENCIAS.md` y `scripts/soldier.ts` con los tres.
- [x] **Paso 4:** mirar capturas, medir con `look.ts` y `pace.ts`.
- [x] **Paso 5:** commit `[ARENA-F7-T1]: Bring in the three characters`, y poner al día `test/test-arena`.

**Al hacerla.** 75 pruebas; los tres pasan las medidas de pies, cabeza y caída con pistola y con arma larga; 61 imágenes por segundo (60 con los cuatro disparando), 58 en el peor segundo de una partida entera, y 24,7 MB. `sim/` no cambia.

- Entre un tercio y la mitad de los triángulos de cada modelo estaban tapados por otras piezas. Al quitarlos, aligerar casi no se nota.
- Las posturas de pistola venían hechas para otras manos y la izquierda quedaba unos 10 cm más abajo: `squad.py` le corrige el brazo.
- Hombreras, parches y rodilleras van enteros con su hueso; si se doblan con la tela, se deforman.

**Parada:** el usuario lo prueba.

### Tarea 2: versión 0.7.0

- [ ] **Paso 1:** con el visto bueno del usuario, documentos, versión, `main` y etiqueta.
