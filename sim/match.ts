/** Una partida: salida, juego, desempate y final. */
import type { Level } from './bot.ts';
import { advance, makeGame } from './game.ts';
import type { Fighter, Game, Intent } from './game.ts';
import type { Arena } from './map.ts';
import { TICK } from './move.ts';
import type { Nav } from './nav.ts';

export type Phase = 'ready' | 'play' | 'extra' | 'end';
export const RULES = { ready: 3, time: 300, kills: 15 };
export const BOTS = ['Nova', 'Kilo', 'Brasa'];
/** `left`: lo que queda de la salida o del juego, en segundos. */
export interface Match { game: Game; phase: Phase; left: number; rules: typeof RULES; winner: Fighter | null }

/** Con `none` no hay bots: es para practicar, y la partida no acaba. */
export type Rivals = Level | 'none';

/** Sin jugador, su sitio lo ocupa un cuarto bot: sirve para simular partidas. */
export const makeMatch = (arena: Arena, nav: Nav, level: Rivals, seed: number, player: string | null = 'Tú'): Match =>
  ({ game: makeGame(arena, nav, level === 'none' ? [] : [...(player === null ? ['Eco'] : []), ...BOTS].map(name => ({ name, level })), seed, player), phase: 'ready', left: RULES.ready, rules: { ...RULES, time: level === 'none' ? Infinity : RULES.time }, winner: null });

export const ranking = (g: Game): Fighter[] => [...g.fighters].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
/** Tiros acertados, en porcentaje. */
export const accuracy = (f: Fighter): number => f.shots ? Math.round(f.hits / f.shots * 100) : 0;

export const play = (m: Match, player: Intent | null): void => {
  if (m.phase === 'end') return;
  if (m.phase !== 'extra') m.left = Math.max(0, m.left - TICK);
  if (m.phase === 'ready') {
    for (const f of m.game.fighters) if (!f.mind && player) { f.look = player.look; f.pitch = player.pitch; }
    if (!m.left) { m.phase = 'play'; m.left = m.rules.time; }
    return;
  }
  advance(m.game, player);
  const [first, second] = ranking(m.game), alone = !second || first!.kills > second.kills;
  if (first!.kills < m.rules.kills && m.left && m.phase === 'play') return;
  if (alone) { m.phase = 'end'; m.winner = first!; } else m.phase = 'extra';
};
