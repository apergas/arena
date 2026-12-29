/** Lo que se oye fuera de la partida: la música de la portada y el golpe de los botones, que se hace con código. */
import menu from '../../assets/sound/menu.ogg';
import { decode, drop, textOf } from '../blocks.ts';

/** Lo que dura una vuelta de la música (`scripts/music.ts`); el fichero trae un segundo más, para unir el final con el principio. */
const LONG = 32;
const read = async (): Promise<AudioBuffer> => {
  const b = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(decode(await textOf(menu.id)).buffer),
    size = LONG * b.sampleRate,
    n = b.length - size,
    loop = new AudioBuffer({ length: size, numberOfChannels: b.numberOfChannels, sampleRate: b.sampleRate });
  for (let k = 0; k < b.numberOfChannels; k++) {
    const d = b.getChannelData(k),
      o = d.slice(0, size);
    for (let i = 0; i < n; i++) o[i] = (d[i]! * i + d[size + i]! * (n - i)) / n;
    loop.copyToChannel(o, k);
  }
  drop(menu.id);
  return loop;
};

/** El golpe de un botón: dos chasquidos muy seguidos, como una tecla que baja y hace tope, y un toque grave. */
const clack = (c: BaseAudioContext, to: AudioNode, pitch: number): void => {
  const t = c.currentTime + 0.005,
    n = Math.round(c.sampleRate * 0.03),
    noise = c.createBuffer(1, n, c.sampleRate),
    d = noise.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-9 * i) / n);
  for (const [wait, gain, hz] of [
    [0, 0.5, 2300],
    [0.028, 0.9, 1500],
  ] as const) {
    const s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      g = c.createGain();
    s.buffer = noise;
    f.type = 'bandpass';
    f.frequency.value = hz * pitch;
    f.Q.value = 1.1;
    g.gain.value = gain;
    s.connect(f).connect(g).connect(to);
    s.start(t + wait);
  }
  const o = c.createOscillator(),
    g = c.createGain();
  o.frequency.setValueAtTime(230 * pitch, t + 0.028);
  o.frequency.exponentialRampToValueAtTime(95 * pitch, t + 0.09);
  g.gain.setValueAtTime(0, t);
  g.gain.setValueAtTime(0.45, t + 0.028);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
  o.connect(g).connect(to);
  o.start(t);
  o.stop(t + 0.12);
};

export interface Lobby {
  /** Volumen general y el de la música, de 0 a 1. */
  volume(all: number, music: number): void;
  /** Para las pruebas: lo más alto que suena ahora mismo. */
  meter(): number;
}
/** Suena siempre que no se está jugando, desde que se abre. Si el navegador no lo permite, empieza con la primera pulsación, sea donde sea. */
export const makeLobby = (): Lobby => {
  // Se prepara ya, para que esté lista al pulsar. Si no se puede, hay menú sin música.
  const tune = read().catch(() => null);
  let ctx: AudioContext | null = null,
    all: GainNode,
    music: GainNode,
    fade: GainNode,
    probe: AnalyserNode,
    levels: readonly [number, number] = [0.8, 0.6],
    rest: ReturnType<typeof setTimeout> | undefined;
  const set = (): void => {
    if (!ctx) return;
    all.gain.value = levels[0] ** 2;
    music.gain.value = levels[1] ** 2;
  };
  const quiet = (): boolean => document.pointerLockElement !== null || document.hidden;
  /** Entra poco a poco; al empezar a jugar se va, y luego se para del todo para no gastar. */
  const follow = (): void => {
    if (!ctx) return;
    const c = ctx,
      off = quiet();
    clearTimeout(rest);
    if (!off) void c.resume();
    fade.gain.cancelScheduledValues(c.currentTime);
    fade.gain.setTargetAtTime(off ? 0 : 1, c.currentTime, off ? 0.15 : 0.7);
    if (off) rest = setTimeout(() => void c.suspend(), 900);
  };
  const open = (): void => {
    if (ctx) return;
    const c = (ctx = new AudioContext());
    all = c.createGain();
    music = c.createGain();
    fade = c.createGain();
    probe = c.createAnalyser();
    probe.fftSize = 2048;
    fade.gain.value = 0;
    fade.connect(music).connect(all).connect(probe).connect(c.destination);
    set();
    void tune.then(b => {
      if (!b) return;
      const s = c.createBufferSource();
      s.buffer = b;
      s.loop = true;
      s.connect(fade);
      s.start();
      follow();
    });
  };
  open();
  // Safari solo da por buena la pulsación entera; los demás, en cuanto se aprieta.
  for (const kind of ['pointerdown', 'click', 'keydown'])
    addEventListener(kind, () => {
      if (ctx!.state !== 'running' && !quiet()) follow();
    });
  document.addEventListener('pointerlockchange', follow);
  document.addEventListener('visibilitychange', follow);
  // Vale para el ratón y para el teclado: al pulsar una etiqueta, el aviso llega también a su botón redondo.
  document.addEventListener('click', e => {
    const b = (e.target as Element).closest<HTMLElement>('button, input[type=radio]');
    if (!b) return;
    const c = ctx!;
    void c.resume().then(() => clack(c, all, b.matches('.back, .home') ? 0.8 : b.matches('input') ? 1.25 : 1));
  });
  return {
    volume: (whole, tunes) => {
      levels = [whole, tunes];
      set();
    },
    meter: () => {
      if (!ctx || ctx.state !== 'running') return 0;
      const d = new Float32Array(probe.fftSize);
      probe.getFloatTimeDomainData(d);
      return d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    },
  };
};
