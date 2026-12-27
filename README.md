# Arena

Juego de disparos en primera persona, rápido y arcade, en el navegador, sin conexión y contra bots. Nombre provisional. Los cuatro pasos previstos están hechos: una partida completa contra tres bots, con pistola, botiquines y armadura, en una nave industrial con aspecto y sonido realistas. El diseño está en [docs/specs/2026-12-27-arena.md](docs/specs/2026-12-27-arena.md) y el estado de cada paso, en [docs/plans/README.md](docs/plans/README.md).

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
| Tab | Clasificación, mientras se mantiene |
| Esc | Pausa |

Para ir aún más rápido: en el aire, suelta W, mantén A o D y gira el ratón hacia ese mismo lado.

## Comprobar

```bash
npm run check                    # tipos y pruebas
node scripts/look.ts <carpeta>   # abre el juego de verdad, lo maneja y hace capturas
node scripts/soldier.ts <carpeta> # mide pies, cabeza y caída de los soldados, con capturas
node scripts/pace.ts             # una partida entera en el juego de verdad: su peor segundo
node scripts/matches.ts normal   # veinte partidas enteras de cuatro bots: que acaben, que nadie se atasque y que sean justas
```

## Cómo está hecho

- `sim/`: las reglas, sin pantalla. `map.ts`, el mapa; `move.ts`, el movimiento y los choques; `game.ts`, disparos, daño y muertes; `items.ts`, botiquines y armadura; `match.ts`, fases, reloj y quién gana; `bot.ts`, lo que decide el bot; `nav.ts`, por dónde puede ir. Los números que cambian el tacto están al principio de `move.ts`; los de la pistola y el tamaño de los bots, en `PISTOL` y `BIG` (`game.ts`), y los de cada dificultad, en `SKILL` (`bot.ts`).
- `view/`: dibujo con Three.js, teclado, ratón, marcador, menú y sonidos.
- `scripts/`: empaquetar, probar y preparar los recursos (modelos, texturas, luz y sonidos) desde `assets/source/`. Soldado, brazos, pistola y luz salen de Blender (`scripts/blender/`); cajas, plataformas, focos, botiquín y chaleco, de Sculta: `node scripts/sculta.ts` los rehace desde `scripts/sculta/`. Si cambian, hay que poner su huella nueva en `assets/LICENCIAS.md`.

Identificadores en inglés; pantalla y documentos en español.

## Ramas (GitFlow)

| Rama | Sale de | Se integra en |
|---|---|---|
| `main` | Base inicial | Es la que manda: solo recibe versiones, cada una con su etiqueta |
| `develop` | `main` | `main`, al sacar una versión; `main` vuelve a `develop` |
| `feature/ARENA-F3-full-match` | `develop` | `develop` |
| `hotfix/0.3.1` | `main` | `main`, y `main` vuelve a `develop` |

- Una rama `feature/*` por plan, con descripción corta en inglés y guiones. Las features nunca se integran en `main`.
- Commits: `[ARENA-F3-T1]: Add the match clock` (tarea) o `[ARENA-F3]: …` (plan, integración, versión). En inglés, verbo en imperativo, sin atribución a la IA.
- Se integra con `--no-ff`.
- Las ramas `feature/*` ya integradas se borran. Se conservan `main`, `develop` y todas las etiquetas. No hay ramas `release/*`: de una versión queda su etiqueta (decisión del usuario, 2026-12-27).

## Versiones

La etiqueta anotada `vX.Y.Z` es la referencia de cada versión. Cada paso que se puede jugar es una versión: mientras sea 0.x, sube Y con cada capacidad nueva y Z con cada corrección.

| Versión | Qué se puede jugar |
|---|---|
| `v0.1.0` | Mapa de cajas grises y movimiento |
| `v0.2.0` | Pistola y un bot |
| `v0.3.0` | Partida completa contra tres bots, con botiquines y armadura |
| `v0.4.0` | Lo mismo, con soldados, nave, luz y sonido realistas |

Cómo sale una versión:

1. En `develop` se pone la versión en `package.json` y se cierran los cambios en `CHANGELOG.md`.
2. Se pasa `npm run check` y se prueba el juego con `node scripts/look.ts <carpeta>`.
3. `develop` se integra en `main` con `--no-ff`: `[ARENA-F<n>]: Release Arena X.Y.Z`.
4. Se etiqueta ese commit: `git tag -a vX.Y.Z -m "Release X.Y.Z"`.
5. `main` vuelve a `develop`.
