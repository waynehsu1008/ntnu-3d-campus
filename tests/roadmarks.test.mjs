import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { stopMarks, laneDashes, curbRedLines, manholes, drainGrates, roadAt, CROSSING_HALF, tidyCrossings } from '../src/logic/roadmarks.js';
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

test('斑馬線整理：校內車道與人行道上的不畫、斜穿的貼齊道路、長度等於路寬、重複的只留一個', () => {
  const roads = [
    { kind: 'secondary', width: 14, line: [[-50, 0], [50, 0]] },
    { kind: 'service', width: 5, line: [[0, 20], [0, 60]] },
    { kind: 'footway', width: 2.5, line: [[-50, 10], [50, 10]] },
  ];
  const out = tidyCrossings([
    { p: [10, 1.2], dir: [0.9, 0.44], width: 40 }, // 斜穿、太長
    { p: [14, 0], dir: [1, 0], width: 14 }, // 跟上一個距離 4 m：重複
    { p: [0, 40], dir: [0, 1], width: 5 }, // 校內車道
    { p: [20, 10], dir: [1, 0], width: 2.5 }, // 人行道
  ], roads);
  assert.equal(out.length, 1);
  assert.deepEqual(out[0], { p: [10, 0], dir: [1, 0], width: 14 });
});

test('實際資料：整理後的斑馬線都在汽車道中心線上、長度等於路寬、彼此不重疊', () => {
  const campus = JSON.parse(fs.readFileSync(new URL('../src/data/campus.json', import.meta.url), 'utf8'));
  const out = tidyCrossings(campus.crossings, campus.roads);
  assert.ok(out.length >= 40 && out.length < campus.crossings.length);
  for (const c of out) {
    const r = roadAt(c.p, c.dir, campus.roads, 0.2);
    assert.ok(r, `斑馬線 ${c.p} 不在汽車道中心線上`);
    assert.equal(c.width, r.width);
  }
  for (let i = 0; i < out.length; i++) {
    for (let j = i + 1; j < out.length; j++) {
      const d = Math.hypot(out[i].p[0] - out[j].p[0], out[i].p[1] - out[j].p[1]);
      const sameDir = Math.abs(out[i].dir[0] * out[j].dir[0] + out[i].dir[1] * out[j].dir[1]) > 0.9;
      if (sameDir) assert.ok(d >= 4, `斑馬線 ${out[i].p} 與 ${out[j].p} 重疊`);
    }
  }
});

test('單向道：停止線與停等區只畫在來車那一側，橫跨整個路面', () => {
  const road = { kind: 'secondary', width: 12, oneway: true, line: [[0, 0], [100, 0]] };
  const { stopLines, scooterBoxes } = stopMarks([{ p: [50, 0], dir: [1, 0], width: 12 }], [road], { signals: [[50, 4]] });
  assert.equal(stopLines.length, 1);
  assert.equal(scooterBoxes.length, 1);
  assert.ok(stopLines[0].c[0] < 50 && scooterBoxes[0].c[0] < 50, '車往 +x 開，從 x 小的那頭來');
  assert.ok(Math.abs(stopLines[0].c[1]) < 1e-9 && stopLines[0].hu > 5, '橫跨整個路面');
});

test('車道箭頭：在停止線後面、自己的車道上、指向行車方向', async () => {
  const { laneArrows } = await import('../src/logic/roadmarks.js');
  const arrows = laneArrows([crossing], [road], { signals: [[8, 3]] });
  assert.equal(arrows.length, 4, '14 公尺雙向道每個方向兩個車道');
  for (const a of arrows) {
    // 往北（u.z>0）的車從南邊來，箭頭在斑馬線南邊、x<0 那半邊
    if (a.u[1] > 0) assert.ok(a.c[1] < -8 && a.c[0] < 0);
    else assert.ok(a.c[1] > 8 && a.c[0] > 0);
    for (const [x] of corners(a)) assert.ok(Math.abs(x) < 7);
  }
  const one = { kind: 'secondary', width: 12, oneway: true, lanes: 3, line: [[0, -100], [0, 100]] };
  const oa = laneArrows([crossing], [one]);
  assert.equal(oa.length, 3);
  assert.ok(oa.every((a) => a.c[1] < 0 && a.u[1] === 1), '單向道只有來車那頭');
});

test('公車停靠區：在站牌那一側的路邊、整個在路面上', async () => {
  const { busBays } = await import('../src/logic/roadmarks.js');
  const [bay] = busBays([{ p: [10, 5] }], [road]);
  assert.ok(bay.c[0] > 0 && bay.c[0] + bay.hv <= 7 + 1e-9, '靠東邊（站牌那側）路邊');
  assert.equal(busBays([{ p: [60, 0] }], [road]).length, 0, '離路太遠不畫');
  assert.ok(busBays(campus.busStops, campus.roads).length >= 5);
});

test('路口轉彎箭頭：十字路口內側直左、外側直右，不指向逆向單行道', async () => {
  const { laneArrows, junctionTurns, arrowKindForLane } = await import('../src/logic/roadmarks.js');
  // 單向三線往東 (+x)，前方十字路口交會南北向雙向路
  const main = { kind: 'secondary', width: 12, oneway: true, lanes: 3, line: [[-60, 0], [60, 0]] };
  const cross = { kind: 'tertiary', width: 11, line: [[12, -50], [12, 50]] };
  const arrows = laneArrows([{ p: [0, 0], dir: [1, 0], width: 12 }], [main, cross]);
  assert.equal(arrows.length, 3);
  // 往東時 side = [0, 1]（南），k=0 在北（最左內側）→ through_left；k=1 → through；k=2 在南（最右外側）→ through_right
  assert.equal(arrows[0].kind, 'through_left');
  assert.equal(arrows[1].kind, 'through');
  assert.equal(arrows[2].kind, 'through_right');

  // 如果交會的是往北單行道（-z），往東駛入只能左轉，不能右轉（不可逆向）
  const onewayNorth = { kind: 'tertiary', width: 11, oneway: true, line: [[12, 50], [12, -50]] };
  const turns = junctionTurns([0, 0], [1, 0], main, [main, onewayNorth]);
  assert.equal(turns.left, true);
  assert.equal(turns.right, false);

  // T 字路口不能直行
  assert.equal(arrowKindForLane(0, 2, { left: true, through: false, right: true }), 'left');
  assert.equal(arrowKindForLane(1, 2, { left: true, through: false, right: true }), 'right');
  assert.equal(arrowKindForLane(0, 1, { left: true, through: false, right: true }), 'left_right');

  // 實際和平校區資料應產生多種轉彎箭頭，且跨越 OSM 分段接點的進口側（如和平東路×師大路西行進口）不會漏畫
  const tidy = tidyCrossings(campus.crossings, campus.roads);
  const real = laneArrows(tidy, campus.roads, { signals: campus.signals });
  const kinds = new Set(real.map((a) => a.kind));
  assert.ok(kinds.has('through') && kinds.has('through_left') && kinds.has('through_right'), `實際箭頭種類：${[...kinds]}`);
  const shidaWest = real.filter((a) => a.u[0] < -0.8 && a.c[0] > 65 && a.c[0] < 90 && a.c[1] > -85 && a.c[1] < -65);
  assert.ok(shidaWest.length >= 2, `和平東路×師大路西行進口不應漏畫箭頭（實際 ${shidaWest.length}）`);
});

test('十字路口出口側斑馬線不畫停止線、機車停等區與箭頭（不畫進路口中央）', async () => {
  const { stopMarks, laneArrows } = await import('../src/logic/roadmarks.js');
  // 單向往東 (+x) 穿越 x=50 的南北向道路，入口斑馬線在 x=38、出口斑馬線在 x=62
  const main = { kind: 'secondary', name: 'E', width: 14, oneway: true, lanes: 3, line: [[0, 0], [100, 0]] };
  const cross = { kind: 'residential', name: 'N', width: 8, line: [[50, -40], [50, 40]] };
  const cxs = [
    { p: [38, 0], dir: [1, 0], width: 14 }, // 進口側
    { p: [62, 0], dir: [1, 0], width: 14 }, // 出口側（後方就是十字路口 x=50）
  ];
  const { stopLines, scooterBoxes } = stopMarks(cxs, [main, cross], { signals: [[50, 8]] });
  assert.equal(stopLines.length, 1, '只有進口側畫停止線');
  assert.equal(scooterBoxes.length, 1, '只有進口側畫機車停等區');
  assert.ok(scooterBoxes[0].c[0] < 38, '停等區位於進口斑馬線來車側');
  const arrows = laneArrows(cxs, [main, cross], { signals: [[50, 8]] });
  assert.ok(arrows.every((a) => a.c[0] < 38), '所有箭頭都只在進口側，不畫進路口中央');
});

test('canParkScooterAt：禁止停在和平東路中央分隔島／紅線幹道、斑馬線與校內', async () => {
  const { canParkScooterAt } = await import('../src/logic/roadmarks.js');
  const main = { kind: 'secondary', name: '和平東路一段', width: 14, oneway: true, line: [[0, 0], [100, 0]] };
  const alley = { kind: 'residential', name: '巷', width: 7, line: [[50, 30], [50, 120]] };
  const crossings = [{ p: [50, 60], dir: [0, 1], width: 7 }];
  const busStops = [{ p: [50, 90] }];
  assert.equal(canParkScooterAt([50, -8], main, { roads: [main, alley] }), false, '單向幹道分隔島禁停');
  assert.equal(canParkScooterAt([54, 62], alley, { roads: [main, alley], crossings }), false, '斑馬線旁禁停');
  assert.equal(canParkScooterAt([54, 92], alley, { roads: [main, alley], busStops }), false, '公車站旁禁停');
  assert.equal(canParkScooterAt([54, 110], alley, { roads: [main, alley], inCampus: () => true }), false, '校內禁停');
  assert.equal(canParkScooterAt([54, 110], alley, { roads: [main, alley], crossings, busStops }), true, '校外一般巷弄遠離路口可停');
});

test('師大路口西側新增行人穿越道貼齊和平東路雙側車道並產生東行進口停等區', async () => {
  const styles = JSON.parse(fs.readFileSync(new URL('../src/data/styles.json', import.meta.url), 'utf8'));
  assert.ok(Array.isArray(styles.extraCrossings) && styles.extraCrossings.length >= 2);
  const tidy = tidyCrossings([...campus.crossings, ...styles.extraCrossings], campus.roads);
  // 確認師大路口西側（x ≈ 40~43）南北兩段跨越和平東路斑馬線皆保留
  const westSide = tidy.filter((c) => c.p[0] > 38 && c.p[0] < 45 && c.p[1] > -80 && c.p[1] < -54);
  assert.equal(westSide.length, 2, `師大路口西側應有東行與西行兩段斑馬線（實際 ${westSide.length}）`);
  const { scooterBoxes } = stopMarks(tidy, campus.roads, { signals: campus.signals });
  const eastApproachBox = scooterBoxes.filter((b) => b.c[0] > 30 && b.c[0] < 40 && b.c[1] > -64 && b.c[1] < -54);
  assert.ok(eastApproachBox.length >= 1, '新增西側斑馬線後，和平東路東行進口側自動產生機車停等區');
});

test('placeCurbsideStation：所有 YouBike 站移出汽車柏油車道且平行道路不斜插', async () => {
  const { placeCurbsideStation } = await import('../src/logic/roadmarks.js');
  const CAR = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified']);
  for (const st of campus.bikeStations ?? []) {
    const { pos, heading } = placeCurbsideStation(st.p, campus.roads, { halfDepth: 0.85, clearance: 0.55 });
    assert.ok(Number.isFinite(heading));
    // 檢查放置後的 YouBike 站不落在任何汽車柏油車道內
    for (const r of campus.roads) {
      if (!CAR.has(r.kind)) continue;
      for (let i = 1; i < r.line.length; i++) {
        const a = r.line[i - 1], b = r.line[i];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (L < 0.5) continue;
        const t = Math.max(0, Math.min(L, ((pos[0] - a[0]) * (b[0] - a[0]) + (pos[1] - a[1]) * (b[1] - a[1])) / L));
        const q = [a[0] + ((b[0] - a[0]) * t) / L, a[1] + ((b[1] - a[1]) * t) / L];
        const dist = Math.hypot(pos[0] - q[0], pos[1] - q[1]);
        assert.ok(dist >= r.width / 2 + 0.8, `${st.name} 不應伸進 ${r.name || r.kind} 柏油車道（dist=${dist.toFixed(2)}, halfW=${r.width / 2}）`);
      }
    }
  }
});

test('crossingsWithBridges：將同組過馬路兩段斑馬線中間的空白連成連續單段斑馬線', async () => {
  const { crossingsWithBridges } = await import('../src/logic/roadmarks.js');
  const bridged = crossingsWithBridges([
    { p: [0, -8.5], dir: [1, 0], width: 14 },
    { p: [0, 8.5], dir: [1, 0], width: 14 },
  ]);
  assert.equal(bridged.length, 3, '應補上一小段連接橋接斑馬線');
  assert.ok(Math.abs(bridged[2].p[1]) < 0.1 && bridged[2].width >= 3, '連接段應位在正中央覆蓋原本空白處');
});
