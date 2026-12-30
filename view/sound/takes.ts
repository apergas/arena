/** Las tomas de cada sonido. Sin pantalla ni altavoz. */
/** Cuántas trae cada fichero de `assets/sound`, seguidas y en huecos iguales. */
export const TAKES = {
  shot: 4,
  smg: 4,
  shotgun: 3,
  ak: 4,
  concrete: 3,
  metal: 3,
  wood: 3,
  step_concrete: 5,
  step_metal: 5,
  step_wood: 5,
  land: 2,
  casing: 4,
  hurt: 4,
  die: 3,
};
export type Noise = keyof typeof TAKES;

/** Elige toma de cada sonido sin repetir la anterior. */
export const makePicker = (random: () => number): ((name: string, count: number) => number) => {
  const last = new Map<string, number>();
  return (name, count) => {
    const was = last.get(name);
    let n = was === undefined ? Math.floor(random() * count) : Math.floor(random() * (count - 1));
    if (count < 2) n = 0;
    else if (was !== undefined && n >= was) n++;
    last.set(name, n);
    return n;
  };
};
