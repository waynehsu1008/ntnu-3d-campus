import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { offsetLine, chainRoads, isDual, roadLines } from '../src/logic/roadlines.js';
import { tidyCrossings } from '../src/logic/roadmarks.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

test('偏移線轉角斜接：每一段都跟原線保持同樣距離，折點不斷開', () => {
  const line = [[0, 0], [10, 0], [10, 10]];
  const off = offsetLine(line, 1);
  assert.equal(off.length, 3);
  // 第一段在 z=1（左側法向），第二段在 x=9，轉角在 (9,1)
  assert.ok(near(off[0][1], 1) && near(off[1][0], 9) && near(off[1][1], 1) && near(off[2][0], 9));
});

test('同名同種的路段首尾相接會接成一條；方向差太多或路口不接', () => {
  const roads = [
    { kind: 'secondary', width: 14, name: 'A', line: [[0, 0], [10, 0]] },
    { kind: 'secondary', width: 14, name: 'A', line: [[10, 0], [20, 1]] },
    { kind: 'secondary', width: 14, name: 'A', line: [[20, 1], [20, 20]] }, // 轉 90 度：不接
    { kind: 'footway', width: 2, name: 'A', line: [[0, 0], [0, 5]] },
  ];
  const chains = chainRoads(roads);
  assert.equal(chains.length, 2);
  assert.equal(chains[0].line.length, 3);
});

test('虛線沿整條路的里程排：跨過原本路段的接點也不會重新起算', () => {
  const roads = [
    { kind: 'tertiary', width: 7, name: 'B', line: [[0, 0], [13, 0]] },
    { kind: 'tertiary', width: 7, name: 'B', line: [[13, 0], [40, 0]] },
  ];
  const dashes = roadLines(roads).filter((l) => l.color === 'white');
  const starts = dashes.map((d) => Math.round(d.line[0][0]));
  for (const s of starts) assert.equal(s % 10, 0, `虛線從 ${s} 開始，沒有對齊 10 公尺`);
  assert.ok(starts.includes(10) && starts.includes(20), '接點兩側都有虛線');
});

test('路口與斑馬線範圍內不畫標線', () => {
  const roads = [
    { kind: 'tertiary', width: 11, name: 'C', line: [[-50, 0], [0, 0], [50, 0]] },
    { kind: 'tertiary', width: 11, name: 'D', line: [[0, -50], [0, 0], [0, 50]] },
  ];
  const lines = roadLines(roads, [{ p: [30, 0], dir: [1, 0], width: 11 }]);
  for (const l of lines) {
    for (const [x, z] of l.line) {
      assert.ok(Math.hypot(x, z) > 6.9, `路口中心附近還有標線 (${x}, ${z})`);
      if (Math.abs(z) < 6) assert.ok(Math.abs(x - 30) > 2.9, `斑馬線上有標線 (${x}, ${z})`);
    }
  }
});

test('實際資料：和平東路是分隔島兩側的單向道，不畫雙黃線；所有線段都有長度', () => {
  const campus = JSON.parse(fs.readFileSync(new URL('../src/data/campus.json', import.meta.url), 'utf8'));
  const chains = chainRoads(campus.roads);
  const heping = chains.filter((c) => c.name === '和平東路一段');
  assert.ok(heping.length >= 2);
  assert.ok(heping.every((c) => isDual(c, chains)), '和平東路應該是雙向分隔的單向道');
  const lines = roadLines(campus.roads, tidyCrossings(campus.crossings, campus.roads), campus.signals);
  assert.ok(lines.length > 100);
  for (const l of lines) assert.ok(l.line.length >= 2);
});

test('單向道：車道數照 OSM 的 lanes 畫白虛線、不畫雙黃線；斑馬線只在來車那頭留停止線的空間', () => {
  const road = { kind: 'secondary', name: 'A', width: 12, oneway: true, lanes: 3, line: [[0, 0], [100, 0]] };
  const lines = roadLines([road], [{ p: [50, 0], dir: [1, 0], width: 12 }], [[50, 5]]);
  assert.ok(!lines.some((l) => l.color === 'yellow'));
  const white = lines.filter((l) => l.color === 'white');
  const offs = new Set(white.map((l) => Math.round(l.line[0][1] * 10) / 10));
  assert.deepEqual([...offs].sort((a, b) => a - b), [-2, 2], '三線道有兩條分隔線');
  // 用實線（路緣紅線）看斷開的範圍
  const red = lines.filter((l) => l.color === 'red' && l.line[0][1] > 0);
  const maxBefore = Math.max(...red.filter((l) => l.line[0][0] < 50).map((l) => Math.max(...l.line.map((p) => p[0]))));
  const minAfter = Math.min(...red.filter((l) => l.line[0][0] > 50).map((l) => l.line[0][0]));
  assert.ok(50 - maxBefore > 6, '來車那頭空出停止線和停等區');
  assert.ok(minAfter - 50 < 3, '過了斑馬線馬上接回來');
});

test('雙向道：有 lanes 時每個方向的車道照 lanes 平分', () => {
  const road = { kind: 'tertiary', name: 'B', width: 12, lanes: 4, line: [[0, 0], [100, 0]] };
  const lines = roadLines([road], [], []);
  assert.equal(lines.filter((l) => l.color === 'yellow').length, 2);
  const offs = new Set(lines.filter((l) => l.color === 'white').map((l) => Math.round(l.line[0][1] * 10) / 10));
  assert.deepEqual([...offs].sort((a, b) => a - b), [-3, 3]);
});

test('單向道不會被反過來接（折線方向是行車方向）', () => {
  const a = { kind: 'secondary', name: 'C', width: 12, oneway: true, line: [[0, 0], [10, 0]] };
  const b = { kind: 'secondary', name: 'C', width: 12, oneway: true, line: [[20, 0], [10, 0]] };
  assert.equal(chainRoads([a, b]).length, 2);
  assert.equal(chainRoads([{ ...a, oneway: undefined }, { ...b, oneway: undefined }]).length, 1);
});

test('缺漏 lanes 的汽車道由同名同向路段補齊，不會跨路口突變車道數', async () => {
  const { fillMissingLanes } = await import('../src/logic/roadlines.js');
  const campus = JSON.parse(fs.readFileSync(new URL('../src/data/campus.json', import.meta.url), 'utf8'));
  const filled = fillMissingLanes(campus.roads);
  const jinshan = filled.filter((r) => r.name === '金山南路二段');
  assert.ok(jinshan.length >= 4);
  assert.ok(jinshan.every((r) => r.lanes === 2), `金山南路二段應皆為 2 車道：${jinshan.map((r) => r.lanes)}`);
  const heping = filled.filter((r) => r.name === '和平東路一段');
  assert.ok(heping.every((r) => r.lanes > 0), '和平東路一段每段都有車道數');
  // 師大路長段（211m）應繼承長主線的 2 車道，不被 17m 路口轉彎段（3 車道）帶歪
  const shidaLong = filled.filter((r) => r.name === '師大路' && r.kind === 'tertiary' && r.line.length >= 3);
  assert.ok(shidaLong.length >= 2 && shidaLong.every((r) => r.lanes === 2), `師大路主線應一致為 2 車道：${shidaLong.map((r) => r.lanes)}`);
  // 單點折線傳入 offsetLine 不拋錯
  assert.deepEqual(offsetLine([[1, 2]], 1), [[1, 2]]);
});

test('路緣紅線避開公車停靠區黃框，且十字路口內不殘留短標線', () => {
  const main = { kind: 'secondary', name: 'M', width: 12, oneway: true, lanes: 3, line: [[0, 0], [100, 0]] };
  const bay = { c: [40, 4.4], u: [1, 0], hu: 7.5, hv: 1.4 };
  const lines = roadLines([main], [], [], { busBays: [bay] });
  // 南側 (+y) 紅線在公車停靠區 [32.5, 47.5] 內應斷開
  const southRed = lines.filter((l) => l.color === 'red' && l.line[0][1] > 0);
  for (const r of southRed) {
    const xs = r.line.map((p) => p[0]);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    assert.ok(maxX <= 33 || minX >= 47, `紅線不應穿過公車停靠區：[${minX}, ${maxX}]`);
  }
});

test('路緣石（curb）在斑馬線處斷開，不橫切過斑馬線中央', () => {
  const main = { kind: 'secondary', name: 'M', width: 12, oneway: true, lanes: 3, line: [[0, 0], [100, 0]] };
  const crossing = { p: [50, 0], dir: [0, 1], width: 6 };
  const lines = roadLines([main], [crossing], []);
  const curbs = lines.filter((l) => l.color === 'curb');
  assert.ok(curbs.length >= 4);
  for (const c of curbs) {
    const minX = Math.min(...c.line.map((p) => p[0]));
    const maxX = Math.max(...c.line.map((p) => p[0]));
    assert.ok(maxX <= 48.3 || minX >= 51.7, `路緣石不應橫跨斑馬線：[${minX}, ${maxX}]`);
  }
});
