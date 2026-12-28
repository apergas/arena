/** Lo que se ve de uno mismo: los brazos y el arma. Se dibujan encima de lo demás, para no atravesar paredes. */
import * as T from 'three';
import { SWAP } from '../sim/weapons.ts';
import type { Arms, Weapon } from '../sim/weapons.ts';
import type { Kit } from './assets.ts';

export interface Hands {
  frame(dt: number, yaw: number, pitch: number, speed: number, ground: boolean, dip: number, lit: number): void;
  /** El arma que empuña: al cambiar, baja una y sube la otra. */
  wield(arms: Arms): void;
  shoot(): void; show(on: boolean): void; render(renderer: T.WebGLRenderer): void;
  /** Dan el punto del mundo que se ve donde la boca del cañón o la ventana. */
  muzzle(out: T.Vector3): T.Vector3; eject(out: T.Vector3): T.Vector3;
  /** Para las pruebas: lo más cerca que pasa el arma del centro de la pantalla, en píxeles. */
  clearance(height: number): number;
}
/** Campo de visión vertical de los brazos, en grados: no cambia con el del juego. */
const FOV = 55;
const { min, max, sin, cos, abs, exp, PI } = Math, limit = (x: number, k: number): number => max(-k, min(k, x));

/** Cómo se mueve cada una: reposo, cuánto retrocede y gira al disparar, a qué ritmo vuelve y tamaño del fogonazo. */
const FEEL: Record<Weapon, { rest: T.Vector3; back: number; turn: number; calm: number; flash: number }> = {
  pistol: { rest: new T.Vector3(.125, -.125, -.35), back: .07, turn: .314, calm: 19, flash: 1 },
  smg: { rest: new T.Vector3(.13, -.15, -.30), back: .018, turn: .044, calm: 26, flash: .8 },
  shotgun: { rest: new T.Vector3(.13, -.15, -.30), back: .10, turn: .244, calm: 9, flash: 1.6 },
};
/** Lo que ha retrocedido la pieza móvil a los `t` segundos del tiro, en metros. */
const TRAVEL: Record<Weapon, (t: number) => number> = {
  pistol: t => .03 * (t < .02 ? t / .02 : max(0, 1 - (t - .02) / .05)),
  smg: t => .04 * (t < .02 ? t / .02 : max(0, 1 - (t - .02) / .04)),
  shotgun: t => t > .3 && t < .65 ? .09 * sin((t - .3) / .35 * PI) ** .8 : 0,
};
const MODEL: Record<Weapon, [name: string, prefix: string, moving: string]> = { pistol: ['Gun', '', 'Slide'], smg: ['Smg', 'Smg', 'SmgBolt'], shotgun: ['Shotgun', 'Shotgun', 'ShotgunPump'] };
/** La mano izquierda está hecha para el guardamanos de la ametralladora: el de la escopeta queda algo más adelante y más abajo. */
const PUMP = new T.Vector3(0, -.012, -.038);

const find = (from: T.Object3D, n: string): T.Object3D => { const o = from.getObjectByName(n); if (!o) throw new Error(`Faltan las manos: ${n}`); return o; };
/** El modelo de un arma, sin brazos. */
export const gunOf = (kit: Kit, weapon: Weapon): T.Object3D => { const g = find((weapon === 'pistol' ? kit.hands : kit.guns).scene, MODEL[weapon][0]).clone(); g.traverse(o => { o.castShadow = true; }); return g; };
/** Un punto suyo: la boca, la ventana o la empuñadura. */
export const spotOf = (gun: T.Object3D, weapon: Weapon, spot: 'Muzzle' | 'Eject' | 'Grip' | 'Trigger'): T.Object3D => find(gun, MODEL[weapon][1] + spot);

/** Lámina de fuego con el borde irregular. */
export const flame = (): T.Texture => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 26; k++) { const a = k * 2.4, r = 8 + (k * 37 % 40), x = 64 + cos(a) * r * .55, y = 64 + sin(a) * r * .55, s = 30 - r * .45, f = g.createRadialGradient(x, y, 0, x, y, s); f.addColorStop(0, 'rgba(255,214,140,.55)'); f.addColorStop(.4, 'rgba(255,140,40,.2)'); f.addColorStop(1, 'rgba(255,80,0,0)'); g.fillStyle = f; g.fillRect(0, 0, 128, 128); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
};

export const makeHands = (kit: Kit, eye: T.PerspectiveCamera): Hands => {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(FOV, 1, .02, 5), arm = new T.Group(); scene.add(arm); camera.rotation.order = 'YXZ';
  const outfit = (weapon: Weapon) => {
    const group = new T.Group(), gun = gunOf(kit, weapon), moving = find(gun, MODEL[weapon][2]), long = weapon !== 'pistol', left = long ? find(kit.guns.scene, 'LongLeft').clone() : null; group.add(gun);
    if (left) { group.add(find(kit.guns.scene, 'LongRight').clone(), left); if (weapon === 'shotgun') left.position.add(PUMP); } else group.add(find(kit.hands.scene, 'Arms').clone());
    group.traverse(o => { o.frustumCulled = false; }); group.visible = false; arm.add(group);
    return { group, gun, moving, left: weapon === 'shotgun' ? left : null, shut: moving.position.z, reach: left?.position.z ?? 0, trigger: spotOf(gun, weapon, 'Trigger'), mouth: spotOf(gun, weapon, 'Muzzle'), port: spotOf(gun, weapon, 'Eject') };
  };
  const sets: Record<Weapon, ReturnType<typeof outfit>> = { pistol: outfit('pistol'), smg: outfit('smg'), shotgun: outfit('shotgun') }; let shown: Weapon = 'pistol', now = sets.pistol; now.group.visible = true;
  scene.environment = kit.sky; const sun = new T.DirectionalLight(0xfff1d8, 0), fill = new T.HemisphereLight(0xdfe9f5, 0x6f675c, .8); scene.add(sun, sun.target, fill);
  const fire = new T.PointLight(0xffb45a, 0, 2, 1.5), flash = new T.Group(), skin = new T.MeshBasicMaterial({ map: flame(), transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false });
  for (const [x, y, w, h] of [[0, 0, .15, .15], [0, PI / 2, .22, .09], [PI / 2, 0, .09, .22]] as const) { const m = new T.Mesh(new T.PlaneGeometry(w, h), skin); m.rotation.set(x, y, 0); if (x || y) m.position.z = -.07; flash.add(m); }
  now.mouth.add(flash); flash.add(fire); flash.visible = false;
  let since = 9, kick = 0, bob = 0, lastYaw = 0, lastPitch = 0, light = 1, air = 0, still = 0, low = 0; const sway = new T.Vector2(), v = new T.Vector3();
  /** Del dibujo de los brazos al mundo: el mismo punto de la pantalla, a la misma distancia. */
  const out = (o: T.Object3D, p: T.Vector3): T.Vector3 => {
    camera.aspect = eye.aspect; camera.updateProjectionMatrix(); arm.updateWorldMatrix(true, true); o.getWorldPosition(p); const depth = -p.z, k = Math.tan(eye.fov * PI / 360) / Math.tan(FOV * PI / 360);
    p.set(p.x * k, p.y * k, -depth); eye.updateWorldMatrix(true, false); return p.applyMatrix4(eye.matrixWorld);
  };
  return {
    wield(a) {
      low = a.busy ? 1 - abs(a.busy / SWAP * 2 - 1) : 0; if (a.busy > SWAP / 2 || a.held === shown) return;
      now.group.visible = false; shown = a.held; now = sets[shown]; now.group.visible = true; now.mouth.add(flash); since = 9; kick = 0;
    },
    shoot() { since = 0; kick = 1; flash.rotation.z = Math.random() * 6; flash.scale.setScalar((.8 + Math.random() * .5) * FEEL[shown].flash); },
    show(on) { arm.visible = on; }, muzzle: p => out(now.mouth, p), eject: p => out(now.port, p),
    frame(dt, yaw, pitch, speed, ground, dip, lit) {
      const { rest, back, turn: tip, calm } = FEEL[shown]; since += dt; still += dt; kick *= exp(-dt * calm); const soft = 1 - exp(-dt * 11);
      const turn = Math.atan2(sin(yaw - lastYaw), cos(yaw - lastYaw)); sway.x += (limit(turn * .5, .05) - sway.x) * soft; sway.y += (limit((pitch - lastPitch) * .5, .05) - sway.y) * soft; lastYaw = yaw; lastPitch = pitch;
      if (ground) bob += speed * dt * 1.083; air += ((ground ? 0 : 1) - air) * soft; const w = min(1, speed / 9) * (1 - air), breath = sin(still * 1.7) * .0012;
      arm.position.set(rest.x + sway.x + sin(bob) * .007 * w, rest.y - sway.y - abs(cos(bob)) * .007 * w + breath - dip * .16 + air * .008 + kick * back * .17 - low * .3, rest.z + kick * back);
      arm.rotation.set(kick * tip + sway.y * 1.2 - dip * .5 + air * .03 - low * .8, sway.x * 1.6 + .02, sin(bob) * .018 * w - sway.x * 1.4);
      // La corredera de la pistola y la palanca vuelven antes de que el brazo haya bajado; la escopeta se bombea después, con la mano izquierda detrás.
      const slid = TRAVEL[shown](since); now.moving.position.z = now.shut + slid; if (now.left) now.left.position.z = now.reach + slid; now.trigger.rotation.x = since < .09 ? .25 : 0;
      flash.visible = since < .05; fire.intensity = flash.visible ? .5 : 0;
      light += (lit - light) * (1 - exp(-dt * 9)); sun.intensity = 2.4 * light; fill.intensity = .35 + .25 * light; scene.environmentIntensity = .95 + .3 * light;
      // La luz viene de donde el sol, visto desde el jugador.
      v.set(18, 40, 12).normalize().applyQuaternion(eye.quaternion.clone().invert()); sun.position.copy(v); scene.environmentRotation.copy(new T.Euler().setFromQuaternion(eye.quaternion.clone().invert()));
    },
    render(renderer) { if (!arm.visible) return; camera.aspect = eye.aspect; camera.updateProjectionMatrix(); renderer.autoClear = false; renderer.clearDepth(); renderer.render(scene, camera); renderer.autoClear = true; },
    clearance(height) {
      camera.aspect = eye.aspect; camera.updateProjectionMatrix(); scene.updateMatrixWorld(true); let near = Infinity;
      now.gun.traverse(o => { const at = (o as T.Mesh).isMesh ? (o as T.Mesh).geometry.attributes.position! : null; if (at) for (let k = 0; k < at.count; k++) { v.fromBufferAttribute(at as T.BufferAttribute, k).applyMatrix4(o.matrixWorld).project(camera); near = min(near, Math.hypot(v.x * camera.aspect, v.y) * height / 2); } }); return near;
    },
  };
};
