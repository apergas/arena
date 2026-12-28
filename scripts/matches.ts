/** Partidas enteras de cuatro bots, para ver que acaban y son justas: node scripts/matches.ts <easy|normal|hard> [partidas] [valencia] */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Level } from '../sim/bot.ts';
import { makeArena } from '../sim/map.ts';
import { makeMatch, play, ranking } from '../sim/match.ts';
import { TICK } from '../sim/move.ts';
import { makeNav } from '../sim/nav.ts';
import { makePlace } from '../sim/place.ts';

const level = (process.argv[2] ?? 'normal') as Level, total = Number(process.argv[3] ?? 20), city = process.argv[4] === 'valencia', arena = city ? makePlace(JSON.parse(readFileSync(join(import.meta.dirname, '../assets/valencia.json'), 'utf8'))) : makeArena(), nav = makeNav(arena);
const wins: Record<string, number> = {}, born = arena.spawns.map(() => ({ times: 0, kills: 0 })), took: Record<string, number> = {}; let secs = 0, kills = 0, extra = 0, stuck = 0, shots = 0, hits = 0, cost = 0, waits = 0, met = 0;
for (let seed = 1; seed <= total; seed++) {
  const m = makeMatch(arena, nav, level, seed * 7919, null), g = m.game, home = g.fighters.map(() => -1), from = g.fighters.map(f => ({ at: [...f.body.pos], t: 0 })), alone = g.fighters.map((): number | null => 0); let t = 0, over = false; const start = performance.now();
  for (; m.phase !== 'end' && t < 900; t += TICK) {
    play(m, null); if (m.phase === 'extra' && !over) { over = true; extra++; }
    for (const n of g.news.splice(0)) {
      if (n.type === 'spawn') { const f = g.fighters[n.who]!, k = arena.spawns.findIndex(s => Math.hypot(s.at[0] - f.body.pos[0], s.at[2] - f.body.pos[2]) < 1); home[n.who] = k; if (k >= 0) born[k]!.times++; from[n.who] = { at: [...f.body.pos], t }; alone[n.who] = t; }
      else if (n.type === 'kill') { kills++; const k = home[n.who]!; if (k >= 0) born[k]!.kills++; } else if (n.type === 'take') took[n.kind] = (took[n.kind] ?? 0) + 1;
    }
    for (const f of g.fighters) if (alone[f.id] !== null && !f.dead && f.mind!.foe !== null) { waits += t - alone[f.id]!; met++; alone[f.id] = null; }
    // Atascado: cinco segundos vivo, a solas y sin salir de un metro.
    if (m.phase !== 'ready') for (const f of g.fighters) { const w = from[f.id]!; if (f.dead || f.mind!.foe !== null || Math.hypot(...f.body.pos.map((v, i) => v - w.at[i]!)) > 1) from[f.id] = { at: [...f.body.pos], t }; else if (t - w.t > 5) { stuck++; console.log('atascado', f.name, f.body.pos.map(v => v.toFixed(1)).join(' '), 'semilla', seed); from[f.id] = { at: [...f.body.pos], t }; } }
  }
  cost += performance.now() - start; if (m.phase !== 'end') { console.log('no acaba, semilla', seed); process.exitCode = 1; }
  const w = m.winner?.name ?? 'nadie'; wins[w] = (wins[w] ?? 0) + 1; secs += t; kills += 0; for (const f of ranking(g)) { shots += f.shots; hits += f.hits; }
}
const rate = born.map(b => b.kills / Math.max(1, b.times)), mean = rate.reduce((a, b) => a + b) / rate.length, share = Math.max(...born.map(b => b.times)) / born.reduce((a, b) => a + b.times, 0);
console.log(`${level}: ${total} partidas de ${(secs / total).toFixed(0)} s de media, ${(kills / total).toFixed(0)} bajas, ${extra} con desempate, puntería ${(hits / shots * 100).toFixed(0)} %`);
console.log('gana', JSON.stringify(wins), 'recogen por partida', JSON.stringify(Object.fromEntries(Object.entries(took).map(([k, v]) => [k, +(v / total).toFixed(1)]))));
console.log('bajas por vida según dónde se aparece', rate.map(r => r.toFixed(2)).join(' '), `· el sitio más usado, ${(share * 100).toFixed(0)} % · atascados ${stuck} · un segundo de juego cuesta ${(cost / secs).toFixed(2)} ms`);
console.log(`de aparecer a ver a otro, ${(waits / met).toFixed(1)} s de media`);
if (stuck || waits / met > 15 || share > .3 || rate.some(r => r > mean * 1.6)) process.exitCode = 1;
