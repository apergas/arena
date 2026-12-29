/** Contornos sobre una rejilla: se pintan líneas y formas, se engordan o adelgazan y se sigue su borde. Lo usan `shells.ts` y `place.ts`. */
export type Point = [number, number];
export type Ring = Point[];
/** Casillas de `g` metros desde la esquina `x0`, `z0`. Un 1 es macizo. */
export interface Grid {
  x0: number;
  z0: number;
  w: number;
  h: number;
  g: number;
  on: Uint8Array;
}

export const makeGrid = (x0: number, z0: number, x1: number, z1: number, g: number): Grid => {
  const i = Math.floor(x0 / g) - 2,
    j = Math.floor(z0 / g) - 2,
    w = Math.ceil(x1 / g) + 2 - i,
    h = Math.ceil(z1 / g) + 2 - j;
  return { x0: i * g, z0: j * g, w, h, g, on: new Uint8Array(w * h) };
};
export const like = (a: Grid): Grid => ({ ...a, on: new Uint8Array(a.on.length) });
export const mix = (a: Grid, b: Grid, f: (p: number, q: number) => number | boolean): Grid => {
  const out = like(a);
  for (let k = 0; k < out.on.length; k++) out.on[k] = Number(f(a.on[k]!, b.on[k]!));
  return out;
};
export const count = (a: Grid): number => a.on.reduce((n, v) => n + v, 0) * a.g * a.g;

/** Marca las casillas que pisa un segmento. */
export const stroke = (a: Grid, p: Point, q: Point): void => {
  const n = Math.max(1, Math.ceil((Math.max(Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])) / a.g) * 2));
  let was = -1;
  for (let k = 0; k <= n; k++) {
    const i = Math.floor((p[0] + ((q[0] - p[0]) * k) / n - a.x0) / a.g),
      j = Math.floor((p[1] + ((q[1] - p[1]) * k) / n - a.z0) / a.g);
    if (i < 0 || j < 0 || i >= a.w || j >= a.h) {
      was = -1;
      continue;
    }
    const at = j * a.w + i;
    a.on[at] = 1;
    if (was >= 0 && at !== was && Math.abs(at - was) !== 1 && Math.abs(at - was) !== a.w)
      a.on[Math.floor(was / a.w) * a.w + i] = 1;
    was = at;
  }
};
/** Lo que encierran las líneas: todo menos lo que se alcanza desde fuera. */
export const fill = (a: Grid): Grid => {
  const out = like(a),
    { w, h } = a,
    stack: number[] = [];
  out.on.fill(1);
  const visit = (k: number): void => {
    if (out.on[k] && !a.on[k]) {
      out.on[k] = 0;
      stack.push(k);
    }
  };
  for (let i = 0; i < w; i++) {
    visit(i);
    visit((h - 1) * w + i);
  }
  for (let j = 0; j < h; j++) {
    visit(j * w);
    visit(j * w + w - 1);
  }
  while (stack.length) {
    const k = stack.pop()!,
      i = k % w;
    if (i > 0) visit(k - 1);
    if (i < w - 1) visit(k + 1);
    if (k >= w) visit(k - w);
    if (k < w * (h - 1)) visit(k + w);
  }
  return out;
};
/** Una forma con sus patios, por el centro de cada casilla. */
export const paint = (a: Grid, rings: Ring[], v = 1): void => {
  for (let j = 0; j < a.h; j++) {
    const z = a.z0 + (j + 0.5) * a.g,
      cuts: number[] = [];
    for (const r of rings)
      r.forEach(([x, y], i) => {
        const [p, q] = r[(i + 1) % r.length]!;
        if (y > z !== q > z) cuts.push(((p - x) * (z - y)) / (q - y) + x);
      });
    cuts.sort((p, q) => p - q);
    for (let c = 0; c + 1 < cuts.length; c += 2)
      for (
        let i = Math.max(0, Math.ceil((cuts[c]! - a.x0) / a.g - 0.5));
        i < a.w && a.x0 + (i + 0.5) * a.g < cuts[c + 1]!;
        i++
      )
        a.on[j * a.w + i] = v;
  }
};

/** Distancia, en casillas y al cuadrado, de cada una a la más cercana que valga `v`. */
const far = (a: Grid, v: number): Float64Array => {
  const { w, h } = a,
    out = new Float64Array(w * h),
    BIG = 1e12,
    pass = (
      n: number,
      get: (i: number) => number,
      set: (i: number, d: number) => void,
      f: Float64Array,
      at: Int32Array,
      z: Float64Array,
    ): void => {
      for (let i = 0; i < n; i++) f[i] = get(i);
      let k = 0;
      at[0] = 0;
      z[0] = -BIG;
      z[1] = BIG;
      for (let q = 1; q < n; q++) {
        let s = 0;
        for (;;) {
          const p = at[k]!;
          s = (f[q]! + q * q - f[p]! - p * p) / (2 * q - 2 * p);
          if (s > z[k]! || k === 0) break;
          k--;
        }
        if (s <= z[k]!) {
          at[k] = q;
          z[k + 1] = BIG;
        } else {
          k++;
          at[k] = q;
          z[k] = s;
          z[k + 1] = BIG;
        }
      }
      k = 0;
      for (let q = 0; q < n; q++) {
        while (z[k + 1]! < q) k++;
        const p = at[k]!;
        set(q, (q - p) ** 2 + f[p]!);
      }
    },
    m = Math.max(w, h),
    f = new Float64Array(m),
    at = new Int32Array(m),
    z = new Float64Array(m + 1);
  for (let i = 0; i < w; i++)
    pass(
      h,
      j => (a.on[j * w + i] === v ? 0 : 1e9),
      (j, d) => {
        out[j * w + i] = d;
      },
      f,
      at,
      z,
    );
  for (let j = 0; j < h; j++)
    pass(
      w,
      i => out[j * w + i]!,
      (i, d) => {
        out[j * w + i] = d;
      },
      f,
      at,
      z,
    );
  return out;
};
export const grow = (a: Grid, metres: number): Grid => {
  const d = far(a, 1),
    r = (metres / a.g) ** 2,
    out = like(a);
  for (let k = 0; k < d.length; k++) out.on[k] = Number(d[k]! <= r);
  return out;
};
export const shrink = (a: Grid, metres: number): Grid => {
  const d = far(a, 0),
    r = (metres / a.g) ** 2,
    out = like(a);
  for (let k = 0; k < d.length; k++) out.on[k] = Number(d[k]! > r);
  return out;
};

/** Los trozos sueltos de más de `least` metros cuadrados, cada uno en su rejilla. */
export const split = (a: Grid, least = 0): Grid[] => {
  const seen = new Uint8Array(a.on.length),
    out: Grid[] = [];
  for (let s = 0; s < seen.length; s++)
    if (a.on[s] && !seen[s]) {
      const all: number[] = [],
        stack = [s];
      seen[s] = 1;
      while (stack.length) {
        const k = stack.pop()!,
          i = k % a.w;
        all.push(k);
        for (const [ok, n] of [
          [i > 0, k - 1],
          [i < a.w - 1, k + 1],
          [k >= a.w, k - a.w],
          [k < a.w * (a.h - 1), k + a.w],
        ] as const)
          if (ok && a.on[n] && !seen[n]) {
            seen[n] = 1;
            stack.push(n);
          }
      }
      if (all.length * a.g * a.g < least) continue;
      const one = like(a);
      for (const k of all) one.on[k] = 1;
      out.push(one);
    }
  return out;
};

const cross = (o: Point, a: Point, b: Point): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
export const areaOf = (r: Ring): number =>
  r.reduce((s, [x, z], i) => {
    const [p, q] = r[(i + 1) % r.length]!;
    return s + x * q - p * z;
  }, 0) / 2;
export const inside = (r: Ring, x: number, z: number): boolean => {
  let on = false;
  r.forEach(([a, b], i) => {
    const [c, d] = r[(i + 1) % r.length]!;
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) on = !on;
  });
  return on;
};
/** Si algún lado corta o toca a otro que no sea su vecino. */
export const knotted = (rings: Ring[]): boolean => {
  const all = rings.flatMap((r, k) => r.map((p, i) => ({ k, i, n: r.length, a: p, b: r[(i + 1) % r.length]! })));
  return all.some((e, x) =>
    all.slice(x + 1).some(f => {
      if (
        Math.max(e.a[0], e.b[0]) < Math.min(f.a[0], f.b[0]) ||
        Math.max(f.a[0], f.b[0]) < Math.min(e.a[0], e.b[0]) ||
        Math.max(e.a[1], e.b[1]) < Math.min(f.a[1], f.b[1]) ||
        Math.max(f.a[1], f.b[1]) < Math.min(e.a[1], e.b[1])
      )
        return false;
      if (e.k === f.k && ((e.i + 1) % e.n === f.i || (f.i + 1) % f.n === e.i))
        return (
          e.n < 3 ||
          (Math.abs(cross(e.a, e.b, f.a)) < 1e-12 &&
            Math.abs(cross(e.a, e.b, f.b)) < 1e-12 &&
            (e.b[0] - e.a[0]) * (f.b[0] - f.a[0]) + (e.b[1] - e.a[1]) * (f.b[1] - f.a[1]) < 0)
        );
      return cross(e.a, e.b, f.a) * cross(e.a, e.b, f.b) <= 0 && cross(f.a, f.b, e.a) * cross(f.a, f.b, e.b) <= 0;
    }),
  );
};
/** Quita puntos mientras ninguno quede a más de `less` metros de la línea nueva. */
const ease = (r: Ring, less: number): Ring => {
  let a = 0,
    far = -1;
  r.forEach((p, i) => {
    const d = Math.hypot(p[0] - r[0]![0], p[1] - r[0]![1]);
    if (d > far) {
      far = d;
      a = i;
    }
  });
  const walk = (line: Ring): Ring => {
    const p = line[0]!,
      q = line.at(-1)!,
      n = Math.hypot(q[0] - p[0], q[1] - p[1]);
    let worst = 0,
      at = 0;
    for (let i = 1; i < line.length - 1; i++) {
      const d = n < 1e-9 ? Math.hypot(line[i]![0] - p[0], line[i]![1] - p[1]) : Math.abs(cross(p, q, line[i]!)) / n;
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    return worst <= less ? [p, q] : [...walk(line.slice(0, at + 1)).slice(0, -1), ...walk(line.slice(at))];
  };
  // Dos vueltas: la segunda empieza en una esquina de verdad.
  const once = [...walk(r.slice(0, a + 1)).slice(0, -1), ...walk([...r.slice(a), r[0]!]).slice(0, -1)];
  if (once.length < 4) return once;
  return once.filter((p, i) => {
    const u = once[(i + once.length - 1) % once.length]!,
      v = once[(i + 1) % once.length]!;
    return Math.abs(cross(u, v, p)) / Math.hypot(v[0] - u[0], v[1] - u[1]) > less * 0.35;
  });
};
/** Sigue el borde de lo macizo: cada trozo, su contorno y sus patios. `pins`: esquinas exactas a las que arrimar los puntos. */
export const trace = (
  a: Grid,
  less: number,
  pins: (p: Point) => Point | undefined = () => undefined,
  least = 0.02,
): Ring[][] => {
  const { w, h, g } = a,
    at = (i: number, j: number): number => (i < 0 || j < 0 || i >= w || j >= h ? 0 : a.on[j * w + i]!),
    next = new Map<number, number[]>(),
    key = (i: number, j: number): number => j * (w + 1) + i,
    edge = (i: number, j: number, p: number, q: number): void => {
      const k = key(i, j),
        had = next.get(k);
      if (had) had.push(key(p, q));
      else next.set(k, [key(p, q)]);
    };
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++)
      if (at(i, j)) {
        if (!at(i, j - 1)) edge(i, j, i + 1, j);
        if (!at(i + 1, j)) edge(i + 1, j, i + 1, j + 1);
        if (!at(i, j + 1)) edge(i + 1, j + 1, i, j + 1);
        if (!at(i - 1, j)) edge(i, j + 1, i, j);
      }
  const rings: Ring[] = [],
    spot = (k: number): Point => [a.x0 + (k % (w + 1)) * g, a.z0 + Math.floor(k / (w + 1)) * g];
  for (const [start, list] of next)
    while (list.length) {
      const loop = [start];
      let k = list.pop()!,
        from = start;
      while (k !== start) {
        loop.push(k);
        const go = next.get(k)!;
        let pick = 0;
        if (go.length > 1) {
          const d = k - from,
            right = d === 1 ? w + 1 : d === w + 1 ? -1 : d === -1 ? -w - 1 : 1;
          pick = Math.max(0, go.indexOf(k + right));
        }
        from = k;
        k = go.splice(pick, 1)[0]!;
      }
      rings.push(loop.map(spot));
    }
  const done = rings
    .filter(r => Math.abs(areaOf(r)) > least)
    .map(r => {
      const s = ease(r, less),
        t = s
          .map(p => pins(p) ?? p)
          .filter((p, i, l) => {
            const q = l[(i + 1) % l.length]!;
            return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.004;
          });
      return t.length > 2 && !knotted([t]) ? t : s;
    })
    .filter(r => r.length > 2 && Math.abs(areaOf(r)) > least);
  const outer = done.filter(r => areaOf(r) > 0),
    holes = done.filter(r => areaOf(r) < 0);
  return outer.map(o => [
    o,
    ...holes.filter(q => {
      const mid = q[0]!;
      return (
        inside(o, mid[0], mid[1]) &&
        !outer.some(p => p !== o && Math.abs(areaOf(p)) < Math.abs(areaOf(o)) && inside(p, mid[0], mid[1]))
      );
    }),
  ]);
};
