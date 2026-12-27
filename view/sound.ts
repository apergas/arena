/** Sonidos hechos con código, sin ficheros. Son provisionales: los buenos llegan en el paso 4. */
let ctx: AudioContext | null = null, out: GainNode | null = null, noise: AudioBuffer | null = null;
/** El navegador solo deja sonar tras una pulsación. */
export const wake = (): void => {
  if (ctx) { void ctx.resume(); return; }
  ctx = new AudioContext(); const press = ctx.createDynamicsCompressor(); out = ctx.createGain(); out.gain.value = .5; out.connect(press).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
};
export const hush = (): void => { void ctx?.suspend(); };
const chain = (loud: number, secs: number, pan: number): { to: AudioNode; t: number } => { const t = ctx!.currentTime, g = ctx!.createGain(), p = ctx!.createStereoPanner(); g.gain.setValueAtTime(loud, t); g.gain.exponentialRampToValueAtTime(.0001, t + secs); p.pan.value = pan; g.connect(p).connect(out!); return { to: g, t }; };
const hiss = (loud: number, secs: number, tone: number, pan = 0): void => { if (!ctx) return; const { to, t } = chain(loud, secs, pan), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(); s.buffer = noise; f.type = 'lowpass'; f.frequency.setValueAtTime(tone, t); f.frequency.exponentialRampToValueAtTime(tone / 6, t + secs); s.connect(f).connect(to); s.start(t, Math.random() * .2); s.stop(t + secs); };
const beep = (loud: number, secs: number, from: number, till: number, kind: OscillatorType = 'sine', pan = 0): void => { if (!ctx) return; const { to, t } = chain(loud, secs, pan), o = ctx.createOscillator(); o.type = kind; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(till, t + secs); o.connect(to); o.start(t); o.stop(t + secs); };

export const sound = {
  /** `far`: metros. `pan`: de -1, izquierda, a 1, derecha. */
  shot: (far = 0, pan = 0): void => { const k = 1 / (1 + far / 9); hiss(.9 * k, .16, 6500 / (1 + far / 20), pan); beep(.8 * k, .11, 190, 48, 'triangle', pan); },
  hit: (head: boolean): void => beep(.35, .07, head ? 1900 : 1250, head ? 1700 : 1100, 'square'),
  kill: (): void => { beep(.4, .12, 700, 1050, 'triangle'); setTimeout(() => beep(.4, .2, 1050, 1400, 'triangle'), 90); },
  hurt: (): void => { beep(.6, .16, 150, 60, 'sawtooth'); hiss(.3, .1, 900); },
  die: (): void => beep(.6, .6, 260, 45, 'sawtooth'),
  take: (armour: boolean): void => { beep(.3, .12, armour ? 420 : 620, armour ? 620 : 930, 'triangle'); setTimeout(() => beep(.3, .16, armour ? 620 : 930, armour ? 840 : 1240, 'triangle'), 70); },
  count: (go: boolean): void => beep(.35, go ? .4 : .14, go ? 880 : 440, go ? 880 : 440, 'triangle'),
  jump: (): void => hiss(.12, .08, 700), land: (k: number): void => hiss(.35 * k, .12, 420), pad: (): void => beep(.35, .4, 180, 720, 'sine'), step: (): void => hiss(.1, .05, 520),
};
