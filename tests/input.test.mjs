import test from 'node:test';
import assert from 'node:assert/strict';
import { createRunDetector } from '../src/logic/input.js';

test('同一方向鍵在 300ms 內按兩下就跑步', () => {
  const r = createRunDetector(300);
  r.keyDown('w', 0); r.keyUp('w', 80);
  assert.equal(r.keyDown('w', 200), true);
});

test('間隔太久不算連按', () => {
  const r = createRunDetector(300);
  r.keyDown('w', 0); r.keyUp('w', 80);
  assert.equal(r.keyDown('w', 500), false);
});

test('不同方向鍵不算連按', () => {
  const r = createRunDetector(300);
  r.keyDown('w', 0); r.keyUp('w', 50);
  assert.equal(r.keyDown('a', 100), false);
});

test('跑步中轉向仍維持跑步，放開所有方向鍵才停', () => {
  const r = createRunDetector(300);
  r.keyDown('arrowup', 0); r.keyUp('arrowup', 50); r.keyDown('arrowup', 120);
  r.keyDown('arrowleft', 400);
  r.keyUp('arrowup', 500);
  assert.equal(r.isRunning(), true);
  r.keyUp('arrowleft', 600);
  assert.equal(r.isRunning(), false);
});

test('非方向鍵不影響', () => {
  const r = createRunDetector(300);
  r.keyDown('e', 0); r.keyDown('e', 50);
  assert.equal(r.isRunning(), false);
});

test('虛擬搖桿：方向、力道、中心不動、超出半徑算推到底', async () => {
  const { stickVector } = await import('../src/logic/input.js');
  assert.deepEqual(stickVector(2, 1, 50), { x: 0, y: 0, mag: 0 });
  const up = stickVector(0, -25, 50);
  assert.equal(up.y, 1);
  assert.equal(up.mag, 0.5);
  assert.equal(stickVector(300, 0, 50).mag, 1);
  assert.equal(stickVector(30, 0, 50).x, 1);
});
