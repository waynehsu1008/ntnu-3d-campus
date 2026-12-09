import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, searchPlaces } from '../src/logic/search.js';

const places = [
  { id: 'H202', ref: 'H202', name: '師大圖書館', aliases: ['圖書館', '總圖'] },
  { id: 'H101', ref: 'H101', name: '行政大樓', aliases: [] },
  { id: 'H206', ref: 'H206', name: '師大美術館', aliases: ['美術館'] },
];

test('normalize：全形轉半形、大小寫、臺台、空白', () => {
  assert.equal(normalize('Ｈ２０２'), 'h202');
  assert.equal(normalize('國立臺灣 師範大學'), '國立台灣師範大學');
});

test('用代號找，不分大小寫與全半形', () => {
  assert.equal(searchPlaces(places, 'h202')[0].id, 'H202');
  assert.equal(searchPlaces(places, 'Ｈ２０２')[0].id, 'H202');
});

test('用別名找', () => {
  assert.equal(searchPlaces(places, '總圖')[0].id, 'H202');
});

test('完全相符排在部分相符前面', () => {
  const r = searchPlaces(places, '美術館');
  assert.equal(r[0].id, 'H206');
});

test('部分相符也找得到', () => {
  assert.deepEqual(searchPlaces(places, '師大').map((p) => p.id).sort(), ['H202', 'H206']);
});

test('空字串或找不到回傳空陣列', () => {
  assert.deepEqual(searchPlaces(places, '   '), []);
  assert.deepEqual(searchPlaces(places, '火星'), []);
});

test('limit 限制筆數', () => {
  assert.equal(searchPlaces(places, 'h', 2).length, 2);
});
