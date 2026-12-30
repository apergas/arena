/** La portada: el menú, que responde desde el primer momento, y la carga del mapa elegido al pulsar Jugar. */
import { drop, textOf } from './blocks.ts';
import type { Game } from './main.ts';
import { $ } from './screen/dom.ts';
import { makeMenu } from './screen/menu.ts';
import { makeLobby } from './sound/lobby.ts';

/** Lo que deja `view/main.ts` al ponerse en marcha. */
declare const Arena: { makeGame: typeof import('./main.ts').makeGame };

const box = $('#load'),
  bar = $('#bar i'),
  note = $('#what'),
  part = $('#part');
let game: Game | null = null,
  /** Se pone en marcha una sola vez, aunque se vuelva al menú y se pulse Jugar otra vez. */
  waking: Promise<Game> | null = null,
  /** La carga en marcha, para poder dejarla. */
  going: AbortController | null = null;

const paint = (): void => {
  for (const c of document.querySelectorAll<HTMLElement>('.cover'))
    c.classList.toggle('on', c.dataset.map === menu.map);
};
const show = (done: number): void => {
  bar.style.transform = `scaleX(${done})`;
  part.textContent = `${Math.floor(done * 100)} %`;
};
/** Pone el juego en marcha: hasta ahora era solo texto. */
const wake = async (): Promise<Game> => {
  const code = document.createElement('script');
  code.textContent = await textOf('game');
  document.head.append(code);
  const made = Arena.makeGame(menu);
  drop('game');
  return made;
};
const home = (): void => {
  going?.abort();
  going = null;
  document.body.classList.remove('loading');
  menu.quit();
  ($('#home').hidden ? $('#menu section:not([hidden]) h1') : $('#play')).focus();
};
const play = async (): Promise<void> => {
  // Ya cargado, se coge el ratón en la misma pulsación.
  if (game?.has(menu.map)) return void game.play();
  const mine = (going = new AbortController()),
    { signal } = mine;
  box.className = '';
  $('#load h1').textContent = $(`[name=map][value=${menu.map}]`).parentElement!.textContent;
  note.textContent = 'Cargando…';
  show(0);
  document.body.classList.add('loading');
  try {
    waking ??= wake().catch((e: unknown) => {
      waking = null;
      throw e;
    });
    game = await waking;
    signal.throwIfAborted();
    await game.load(menu.map, signal, show);
  } catch (e) {
    if (signal.aborted) return;
    // Lo que siga leyéndose ya no mueve la barra.
    mine.abort();
    box.className = 'bad';
    note.textContent = `${(e as Error).message}. Vuelve al menú e inténtalo otra vez; si sigue igual, recarga la página.`;
    part.textContent = '';
    $('#load .home').focus();
    console.warn(e);
    return;
  }
  if (signal.aborted) return;
  await game.play();
  if (signal.aborted || document.pointerLockElement) return;
  // Tras una carga larga, el navegador puede pedir otra pulsación para coger el ratón.
  menu.say('');
  box.className = 'ready';
  note.textContent = 'Todo listo';
  part.textContent = '';
  $('#load .go').focus();
};
const lobby = makeLobby(),
  share = (v: number): number => Math.max(0, Math.min(100, v)) / 100,
  loud = (): void => lobby.volume(share(menu.options.volume), share(menu.options.music));
const menu = makeMenu({
  tune: () => {
    loud();
    game?.tune();
  },
  choose: paint,
  renew: () => game?.renew(),
  play: () => void play(),
});
paint();
loud();
// Para las pruebas en el navegador.
Object.assign(window, { lobby });
$('#load .go').addEventListener('click', () => void game?.play());
$('#load .home').addEventListener('click', home);
addEventListener('keydown', e => {
  if (e.code === 'Escape' && document.body.classList.contains('loading')) home();
});
/** La entrada. El navegador no deja sonar nada hasta que se pulsa: así el menú y su música llegan a la vez. */
const enter = $('#enter');
enter.addEventListener('click', () => {
  document.body.classList.remove('intro');
  $('#play').focus({ focusVisible: false } as FocusOptions);
});
addEventListener('keydown', e => {
  // Esc no le vale al navegador como pulsación, y las combinaciones, como la de recargar, son suyas.
  if (!document.body.classList.contains('intro') || e.metaKey || e.ctrlKey || e.altKey || e.code === 'Escape') return;
  e.preventDefault();
  enter.click();
});
