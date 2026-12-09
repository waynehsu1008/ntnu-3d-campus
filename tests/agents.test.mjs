import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPath, pointAt, createAgent, stepAgent, agentPose, blockedBy } from '../src/logic/agents.js';

const L = buildPath([[0, 0], [10, 0], [10, 10]]); // 先往東 10，再往南 10

test('折線長度與位置內插', () => {
  assert.equal(L.length, 20);
  assert.deepEqual(pointAt(L, 5).p, [5, 0]);
  assert.deepEqual(pointAt(L, 15).p, [10, 5]);
  assert.deepEqual(pointAt(L, 999).p, [10, 10]); // 超出範圍夾在端點
  assert.deepEqual(pointAt(L, -3).p, [0, 0]);
});

test('走到終點掉頭往回走（來回）', () => {
  const a = createAgent({ path: L, speed: 4, s: 18 });
  stepAgent(a, 1); // 18 + 4 = 22 → 反彈到 18
  assert.equal(a.s, 18);
  assert.equal(a.dir, -1);
  stepAgent(a, 5); // 18 - 20 = -2 → 反彈到 2
  assert.equal(a.s, 2);
  assert.equal(a.dir, 1);
});

test('暫停時不移動', () => {
  const a = createAgent({ path: L, speed: 4, s: 5 });
  a.paused = true;
  stepAgent(a, 10);
  assert.equal(a.s, 5);
});

test('右側偏移：往東走時偏到南邊（+z），掉頭往西時偏到北邊', () => {
  const east = createAgent({ path: L, speed: 1, s: 5, offset: 2, dir: 1 });
  assert.deepEqual(agentPose(east).pos, [5, 2]);
  const west = createAgent({ path: L, speed: 1, s: 5, offset: 2, dir: -1 });
  assert.deepEqual(agentPose(west).pos, [5, -2]);
});

test('面向角度：往東 = π/2、往南 = 0', () => {
  assert.equal(agentPose(createAgent({ path: L, speed: 1, s: 5 })).heading, Math.PI / 2);
  assert.equal(agentPose(createAgent({ path: L, speed: 1, s: 15 })).heading, 0);
});

test('只有擋在正前方才算被擋住', () => {
  assert.equal(blockedBy([0, 0], [1, 0], [3, 0.5]), true);
  assert.equal(blockedBy([0, 0], [1, 0], [-3, 0]), false); // 在後面
  assert.equal(blockedBy([0, 0], [1, 0], [3, 4]), false); // 在旁邊
  assert.equal(blockedBy([0, 0], [1, 0], [10, 0]), false); // 太遠
});
