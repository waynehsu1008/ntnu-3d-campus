import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { stopMarks, laneDashes, curbRedLines, manholes, drainGrates, roadAt, CROSSING_HALF } from '../src/logic/roadmarks.js';
import { findGate, gateFixtures } from '../src/logic/gate.js';
import { pointInPolygon } from '../src/logic/geometry.js';

const campus = JSON.parse(fs.readFileSync(new URL('../src/data/campus.json', import.meta.url), 'utf8'));

// 一條往北（+z）、寬 14 公尺的路，中間一條斑馬線；旁邊一支紅綠燈
const road = { kind: 'secondary', width: 14, line: [[0, -100], [0, 100]] };
const crossing = { p: [0, 0], dir: [0, 1], width: 14 };

/** 矩形的四個角 */
const corners = ({ c, u, hu, hv }) => {
  const n = [-u[1], u[0]];
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [c[0] + u[0] * hu * a + n[0] * hv * b, c[1] + u[1] * hu * a + n[1] * hv * b]);
};

test('停止線與機車停等區：在斑馬線前、各自的車道上、不壓到斑馬線', () => {
  const { stopLines, scooterBoxes } = stopMarks([crossing], [road], { signals: [[8, 3]] });
  assert.equal(stopLines.length, 2);
  assert.equal(scooterBoxes.length, 2);
  for (const r of [...stopLines, ...scooterBoxes]) {
    for (const [x, z] of corners(r)) {
      assert.ok(Math.abs(x) <= 7, `超出路面 x=${x}`);
      assert.ok(Math.abs(z) > CROSSING_HALF, `壓到斑馬線 z=${z}`);
    }
  }
  // 右側通行：往北的車（從南邊來，z<0）在 x<0 那半邊（往北走時右手邊是 -x）
  const south = stopLines.find((r) => r.c[1] < 0);
  assert.ok(south.c[0] < 0, `往北車道的停止線在 x=${south.c[0]}`);
  // 停等區比停止線更靠近斑馬線
  const box = scooterBoxes.find((r) => r.c[1] < 0);
  assert.ok(box.c[1] > south.c[1]);
  // 停等區的 u 是騎士的右手方向（往北騎時右手邊是 -x），圖示的字才是給騎士正著看
  assert.deepEqual(box.u.map((v) => Math.round(v) + 0), [-1, 0]);
});

test('沒有紅綠燈的斑馬線只畫停止線；窄路不畫', () => {
  assert.equal(stopMarks([crossing], [road]).scooterBoxes.length, 0);
  const narrow = { ...road, width: 6 };
  assert.equal(stopMarks([crossing], [narrow]).stopLines.length, 0);
});

test('斜穿路口（方向和道路不一致）不畫停止線', () => {
  assert.equal(roadAt([0, 0], [1, 0], [road]), null);
  assert.equal(stopMarks([{ p: [0, 0], dir: [1, 0], width: 36 }], [road]).stopLines.length, 0);
});

test('車道虛線在雙黃線兩側、紅線貼路緣，都在路面內', () => {
  const dashes = laneDashes([road]);
  assert.ok(dashes.length > 20);
  assert.ok(dashes.every((r) => Math.abs(Math.abs(r.c[0]) - 3.5) < 1e-9));
  const red = curbRedLines([road]);
  assert.equal(red.length, 2);
  assert.ok(red.every((r) => Math.abs(r.c[0]) < 7 && Math.abs(r.c[0]) > 6));
  assert.equal(laneDashes([{ ...road, kind: 'residential' }]).length, 0);
  // 斑馬線附近斷開，不會穿過停止線與機車停等區
  const cut = laneDashes([road], { crossings: [crossing] });
  assert.ok(cut.length < dashes.length);
  const { stopLines, scooterBoxes } = stopMarks([crossing], [road], { signals: [[8, 3]] });
  const far = Math.max(...[...stopLines, ...scooterBoxes].map((r) => Math.abs(r.c[1]) + r.hv));
  assert.ok(cut.every((r) => Math.abs(r.c[1]) - r.hu > far), '車道線壓到停止線或停等區');
});

test('人孔蓋與排水溝蓋：在路面內，避開斑馬線', () => {
  const mh = manholes([road], [crossing]);
  assert.ok(mh.length >= 5);
  for (const [x, z] of mh) {
    assert.ok(Math.abs(x) < 7);
    assert.ok(Math.hypot(x, z) >= 7, `人孔蓋在斑馬線上 ${x},${z}`);
  }
  const grates = drainGrates([road], [crossing]);
  assert.ok(grates.length >= 20);
  for (const g of grates) {
    assert.ok(Math.abs(g.c[0]) < 7 && Math.abs(g.c[0]) > 6);
    assert.ok(Math.hypot(...g.c) >= 5);
  }
});

test('真實資料：道路細節數量合理，停止線都落在某條車道上', () => {
  const { stopLines, scooterBoxes } = stopMarks(campus.crossings, campus.roads, { signals: campus.signals });
  assert.ok(stopLines.length >= 40, `停止線只有 ${stopLines.length}`);
  assert.ok(scooterBoxes.length > 0 && scooterBoxes.length <= stopLines.length);
  assert.ok(manholes(campus.roads, campus.crossings).length > 100);
});

test('校門：由兩間警衛室找到，開口朝向和平東路（出生點那側）', () => {
  const gate = findGate(campus.buildings, campus.meta.spawn);
  assert.ok(gate, '找不到校門');
  assert.ok(gate.opening > 6 && gate.opening < 30, `開口 ${gate.opening} 公尺`);
  const toSpawn = [campus.meta.spawn[0] - gate.center[0], campus.meta.spawn[1] - gate.center[1]];
  assert.ok(toSpawn[0] * gate.out[0] + toSpawn[1] * gate.out[1] > 0, '大門朝向錯了');
  // 門中間不在任何建築裡
  assert.ok(!campus.buildings.some((b) => pointInPolygon(gate.center, b.poly)));
});

test('門柱貼著警衛室、不擋開口中間；校名牌在門柱朝外那面', () => {
  const gate = findGate(campus.buildings, campus.meta.spawn);
  const fx = gateFixtures(gate);
  for (const p of fx.pillars) {
    const toCenter = Math.hypot(p[0] - gate.center[0], p[1] - gate.center[1]);
    assert.ok(toCenter > gate.opening / 2 - fx.pillarSize, `門柱離中心 ${toCenter}`);
  }
  const s = [fx.sign.center[0] - fx.pillars[1][0], fx.sign.center[1] - fx.pillars[1][1]];
  assert.ok(s[0] * gate.out[0] + s[1] * gate.out[1] > 0, '校名牌朝內');
  assert.equal(findGate([], [0, 0]), null);
});
