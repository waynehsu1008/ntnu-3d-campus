import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { findGate, gateFixtures, barrierLiftTarget, libraryGateSpec } from '../src/logic/gate.js';

const campus = JSON.parse(fs.readFileSync(new URL('../src/data/campus.json', import.meta.url), 'utf8'));

test('gateFixtures 保留兩側行人小入口並配置中央電動柵欄半寬', () => {
  const gate = findGate(campus.buildings, campus.meta.spawn);
  assert.ok(gate);
  const fx = gateFixtures(gate);
  assert.ok(fx.pedestrianGap >= 1.4, '兩側應保留足夠寬度的行人小入口');
  assert.ok(fx.laneHalf >= 1.8, '中央車道應有電動柵欄跨距');
});

test('barrierLiftTarget 在玩家靠近校門時自動升起放行、遠離時放下', () => {
  const gate = findGate(campus.buildings, campus.meta.spawn);
  assert.equal(barrierLiftTarget(gate, gate.center), 1);
  assert.equal(barrierLiftTarget(gate, [gate.center[0] + 30, gate.center[1] + 30]), 0);
});

test('libraryGateSpec 與圖書館校區電動柵欄觸發範圍正確', () => {
  const lib = libraryGateSpec();
  assert.ok(lib.pedestrianGap >= 1.4);
  assert.equal(barrierLiftTarget(lib, lib.center), 1);
  assert.equal(barrierLiftTarget(lib, [0, 0]), 0);
});
