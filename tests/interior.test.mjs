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
  assert.equal(buildInterior('不存在').items.some((i) => i.kind === 'blackboard'), true);
});
