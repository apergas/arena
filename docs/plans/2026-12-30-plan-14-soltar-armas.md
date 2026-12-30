# Soltar el arma: plan

Diseño: [`../specs/2026-12-30-soltar-armas.md`](../specs/2026-12-30-soltar-armas.md). Rama `feature/ARENA-F14-drop-gun`, que sale de `feature/ARENA-F12-ak47` porque esa aún no está en `develop`. Entra en la `1.3.0`.

- [x] **Pruebas** en `tests/drops.test.ts`, y ver que fallan.
- [x] **Reglas:** `sim/drops.ts`, `drop` y las balas de `equip` en `sim/weapons.ts`; `offer` y el cambio con E salen de `sim/items.ts`.
- [x] **Lo que se ve:** soltadas en `view/fight/items.ts`; fuera el aviso `#offer`; controles en `view/index.html` y `README.md`.
- [x] **Comprobar:** `npm run check`, `matches.ts` en los dos mapas y `look.ts`, y mirar la captura.
- [x] **Guardar** y mezclar en `test/test-arena`.
- [x] **Parada: el usuario lo prueba.**
