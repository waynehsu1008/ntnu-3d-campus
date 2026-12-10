import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRoadGraph, createVehicle, stepVehicle, vehiclePose, nextEdge, signalState, axisOf, signalNodes } from '../src/logic/roadnet.js';

// 十字路口：東西向一條、南北向一條，在 (0,0) 交會
const roads = [
  { line: [[-50, 0], [0, 0], [50, 0]], width: 10 },
  { line: [[0, -50], [0, 0], [0, 50]], width: 10 },
];

test('共用的點會接成同一個路口節點', () => {
  const g = buildRoadGraph(roads);
  assert.equal(g.nodes.length, 5);
  assert.equal(g.edges.length, 4);
  const center = g.nodes.findIndex((n) => n.p[0] === 0 && n.p[1] === 0);
  assert.equal(g.nodes[center].edges.length, 4);
});

test('車輛穿過路口後會換到另一條邊，不會停在原地', () => {
  const g = buildRoadGraph(roads);
  const v = createVehicle(g, 0, { forward: true, t: 45, speed: 10 }); // 從 (-50,0) 往 (0,0)
  stepVehicle(g, v, 1, { rnd: () => 0.01 });
  assert.notEqual(v.edge, 0);
  assert.ok(Math.abs(v.t - 5) < 1e-9);
});

test('路口偏好直行（權重最高）', () => {
  const g = buildRoadGraph(roads);
  const center = g.nodes.findIndex((n) => n.p[0] === 0 && n.p[1] === 0);
  const next = nextEdge(g, 0, center, () => 0.01); // rnd 最小 → 取第一個加權段：直行權重最大
  const e = g.edges[next];
  const far = g.nodes[e.a === center ? e.b : e.a].p;
  assert.deepEqual(far, [50, 0]);
});

test('死路會掉頭', () => {
  const g = buildRoadGraph([{ line: [[0, 0], [20, 0]], width: 8 }]);
  const v = createVehicle(g, 0, { t: 18, speed: 5 });
  stepVehicle(g, v, 1);
  assert.equal(v.edge, 0);
  assert.equal(g.nodes[v.from].p[0], 20); // 從終點往回走
});

test('靠右行駛：往東時在南側（+z）', () => {
  const g = buildRoadGraph(roads);
  const v = createVehicle(g, 0, { forward: true, t: 10, laneRatio: 0.2 });
  const p = vehiclePose(g, v);
  assert.deepEqual(p.pos, [-40, 2]);
});

test('紅燈時停在停止線前，綠燈才通過', () => {
  const g = buildRoadGraph(roads);
  const v = createVehicle(g, 0, { t: 40, speed: 10 });
  stepVehicle(g, v, 1, { canEnter: () => false, stopGap: 3 });
  assert.equal(v.t, 47);
  assert.equal(v.waiting, true);
  stepVehicle(g, v, 1, { canEnter: () => false });
  assert.equal(v.t, 47); // 繼續等
  stepVehicle(g, v, 1, { canEnter: () => true, rnd: () => 0.01 });
  assert.notEqual(v.edge, 0);
});

test('號誌週期：南北綠燈時東西紅燈，黃燈之後換邊', () => {
  assert.equal(signalState(0, 'ns'), 'green');
  assert.equal(signalState(0, 'ew'), 'red');
  assert.equal(signalState(15, 'ns'), 'yellow');
  assert.equal(signalState(18, 'ns'), 'red');
  assert.equal(signalState(18, 'ew'), 'green');
  assert.equal(signalState(34 + 1, 'ns'), 'green'); // 下一輪
  assert.equal(signalState(-1, 'ew'), 'yellow'); // 負數時間也正常
});

test('方向分類與紅綠燈對應路口', () => {
  assert.equal(axisOf([0.1, -1]), 'ns');
  assert.equal(axisOf([1, 0.2]), 'ew');
  const g = buildRoadGraph(roads);
  const set = signalNodes(g, [[3, 4], [40, 40]]);
  assert.equal(set.size, 1); // (40,40) 太遠，不算
});
