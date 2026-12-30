/** Lo que comparten los recorridos: pulsar Jugar en la portada y esperar a que el mapa esté cargado y el ratón cogido. */
import type { Page } from 'playwright';

/** Pasa la entrada, si está. */
export const enter = async (page: Page): Promise<void> => {
  // El juego pide el ratón sin aceleración, y en Windows así se lee el de verdad: si alguien lo mueve durante la prueba, gira la vista.
  await page.evaluate(() => {
    const { prototype } = HTMLCanvasElement,
      real = prototype.requestPointerLock;
    prototype.requestPointerLock = function () {
      return real.call(this);
    };
  });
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
