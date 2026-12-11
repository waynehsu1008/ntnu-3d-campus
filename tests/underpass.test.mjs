import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { underpassStairs, underpassExit, exitPose, isTunnel } from '../src/logic/underpass.js';

const roads = [
  { id: 'a', kind: 'footway', tunnel: true, width: 2.5, line: [[0, 0], [0, 40]] },
  { id: 'b', kind: 'footway', tunnel: true, width: 2.5, line: [[-5, 40], [0, 40], [5, 40]] },
  { id: 's1', kind: 'steps', width: 2.5, line: [[-12, 40], [-5, 40]] },
  { id: 's2', kind: 'steps', width: 2.5, line: [[5, 40], [14, 40]] },
  { id: 's3', kind: 'steps', width: 2.5, line: [[0, -8], [0, 0]] },
  { id: 's4', kind: 'steps', width: 2.5, line: [[50, 50], [55, 50]] }, // 沒接地下道的樓梯
  { id: 'f', kind: 'footway', width: 2.5, line: [[0, 0], [0, 40]] }, // 地面步道不算
];

test('只挑出接到地下道的樓梯，頂端在地面那一端', () => {
  const s = underpassStairs(roads);
  assert.equal(s.length, 3);
  assert.deepEqual(s[0].top, [-12, 40]);
  assert.deepEqual(s[0].bottom, [-5, 40]);
  assert.deepEqual(s[0].dir, [1, 0]);
  assert.deepEqual(s[1].top, [14, 40]); // 第二條樓梯是反著畫的
  assert.equal(s[2].length, 8);
  assert.equal(new Set(s.map((x) => x.group)).size, 1, '兩段相接的地下道是同一組');
});

test('出口是同一組裡最遠的入口', () => {
  const s = underpassStairs(roads);
  assert.equal(underpassExit(s, 2), 1); // 從南邊進去，從北邊離最遠的出來
  assert.equal(underpassExit([s[0]], 0), -1);
});

test('出口站在樓梯外面、面向外', () => {
  const p = exitPose({ top: [0, -8], dir: [0, 1] }, 2);
  assert.deepEqual(p.pos, [0, -10]);
  assert.ok(Math.abs(Math.abs(p.heading) - Math.PI) < 1e-9);
});

test('校園資料：和平東路與師大路的地下道都有入口、可以互通', () => {
  const campus = JSON.parse(fs.readFileSync(new URL('../src/data/campus.json', import.meta.url)));
  assert.ok(campus.roads.filter(isTunnel).length >= 4);
  const s = underpassStairs(campus.roads);
  assert.equal(s.length, 6);
  // 和平東路地下道：南北兩側各兩個入口
  const heping = s.filter((x) => x.top[1] < -40);
  assert.equal(heping.length, 4);
  for (let i = 0; i < s.length; i++) {
    const j = underpassExit(s, i);
    assert.ok(j >= 0);
    if (s[i].top[1] < -70) assert.ok(s[j].top[1] > -60, '從南側進去要從北側出來');
  }
});
