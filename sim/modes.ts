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
  score(f: Fighter): number; unit: string;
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
  /** Se acaba antes de llegar a los puntos o al tiempo. */
  over?(g: Game): boolean;
}

const LIST = {
  deathmatch: {
    title: 'Todos contra todos', score: f => f.kills, unit: 'Bajas',
    text: r => `Todos contra todos. Gana quien llegue a ${r.goal} bajas o vaya primero a los ${r.time / 60} minutos.`,
  },
} satisfies Record<string, Mode>;
export type ModeName = keyof typeof LIST;
export const MODES: Record<ModeName, Mode> = LIST;
