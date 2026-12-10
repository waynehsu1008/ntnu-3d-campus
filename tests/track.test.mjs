import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { offsetPolygon, principalFrame, laneLines, pitchLines } from '../src/logic/track.js';
import { pointInPolygon } from '../src/logic/geometry.js';

const campus = JSON.parse(fs.readFileSync(new URL('../src/data/campus.json', import.meta.url), 'utf8'));
const infield = campus.areas.filter((a) => a.kind === 'pitch').sort((a, b) => b.poly.length - a.poly.length)[0].poly;

test('分道線一條比一條外面，間隔 1.22 公尺', () => {
  const sq = [[0, 0], [10, 0], [10, 10], [0, 10]];
  const out = offsetPolygon(sq, 1);
  assert.ok(out.every(([x, z]) => x < 0 || x > 10 || z < 0 || z > 10));
  const lanes = laneLines(infield);
  assert.equal(lanes.length, 7);
  const f0 = principalFrame(lanes[0]);
  const f6 = principalFrame(lanes[6]);
  assert.ok(Math.abs(f6.hv - f0.hv - 6 * 1.22) < 1.5);
});

test('足球場沿操場長軸、整個在內場裡面', () => {
  const fr = principalFrame(infield);
  assert.ok(fr.hu > fr.hv, '長軸比短軸長');
  const { lines, L, W } = pitchLines(fr);
  assert.ok(L > W && L <= 105 && W <= 68);
  for (const line of lines) for (const p of line) assert.ok(pointInPolygon(p, infield), `標線點 ${p} 跑出內場`);
});
