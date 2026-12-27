# Arena

Juego de disparos en primera persona, rápido y arcade, en el navegador, sin conexión y contra bots. Nombre provisional. Va por el paso 2 de 4: movimiento, una pistola y un bot. El diseño está en [docs/diseno.md](docs/diseno.md).

## Jugar

```bash
npm install      # solo la primera vez
npm start        # prepara dist/arena.html y lo abre
```

También se puede abrir `dist/arena.html` directamente: no necesita servidor ni conexión.

| Tecla | Qué hace |
|---|---|
| W A S D o flechas | Moverse |
| Ratón | Mirar |
| Clic | Disparar; pulsando varias veces va más rápido que manteniendo |
| Espacio | Saltar; mantenido, encadena saltos y coge velocidad |
| Esc | Pausa |

Para ir aún más rápido: en el aire, suelta W, mantén A o D y gira el ratón hacia ese mismo lado.

## Comprobar

```bash
npm run check                    # tipos y pruebas
node scripts/look.ts <carpeta>   # abre el juego de verdad, lo maneja y hace capturas
```

## Cómo está hecho

- `sim/`: las reglas, sin pantalla. `map.ts`, el mapa; `move.ts`, el movimiento y los choques; `game.ts`, disparos, daño y muertes; `bot.ts`, lo que decide el bot; `nav.ts`, por dónde puede ir. Los números que cambian el tacto están al principio de `move.ts`; los de la pistola, en `PISTOL` (`game.ts`), y los de cada dificultad, en `SKILL` (`bot.ts`).
- `view/`: dibujo con Three.js, teclado, ratón, marcador, menú y sonidos.
- `scripts/`: empaquetar y probar.

Identificadores en inglés; pantalla y documentos en español.
