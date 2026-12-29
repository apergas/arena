/** Compone la música del menú y la guarda: node scripts/music.ts. Después, su huella en assets/LICENCIAS.md. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { sum } from './ogg.ts';

/** Se ejecuta dentro del navegador, que es quien sabe hacer sonido: devuelve los paquetes de Opus en base64. */
const record = async (): Promise<{ head: string; packets: string[] }> => {
  /** Cuatro acordes de ocho segundos, en notas MIDI: el bajo, el colchón y las notas sueltas de encima. */
  const CHORDS = [
    { bass: 38, pad: [57, 62, 65, 69], top: [74, 77, 81, 76] },
    { bass: 34, pad: [58, 62, 65, 69], top: [74, 77, 82, 81] },
    { bass: 41, pad: [57, 60, 64, 69], top: [72, 77, 81, 79] },
    { bass: 36, pad: [55, 60, 62, 67], top: [74, 79, 76, 72] },
  ];
  const BAR = 8,
    /** Un segundo de más, para unir el final con el principio. */ MORE = 1,
    LONG = CHORDS.length * BAR,
    RATE = 48000;
  /** Cuándo cae cada nota suelta dentro de su acorde, en segundos. */
  const PICKS = [0.5, 2, 3.5, 5.5];
  const hertz = (note: number): number => 440 * 2 ** ((note - 69) / 12);

  /** El eco de un sitio grande: ruido que se apaga y se va quedando sin agudos. */
  const room = (c: BaseAudioContext, secs: number): AudioBuffer => {
    const n = Math.round(secs * c.sampleRate),
      b = c.createBuffer(2, n, c.sampleRate);
    for (let k = 0; k < 2; k++) {
      const d = b.getChannelData(k);
      let low = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        low += (Math.random() * 2 - 1 - low) * (0.5 - 0.42 * t);
        d[i] = low * Math.exp(-6 * t);
      }
    }
    return b;
  };

  /** La música, ya mezclada. Se toca dos veces seguidas, y un poco más, y se guarda la segunda, que lleva encima el eco de la primera: así, al repetirse, no se nota el corte. */
  const compose = async (): Promise<Float32Array[]> => {
    const c = new OfflineAudioContext(2, (LONG * 2 + MORE) * RATE, RATE),
      out = c.createGain(),
      echo = c.createConvolver(),
      wet = c.createGain(),
      delay = c.createDelay(1),
      again = c.createGain();
    out.connect(c.destination);
    echo.buffer = room(c, 3.2);
    wet.gain.value = 0.55;
    echo.connect(wet).connect(out);
    delay.delayTime.value = 0.75;
    again.gain.value = 0.42;
    delay.connect(again).connect(delay);
    delay.connect(out);
    delay.connect(echo);

    /** Una nota que entra y se va: `rise` y `fall`, en segundos. */
    const play = (
      kind: OscillatorType,
      note: number,
      at: number,
      {
        gain,
        rise,
        hold,
        fall,
        cents = 0,
        side = 0,
        dull,
      }: Record<'gain' | 'rise' | 'hold' | 'fall', number> & {
        cents?: number;
        side?: number;
        /** Por encima de aquí, en hercios, no pasa nada. */ dull: number;
      },
      ...to: AudioNode[]
    ): void => {
      const o = c.createOscillator(),
        f = c.createBiquadFilter(),
        g = c.createGain(),
        p = c.createStereoPanner(),
        end = at + rise + hold + fall;
      o.type = kind;
      o.frequency.value = hertz(note);
      o.detune.value = cents;
      f.type = 'lowpass';
      f.Q.value = 0.4;
      f.frequency.setValueAtTime(dull * 0.55, at);
      f.frequency.linearRampToValueAtTime(dull, at + rise + hold / 2);
      f.frequency.linearRampToValueAtTime(dull * 0.55, end);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(gain, at + rise);
      g.gain.setValueAtTime(gain, at + rise + hold);
      g.gain.linearRampToValueAtTime(0, end);
      p.pan.value = side;
      o.connect(f).connect(g).connect(p);
      for (const n of to) p.connect(n);
      o.start(at);
      o.stop(end);
    };
    for (let k = 0; k <= CHORDS.length * 2; k++) {
      const { bass, pad, top } = CHORDS[k % CHORDS.length]!,
        at = k * BAR;
      // El colchón: cada nota, con dos voces algo desafinadas, una a cada lado.
      pad.forEach((note, i) => {
        for (const s of [-1, 1])
          play(
            'sawtooth',
            note,
            at,
            {
              gain: 0.045,
              rise: 2.4,
              hold: BAR - 2.4,
              fall: 2.8,
              cents: s * 7,
              side: s * (0.25 + i * 0.15),
              dull: 1100,
            },
            out,
            echo,
          );
      });
      // El bajo, y un latido grave cada dos segundos.
      play('triangle', bass, at, { gain: 0.2, rise: 0.5, hold: BAR - 1.5, fall: 1.4, dull: 260 }, out);
      for (let b = 0; b < BAR; b += 2)
        play(
          'sine',
          bass + (bass < 36 ? 12 : 0),
          at + b,
          { gain: 0.16, rise: 0.012, hold: 0.05, fall: 0.5, dull: 400 },
          out,
        );
      PICKS.forEach((when, i) =>
        play(
          'triangle',
          top[i]!,
          at + when,
          { gain: 0.05, rise: 0.008, hold: 0.02, fall: 1.1, side: i % 2 ? 0.4 : -0.4, dull: 2600 },
          out,
          delay,
          echo,
        ),
      );
    }
    const whole = await c.startRendering(),
      size = LONG * RATE,
      sides = [0, 1].map(k => whole.getChannelData(k).slice(size, size * 2 + MORE * RATE));
    let peak = 0;
    for (const d of sides) for (const v of d) peak = Math.max(peak, Math.abs(v));
    return sides.map(d => d.map(v => (v / peak) * 0.6));
  };

  const sides = await compose(),
    text = (b: Uint8Array): string => btoa(Array.from(b, v => String.fromCharCode(v)).join('')),
    packets: string[] = [];
  let head = '',
    wrong: unknown = null;
  const coder = new AudioEncoder({
    output: (chunk, about) => {
      const d = about?.decoderConfig?.description;
      if (d) head ||= text(new Uint8Array(d instanceof ArrayBuffer ? d : (d as Uint8Array<ArrayBuffer>)));
      const b = new Uint8Array(chunk.byteLength);
      chunk.copyTo(b);
      packets.push(text(b));
    },
    error: e => (wrong = e),
  });
  coder.configure({ codec: 'opus', sampleRate: RATE, numberOfChannels: 2, bitrate: 112000 });
  const step = 960;
  for (let at = 0; at + step <= sides[0]!.length; at += step) {
    const data = new Float32Array(step * 2);
    sides.forEach((d, k) => data.set(d.subarray(at, at + step), k * step));
    const piece = new AudioData({
      format: 'f32-planar',
      sampleRate: RATE,
      numberOfFrames: step,
      numberOfChannels: 2,
      timestamp: (at / RATE) * 1e6,
      data,
    });
    coder.encode(piece);
    piece.close();
  }
  await coder.flush();
  if (wrong) throw wrong;
  return { head, packets };
};

/** Mete los paquetes en un fichero Ogg: uno por página, que es lo más sencillo. */
const wrap = (head: Buffer, packets: Buffer[]): Buffer => {
  let turn = 0;
  const page = (d: Buffer, kind: number, time: number): Buffer => {
    const cuts = Math.floor(d.length / 255),
      b = Buffer.alloc(27 + cuts + 1);
    b.write('OggS');
    b[5] = kind;
    b.writeBigInt64LE(BigInt(time), 6);
    b.writeUInt32LE(0xa7e4a, 14);
    b.writeUInt32LE(turn++, 18);
    b[26] = cuts + 1;
    b.fill(255, 27, 27 + cuts);
    b[27 + cuts] = d.length % 255;
    const all = Buffer.concat([b, d]);
    all.writeUInt32LE(sum(all), 22);
    return all;
  };
  const tags = Buffer.concat([
    Buffer.from('OpusTags'),
    Buffer.from([5, 0, 0, 0]),
    Buffer.from('arena'),
    Buffer.alloc(4),
  ]);
  return Buffer.concat([
    page(head, 2, 0),
    page(tags, 0, 0),
    ...packets.map((p, i) => page(p, i === packets.length - 1 ? 4 : 0, (i + 1) * 960)),
  ]);
};

const browser = await chromium.launch({ channel: 'chromium' });
try {
  // AudioEncoder solo existe en páginas seguras, y localhost lo es.
  const page = await browser.newPage();
  await page.route('http://localhost/', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto('http://localhost/');
  const { head, packets } = await page.evaluate(record),
    file = wrap(
      Buffer.from(head, 'base64'),
      packets.map(p => Buffer.from(p, 'base64')),
    );
  writeFileSync(join(import.meta.dirname, '../assets/sound/menu.ogg'), file);
  console.log(`menu.ogg: ${packets.length * 0.02} s, ${(file.length / 1e3).toFixed(0)} kB`);
} finally {
  await browser.close();
}
