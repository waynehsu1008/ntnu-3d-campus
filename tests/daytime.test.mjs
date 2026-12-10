import test from 'node:test';
import assert from 'node:assert/strict';
import { sunState, mixColor } from '../src/logic/daytime.js';

test('正午太陽最高、白天不開燈', () => {
  const s = sunState(12);
  assert.ok(Math.abs(s.elevation - 70) < 1e-9);
  assert.equal(s.phase, 'day');
  assert.equal(s.day, 1);
  assert.equal(s.lightsOn, false);
});

test('半夜太陽在地平線下、開燈', () => {
  const s = sunState(0);
  assert.ok(s.elevation < 0);
  assert.equal(s.phase, 'night');
  assert.equal(s.day, 0);
  assert.equal(s.lightsOn, true);
});

test('傍晚是黃昏、清晨是黎明，光線介於日夜之間', () => {
  const dusk = sunState(18);
  assert.equal(dusk.phase, 'dusk');
  assert.ok(dusk.day > 0 && dusk.day < 1);
  assert.equal(dusk.lightsOn, true);
  assert.equal(sunState(6.2).phase, 'dawn');
});

test('時間可以超過 24 或是負數', () => {
  assert.deepEqual(sunState(36), sunState(12));
  assert.deepEqual(sunState(-12), sunState(12));
});

test('白天程度隨早上時間單調增加', () => {
  let prev = -1;
  for (let h = 4; h <= 12; h += 0.5) {
    const d = sunState(h).day;
    assert.ok(d >= prev, `${h} 點的白天程度變小了`);
    prev = d;
  }
});

test('顏色混合：0 取夜色、1 取日色、中間平均', () => {
  assert.equal(mixColor(0x000000, 0xffffff, 0), 0x000000);
  assert.equal(mixColor(0x000000, 0xffffff, 1), 0xffffff);
  assert.equal(mixColor(0x000000, 0x204060, 0.5), 0x102030);
});

test('時間切換：依序循環，未知的回到第一個之後', async () => {
  const { nextTimeMode, TIME_MODES } = await import('../src/logic/daytime.js');
  assert.equal(nextTimeMode('now').key, 'day');
  assert.equal(nextTimeMode('night').key, 'now');
  assert.equal(nextTimeMode('???').key, TIME_MODES[0].key);
  assert.equal(TIME_MODES.find((m) => m.key === 'now').hour, null);
});
