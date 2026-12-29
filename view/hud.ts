/** Lo que se ve encima del juego: velocidad, vida, arma, avisos y golpes. El reloj y la clasificación van en `board.ts`. */
import type { Fighter } from '../sim/game.ts';
import { GIVES } from '../sim/items.ts';
import type { Item, ItemKind } from '../sim/items.ts';
import { MAX } from '../sim/move.ts';
import { WEAPONS, isGun } from '../sim/weapons.ts';
import type { Weapon } from '../sim/weapons.ts';
import { $ } from './dom.ts';

const NAMES: Record<Weapon, string> = { pistol: 'pistola', smg: 'ametralladora', shotgun: 'escopeta' };
const pulse = (el: HTMLElement, secs: number, top = 1): void => {
  el.getAnimations().forEach(a => a.cancel()); el.animate([{ opacity: top }, { opacity: 0 }], { duration: secs * 1000, easing: 'ease-in' });
};

export interface Hud {
  /** `speed`, en metros por segundo. `near`: el arma que se puede coger. */
  frame(me: Fighter, speed: number, near: Item | null): void;
  /** El jugador ha dado a alguien. */
  hit(head: boolean): void;
  /** Le han dado. `side`: de qué lado; 0 es delante y positivo, a la izquierda. */
  struck(side: number): void;
  kill(by: string, victim: string, head: boolean): void;
  take(kind: ItemKind): void;
  clear(): void;
}

export const makeHud = (): Hud => {
  const meter = $('#speed b'), bar = $('#speed u'), mark = $('#mark'), from = $('#from'), blood = $('#blood'), feed = $('#feed'), taken = $('#take');
  const life = $('#health'), health = $('#health b'), vest = $('#health span'), ammo = $('#arms b'), gun = $('#arms span'), spare = $('#arms small'), ask = $('#offer');
  return {
    frame: (me, speed, near) => {
      meter.textContent = String(Math.round(speed * 3.6)); bar.style.transform = `scaleX(${Math.min(1, speed / MAX)})`;
      health.textContent = String(me.health); vest.textContent = me.armour ? `${me.armour} armadura` : '';
      life.classList.toggle('low', me.health <= 25); document.body.classList.toggle('dead', me.dead > 0);
      const { held, gun: other, ammo: left } = me.arms;
      ammo.textContent = held === 'pistol' ? '∞' : String(left); gun.textContent = NAMES[held];
      spare.textContent = other && held === 'pistol' ? `${NAMES[other]} ${left}` : '';
      ask.textContent = near && isGun(near.kind) ? `E: cambiar por ${NAMES[near.kind]}` : '';
    },
    hit: head => { mark.classList.toggle('head', head); pulse(mark, .22); },
    struck: side => { from.style.rotate = `${-side}rad`; pulse(from, .9); pulse(blood, .5); },
    kill: (by, victim, head) => {
      const line = document.createElement('div');
      line.textContent = `${by} elimina a ${victim}${head ? ' (en la cabeza)' : ''}`.replace('Tú elimina a', 'Eliminas a').replace('elimina a Tú', 'te elimina');
      feed.append(line); setTimeout(() => line.remove(), 4000);
    },
    take: kind => {
      if (isGun(kind)) taken.textContent = `+${WEAPONS[kind].load} balas de ${NAMES[kind]}`;
      else { const g = GIVES[kind]; taken.textContent = g.armour ? `+${g.armour} de armadura` : `+${g.health} de vida`; }
      pulse(taken, 1.3);
    },
    clear: () => feed.replaceChildren(),
  };
};
