/** Lo que se ve de la pelea: el rival, la pistola en la mano, trazas, chispas y agujeros. Formas provisionales hasta el paso 4. */
import * as T from 'three';
import type { Fighter } from '../sim/game.ts';
import type { Vec } from '../sim/map.ts';

const box = (w: number, h: number, d: number, skin: T.Material, x = 0, y = 0, z = 0): T.Mesh => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), skin); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m; };
const makeGun = (): T.Group => { const g = new T.Group(), dark = new T.MeshLambertMaterial({ color: 0x566170 }), grip = new T.MeshLambertMaterial({ color: 0x7a5f48 }); g.add(box(.045, .055, .24, dark, 0, .03, -.06), box(.038, .03, .2, new T.MeshLambertMaterial({ color: 0x7d8998 }), 0, -.01, -.05), box(.036, .12, .055, grip, 0, -.07, .035), box(.008, .014, .01, new T.MeshBasicMaterial({ color: 0xffc53d }), 0, .064, -.17)); return g; };

interface Doll { root: T.Group; head: T.Group; arms: T.Group; legs: T.Group[]; skins: T.MeshLambertMaterial[]; walk: number; glow: number; fall: number }
const makeDoll = (color: number): Doll => {
  const root = new T.Group(), head = new T.Group(), arms = new T.Group(), coat = new T.MeshLambertMaterial({ color }), dark = new T.MeshLambertMaterial({ color: 0x343b46 }), face = new T.MeshLambertMaterial({ color: 0xe9c39d }), glass = new T.MeshLambertMaterial({ color: 0x15202c });
  root.add(box(.56, .62, .32, coat, 0, 1.08, 0)); head.position.y = 1.42; head.add(box(.36, .36, .36, face, 0, .2, 0), box(.38, .1, .06, glass, 0, .23, -.17), box(.4, .1, .4, coat, 0, .38, 0)); root.add(head);
  arms.position.y = 1.27; const gun = makeGun(); gun.scale.setScalar(1.5); gun.position.set(.12, .02, -.62); const l = box(.13, .13, .56, coat, -.14, 0, -.3), r = box(.13, .13, .56, coat, .2, 0, -.28); l.rotation.y = -.45; arms.add(l, r, gun); root.add(arms);
  const legs = [-.14, .14].map(x => { const g = new T.Group(); g.position.set(x, .78, 0); g.add(box(.2, .78, .24, dark, 0, -.39, 0)); root.add(g); return g; });
  return { root, head, arms, legs, skins: [coat, dark, face], walk: 0, glow: 0, fall: 0 };
};

export const makeFight = (scene: T.Scene, camera: T.Camera) => {
  scene.add(camera);
  const hand = new T.Group(), gun = makeGun(), glove = box(.07, .08, .1, new T.MeshLambertMaterial({ color: 0x3d6a8a }), 0, -.075, .045), sleeve = box(.09, .09, .3, new T.MeshLambertMaterial({ color: 0x3d6a8a }), .02, -.12, .22);
  sleeve.rotation.x = -.25; for (const m of [glove, sleeve, ...gun.children]) m.castShadow = false; hand.add(gun, glove, sleeve); camera.add(hand);
  const star = (): T.Mesh => { const g = new T.BufferGeometry(), p: number[] = []; for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, r = k % 2 ? .6 : 1; p.push(0, 0, 0, Math.cos(a - .2) * .25, Math.sin(a - .2) * .25, 0, Math.cos(a) * r, Math.sin(a) * r, 0); } g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); return new T.Mesh(g, new T.MeshBasicMaterial({ color: 0xffe08a, transparent: true, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending })); };
  const flash = star(); flash.position.set(0, .03, -.22); flash.scale.setScalar(.13); flash.visible = false; hand.add(flash);
  const light = new T.PointLight(0xffc56b, 0, 9); scene.add(light);
  const dolls = new Map<number, Doll>(), COLORS = [0x3d8ad9, 0xe8632c, 0x9b5de5, 0x2fa86a];
  /** Se reutilizan siempre los mismos: disparar no crea nada. */
  const pool = <M extends T.Object3D>(n: number, make: () => M): { items: { it: M; life: number; vel: T.Vector3 }[]; next: () => { it: M; life: number; vel: T.Vector3 } } => { const items = Array.from({ length: n }, () => { const it = make(); it.visible = false; scene.add(it); return { it, life: 0, vel: new T.Vector3() }; }); let k = 0; return { items, next: () => items[k++ % n]! }; };
  const line = new T.BoxGeometry(.018, .018, 1), chip = new T.BoxGeometry(.04, .04, .04), dot = new T.CircleGeometry(.045, 12);
  const traces = pool(24, () => new T.Mesh(line, new T.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, depthWrite: false }))), chips = pool(120, () => new T.Mesh(chip, new T.MeshBasicMaterial({ color: 0xffd27a }))), holes = pool(60, () => new T.Mesh(dot, new T.MeshBasicMaterial({ color: 0x1c1f24, polygonOffset: true, polygonOffsetFactor: -2 })));
  let kick = 0, bright = 0; const a = new T.Vector3(), b = new T.Vector3(), sway = new T.Vector2(); let lastYaw = 0, lastPitch = 0, bob = 0;

  return {
    shot(from: Vec, to: Vec, normal: Vec | null, hit: boolean, mine: boolean, who: number, close: boolean): void {
      if (mine) { kick = 1; bright = 1; flash.rotation.z = Math.random() * 6; hand.updateWorldMatrix(true, false); a.set(0, .03, -.25).applyMatrix4(hand.matrixWorld); }
      else { const d = dolls.get(who); a.set(...from); if (d) { d.arms.updateWorldMatrix(true, false); a.set(.12, .06, -.95).applyMatrix4(d.arms.matrixWorld); } }
      light.position.copy(a); light.intensity = 14; b.set(...to); const n = a.distanceTo(b);
      if (n > 1.5) { const t = traces.next(); t.it.visible = true; t.it.position.copy(a).lerp(b, .5); t.it.lookAt(b); t.it.scale.set(1, 1, n); t.life = .07; }
      if (normal) { const h = holes.next(); h.it.visible = true; h.it.position.set(...to); b.set(to[0] + normal[0], to[1] + normal[1], to[2] + normal[2]); h.it.lookAt(b); h.life = 25; }
      // Encima de la cámara taparían la vista.
      if (close) return;
      const tint = hit ? 0xff4b3a : 0xffd27a; for (let k = 0; k < (hit ? 10 : 7); k++) { const c = chips.next(); c.it.visible = true; c.it.position.set(...to); c.it.material.color.setHex(tint); c.vel.set((normal?.[0] ?? 0) * 3 + (Math.random() - .5) * 5, (normal?.[1] ?? 0) * 3 + Math.random() * 4, (normal?.[2] ?? 0) * 3 + (Math.random() - .5) * 5); c.life = .25 + Math.random() * .25; }
      if (hit) for (const [id, d] of dolls) if (id !== who && d.root.position.distanceTo(b.set(...to)) < 2.2) d.glow = 1;
    },
    /** `at` da dónde está cada uno en este instante, entre dos pasos. */
    frame(fighters: Fighter[], me: number, at: (f: Fighter) => Vec, dt: number, yaw: number, pitch: number, speed: number, ground: boolean): void {
      for (const f of fighters) if (f.id !== me) {
        let d = dolls.get(f.id); if (!d) { d = makeDoll(COLORS[f.id % COLORS.length]!); dolls.set(f.id, d); scene.add(d.root); }
        const p = at(f), v = f.body.vel, go = Math.hypot(v[0], v[2]); d.fall = f.dead ? Math.min(1, d.fall + dt * 3.5) : 0; d.root.position.set(p[0], p[1], p[2]); d.root.rotation.set(d.fall * d.fall * 1.5, f.look, 0, 'YXZ'); d.root.visible = !f.dead || f.dead > .25;
        d.head.rotation.x = f.pitch * .7; d.arms.rotation.x = f.pitch; d.walk += go * dt * 1.7;
        // Las piernas siguen hacia donde anda, no hacia donde mira.
        const swing = f.body.ground ? Math.sin(d.walk) * Math.min(.85, go * .1) : .5, ahead = go > .5 ? -(v[0] * -Math.sin(f.look) + v[2] * -Math.cos(f.look)) / go : 1, aside = go > .5 ? (v[0] * Math.cos(f.look) - v[2] * Math.sin(f.look)) / go : 0;
        d.legs.forEach((l, i) => { const s = (i ? 1 : -1) * swing; l.rotation.x = s * ahead; l.rotation.z = s * aside; });
        d.glow = Math.max(0, d.glow - dt * 6); for (const s of d.skins) s.emissive.setRGB(d.glow * .9, d.glow * .25, d.glow * .2);
      }
      kick *= Math.exp(-dt * 13); bright = Math.max(0, bright - dt * 13); flash.visible = bright > 0; light.intensity *= Math.exp(-dt * 30);
      // La pistola va un poco por detrás del giro y se balancea al correr.
      sway.x += (Math.max(-.05, Math.min(.05, (yaw - lastYaw) * .6)) - sway.x) * Math.min(1, dt * 12); sway.y += (Math.max(-.05, Math.min(.05, (pitch - lastPitch) * .6)) - sway.y) * Math.min(1, dt * 12); lastYaw = yaw; lastPitch = pitch;
      if (ground) bob += speed * dt * 1.1; const w = ground ? Math.min(1, speed / 10) : .2;
      hand.position.set(.2 + sway.x + Math.cos(bob) * .007 * w, -.19 - sway.y + Math.abs(Math.sin(bob)) * .009 * w + kick * .012, -.52 + kick * .07); hand.rotation.set(kick * .32, sway.x * 1.5 + .03, 0);
      hand.visible = !fighters[me]!.dead;
      for (const t of traces.items) if (t.life > 0) { t.life -= dt; t.it.material.opacity = Math.max(0, t.life / .07) * .8; t.it.visible = t.life > 0; }
      for (const c of chips.items) if (c.life > 0) { c.life -= dt; c.vel.y -= 18 * dt; c.it.position.addScaledVector(c.vel, dt); c.it.visible = c.life > 0; }
      for (const h of holes.items) if (h.life > 0) { h.life -= dt; h.it.visible = h.life > 0; }
    },
  };
};
