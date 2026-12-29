/** Teclado y ratón: hacia dónde mira el jugador y lo que quiere hacer en cada paso. */
import type { Intent } from '../../sim/game.ts';
import { TICK } from '../../sim/move.ts';

export interface Controls {
  readonly yaw: number;
  readonly pitch: number;
  /** Con el ratón cogido. */ readonly playing: boolean;
  /** Coge el ratón, que es empezar a jugar. */
  grab(): Promise<void>;
  /** Pone la vista en un sitio. */
  face(yaw: number, pitch?: number): void;
  /** Olvida los botones pulsados, pero no las teclas de andar. */
  drop(): void;
  read(): Intent;
  /** Ha pasado un paso: lo que vale una sola vez se gasta. */
  spend(fired: boolean): void;
}

/** `sens`: la sensibilidad del ratón. `playing`: se ha cogido o soltado el ratón. `say`: un aviso para el menú. */
export const makeControls = (
  canvas: HTMLCanvasElement,
  sens: () => number,
  on: { playing(on: boolean): void; say(text: string): void },
): Controls => {
  const keys = new Set<string>(),
    held = (...codes: string[]): number => Number(codes.some(c => keys.has(c)));
  let yaw = 0,
    pitch = 0,
    playing = false,
    hold = false,
    tap = 0,
    swap = false,
    grasp = false,
    wheel = 0;
  const drop = (): void => {
    hold = swap = grasp = false;
    tap = 0;
  };
  const release = (): void => {
    keys.clear();
    drop();
    document.body.classList.remove('tab');
  };

  document.addEventListener('pointerlockchange', () => {
    playing = document.pointerLockElement === canvas;
    release();
    document.body.classList.toggle('playing', playing);
    on.playing(playing);
  });
  addEventListener('blur', release);
  // En un Mac, con Control pulsado el clic puede llegar como si fuera el del otro botón.
  addEventListener('mousedown', e => {
    if (playing && (e.button === 0 || (e.button === 2 && e.ctrlKey))) {
      hold = true;
      tap = 0.15;
    }
  });
  addEventListener('mouseup', e => {
    if (e.button !== 1) hold = false;
  });
  // Un trackpad sigue mandando avisos después del gesto: cada gesto cuenta una vez.
  addEventListener(
    'wheel',
    e => {
      if (!playing) return;
      e.preventDefault();
      if (e.timeStamp - wheel > 200) swap = true;
      wheel = e.timeStamp;
    },
    { passive: false },
  );
  addEventListener('contextmenu', e => {
    if (playing) e.preventDefault();
  });
  addEventListener('mousemove', e => {
    if (!playing) return;
    const k = sens() * 0.0022;
    if (!e.buttons) hold = false;
    yaw -= e.movementX * k;
    pitch = Math.max(-1.55, Math.min(1.55, pitch - e.movementY * k));
  });
  addEventListener('keydown', e => {
    if (!playing || e.metaKey) return;
    e.preventDefault();
    if (e.code === 'Tab') document.body.classList.add('tab');
    if (!e.repeat) {
      if (e.code === 'KeyQ') swap = true;
      if (e.code === 'KeyE') grasp = true;
    }
    keys.add(e.code);
  });
  // En Windows, Control y W cierran la pestaña y no se puede impedir: que al menos pregunte antes.
  addEventListener('beforeunload', e => {
    if (playing) e.preventDefault();
  });
  addEventListener('keyup', e => {
    if (e.code === 'Tab') document.body.classList.remove('tab');
    keys.delete(e.code);
  });

  return {
    get yaw() {
      return yaw;
    },
    get pitch() {
      return pitch;
    },
    get playing() {
      return playing;
    },
    grab: async () => {
      on.say('');
      try {
        await canvas.requestPointerLock({ unadjustedMovement: true });
      } catch (e) {
        // Sin aceleración del ratón se apunta mejor, pero no todos los navegadores lo permiten.
        if ((e as Error).name === 'NotSupportedError')
          try {
            await canvas.requestPointerLock();
            return;
          } catch {
            /* se avisa abajo */
          }
        on.say('El navegador aún no deja coger el ratón. Espera un segundo y vuelve a pulsar.');
      }
    },
    face: (y, p = 0) => {
      yaw = y;
      pitch = p;
    },
    drop,
    read: () => ({
      forward: held('KeyW', 'ArrowUp') - held('KeyS', 'ArrowDown'),
      side: held('KeyD', 'ArrowRight') - held('KeyA', 'ArrowLeft'),
      jump: keys.has('Space'),
      duck: held('ControlLeft', 'ControlRight', 'KeyC') > 0,
      yaw,
      look: yaw,
      pitch,
      hold,
      tap: tap > 0,
      swap,
      take: grasp,
    }),
    spend: fired => {
      swap = grasp = false;
      tap = fired ? 0 : Math.max(0, tap - TICK);
    },
  };
};
