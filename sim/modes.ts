/** Los modos de juego. Uno nuevo es una entrada más en MODES: el menú, el marcador y el final salen de ella. */
import type { Fighter, Game } from './game.ts';
import type { ItemKind } from './items.ts';
import type { Rules } from './match.ts';
import type { Arms } from './weapons.ts';

/** Lo que no se dice queda como en todos contra todos. */
export interface Mode {
  title: string;
  /** Lo que se lee en el menú, con los números de la partida. */
  text(r: Rules): string;
  rules?: Partial<Rules>;
  /** Por lo que se gana, y cómo se llama en la clasificación. */
  score(f: Fighter): number;
  unit: string;
  /** Con qué arma aparece cada uno. */
  arms?(f: Fighter): Arms;
  /** Qué objetos hay en el mapa. */
  has?(kind: ItemKind): boolean;
  /** Acaba de caer y ya no vuelve. */
  out?(f: Fighter): boolean;
  /** Alguien ha eliminado a otro; las cuentas de los dos ya están hechas. */
  killed?(g: Game, by: Fighter, victim: Fighter): void;
  /** En cada paso, cuando ya se han movido todos. */
  step?(g: Game): void;
  /** Se acaba ya, sin esperar a los puntos ni al tiempo y sin desempate. */
  over?(g: Game): boolean;
}

/** Vidas de cada uno en último en pie. */
const LIVES = 5;

const LIST = {
  deathmatch: {
    title: 'Todos contra todos',
    score: f => f.kills,
    unit: 'Bajas',
    text: r => `Todos contra todos. Gana quien llegue a ${r.goal} bajas o vaya primero a los ${r.time / 60} minutos.`,
  },
  last: {
    title: 'Último en pie',
    score: f => LIVES - f.deaths,
    unit: 'Vidas',
    rules: { goal: Infinity },
    text: r =>
      `Cada uno tiene ${LIVES} vidas. Gana el último que quede, o quien conserve más a los ${r.time / 60} minutos. Si pierdes las tuyas, se acaba.`,
    out: f => f.deaths >= LIVES,
    // Sin el jugador, el único que no es grande, no hay nada que mirar.
    over: g =>
      g.fighters.filter(f => f.deaths < LIVES).length <= 1 || g.fighters.some(f => !f.big && f.deaths >= LIVES),
  },
} satisfies Record<string, Mode>;
export type ModeName = keyof typeof LIST;
export const MODES: Record<ModeName, Mode> = LIST;
