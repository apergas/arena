/** Lo que se oye. Las grabaciones salen de su sitio en la nave; los avisos de la partida se hacen con código. */
import type { Vec } from '../../sim/map.ts';
import type { Weapon } from '../../sim/weapons.ts';
import { LOOK } from '../fight/armoury.ts';
import type { Surface } from '../surface.ts';
import { makePicker } from './takes.ts';
import type { Noise } from './takes.ts';

export type Sounds = Record<Noise, AudioBuffer[]> & {
  /** Los fondos: cada mapa trae los suyos. */ ambient?: AudioBuffer;
  /** La calle, y el agua de la fuente. */ plaza?: AudioBuffer;
  water?: AudioBuffer;
};
/** Dónde se está: en la nave, o al aire libre con una fuente. */
export type Spot = { water: Vec } | null;
/** Como mucho, tantas grabaciones a la vez; los pasos ajenos no se oyen de más lejos. */
const VOICES = 24,
  STEPS = 25,
  pick = makePicker(Math.random);
let ctx: AudioContext | null = null,
  all: GainNode,
  room: GainNode,
  wet: GainNode,
  hall: ConvolverNode,
  beds: AudioScheduledSourceNode[] = [],
  spot: Spot = null,
  dry: GainNode,
  probe: AnalyserNode,
  kit: Sounds | null = null,
  loud = 0.8,
  ear: Vec = [0, 0, 0];
const live = new Set<AudioBufferSourceNode>();
/** Guarda las grabaciones, que se suman a las que hubiera, y lo deja todo montado y en silencio: montarlo cuesta 0,2 s, y al empezar a jugar se notaría como un tirón. */
export const fill = (s: Sounds): void => {
  kit = { ...kit, ...s };
  build();
};

/** El eco de la nave: ruido que se apaga en 1,1 s y se va quedando sin agudos. */
const echo = (c: AudioContext): AudioBuffer => {
  const n = Math.round(c.sampleRate * 1.1),
    b = c.createBuffer(2, n, c.sampleRate);
  for (let k = 0; k < 2; k++) {
    const d = b.getChannelData(k);
    let low = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      low += (Math.random() * 2 - 1 - low) * (0.6 - 0.5 * t);
      d[i] = t < 0.011 ? 0 : low * Math.exp(-6.9 * t);
    }
  }
  return b;
};
/** En la calle no hay eco de sala: solo el golpe que devuelven unas cuantas fachadas. */
const slap = (c: AudioContext): AudioBuffer => {
  const n = Math.round(c.sampleRate * 0.5),
    b = c.createBuffer(2, n, c.sampleRate);
  for (let k = 0; k < 2; k++) {
    const d = b.getChannelData(k);
    for (const [at, size] of [
      [0.06, 0.5],
      [0.11, 0.36],
      [0.19, 0.22],
      [0.31, 0.12],
    ] as const) {
      let low = 0;
      for (
        let i = 0, from = Math.floor((at + k * 0.007) * c.sampleRate), m = Math.floor(c.sampleRate * 0.05);
        i < m && from + i < n;
        i++
      ) {
        low += (Math.random() * 2 - 1 - low) * 0.35;
        d[from + i]! += low * size * Math.exp((-5 * i) / m);
      }
    }
  }
  return b;
};
/** Pone el fondo del sitio en el que se está y quita el del anterior. */
const settle = (): void => {
  if (!ctx || !kit) return;
  const c = ctx;
  for (const s of beds) s.stop();
  beds = [];
  hall.buffer = spot ? slap(c) : echo(c);
  wet.gain.value = spot ? 0.5 : 0.18;
  const bed = (sound: AudioBuffer | undefined, db: number, at?: Vec): void => {
    if (!sound) return;
    const s = c.createBufferSource(),
      g = c.createGain();
    s.buffer = sound;
    s.loop = true;
    g.gain.value = 10 ** (db / 20);
    s.connect(g);
    (at
      ? g.connect(
          new PannerNode(c, {
            panningModel: 'HRTF',
            distanceModel: 'inverse',
            refDistance: 5,
            rolloffFactor: 1.6,
            positionX: at[0],
            positionY: at[1],
            positionZ: at[2],
          }),
        )
      : g
    ).connect(dry);
    s.start();
    beds.push(s);
  };
  if (spot) {
    bed(kit.plaza, -12);
    bed(kit.water, 4, spot.water);
  } else bed(kit.ambient, -32);
};
const build = (): void => {
  if (ctx) return;
  const c = (ctx = new AudioContext()),
    press = c.createDynamicsCompressor();
  hall = c.createConvolver();
  wet = c.createGain();
  press.threshold.value = -12;
  press.knee.value = 8;
  press.ratio.value = 6;
  press.attack.value = 0.002;
  press.release.value = 0.15;
  all = c.createGain();
  all.gain.value = loud ** 2;
  probe = c.createAnalyser();
  probe.fftSize = 2048;
  press.connect(all).connect(probe).connect(c.destination);
  dry = c.createGain();
  dry.connect(press);
  room = c.createGain();
  room.connect(press);
  room.connect(hall).connect(wet).connect(press);
  settle();
  void c.suspend();
};
/** El navegador solo deja sonar tras una pulsación. */
export const wake = (): void => {
  build();
  void ctx?.resume();
};
export const hush = (): void => {
  void ctx?.suspend();
};

/** Una grabación. Sin sitio es del propio jugador. `rate` cambia un poco el tono, para que no canse. */
const take = (name: Noise, at: Vec | null, gain: number, rate = 0.95 + Math.random() * 0.1): void => {
  if (!ctx || !kit) return;
  const far = at ? Math.hypot(at[0] - ear[0], at[1] - ear[1], at[2] - ear[2]) : 0;
  if (far > 60) return;
  if (live.size >= VOICES) {
    const old = live.values().next().value!;
    live.delete(old);
    old.stop();
  }
  const s = ctx.createBufferSource(),
    g = ctx.createGain();
  s.buffer = kit[name][pick(name, kit[name].length)]!;
  s.playbackRate.value = rate;
  g.gain.value = gain;
  s.connect(g);
  let end: AudioNode = g;
  if (at) {
    // El aire se come los agudos de lo que suena lejos.
    const air = ctx.createBiquadFilter(),
      p = new PannerNode(ctx, {
        panningModel: 'HRTF',
        distanceModel: 'inverse',
        refDistance: 4,
        maxDistance: 60,
        positionX: at[0],
        positionY: at[1],
        positionZ: at[2],
      });
    air.type = 'lowpass';
    air.frequency.value = 18000 / (1 + far / 12);
    end = g.connect(air).connect(p);
  }
  end.connect(room);
  live.add(s);
  s.onended = () => {
    live.delete(s);
    end.disconnect();
  };
  s.start();
};
const beep = (gain: number, secs: number, from: number, till: number, kind: OscillatorType = 'sine'): void => {
  if (!ctx) return;
  const t = ctx.currentTime,
    g = ctx.createGain(),
    o = ctx.createOscillator();
  g.gain.setValueAtTime(gain * 0.5, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + secs);
  o.type = kind;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(till, t + secs);
  o.connect(g).connect(dry);
  o.start(t);
  o.stop(t + secs);
};
const near = (at: Vec, most: number): boolean => Math.hypot(at[0] - ear[0], at[1] - ear[1], at[2] - ear[2]) < most;
const STEP = { concrete: 'step_concrete', metal: 'step_metal', wood: 'step_wood' } as const;

/** Donde se pide un sitio, `null` es el propio jugador. */
export const sound = {
  /** Dónde está quien oye y hacia dónde mira. */
  listen: (at: Vec, yaw: number): void => {
    ear = [...at];
    if (!ctx) return;
    const l = ctx.listener;
    l.positionX.value = at[0];
    l.positionY.value = at[1];
    l.positionZ.value = at[2];
    l.forwardX.value = -Math.sin(yaw);
    l.forwardY.value = 0;
    l.forwardZ.value = -Math.cos(yaw);
  },
  /** Cambia de sitio: el fondo y el eco. */
  move: (to: Spot): void => {
    spot = to;
    settle();
  },
  /** De 0 a 1. */
  volume: (v: number): void => {
    loud = v;
    if (ctx) all.gain.value = v ** 2;
  },
  /** Para las pruebas: lo más alto que suena ahora mismo y cuántas grabaciones hay en marcha. */
  meter: (): { peak: number; voices: number } => {
    if (!ctx) return { peak: 0, voices: 0 };
    const d = new Float32Array(probe.fftSize);
    probe.getFloatTimeDomainData(d);
    return { peak: d.reduce((m, v) => Math.max(m, Math.abs(v)), 0), voices: live.size };
  },
  shot: (at: Vec | null, weapon: Weapon): void => {
    const [name, mine, theirs] = LOOK[weapon].sound;
    take(name, at, at ? theirs : mine);
  },
  impact: (at: Vec, surface: Surface): void => take(surface, at, 0.7),
  step: (at: Vec | null, surface: Surface): void => {
    if (!at || near(at, STEPS)) take(STEP[surface], at, at ? 0.75 : 0.2);
  },
  land: (at: Vec | null, surface: Surface, k: number): void => {
    if (at && !near(at, STEPS)) return;
    take('land', at, (at ? 1 : 0.6) * k);
    take(STEP[surface], at, (at ? 0.9 : 0.45) * k);
  },
  jump: (at: Vec | null): void => {
    if (!at || near(at, STEPS)) take('step_concrete', at, at ? 0.5 : 0.2, 1.25);
  },
  casing: (at: Vec): void => {
    if (near(at, 12)) take('casing', at, 0.35);
  },
  hurt: (at: Vec | null): void => take('hurt', at, at ? 0.8 : 0.5, 0.86 + Math.random() * 0.08),
  die: (at: Vec | null): void => take('die', at, at ? 0.9 : 0.55, 0.86 + Math.random() * 0.08),
  hit: (head: boolean): void => beep(0.35, 0.07, head ? 1900 : 1250, head ? 1700 : 1100, 'square'),
  kill: (): void => {
    beep(0.4, 0.12, 700, 1050, 'triangle');
    setTimeout(() => beep(0.4, 0.2, 1050, 1400, 'triangle'), 90);
  },
  take: (armour: boolean): void => {
    beep(0.3, 0.12, armour ? 420 : 620, armour ? 620 : 930, 'triangle');
    setTimeout(() => beep(0.3, 0.16, armour ? 620 : 930, armour ? 840 : 1240, 'triangle'), 70);
  },
  count: (go: boolean): void => beep(0.35, go ? 0.4 : 0.14, go ? 880 : 440, go ? 880 : 440, 'triangle'),
  pad: (): void => beep(0.35, 0.4, 180, 720),
};
