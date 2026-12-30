/** Las misiones de la campaña. Una nueva es, sobre todo, otra ficha. Aquí solo se importan tipos: también lo usa el menú, que no carga con los mapas. */
import type { Spawn, Vec } from './map.ts';
import type { MapName } from './maps.ts';
import type { Gun } from './weapons.ts';

/** Vigilar un puesto, o ir a por el jugador. Con `alert`, quien vigila pasa a perseguir en cuanto lo ve. */
export type Order = { kind: 'guard'; at: Vec; alert?: boolean } | { kind: 'hunt' };
export interface Foes {
  /** Sin nombre son guardias. Nova, Kilo y Brasa van a su puesto: 1, 2 y 3. */
  name?: 'Nova' | 'Kilo' | 'Brasa';
  count: number;
  order: Order;
  /** Vivos a la vez de este grupo, y segundos entre uno y otro. */
  most?: number;
  every?: number;
  health?: number;
  armour?: number;
  gun?: Gun;
  /** Refuerzos: esperan a que ese jefe baje de esa vida. */
  when?: { name: 'Nova' | 'Kilo' | 'Brasa'; below: number };
}
export type Goal = { text: string; radio?: string; foes?: Foes[] } & (
  | { kind: 'reach'; at: Vec; radius: number; /** Coger el maletín, o entregarlo. */ carry?: 'take' | 'leave' }
  | { kind: 'clear'; /** Si se dice, basta con él. */ target?: Foes['name'] }
  | {
      kind: 'waves';
      /** Cuántos en cada una, todos a por el jugador, y segundos entre una y otra. */ waves: number[];
      rest: number;
    }
);
export interface Mission {
  title: string;
  map: MapName;
  start: Spawn;
  goals: Goal[];
}

/** Tres zonas de Valencia: la calle del Micalet, la entrada de la plaza y el norte. */
const MICALET: Vec = [-48, 0, 108],
  ENTRANCE: Vec = [0, 0, 31.5],
  NORTH: Vec = [-15, -0.45, -36];

export const MISSIONS: Mission[] = [
  {
    title: 'Calentamiento',
    map: 'hall',
    start: { at: [-14, 0, 9], yaw: Math.atan2(-14, 9) },
    goals: [
      {
        kind: 'reach',
        text: 'Sube a la losa del centro',
        radio:
          'Han robado la receta. La de verdad, la que no lleva guisantes. Calienta un poco: sube a la losa del centro.',
        at: [0, 3, 0],
        radius: 4,
      },
      {
        kind: 'reach',
        text: 'Coge la UMP del balcón bajo',
        radio: 'Cruza el puente. En el balcón hay una UMP que nadie echará de menos.',
        at: [0, 3, -16.5],
        radius: 1,
      },
      {
        kind: 'clear',
        text: 'Elimina a los tres que vienen',
        radio: 'Te han oído. Vienen tres, y de uno en uno, que son muy educados.',
        foes: [{ count: 3, order: { kind: 'hunt' }, most: 1, every: 3 }],
      },
    ],
  },
  {
    title: 'Aguanta',
    map: 'hall',
    start: { at: [7, 0, 10], yaw: Math.atan2(7, 10) },
    goals: [
      {
        kind: 'waves',
        text: 'Aguanta',
        radio: 'Se ha corrido la voz y viene la familia entera. Cuatro oleadas. Entre una y otra, cúrate y coge balas.',
        waves: [3, 4, 5, 5],
        rest: 10,
      },
    ],
  },
  {
    title: 'La plaza',
    map: 'valencia',
    start: { at: [-16.5, 0, 136.5], yaw: 1.57 },
    goals: [
      {
        kind: 'clear',
        text: 'Limpia la calle del Micalet',
        radio: 'Se han hecho fuertes en la plaza de la Virgen. Sube por la calle del Micalet y ve despejando.',
        foes: [{ count: 3, order: { kind: 'guard', at: MICALET } }],
      },
      {
        kind: 'clear',
        text: 'Despeja la entrada de la plaza',
        radio: 'Cuatro más en la entrada de la plaza. Guardan una AK. Sería una pena que se la quitaras.',
        foes: [{ count: 4, order: { kind: 'guard', at: ENTRANCE } }],
      },
      {
        kind: 'clear',
        text: 'Elimina a Nova y a su gente',
        radio: 'Nova está al norte, junto a la fuente. Dice que la paella lleva chorizo. No tengas piedad.',
        foes: [
          { name: 'Nova', count: 1, order: { kind: 'guard', at: NORTH, alert: true }, health: 150 },
          { count: 4, order: { kind: 'guard', at: NORTH } },
        ],
      },
    ],
  },
  {
    title: 'La receta',
    map: 'valencia',
    start: { at: [67.5, 0, -61.5], yaw: 2.36 },
    goals: [
      {
        kind: 'reach',
        carry: 'take',
        text: 'Coge el maletín',
        radio: 'La receta va en un maletín, con tres vigilando. No hace falta que los saludes: cógelo y corre.',
        at: [54, 0, 0],
        radius: 1.2,
        foes: [{ count: 3, order: { kind: 'guard', at: [54, 0, 0] } }],
      },
      {
        kind: 'reach',
        carry: 'leave',
        text: 'Lleva el maletín a la salida',
        radio: '¡Lo tienes! Kilo se ha enterado y viene con todos. Sal por la calle del Micalet, y no lo abras.',
        at: [-16.5, 0, 136.5],
        radius: 3,
        foes: [
          { name: 'Kilo', count: 1, order: { kind: 'hunt' }, health: 150 },
          { count: 9, order: { kind: 'hunt' }, most: 4, every: 12 },
        ],
      },
    ],
  },
  {
    title: 'Brasa',
    map: 'valencia',
    start: { at: [82.5, 0.57, 1.5], yaw: 2.36 },
    goals: [
      {
        kind: 'clear',
        text: 'Elimina a la escolta',
        radio: 'En el maletín solo había la lista de la compra. La receta la lleva Brasa encima. Primero, su escolta.',
        foes: [{ count: 4, order: { kind: 'guard', at: ENTRANCE } }],
      },
      {
        kind: 'clear',
        target: 'Brasa',
        text: 'Acaba con Brasa',
        radio: 'Ahí está Brasa, con armadura y una AK. Cuando se vea mal pedirá ayuda. Se acabó el arroz con cosas.',
        foes: [
          {
            name: 'Brasa',
            count: 1,
            order: { kind: 'guard', at: NORTH, alert: true },
            health: 300,
            armour: 50,
            gun: 'ak',
          },
          { count: 2, order: { kind: 'hunt' }, when: { name: 'Brasa', below: 200 } },
          { count: 2, order: { kind: 'hunt' }, when: { name: 'Brasa', below: 100 } },
        ],
      },
    ],
  },
];
