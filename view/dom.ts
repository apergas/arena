/** Busca un elemento de `index.html`. */
export const $ = <E extends HTMLElement>(q: string): E => document.querySelector<E>(q)!;
