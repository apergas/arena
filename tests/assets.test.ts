import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = join(import.meta.dirname, '../assets');
const files = readdirSync(root, { recursive: true, withFileTypes: true })
  .filter(f => f.isFile() && !f.name.startsWith('.'))
  .map(f => relative(root, join(f.parentPath, f.name)).replaceAll('\\', '/'))
  .filter(f => f !== 'LICENCIAS.md' && !f.startsWith('source/'));

test('todo recurso consta en LICENCIAS.md con la huella del fichero que hay', () => {
  const text = readFileSync(join(root, 'LICENCIAS.md'), 'utf8');
  assert.ok(files.length > 0, 'no hay recursos');
  for (const f of files) {
    const line = text.split('\n').find(l => l.includes(`\`${f}\``));
    assert.ok(line, `sin licencia: ${f}`);
    assert.ok(
      line.includes(
        createHash('sha256')
          .update(readFileSync(join(root, f)))
          .digest('hex')
          .slice(0, 16),
      ),
      `huella vieja: ${f}`,
    );
    assert.match(line, /CC0|CC BY|Propio|ODbL/);
  }
});

test('los tres personajes traen todos los movimientos y no pesan de más', () => {
  const b = readFileSync(join(root, 'squad.glb')),
    j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as {
      animations: { name: string }[];
      accessors: { count: number }[];
      meshes: { name: string; primitives: { indices: number; attributes: Record<string, number> }[] }[];
    };
  const names = j.animations.map(a => a.name);
  for (const n of [
    'Idle_Loop',
    'Walk_Loop',
    'Jog_Fwd_Loop',
    'Sprint_Loop',
    'Jump_Start',
    'Jump_Loop',
    'Jump_Land',
    'Pistol_Idle_Loop',
    'Pistol_Shoot',
    'Pistol_Aim_Up',
    'Pistol_Aim_Neutral',
    'Pistol_Aim_Down',
    'Long_Aim_Up',
    'Long_Aim_Neutral',
    'Long_Aim_Down',
    'Hit_Chest',
    'Hit_Head',
    'Death01',
  ])
    assert.ok(names.includes(n), `falta ${n}`);
  for (const n of ['Police', 'Assault', 'Rebel']) {
    const m = j.meshes.find(x => x.name.startsWith(n));
    assert.ok(m, `falta ${n}`);
    assert.ok(m.primitives.reduce((k, p) => k + j.accessors[p.indices]!.count / 3, 0) <= 26500);
    assert.equal(m.primitives.length, 1);
    for (const a of ['COLOR_0', 'JOINTS_0', 'WEIGHTS_0']) assert.ok(a in m.primitives[0]!.attributes, `${n} sin ${a}`);
  }
  assert.ok(b.length < 6e6);
});

test('brazos y pistola traen sus piezas y no pesan de más', () => {
  const b = readFileSync(join(root, 'hands.glb')),
    j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as {
      nodes: { name: string }[];
      accessors: { count: number }[];
      meshes: { primitives: { indices: number }[] }[];
    };
  for (const n of ['Gun', 'Slide', 'Trigger', 'Muzzle', 'Eject', 'Grip', 'Arms'])
    assert.ok(
      j.nodes.some(x => x.name === n),
      `falta ${n}`,
    );
  assert.ok(j.meshes.flatMap(m => m.primitives).reduce((n, p) => n + j.accessors[p.indices]!.count / 3, 0) <= 25000);
  assert.ok(b.length < 3e6);
});

test('las armas largas traen sus piezas y no pesan de más', () => {
  const b = readFileSync(join(root, 'guns.glb')),
    j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as {
      nodes: { name: string }[];
      accessors: { count: number }[];
      meshes: { primitives: { indices: number }[] }[];
    };
  for (const n of [
    'Smg',
    'SmgBolt',
    'SmgTrigger',
    'SmgMuzzle',
    'SmgEject',
    'SmgGrip',
    'Shotgun',
    'ShotgunPump',
    'ShotgunTrigger',
    'ShotgunMuzzle',
    'ShotgunEject',
    'ShotgunGrip',
    'Ak',
    'AkBolt',
    'AkTrigger',
    'AkMuzzle',
    'AkEject',
    'AkGrip',
    'LongRight',
    'LongLeft',
  ])
    assert.ok(
      j.nodes.some(x => x.name === n),
      `falta ${n}`,
    );
  assert.ok(j.meshes.flatMap(m => m.primitives).reduce((n, p) => n + j.accessors[p.indices]!.count / 3, 0) <= 55000);
  assert.ok(b.length < 5e6);
});
