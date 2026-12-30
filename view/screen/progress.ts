/** Lo que se lleva hecho de la campaña. Se guarda en el navegador, que puede traer cualquier cosa. */
import type { Level } from '../../sim/bot.ts';

/** De una misión cumplida: la dificultad más alta y el mejor tiempo, en segundos. */
export interface Done {
  level: Level;
  time: number;
}
const RANK: Level[] = ['easy', 'normal', 'hard'];

/** Una casilla por misión. Lo que no se entienda cuenta como no hecho. */
export const readProgress = (text: string | null, count: number): (Done | null)[] => {
  let all: unknown = null;
  try {
    all = JSON.parse(text ?? '');
  } catch {
    /* como si no hubiera nada */
  }
  return Array.from({ length: count }, (_, i) => {
    const one = Array.isArray(all) ? (all[i] as Partial<Done> | null | undefined) : null;
    if (!one || !RANK.includes(one.level!) || !Number.isFinite(one.time) || one.time! <= 0) return null;
    return { level: one.level!, time: one.time! };
  });
};
export const better = (old: Done | null, now: Done): Done =>
  old
    ? {
        level: RANK.indexOf(now.level) > RANK.indexOf(old.level) ? now.level : old.level,
        time: Math.min(old.time, now.time),
      }
    : now;
/** Se abren por orden. Si no se puede guardar, todas: si no, habría que empezar siempre por la primera. */
export const isOpen = (progress: (Done | null)[], i: number, saves: boolean): boolean =>
  !saves || i === 0 || !!progress[i - 1];
