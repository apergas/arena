/** Lo que comparten los recorridos: pulsar Jugar en la portada y esperar a que el mapa esté cargado y el ratón cogido. */
import type { Page } from 'playwright';

/** Pasa la entrada, si está. */
export const enter = async (page: Page): Promise<void> => {
  if (await page.isVisible('#enter')) await page.click('#enter');
};
/** Da los segundos que ha tardado en poder jugarse. */
export const start = async (page: Page): Promise<number> => {
  await enter(page);
  const from = Date.now();
  await page.click('#play');
  await page.waitForFunction(
    () => {
      const { classList } = document.body,
        load = document.querySelector('#load')!.classList;
      return classList.contains('playing') || load.contains('ready') || load.contains('bad');
    },
    null,
    { timeout: 30000 },
  );
  const secs = (Date.now() - from) / 1000;
  // Tras una carga larga, el navegador puede pedir otra pulsación.
  if (await page.locator('#load .go').isVisible()) await page.click('#load .go');
  await page.waitForFunction(() => document.body.classList.contains('playing'), null, { timeout: 5000 });
  return secs;
};
