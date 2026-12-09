import test from 'node:test';
import assert from 'node:assert/strict';
import { pointInPolygon, polygonArea, polygonCentroid, distanceToPolygon, closestPointOnPolyline } from '../src/logic/geometry.js';

const square = [[0, 0], [10, 0], [10, 10], [0, 10]];

test('點在正方形內外', () => {
  assert.equal(pointInPolygon([5, 5], square), true);
  assert.equal(pointInPolygon([15, 5], square), false);
  assert.equal(pointInPolygon([-0.1, 5], square), false);
});

test('凹多邊形的缺口不算在內', () => {
  const L = [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]];
  assert.equal(pointInPolygon([2, 8], L), true);
  assert.equal(pointInPolygon([8, 8], L), false);
});

test('面積有號：逆時針為正、順時針為負', () => {
  assert.equal(polygonArea(square), 100);
  assert.equal(polygonArea([...square].reverse()), -100);
});

test('重心', () => {
  assert.deepEqual(polygonCentroid(square), [5, 5]);
});

test('退化多邊形（面積 0）的重心退回頂點平均', () => {
  assert.deepEqual(polygonCentroid([[0, 0], [2, 0], [4, 0]]), [2, 0]);
});

test('點到多邊形距離：內部為 0、外部為到邊的距離', () => {
  assert.equal(distanceToPolygon([5, 5], square), 0);
  assert.equal(distanceToPolygon([13, 5], square), 3);
  assert.equal(distanceToPolygon([13, 14], square), 5);
});

test('折線上的最近點', () => {
  const p = closestPointOnPolyline([5, 3], [[0, 0], [10, 0]]);
  assert.deepEqual(p, [5, 0]);
  const end = closestPointOnPolyline([20, 0], [[0, 0], [10, 0]]);
  assert.deepEqual(end, [10, 0]);
});
