/** El menú: sus páginas, lo que se elige en ellas y lo que se recuerda de una vez para otra. */
import { SKILL } from '../../sim/bot.ts';
import type { MapName } from '../../sim/maps.ts';
import { rulesOf } from '../../sim/match.ts';
import type { Rivals } from '../../sim/match.ts';
import { MODES } from '../../sim/modes.ts';
import type { ModeName } from '../../sim/modes.ts';
import { $ } from './dom.ts';

export interface Options {
  sens: number;
  fov: number;
  volume: number;
  /** Solo la música del menú; el volumen general también le afecta. */ music: number;
}
export interface Menu {
  readonly options: Options;
  readonly level: Rivals;
  readonly map: MapName;
  readonly mode: ModeName;
  /** Se ha empezado a jugar: hasta que acabe o se deje, ni el mapa, ni la dificultad, ni el modo se tocan. */
  begun(on: boolean): void;
  /** Enseña el final de la partida. */
  over(): void;
  /** Un aviso bajo los botones. */
  say(text: string): void;
}

/** Se guarda lo que elige cada uno. Si el navegador no deja, se juega igual. */
const load = (key: string): string | null => {
  try {
    return localStorage.getItem(`arena.${key}`);
  } catch {
    return null;
  }
};
const save = (key: string, value: string): void => {
  try {
    localStorage.setItem(`arena.${key}`, value);
  } catch {
    /* se juega igual */
  }
};
const saved = (key: string, usual: number): number => {
  const v = Number(load(key) ?? usual);
  return Number.isFinite(v) ? v : usual;
};
/** Lo elegido la última vez, si sigue existiendo. */
const savedOne = <K extends string>(key: string, all: Record<K, unknown>, usual: K): K => {
  const v = load(key);
  return v && Object.hasOwn(all, v) ? (v as K) : usual;
};

const SHOWN: Record<keyof Options, (v: number) => string> = {
  sens: v => v.toFixed(2).replace('.', ','),
  fov: v => `${v}°`,
  volume: v => `${v} %`,
  music: v => `${v} %`,
};

/** Los que hay en el menú con ese nombre. Los mapas los pone `scripts/build.ts`: así el menú no carga con sus datos. */
const radios = (name: string): HTMLInputElement[] => [...document.querySelectorAll<HTMLInputElement>(`[name=${name}]`)];

/** `tune`: ha cambiado una barra. `choose`: otro mapa, otra dificultad u otro modo. `renew`: partida nueva, sin empezarla. */
export const makeMenu = (on: { tune(): void; choose(): void; renew(): void; play(): void }): Menu => {
  const options: Options = {
    sens: saved('sens', 3.5),
    fov: saved('fov', 100),
    volume: saved('volume', 80),
    music: saved('music', 60),
  };
  let level = savedOne<Rivals>('level', { ...SKILL, none: null }, 'normal'),
    map = savedOne<MapName>(
      'map',
      Object.fromEntries(radios('map').map(r => [r.value, r])) as Record<MapName, unknown>,
      'hall',
    ),
    mode = savedOne<ModeName>('mode', MODES, 'deathmatch');

  for (const k of ['sens', 'fov', 'volume', 'music'] as const) {
    const input = $<HTMLInputElement>(`#${k}`),
      out = input.parentElement!.querySelector('output')!;
    const show = (): void => {
      out.textContent = SHOWN[k](options[k]);
    };
    input.value = String(options[k]);
    show();
    input.addEventListener('input', () => {
      options[k] = Number(input.value);
      show();
      on.tune();
      save(k, input.value);
    });
  }
  /** Una fila de botones redondos, de los que se elige uno. */
  const pick = (name: string, now: string, set: (value: string) => void): void => {
    for (const r of radios(name)) {
      r.checked = r.value === now;
      r.addEventListener('change', () => {
        set(r.value);
        tell();
        on.choose();
        save(name, r.value);
      });
    }
  };
  /** Los botones de lo que está en una lista: uno nuevo sale solo. */
  const offer = (name: string, all: Record<string, { title: string }>): void =>
    $(`#${name} legend`).after(
      ...Object.entries(all).map(([value, { title }]) => {
        const label = document.createElement('label'),
          input = document.createElement('input');
        input.type = 'radio';
        input.name = name;
        input.value = value;
        label.append(input, title);
        return label;
      }),
    );
  const tell = (): void => {
    $('#goal').textContent = MODES[mode].text(rulesOf(MODES[mode]));
    // Lo elegido, a la vista sin entrar en las opciones.
    const title = (name: string, value: string): string =>
      radios(name)
        .find(r => r.value === value)!
        .parentElement!.textContent.trim();
    $('#pick').textContent = [title('map', map), MODES[mode].title, title('level', level)].join(' · ');
  };
  // Con un solo modo no hay nada que elegir: basta con lo que se lee.
  if (Object.keys(MODES).length > 1) {
    offer('mode', MODES);
    $('#change').textContent = 'Cambiar mapa, dificultad o modo';
  }
  pick('level', level, v => {
    level = v as Rivals;
  });
  pick('map', map, v => {
    map = v as MapName;
  });
  pick('mode', mode, v => {
    mode = v as ModeName;
  });
  tell();

  /** Las páginas: solo se ve una. Al volver, el foco va al botón por el que se entró. */
  const pages = [...document.querySelectorAll<HTMLElement>('#menu section')],
    open = (): HTMLElement => pages.find(p => !p.hidden)!;
  const turn = (to: string): void => {
    const from = open().id;
    for (const p of pages) p.hidden = p.id !== to;
    ($(`#${to}`).querySelector<HTMLElement>(`[data-page=${from}]:not(.back)`) ?? $(`#${to} h1`)).focus();
  };
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-page]'))
    b.addEventListener('click', () => turn(b.dataset.page!));
  addEventListener('keydown', e => {
    const { classList } = document.body;
    if (e.code === 'Escape' && !classList.contains('playing') && !classList.contains('loading'))
      open().querySelector<HTMLButtonElement>('.back')?.click();
  });

  $('#play').addEventListener('click', on.play);
  $('#leave').addEventListener('click', on.renew);
  $('#change').addEventListener('click', () => {
    on.renew();
    turn('options');
  });
  $('#other').addEventListener('click', () => {
    on.renew();
    on.play();
  });

  return {
    options,
    get level() {
      return level;
    },
    get map() {
      return map;
    },
    get mode() {
      return mode;
    },
    begun: yes => {
      document.body.classList.toggle('begun', yes);
      if (yes) document.body.classList.remove('loading');
      if (!yes) document.body.classList.remove('over');
      document.querySelectorAll('fieldset').forEach(f => {
        f.disabled = yes;
      });
      $('#play').textContent = yes ? 'Seguir' : 'Jugar';
    },
    over: () => {
      document.body.classList.add('over');
      // Los botones tardan un segundo en servir: quien acaba disparando no debe pulsarlos sin querer.
      const buttons = document.querySelectorAll<HTMLButtonElement>('#end button');
      buttons.forEach(b => {
        b.disabled = true;
      });
      setTimeout(
        () =>
          buttons.forEach(b => {
            b.disabled = false;
          }),
        1000,
      );
    },
    say: text => {
      $('#note').textContent = text;
    },
  };
};
