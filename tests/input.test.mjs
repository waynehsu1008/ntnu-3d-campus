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
