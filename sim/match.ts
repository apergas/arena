/** Una partida: salida, juego, desempate y final. */
import type { Level } from './bot.ts';
import { advance, makeGame } from './game.ts';
import type { Fighter, Game, Intent } from './game.ts';
import type { Arena } from './map.ts';
import { MOST, enlist, missionMode } from './mission.ts';
import type { Mission } from './missions.ts';
import { MODES } from './modes.ts';
import type { Mode } from './modes.ts';
import { TICK } from './move.ts';
import type { Nav } from './nav.ts';

export type Phase = 'ready' | 'play' | 'extra' | 'end';
/** Segundos de salida y de juego, y puntos con los que se gana. */
export interface Rules {
  ready: number;
  time: number;
  goal: number;
}
/** Las de siempre; cada modo cambia las que quiera. */
export const RULES: Rules = { ready: 3, time: 300, goal: 15 };
export const rulesOf = (mode: Mode): Rules => ({ ...RULES, ...mode.rules });
export const BOTS = ['Nova', 'Kilo', 'Brasa'];
/** `left`: lo que queda de la salida o del juego, en segundos. */
export interface Match {
  game: Game;
  phase: Phase;
  left: number;
  rules: Rules;
  /** Nadie, si se falla una misión. */ winner: Fighter | null;
}

/** Sin jugador, su sitio lo ocupa un cuarto bot: sirve para simular partidas. */
export const makeMatch = (
  arena: Arena,
  nav: Nav,
  level: Level,
  seed: number,
  player: string | null = 'Tú',
  mode: Mode = MODES.deathmatch,
): Match => {
  const rules = rulesOf(mode);
  return {
    game: makeGame(
      arena,
      nav,
      [...(player === null ? ['Eco'] : []), ...BOTS].map(name => ({ name, level })),
      seed,
      player,
      mode,
    ),
    phase: 'ready',
    left: rules.ready,
    rules,
    winner: null,
  };
};

/** Una misión de la campaña: el jugador, en el sitio 0, contra los cinco puestos. */
export const makeMission = (arena: Arena, nav: Nav, level: Level, seed: number, mission: Mission): Match => {
  const mode = missionMode(mission),
    rules = rulesOf(mode),
    posts = Array.from({ length: MOST }, () => ({ name: 'un guardia', level })),
    game = makeGame(arena, nav, posts, seed, 'Tú', mode);
  enlist(game, mission);
  return { game, phase: 'ready', left: rules.ready, rules, winner: null };
};

export const ranking = (g: Game): Fighter[] => {
  const { score } = g.mode;
  return [...g.fighters].sort((a, b) => score(b) - score(a) || a.deaths - b.deaths || b.kills - a.kills);
};
/** Tiros acertados, en porcentaje. */
export const accuracy = (f: Fighter): number => (f.shots ? Math.round((f.hits / f.shots) * 100) : 0);

export const play = (m: Match, player: Intent | null): void => {
  if (m.phase === 'end') return;
  if (m.phase !== 'extra') m.left = Math.max(0, m.left - TICK);
  if (m.phase === 'ready') {
    for (const f of m.game.fighters)
      if (!f.mind && player) {
        f.look = player.look;
        f.pitch = player.pitch;
      }
    if (!m.left) {
      m.phase = 'play';
      m.left = m.rules.time;
    }
    return;
  }
  advance(m.game, player);
  const { mission } = m.game;
  if (mission) {
    if (!mission.result) return;
    m.phase = 'end';
    m.winner = mission.result === 'won' ? m.game.fighters[0]! : null;
    return;
  }
  const over = m.game.mode.over?.(m.game),
    { score } = m.game.mode,
    [first, second] = ranking(m.game),
    alone = !second || score(first!) > score(second);
  if (score(first!) < m.rules.goal && m.left && m.phase === 'play' && !over) return;
  if (alone || over) {
    m.phase = 'end';
    m.winner = first!;
  } else m.phase = 'extra';
};
