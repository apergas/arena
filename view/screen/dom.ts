/** Busca un elemento de `index.html`. */
export const $ = <E extends HTMLElement>(q: string): E => document.querySelector<E>(q)!;
/** Segundos, como en un reloj: 1:05. */
export const watch = (secs: number): string =>
  `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`;
