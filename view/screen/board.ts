/** Reloj, marcador, clasificación y final. */
import { accuracy, ranking } from '../../sim/match.ts';
import type { Match } from '../../sim/match.ts';
import { remaining } from '../../sim/mission.ts';
import type { MissionState } from '../../sim/mission.ts';
import { $, watch } from './dom.ts';

export const COLORS = ['#6db3f5', '#ff8a4f', '#bd8cff', '#4fd08d'];
const rows = (m: Match): HTMLElement => {
  const t = document.createElement('table'),
    line = (cells: string[], tag: 'th' | 'td', color = ''): void => {
      const r = t.insertRow();
      cells.forEach((c, i) => {
        const e = document.createElement(tag);
        e.textContent = c;
        if (tag === 'th') e.setAttribute('scope', 'col');
        if (color && i === 1) e.style.color = color;
        r.append(e);
      });
      if (cells[1] === 'Tú') r.className = 'me';
    };
  line(['', 'Jugador', m.game.mode.unit, 'Muertes'], 'th');
  ranking(m.game).forEach((f, i) =>
    line([String(i + 1), f.name, String(m.game.mode.score(f)), String(f.deaths)], 'td', COLORS[f.id % COLORS.length]),
  );
  return t;
};

/** Los objetivos de la misión, con los cumplidos tachados. */
const steps = ({ mission, goal }: MissionState): HTMLElement => {
  const list = document.createElement('ol');
  mission.goals.forEach((o, i) => {
    const line = document.createElement('li'),
      text = document.createElement(i < goal ? 's' : i === goal ? 'b' : 'span');
    text.textContent = o.text;
    line.append(text);
    list.append(line);
  });
  return list;
};
/** El objetivo actual, con su cuenta si es de eliminar o de aguantar. */
const aim = (s: MissionState): string => {
  const goal = s.mission.goals[s.goal];
  if (!goal) return '';
  if (goal.kind === 'waves' && s.open)
    return `Oleada ${s.wave + 1} de ${goal.waves.length}   ·   ${s.pause ? `la siguiente, en ${Math.ceil(s.pause)} s` : `quedan ${remaining(s)}`}`;
  return goal.kind === 'clear' && !goal.target && s.open ? `${goal.text}   ·   quedan ${remaining(s)}` : goal.text;
};

export const makeBoard = (): { frame: (m: Match) => void; end: (m: Match) => void } => {
  const clock = $('#clock'),
    score = $('#score'),
    count = $('#count'),
    table = $('#table');
  let shown = '';
  const text = (e: HTMLElement, s: string): void => {
    if (e.textContent !== s) e.textContent = s;
  };
  return {
    frame: m => {
      const { mission } = m.game;
      text(count, m.phase === 'ready' ? String(Math.ceil(m.left)) : '');
      if (mission) {
        // En la campaña cuenta lo que se lleva, no lo que queda, y en vez de clasificación hay objetivos.
        text(clock, watch(mission.time));
        clock.classList.remove('late');
        text(score, aim(mission));
        const now = `${mission.mission.title} ${mission.goal}`;
        if (now !== shown) {
          shown = now;
          table.replaceChildren(steps(mission));
        }
        return;
      }
      const points = m.game.mode.score,
        s = Math.ceil(m.phase === 'ready' ? m.rules.time : m.left),
        me = m.game.fighters[0]!,
        rival = ranking(m.game).find(f => f !== me)!;
      text(clock, m.phase === 'extra' ? 'Desempate' : watch(s));
      clock.classList.toggle('late', m.phase === 'extra' || (m.phase === 'play' && m.left < 30));
      text(score, `Tú ${points(me)}   ·   ${rival.name} ${points(rival)}`);
      const now = m.game.mode.title + m.game.fighters.map(f => `${points(f)},${f.deaths}`).join();
      if (now !== shown) {
        shown = now;
        table.replaceChildren(rows(m));
      }
    },
    end: m => {
      const me = m.game.fighters[0]!,
        { mission } = m.game,
        final = $('#final');
      if (mission) {
        text($('#result'), mission.result === 'won' ? 'Misión cumplida' : 'Misión fallida');
        text(final, `Tiempo: ${watch(mission.time)} · Bajas: ${me.kills}`);
      } else {
        text($('#result'), m.winner === me ? 'Has ganado' : `Gana ${m.winner!.name}`);
        final.replaceChildren(rows(m));
      }
      text($('#aim'), `Tu puntería: ${accuracy(me)} % (${me.hits} de ${me.shots} tiros)`);
    },
  };
};
