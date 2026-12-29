import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAPS, navOf } from '../sim/maps.ts';
import type { MapName } from '../sim/maps.ts';
import { makeNav } from '../sim/nav.ts';

for (const name of Object.keys(MAPS) as MapName[])
  test(`los caminos guardados de ${name} son los que salen con el mapa y el movimiento de ahora`, () => {
    const arena = MAPS[name].make(),
      now = makeNav(arena),
      kept = navOf(name, arena),
      how = 'caminos viejos: node scripts/paths.ts';
    // Primero lo corto: comparar listas enteras que no coinciden tarda y no se entiende.
    assert.equal(kept.at.length, now.at.length, how);
    assert.equal(JSON.stringify(kept) === JSON.stringify(now), true, how);
  });
