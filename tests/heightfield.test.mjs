import test from 'node:test';
import assert from 'node:assert/strict';
import { createHeightField, heightAt, firstBlock } from '../src/logic/heightfield.js';

const bounds = { minX: 0, maxX: 100, minZ: 0, maxZ: 100 };
const tower = { poly: [[40, 40], [60, 40], [60, 60], [40, 60]], height: 30 };
const low = { poly: [[40, 40], [60, 40], [60, 60], [40, 60]], height: 10 };

test('格子記錄建築高度，空地為 0，範圍外為 0', () => {
  const f = createHeightField(bounds, 1, [tower]);
  assert.equal(heightAt(f, 50, 50), 30);
  assert.equal(heightAt(f, 10, 10), 0);
  assert.equal(heightAt(f, -5, 50), 0);
});

test('重疊的建築取最高值（與順序無關）', () => {
  assert.equal(heightAt(createHeightField(bounds, 1, [low, tower]), 50, 50), 30);
  assert.equal(heightAt(createHeightField(bounds, 1, [tower, low]), 50, 50), 30);
});

test('視線被建築擋住時回傳擋住的位置比例', () => {
  const f = createHeightField(bounds, 1, [tower]);
  const t = firstBlock(f, [20, 2, 50], [80, 2, 50]);
  assert.ok(t > 0.3 && t < 0.36, `t=${t}`);
});

test('視線從建築上方越過時不算擋住', () => {
  const f = createHeightField(bounds, 1, [tower]);
  assert.equal(firstBlock(f, [20, 40, 50], [80, 40, 50]), 1);
});

test('沒有建築時回傳 1；起點終點相同回傳 1', () => {
  const f = createHeightField(bounds, 1, []);
  assert.equal(firstBlock(f, [0, 1, 0], [90, 1, 90]), 1);
  assert.equal(firstBlock(f, [5, 1, 5], [5, 1, 5]), 1);
});
