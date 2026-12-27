/** Lo que se ve de la pelea: los rivales, la pistola en la mano, trazas, chispas y agujeros. */
import * as T from 'three';
import type { Fighter, Happening } from '../sim/game.ts';
import type { Vec } from '../sim/map.ts';
import type { Kit } from './assets.ts';
import { makeSoldier } from './soldier.ts';
import type { Soldier } from './soldier.ts';

const box = (w: number, h: number, d: number, skin: T.Material, x = 0, y = 0, z = 0): T.Mesh => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), skin); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m; };
const makeGun = (): T.Group => { const g = new T.Group(), dark = new T.MeshLambertMaterial({ color: 0x566170 }), grip = new T.MeshLambertMaterial({ color: 0x7a5f48 }); g.add(box(.045, .055, .24, dark, 0, .03, -.06), box(.038, .03, .2, new T.MeshLambertMaterial({ color: 0x7d8998 }), 0, -.01, -.05), box(.036, .12, .055, grip, 0, -.07, .035), box(.008, .014, .01, new T.MeshBasicMaterial({ color: 0xffc53d }), 0, .064, -.17)); return g; };

export const makeFight = (scene: T.Scene, camera: T.Camera, kit: Kit) => {
  scene.add(camera);
  const hand = new T.Group(), gun = makeGun(), glove = box(.07, .08, .1, new T.MeshLambertMaterial({ color: 0x3d6a8a }), 0, -.075, .045), sleeve = box(.09, .09, .3, new T.MeshLambertMaterial({ color: 0x3d6a8a }), .02, -.12, .22);
  sleeve.rotation.x = -.25; for (const m of [glove, sleeve, ...gun.children]) m.castShadow = false; hand.add(gun, glove, sleeve); camera.add(hand);
  const star = (): T.Mesh => { const g = new T.BufferGeometry(), p: number[] = []; for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2, r = k % 2 ? .6 : 1; p.push(0, 0, 0, Math.cos(a - .2) * .25, Math.sin(a - .2) * .25, 0, Math.cos(a) * r, Math.sin(a) * r, 0); } g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); return new T.Mesh(g, new T.MeshBasicMaterial({ color: 0xffe08a, transparent: true, side: T.DoubleSide, depthWrite: false, blending: T.AdditiveBlending })); };
  const flash = star(); flash.position.set(0, .03, -.22); flash.scale.setScalar(.13); flash.visible = false; hand.add(flash);
  const light = new T.PointLight(0xffc56b, 0, 9); scene.add(light);
  const COLORS = [0x3d8ad9, 0xe0561f, 0x7d4bd0, 0x2c9a5c], CORPSE = 5;
  /** Dos cuerpos por rival: mientras uno sigue en el suelo, el otro ya ha vuelto. */
  const squad = new Map<number, { pair: [Soldier, Soldier]; on: 0 | 1; gone: [number, number] }>();
  const crew = (id: number) => { let c = squad.get(id); if (!c) { const pair: [Soldier, Soldier] = [makeSoldier(kit, COLORS[id % COLORS.length]!), makeSoldier(kit, COLORS[id % COLORS.length]!)]; for (const s of pair) { s.root.visible = false; scene.add(s.root); } squad.set(id, c = { pair, on: 0, gone: [0, 0] }); } return c; };
  /** Se reutilizan siempre los mismos: disparar no crea nada. */
  const pool = <M extends T.Object3D>(n: number, make: () => M): { items: { it: M; life: number; vel: T.Vector3 }[]; next: () => { it: M; life: number; vel: T.Vector3 } } => { const items = Array.from({ length: n }, () => { const it = make(); it.visible = false; scene.add(it); return { it, life: 0, vel: new T.Vector3() }; }); let k = 0; return { items, next: () => items[k++ % n]! }; };
  const line = new T.BoxGeometry(.018, .018, 1), chip = new T.BoxGeometry(.04, .04, .04), dot = new T.CircleGeometry(.045, 12);
  const traces = pool(24, () => new T.Mesh(line, new T.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, depthWrite: false }))), chips = pool(120, () => new T.Mesh(chip, new T.MeshBasicMaterial({ color: 0xffd27a }))), holes = pool(60, () => new T.Mesh(dot, new T.MeshBasicMaterial({ color: 0x1c1f24, polygonOffset: true, polygonOffsetFactor: -2 })));
  let kick = 0, bright = 0; const a = new T.Vector3(), b = new T.Vector3(), sway = new T.Vector2(); let lastYaw = 0, lastPitch = 0, bob = 0;

  return {
    /** Partida nueva: fuera los cuerpos de la anterior. */
    reset(): void { for (const c of squad.values()) { c.gone = [0, 0]; for (const s of c.pair) s.root.visible = false; } },
    /** Para las pruebas en el navegador. */
    soldier(id: number): Soldier { const c = crew(id); return c.pair[c.on]; },
    shot({ from, to, normal, hit, head, who }: Extract<Happening, { type: 'shot' }>, me: number): void {
      const mine = who === me;
      if (mine) { kick = 1; bright = 1; flash.rotation.z = Math.random() * 6; hand.updateWorldMatrix(true, false); a.set(0, .03, -.25).applyMatrix4(hand.matrixWorld); }
      else { const c = crew(who), s = c.pair[c.on]; s.shoot(); s.muzzle(a); }
      if (hit !== null && hit !== me) { const c = crew(hit); c.pair[c.on].flinch(head); }
      light.position.copy(a); light.intensity = 14; b.set(...to); const n = a.distanceTo(b);
      if (n > 1.5) { const t = traces.next(); t.it.visible = true; t.it.position.copy(a).lerp(b, .5); t.it.lookAt(b); t.it.scale.set(1, 1, n); t.life = .07; }
      if (normal) { const h = holes.next(); h.it.visible = true; h.it.position.set(...to); b.set(to[0] + normal[0], to[1] + normal[1], to[2] + normal[2]); h.it.lookAt(b); h.life = 25; }
      // Encima de la cámara taparían la vista.
      if (hit === me) return;
      const flesh = hit !== null, tint = flesh ? 0x6e0f0b : 0xffd27a; for (let k = 0; k < (flesh ? 10 : 7); k++) { const c = chips.next(); c.it.visible = true; c.it.position.set(...to); c.it.material.color.setHex(tint); c.vel.set((normal?.[0] ?? 0) * 3 + (Math.random() - .5) * 5, (normal?.[1] ?? 0) * 3 + Math.random() * 4, (normal?.[2] ?? 0) * 3 + (Math.random() - .5) * 5); c.life = .25 + Math.random() * .25; }
    },
    /** `at` da dónde está cada uno en este instante, entre dos pasos. */
    frame(fighters: Fighter[], me: number, at: (f: Fighter) => Vec, dt: number, yaw: number, pitch: number, speed: number, ground: boolean): void {
      for (const f of fighters) if (f.id !== me) {
        const c = crew(f.id);
        if (f.dead) { if (!c.gone[c.on] && c.pair[c.on].root.visible) { c.pair[c.on].die(); c.gone[c.on] = CORPSE; } }
        else { if (c.gone[c.on]) { c.on = c.on ? 0 : 1; c.gone[c.on] = 0; } const s = c.pair[c.on]; if (!s.root.visible || s.fallen) { s.rise(); s.root.visible = true; } }
        c.pair.forEach((s, k) => { const mine = k === c.on; if (c.gone[k]) { c.gone[k] = Math.max(0, c.gone[k]! - dt); if (!c.gone[k] && !(mine && f.dead)) s.root.visible = false; } if (s.root.visible) s.frame(f, mine && !f.dead ? at(f) : null, dt); });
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
