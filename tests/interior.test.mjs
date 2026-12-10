import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInterior, interiorObstacles, interiorBounds, interiorTypeFor, INTERIOR_TYPES } from '../src/logic/interior.js';
import { createGrid, findPath, isWalkable } from '../src/logic/nav.js';

for (const type of INTERIOR_TYPES) {
  test(`${type}：出生點可站、走得到出口、家具都在房間內`, () => {
    const L = buildInterior(type);
    const grid = createGrid(interiorBounds(L), 0.5, interiorObstacles(L));
    assert.equal(isWalkable(grid, L.spawn), true, '出生點被家具擋住');
    assert.ok(findPath(grid, L.spawn, L.exit), '走不到出口');
    for (const it of L.items) {
      assert.ok(Math.abs(it.x) + it.w / 2 <= L.width / 2 + 1e-9, `${it.kind} 超出房間寬度`);
      assert.ok(Math.abs(it.z) + it.d / 2 <= L.depth / 2 + 1e-9, `${it.kind} 超出房間深度`);
    }
  });
}

test('同類型每次產生相同配置（可重現）', () => {
  assert.deepEqual(buildInterior('library'), buildInterior('library'));
});

test('類型對應：特定建築優先，其次看分類，未知分類用教室', () => {
  assert.equal(interiorTypeFor({ id: 'H202', category: '圖書' }), 'library');
  assert.equal(interiorTypeFor({ id: 'H111', category: '運動' }), 'pool');
  assert.equal(interiorTypeFor({ id: 'H999', category: '運動' }), 'gym');
  assert.equal(interiorTypeFor({ id: 'H999', category: '其他' }), 'classroom');
});

test('未知類型退回教室', () => {
  assert.equal(buildInterior('不存在').items.some((i) => ['blackboard', 'whiteboard'].includes(i.kind)), true);
});

import { CLASSROOM_VARIANTS } from '../src/logic/interior.js';
import { styleFor, seedOf } from '../src/logic/styles.js';
import fs from 'node:fs';
import { roomColliders, blocked, moveCircle } from '../src/logic/collision.js';

const walkCheck = (L, label) => {
  const grid = createGrid(interiorBounds(L), 0.5, interiorObstacles(L));
  assert.equal(isWalkable(grid, L.spawn), true, `${label} 出生點被擋住`);
  assert.ok(findPath(grid, L.spawn, L.exit), `${label} 走不到出口`);
  // 真的用碰撞走一遍（半徑 0.3，和遊戲相同）：出生點沒卡住，跟著導航路線走得到出口
  const room = roomColliders(interiorObstacles(L), interiorBounds(L));
  assert.equal(blocked(room, L.spawn, 0.3), false, `${label} 出生點卡在家具裡`);
  const route = findPath(createGrid(interiorBounds(L), 0.25, interiorObstacles(L)), L.spawn, L.exit);
  let p = L.spawn;
  for (const target of route) {
    for (let t = 0; t < 4 && Math.hypot(target[0] - p[0], target[1] - p[1]) > 0.15; t += 1 / 60) {
      const d = Math.hypot(target[0] - p[0], target[1] - p[1]);
      const step = Math.min(d, 1.8 / 60);
      p = moveCircle(room, p, [((target[0] - p[0]) / d) * step, ((target[1] - p[1]) / d) * step], 0.3);
    }
  }
  assert.ok(Math.hypot(p[0] - L.exit[0], p[1] - L.exit[1]) < 0.7, `${label} 碰撞後走不到出口，停在 ${p}`);
  for (const it of L.items) {
    assert.ok(Math.abs(it.x) + it.w / 2 <= L.width / 2 + 1e-9, `${label} ${it.kind} 超出寬度`);
    assert.ok(Math.abs(it.z) + it.d / 2 <= L.depth / 2 + 1e-9, `${label} ${it.kind} 超出深度`);
  }
};

for (const variant of CLASSROOM_VARIANTS) {
  for (const era of ['modern', 'historic']) {
    test(`教室變化 ${variant}/${era}：可以走、走得到出口`, () => {
      walkCheck(buildInterior('classroom', { variant, era, seed: 0.37 }), `${variant}/${era}`);
    });
  }
}

test('每棟建築依 styles.json 產生的室內都能走到出口；設定值都合法', () => {
  const styles = JSON.parse(fs.readFileSync(new URL('../src/data/styles.json', import.meta.url), 'utf8'));
  for (const id of Object.keys(styles.buildings)) {
    const s = styleFor(id, styles);
    assert.ok(styles.facades.includes(s.facade), `${id} facade ${s.facade}`);
    assert.ok(styles.roofs.includes(s.roof), `${id} roof ${s.roof}`);
    assert.ok(styles.entrances.includes(s.entrance), `${id} entrance ${s.entrance}`);
    assert.ok(INTERIOR_TYPES.includes(s.interior.type), `${id} interior ${s.interior.type}`);
    if (s.interior.type === 'classroom') assert.ok(CLASSROOM_VARIANTS.includes(s.interior.variant), `${id} variant`);
    walkCheck(buildInterior(s.interior.type, { ...s.interior, seed: seedOf(id) }), id);
  }
});

test('不同建築的同類型教室，裝飾隨種子不同', () => {
  const a = buildInterior('classroom', { seed: seedOf('H107') });
  const b = buildInterior('classroom', { seed: seedOf('H108') });
  assert.notDeepEqual(a.items.find((i) => i.kind === 'bulletin'), b.items.find((i) => i.kind === 'bulletin'));
});
