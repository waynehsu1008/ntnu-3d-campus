import test from 'node:test';
import assert from 'node:assert/strict';
import { partOf, lookFor, PLAYER_LOOK } from '../src/logic/looks.js';

test('部位分類：臉、頭髮、上衣、褲子、鞋子、手、袖子', () => {
  assert.equal(partOf('Head', 1.0, 0.5), 'skin');
  assert.equal(partOf('Head', 1.6, 0.0), 'hair');
  assert.equal(partOf('Head', 1.3, -0.2), 'hair'); // 後腦
  assert.equal(partOf('Head', 1.3, 0.5), 'skin'); // 額頭（臉朝 +z）
  assert.equal(partOf('Body', 0.5, 0), 'shirt');
  assert.equal(partOf('Body', 0.2, 0), 'pants');
  assert.equal(partOf('Body', 0.02, 0), 'shoes');
  assert.equal(partOf('armLeft', 0.2, 0), 'hand');
  assert.equal(partOf('armRight', 0.6, 0), 'sleeve');
});

test('同一個種子外觀固定，不同種子會不一樣', () => {
  assert.deepEqual(lookFor(7), lookFor(7));
  const looks = new Set();
  for (let i = 0; i < 34; i++) looks.add(JSON.stringify(lookFor(i * 17 + 3)));
  assert.ok(looks.size >= 30, `34 位路人只有 ${looks.size} 種外觀`);
});

test('配色多樣：34 位路人至少有 6 種上衣顏色、4 種髮色', () => {
  const shirts = new Set();
  const hairs = new Set();
  for (let i = 0; i < 34; i++) {
    const l = lookFor(i * 17 + 3);
    shirts.add(l.shirt);
    hairs.add(l.hair);
  }
  assert.ok(shirts.size >= 6, `上衣只有 ${shirts.size} 種`);
  assert.ok(hairs.size >= 4, `髮色只有 ${hairs.size} 種`);
});

test('褲子不會跟上衣同色（不然看起來像連身衣）', () => {
  for (let i = 0; i < 200; i++) {
    const l = lookFor(i);
    assert.notEqual(l.pants, l.shirt);
  }
});

test('沒有人是原本的黃色', () => {
  const yellow = 0xffa50a;
  for (let i = 0; i < 100; i++) {
    const l = lookFor(i);
    for (const k of ['skin', 'hair', 'shirt', 'pants']) assert.notEqual(l[k], yellow);
  }
  assert.notEqual(PLAYER_LOOK.shirt, yellow);
});
