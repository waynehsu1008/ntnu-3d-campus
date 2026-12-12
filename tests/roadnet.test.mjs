import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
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

  // 已越過停止線進入路口中央時轉紅燈，應繼續通過清空路口而不是停在中央
  const v2 = createVehicle(g, 0, { t: 44, speed: 8 });
  stepVehicle(g, v2, 1, { canEnter: () => false, stopGap: 10 });
  assert.notEqual(v2.edge, 0, '已過停止線之車輛應繼續通過路口，不可卡在路口中央');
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

test('紅綠燈：校門口過和平東路的斑馬線有號誌，燈桿都站在路面外、彼此不重疊', async () => {
  const { signalPlan, signalPoles, buildRoadGraph: build } = await import('../src/logic/roadnet.js');
  const { tidyCrossings } = await import('../src/logic/roadmarks.js');
  const campus = JSON.parse(fs.readFileSync(new URL('../src/data/campus.json', import.meta.url), 'utf8'));
  const CAR = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential']);
  const g = build(campus.roads.filter((r) => CAR.has(r.kind)), campus.meta.bounds);
  const plan = signalPlan(g, campus.signals, tidyCrossings(campus.crossings, campus.roads));
  assert.ok(plan.intersections.size >= 5);
  // 出生點（校門口）旁的穿越道
  const [sx, sz] = campus.meta.spawn;
  assert.ok(plan.midblock.some((m) => Math.hypot(m.p[0] - sx, m.p[1] - sz) < 25), '校門口的斑馬線沒有紅綠燈');
  const poles = signalPoles(g, plan);
  assert.ok(poles.length >= 15);
  for (const p of poles) {
    for (const e of g.edges) {
      const a = g.nodes[e.a].p;
      const b = g.nodes[e.b].p;
      const dx = b[0] - a[0];
      const dz = b[1] - a[1];
      const t = Math.max(0, Math.min(1, ((p.p[0] - a[0]) * dx + (p.p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      assert.ok(Math.hypot(a[0] + dx * t - p.p[0], a[1] + dz * t - p.p[1]) > e.width / 2, `燈桿 ${p.p} 站在路面上`);
    }
  }
  for (let i = 0; i < poles.length; i++) {
    for (let j = i + 1; j < poles.length; j++) assert.ok(Math.hypot(poles[i].p[0] - poles[j].p[0], poles[i].p[1] - poles[j].p[1]) >= 4);
  }
});

test('穿越道燈桿：靠右行駛，n 側的燈面向 -dir 的來車；行人燈面向對面', async () => {
  const { crossingPoles } = await import('../src/logic/roadnet.js');
  const [a, b] = crossingPoles({ p: [0, 0], dir: [1, 0], width: 14 });
  // n = (-0, 1)：a 在 +z 側
  assert.ok(a.p[1] > 7 && b.p[1] < -7);
  assert.deepEqual(a.face, [-1, -0]);
  assert.deepEqual(a.across.map((v) => v + 0), [0, -1]);
  assert.equal(a.axis, 'ew');
});

test('單行道規則：車輛不逆向生成、不逆向轉入、盡頭改派發且不逆向掉頭', () => {
  const onewayRoads = [
    { width: 10, oneway: true, line: [[0, 0], [50, 0]] },
    { width: 10, oneway: true, line: [[50, -30], [50, 0]] },
  ];
  const g = buildRoadGraph(onewayRoads);
  const v = createVehicle(g, 0, { forward: false, t: 45, speed: 8 });
  assert.equal(v.from, g.edges[0].a, '單行道強制由起點順向行駛');
  assert.equal(nextEdge(g, 0, g.edges[0].b), null, '單行道盡頭不可逆向掉頭或逆向轉入');
  stepVehicle(g, v, 1, { rnd: () => 0.1 });
  assert.equal(v.from, g.edges[v.edge].a, '重新派發後仍為單行道順向');
});

test('汽車靠右行駛：轉入雙向道時強制維持右側車道（laneRatio >= 0）', () => {
  const mixed = [
    { width: 10, oneway: true, line: [[0, 0], [50, 0]] },
    { width: 10, oneway: false, line: [[50, 0], [50, 40]] },
  ];
  const g = buildRoadGraph(mixed);
  const v = createVehicle(g, 0, { t: 48, speed: 8, laneRatio: -0.18 });
  stepVehicle(g, v, 1, { rnd: () => 0.1 });
  assert.equal(v.edge, 1);
  assert.ok(v.laneRatio >= 0, '進入雙向道後必須靠右行駛');
});
