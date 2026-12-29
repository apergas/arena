/** Reloj, marcador, clasificación y final. */
import { accuracy, ranking } from '../../sim/match.ts';
import type { Match } from '../../sim/match.ts';
import { $ } from './dom.ts';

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
      const points = m.game.mode.score,
        s = Math.ceil(m.phase === 'ready' ? m.rules.time : m.left),
        me = m.game.fighters[0]!,
        rival = ranking(m.game).find(f => f !== me);
      text(
        clock,
        !rival
          ? 'Práctica'
          : m.phase === 'extra'
            ? 'Desempate'
            : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`,
      );
      clock.classList.toggle('late', m.phase === 'extra' || (m.phase === 'play' && m.left < 30));
      text(score, rival ? `Tú ${points(me)}   ·   ${rival.name} ${points(rival)}` : '');
      text(count, m.phase === 'ready' ? String(Math.ceil(m.left)) : '');
      const now = m.game.mode.title + m.game.fighters.map(f => `${points(f)},${f.deaths}`).join();
      if (now !== shown) {
        shown = now;
        table.replaceChildren(rows(m));
      }
    },
    end: m => {
      const me = m.game.fighters[0]!;
      text($('#result'), m.winner === me ? 'Has ganado' : `Gana ${m.winner!.name}`);
      $('#final').replaceChildren(rows(m));
      text($('#aim'), `Tu puntería: ${accuracy(me)} % (${me.hits} de ${me.shots} tiros)`);
    },
  };
};
