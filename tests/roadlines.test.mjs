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
