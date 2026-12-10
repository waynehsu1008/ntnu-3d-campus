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

test('路人走到底先停一下再掉頭', async () => {
  const { buildPath: bp, createAgent: ca, stepAgent: st } = await import('../src/logic/agents.js');
  const a = ca({ path: bp([[0, 0], [10, 0]]), speed: 2, s: 9, restAtEnds: 2 });
  st(a, 1); // 撞到端點掉頭
  assert.equal(a.dir, -1);
  assert.equal(a.rest, 2);
  const s0 = a.s;
  st(a, 1.5);
  st(a, 0.5);
  assert.equal(a.s, s0, '休息中不該移動');
  st(a, 1);
  assert.ok(a.s < s0);
});

test('路人互相閃避：前面有人就往右讓，沒人再回到原位', async () => {
  const { avoidOffset } = await import('../src/logic/agents.js');
  const agent = { offset: 0, home: 0.3 };
  const pose = { pos: [0, 0], forward: [1, 0] };
  assert.equal(avoidOffset(agent, pose, [[2, 0.2]]), 0.9);
  assert.equal(avoidOffset(agent, pose, [[-2, 0]]), 0.3, '後面的人不用讓');
  assert.equal(avoidOffset({ offset: 1.5, home: 0 }, pose, [[1, 0]]), 1.6, '最多讓 1.6 公尺');
});

test('人行道路線：在路面外、走得到的段落才算', async () => {
  const { sidewalkLines } = await import('../src/logic/agents.js');
  const roads = [{ kind: 'secondary', width: 14, line: [[0, 0], [60, 0]] }, { kind: 'footway', width: 2, line: [[0, 30], [60, 30]] }];
  // z>0 那側整段走得到；z<0 那側 x 在 20～30 之間有建築擋住，前面那段只有 18 公尺太短不算
  const walkable = ([x, z]) => z > 0 || x < 20 || x > 30;
  const lines = sidewalkLines(roads, walkable);
  assert.equal(lines.length, 2);
  assert.ok(lines.every((l) => l.every(([x, z]) => z > 0 || x > 30)));
  for (const l of lines) for (const [, z] of l) assert.ok(Math.abs(Math.abs(z) - 8.6) < 0.01);
});

test('聊天小團體：在門口外、走得到的地方，2～3 人', async () => {
  const { chatSpots } = await import('../src/logic/agents.js');
  const doors = [{ pos: [0, 0], facing: 0 }, { pos: [50, 0], facing: Math.PI }];
  const spots = chatSpots(doors, ([x]) => x < 40);
  assert.equal(spots.length, 1);
  assert.ok(spots[0].p[1] < -3, '應該在門口外（背對建築那側）');
  assert.ok(spots[0].n >= 2 && spots[0].n <= 3);
});

test('過馬路的行人：綠燈時間不夠不過、夠才過，到對面休息後換方向', async () => {
  const { createCrosser, stepCrosser, crosserPose, crosswalkEnds } = await import('../src/logic/agents.js');
  const [a, b] = crosswalkEnds({ p: [0, 0], dir: [1, 0], width: 14 });
  assert.deepEqual(a.map((v) => v + 0), [0, -8]);
  const c = createCrosser({ a, b, axis: 'ew', speed: 2 });
  stepCrosser(c, 1, () => 5); // 要 8 秒才走得完，只剩 5 秒：不過
  assert.equal(c.state, 'wait');
  stepCrosser(c, 0.1, () => 12);
  assert.equal(c.state, 'cross');
  for (let i = 0; i < 7; i++) stepCrosser(c, 1, () => 12, () => 0);
  assert.ok(crosserPose(c).pos[1] > 5, '走到快對面了');
  const arrived = stepCrosser(c, 2, () => 0, () => 0);
  assert.equal(arrived, true);
  assert.equal(c.state, 'rest');
  assert.deepEqual(c.a, b, '起訖對調');
  stepCrosser(c, 3, () => 0);
  assert.equal(c.state, 'wait', '休息完回到等待');
});

test('剩下的紅燈秒數（行人可以過的時間）', async () => {
  const { redLeft, signalState, SIGNAL_CYCLE } = await import('../src/logic/roadnet.js');
  const half = SIGNAL_CYCLE.green + SIGNAL_CYCLE.yellow;
  assert.equal(signalState(1, 'ew'), 'red');
  assert.equal(redLeft(1, 'ew'), half - 1);
  assert.equal(redLeft(1, 'ns'), 0);
});
