import test from 'node:test';
import assert from 'node:assert/strict';
import { createGrid, findPath, isWalkable, nearestWalkableCell, worldToCell, pathLength, simplifyPath } from '../src/logic/nav.js';
import { pointInPolygon } from '../src/logic/geometry.js';

const bounds = { minX: 0, maxX: 40, minZ: 0, maxZ: 40 };
// 中間一道牆，只在上方留缺口
const wall = [[18, 0], [22, 0], [22, 32], [18, 32]];

test('建築佔據的格子不可通行', () => {
  const g = createGrid(bounds, 1, [wall]);
  assert.equal(isWalkable(g, [20, 10]), false);
  assert.equal(isWalkable(g, [5, 10]), true);
});

test('範圍外視為不可通行', () => {
  const g = createGrid(bounds, 1, []);
  assert.equal(isWalkable(g, [-1, 5]), false);
  assert.equal(worldToCell(g, [40.5, 5]), null);
});

test('繞過牆找到路，且路徑不穿牆', () => {
  const g = createGrid(bounds, 1, [wall]);
  const path = findPath(g, [5, 5], [35, 5]);
  assert.ok(path);
  // 每一段取樣檢查都不在牆內
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    for (let t = 0; t <= 1; t += 0.05) {
      const p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      assert.equal(pointInPolygon(p, wall), false, `路徑穿牆於 ${p}`);
    }
  }
  // 必須繞到 z >= 32 的缺口
  assert.ok(path.some(([, z]) => z >= 32));
  assert.ok(pathLength(path) > 30);
});

test('完全被擋住時回傳 null', () => {
  const fullWall = [[18, -1], [22, -1], [22, 41], [18, 41]];
  const g = createGrid(bounds, 1, [fullWall]);
  assert.equal(findPath(g, [5, 5], [35, 5]), null);
});

test('終點在建築內時，導到建築外最近的點', () => {
  const box = [[30, 30], [38, 30], [38, 38], [30, 38]];
  const g = createGrid(bounds, 1, [box]);
  const path = findPath(g, [5, 5], [34, 34]);
  assert.ok(path);
  assert.equal(isWalkable(g, path.at(-1)), true);
});

test('起點等於終點時回傳單點路徑', () => {
  const g = createGrid(bounds, 1, []);
  const path = findPath(g, [5.5, 5.5], [5.5, 5.5]);
  assert.equal(path.length, 1);
});

test('斜走不能切過建築角落', () => {
  // 兩個方塊只在角落相接，中間的斜線縫隙不能穿過
  const a = [[10, 10], [20, 10], [20, 20], [10, 20]];
  const b = [[20, 20], [30, 20], [30, 30], [20, 30]];
  const g = createGrid(bounds, 1, [a, b]);
  const path = findPath(g, [15, 25], [25, 15]);
  assert.ok(path);
  assert.ok(pathLength(path) > 20, '應該繞路而不是從角落斜穿');
});

test('nearestWalkableCell 找最近的空格', () => {
  const g = createGrid(bounds, 1, [[[0, 0], [5, 0], [5, 5], [0, 5]]]);
  const c = nearestWalkableCell(g, [2, 2]);
  assert.ok(c);
  assert.equal(g.blocked[c[1] * g.cols + c[0]], 0);
});

test('simplifyPath 移除共線點', () => {
  assert.deepEqual(simplifyPath([[0, 0], [1, 0], [2, 0], [2, 1]]), [[0, 0], [2, 0], [2, 1]]);
});

test('路線剩下的距離與提示文字', async () => {
  const { remainingLength, routeHint } = await import('../src/logic/nav.js');
  assert.equal(remainingLength([0, 0], [[3, 4], [3, 10]]), 11);
  assert.equal(remainingLength([0, 0], null), 0);
  assert.equal(routeHint(4), '快到了');
  assert.equal(routeHint(156), '剩 155 公尺・步行約 2 分鐘');
});
