/** Los trozos grandes del juego van en el HTML como bloques de texto, uno por fichero. Aquí se esperan y se leen. */

/** Un recurso: el `id` de su bloque y lo que ocupa en bytes. Los pone `scripts/build.ts`. */
export interface Block {
  id: string;
  size: number;
}
/** Lo que hace falta de la página, para poder probarlo sin navegador. */
export interface Page {
  readyState: string;
  getElementById(id: string): {
    nextSibling: unknown;
    textContent: string | null;
    childNodes: Iterable<object>;
    remove(): void;
  } | null;
}
const wait = (ms: number): Promise<void> => new Promise(ok => setTimeout(ok, ms));

/**
 * El texto de un bloque. En la web puede no haber llegado aún: está entero cuando ya hay algo detrás.
 * Mientras se espera, `part` recibe las letras que han llegado.
 */
export const textOf = async (id: string, part?: (letters: number) => void, page: Page = document): Promise<string> => {
  for (;;) {
    const loaded = page.readyState !== 'loading',
      block = page.getElementById(id);
    if (block && (loaded || block.nextSibling)) return block.textContent!;
    if (loaded) throw new Error(`Falta «${id}»: el juego no ha llegado entero`);
    if (block && part) {
      let letters = 0;
      // El navegador lo va guardando en muchos trozos; juntarlos solo para medir sería caro.
      for (const c of block.childNodes) letters += (c as Text).length;
      part(letters);
    }
    await wait(50);
  }
};
/** Los que ya se han usado sobran: entre todos ocupan casi 200 MB. */
export const drop = (id: string, page: Page = document): void => page.getElementById(id)?.remove();

type Decoder = { fromBase64?(text: string): Uint8Array<ArrayBuffer> };
export const decode = (text: string): Uint8Array<ArrayBuffer> => {
  const fast = Uint8Array as unknown as Decoder;
  if (fast.fromBase64) return fast.fromBase64(text);
  // Los navegadores de antes de 2025 no lo traen.
  const raw = atob(text),
    out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
};
