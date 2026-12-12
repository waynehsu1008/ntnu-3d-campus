import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PLAY_BOUNDS, inPlayArea, buildingInPlayArea, clampToPlayArea } from '../src/logic/bounds.js';

const campus = JSON.parse(fs.readFileSync(new URL('../src/data/campus.json', import.meta.url), 'utf8'));

test('inPlayArea 與 clampToPlayArea 正確判斷與限制邊界', () => {
  assert.equal(inPlayArea([0, 0]), true);
  assert.equal(inPlayArea([PLAY_BOUNDS.maxX + 10, 0]), false);

  const inside = clampToPlayArea([10, -20]);
  assert.deepEqual(inside, { pos: [10, -20], clamped: false });

  const outside = clampToPlayArea([PLAY_BOUNDS.maxX + 20, PLAY_BOUNDS.minZ - 15]);
  assert.equal(outside.clamped, true);
  assert.ok(inPlayArea(outside.pos));
});

test('所有校內建築與起點皆位於已解鎖範圍 PLAY_BOUNDS 內', () => {
  assert.equal(inPlayArea(campus.meta.spawn), true, '出生點必須在已解鎖範圍內');
  for (const b of campus.buildings) {
    if (!b.campus) continue;
    assert.equal(buildingInPlayArea(b.poly), true, `校內建築 ${b.id} 應位於已解鎖範圍內`);
  }
});
