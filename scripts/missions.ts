/** Misiones enteras con un bot en el sitio del jugador, sin poder morir, para ver que acaban y nadie se atasca: node scripts/missions.ts <easy|normal|hard> [veces] [misión]. Sin misión, todas; se cuentan desde 1. */
import { makeMind } from '../sim/bot.ts';
import type { Level } from '../sim/bot.ts';
import { RESPAWN, sees } from '../sim/game.ts';
import { MAPS, navOf } from '../sim/maps.ts';
import { makeMission, play } from '../sim/match.ts';
import { MOST } from '../sim/mission.ts';
import { MISSIONS } from '../sim/missions.ts';
import { TICK } from '../sim/move.ts';

const level = (process.argv[2] ?? 'normal') as Level,
  total = Number(process.argv[3] ?? 20),
  only = Number(process.argv[4] ?? 0);
if (only && !MISSIONS[only - 1]) throw new Error('No existe esa misión');
let bad = 0;
const fail = (what: string): void => {
  bad++;
  console.log('MAL', what);
};
for (const [i, mission] of MISSIONS.entries()) {
  if (only && only !== i + 1) continue;
  const arena = MAPS[mission.map].make(),
    nav = navOf(mission.map, arena);
  let secs = 0,
    slowest = 0,
    kills = 0,
    harm = 0,
    inSight = 0,
    born = 0,
    crowd = 0;
  for (let seed = 1; seed <= total; seed++) {
    const m = makeMission(arena, nav, level, seed * 7919, mission),
      g = m.game,
      s = g.mission!,
      me = g.fighters[0]!,
      name = `${mission.title}, semilla ${seed}`,
      from = g.fighters.map(() => ({ at: [0, 0, 0], t: 0 })),
      gone = new Map<number, number>();
    me.mind = makeMind(level);
    let t = 0,
      tip = 0;
    for (; m.phase !== 'end' && t < 900; t += TICK) {
      // Va a cada objetivo; si es de eliminar, a por ellos.
      const goal = s.mission.goals[s.goal]!,
        mind = me.mind;
      me.order = goal.kind === 'reach' ? undefined : { kind: 'hunt' };
      if (goal.kind === 'reach' && mind.foe === null && (tip -= TICK) <= 0) {
        tip = 1;
        mind.fetch = -1;
        mind.last = [...goal.at];
        mind.age = 2;
      }
      me.health = 1e6;
      play(m, null);
      // Coger armadura deja la vida en 100: eso no es daño.
      if (me.health > 100) harm += 1e6 - me.health;
      const alive = g.fighters.filter(f => f !== me && !f.dead);
      crowd = Math.max(crowd, alive.length);
      if (alive.length > MOST) fail(`${name}: ${alive.length} vivos`);
      for (const n of g.news.splice(0)) {
        if (n.type === 'kill') {
          if (n.who !== me.id) fail(`${name}: ${n.who} elimina a ${n.victim}`);
          kills++;
          gone.set(n.victim, t);
        } else if (n.type === 'spawn' && n.who !== me.id) {
          const f = g.fighters[n.who]!;
          born++;
          if (sees(g, me, f)) inSight++;
          if (t - (gone.get(n.who) ?? -9) < RESPAWN - 2 * TICK)
            fail(`${name}: el puesto ${n.who} vuelve antes de hora`);
          from[n.who] = { at: [...f.body.pos], t };
        }
      }
      // Atascado: cinco segundos vivo, a solas y sin salir de un metro. Entre oleadas, sin enemigos, el jugador puede esperar quieto.
      if (m.phase === 'play')
        for (const f of g.fighters) {
          const w = from[f.id]!;
          if (
            f.dead ||
            !alive.length ||
            f.mind!.foe !== null ||
            Math.hypot(...f.body.pos.map((v, k) => v - w.at[k]!)) > 1
          )
            from[f.id] = { at: [...f.body.pos], t };
          else if (t - w.t > 5) {
            fail(`${name}: atascado ${f.name} en ${f.body.pos.map(v => v.toFixed(1)).join(' ')}`);
            from[f.id] = { at: [...f.body.pos], t };
          }
        }
    }
    if (s.result !== 'won') fail(`${name}: no acaba, se queda en el objetivo ${s.goal + 1}`);
    secs += s.time;
    slowest = Math.max(slowest, s.time);
  }
  console.log(
    `${i + 1}. ${mission.title}, ${level}: ${total} veces, ${(secs / total).toFixed(0)} s de media y ${slowest.toFixed(0)} la más larga; ${(kills / total).toFixed(1)} bajas, ${(harm / total).toFixed(0)} de daño recibido, ${crowd} vivos a la vez como mucho; ${inSight} de ${born} salen a la vista`,
  );
}
console.log(bad ? `${bad} fallos` : 'Todo bien');
process.exitCode = bad ? 1 : 0;
