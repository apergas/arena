/** Lo que se ve encima del juego: velocidad, vida, arma, avisos y golpes. El reloj y la clasificación van en `board.ts`. */
import type { Fighter } from '../../sim/game.ts';
import { GIVES } from '../../sim/items.ts';
import type { ItemKind } from '../../sim/items.ts';
import { MAX } from '../../sim/move.ts';
import { WEAPONS, isGun } from '../../sim/weapons.ts';
import { LOOK } from '../fight/armoury.ts';
import { $ } from './dom.ts';
import { pin } from './pin.ts';

/** Un arma puede no gastarse, según el modo. */
const count = (n: number): string => (Number.isFinite(n) ? String(n) : '∞');
const pulse = (el: HTMLElement, secs: number, top = 1): void => {
  el.getAnimations().forEach(a => a.cancel());
  el.animate([{ opacity: top }, { opacity: 0 }], { duration: secs * 1000, easing: 'ease-in' });
};

export interface Hud {
  /** `speed`, en metros por segundo. */
  frame(me: Fighter, speed: number): void;
  /** El jugador ha dado a alguien. */
  hit(head: boolean): void;
  /** Le han dado. `side`: de qué lado; 0 es delante y positivo, a la izquierda. */
  struck(side: number): void;
  kill(by: string, victim: string, head: boolean): void;
  /** `ammo`: las balas, si el arma estaba soltada. */
  take(kind: ItemKind, ammo?: number): void;
  /** Se ha cumplido un objetivo de la campaña. */
  goal(): void;
  /** Le hablan por radio. */
  radio(text: string): void;
  /** A dónde hay que ir, como lo da la cámara, y a cuántos metros; o nada. */
  head(to: { x: number; y: number; behind: boolean; far: number } | null): void;
  /** El jefe al que se ha visto y la vida que le queda, de 0 a 1; o nadie. */
  boss(name: string | null, left?: number): void;
  clear(): void;
}

export const makeHud = (): Hud => {
  const meter = $('#speed b'),
    bar = $('#speed u'),
    mark = $('#mark'),
    from = $('#from'),
    blood = $('#blood'),
    feed = $('#feed'),
    taken = $('#take'),
    voice = $('#radio'),
    way = $('#way'),
    metres = $('#way b'),
    chief = $('#boss'),
    called = $('#boss b'),
    rest = $('#boss u');
  const life = $('#health'),
    health = $('#health b'),
    vest = $('#health span'),
    ammo = $('#arms b'),
    gun = $('#arms span'),
    spare = $('#arms small'),
    wait = $('#dead span'),
    soon = wait.textContent!;
  return {
    frame: (me, speed) => {
      meter.textContent = String(Math.round(speed * 3.6));
      bar.style.transform = `scaleX(${Math.min(1, speed / MAX)})`;
      health.textContent = String(me.health);
      vest.textContent = me.armour ? `${me.armour} armadura` : '';
      life.classList.toggle('low', me.health <= 25);
      document.body.classList.toggle('dead', me.dead > 0);
      wait.textContent = me.dead === Infinity ? 'Ya no vuelves en esta partida' : soon;
      const { held, gun: other, ammo: left } = me.arms;
      ammo.textContent = held === 'pistol' ? '∞' : count(left);
      gun.textContent = LOOK[held].name;
      spare.textContent = other && held === 'pistol' ? `${LOOK[other].name} ${count(left)}` : '';
    },
    hit: head => {
      mark.classList.toggle('head', head);
      pulse(mark, 0.22);
    },
    struck: side => {
      from.style.rotate = `${-side}rad`;
      pulse(from, 0.9);
      pulse(blood, 0.5);
    },
    kill: (by, victim, head) => {
      const line = document.createElement('div');
      const said = `${by} elimina a ${victim}${head ? ' (en la cabeza)' : ''}`
        .replace('Tú elimina a', 'Eliminas a')
        .replace('elimina a Tú', 'te elimina');
      line.textContent = said[0]!.toUpperCase() + said.slice(1);
      feed.append(line);
      setTimeout(() => line.remove(), 4000);
    },
    take: (kind, ammo) => {
      if (isGun(kind)) taken.textContent = `+${count(ammo ?? WEAPONS[kind].load)} balas de ${LOOK[kind].name}`;
      else {
        const g = GIVES[kind];
        taken.textContent = g.armour ? `+${g.armour} de armadura` : `+${g.health} de vida`;
      }
      pulse(taken, 1.3);
    },
    goal: () => {
      taken.textContent = 'Objetivo cumplido';
      pulse(taken, 1.3);
    },
    radio: text => {
      const who = document.createElement('b');
      who.textContent = 'Eco: ';
      voice.replaceChildren(who, text);
      voice.getAnimations().forEach(a => a.cancel());
      // Se lee entero hasta el final, y entonces se va.
      voice.animate([{ opacity: 1 }, { opacity: 1, offset: 0.92 }, { opacity: 0 }], 6000);
    },
    head: to => {
      way.hidden = !to;
      if (!to) return;
      const { x, y, off } = pin(to.x, to.y, to.behind, innerWidth, innerHeight, 140);
      way.style.transform = `translate(${x}px, ${y}px)`;
      way.classList.toggle('off', off);
      metres.textContent = `${Math.round(to.far)} m`;
    },
    boss: (name, left = 0) => {
      chief.hidden = !name;
      if (!name) return;
      called.textContent = name;
      rest.style.transform = `scaleX(${left})`;
    },
    clear: () => {
      feed.replaceChildren();
      voice.getAnimations().forEach(a => a.cancel());
    },
  };
};
