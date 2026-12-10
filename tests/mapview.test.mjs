import test from 'node:test';
import assert from 'node:assert/strict';
import { fitView, toScreen, toMap, clampView, zoomAt, panBy, centerOn, isTap } from '../src/logic/mapview.js';

const near = (a, b, eps = 1e-6) => a.every((v, i) => Math.abs(v - b[i]) < eps);

test('整張圖放進畫面並置中', () => {
  const v = fitView(1000, 500, 1240, 740, 20);
  assert.equal(v.s, 1.2);
  assert.ok(near(toScreen(v, [500, 250]), [620, 370]));
});

test('螢幕與地圖座標互換', () => {
  const v = { s: 2.5, ox: -30, oy: 12 };
  assert.ok(near(toMap(v, toScreen(v, [123, 45])), [123, 45]));
});

test('以游標為中心縮放：游標下的地圖位置不動', () => {
  const v = { s: 1, ox: 10, oy: 20 };
  const cursor = [300, 200];
  const before = toMap(v, cursor);
  const z = zoomAt(v, 2, cursor);
  assert.equal(z.s, 2);
  assert.ok(near(toMap(z, cursor), before));
});

test('縮放有上下限；內容比畫面小時置中、比畫面大時不能整個拖出去', () => {
  const W = 800;
  const H = 600;
  const fit = fitView(1000, 1000, W, H);
  const tooSmall = clampView({ s: fit.s / 10, ox: 0, oy: 0 }, 1000, 1000, W, H);
  assert.ok(Math.abs(tooSmall.s - fit.s) < 1e-9);
  assert.ok(Math.abs(tooSmall.ox - (W - 1000 * fit.s) / 2) < 1e-9);
  const tooBig = clampView({ s: 99, ox: 0, oy: 0 }, 1000, 1000, W, H, { maxZoom: 6 });
  assert.equal(tooBig.s, 6);
  const dragged = clampView(panBy({ s: 2, ox: 0, oy: 0 }, 5000, 5000), 1000, 1000, W, H);
  assert.ok(dragged.ox <= 20 && dragged.oy <= 20, '左上角拖過頭');
  const dragged2 = clampView(panBy({ s: 2, ox: 0, oy: 0 }, -5000, -5000), 1000, 1000, W, H);
  assert.ok(dragged2.ox + 2000 >= W - 20 && dragged2.oy + 2000 >= H - 20, '右下角拖過頭');
});

test('回到某一點：那一點移到畫面中央', () => {
  const v = centerOn({ s: 3, ox: 0, oy: 0 }, [100, 50], 800, 600);
  assert.ok(near(toScreen(v, [100, 50]), [400, 300]));
});

test('點一下與拖曳的分辨', () => {
  assert.equal(isTap({ x: 0, y: 0, t: 0 }, { x: 3, y: 4, t: 200 }), true);
  assert.equal(isTap({ x: 0, y: 0, t: 0 }, { x: 30, y: 0, t: 200 }), false);
  assert.equal(isTap({ x: 0, y: 0, t: 0 }, { x: 1, y: 0, t: 2000 }), false);
});

test('俯瞰鏡頭中心限制在地圖範圍內', async () => {
  const { clampTarget } = await import('../src/logic/mapview.js');
  const b = { minX: -100, maxX: 100, minZ: -50, maxZ: 50 };
  assert.deepEqual(clampTarget([0, 0], b), [0, 0]);
  assert.deepEqual(clampTarget([500, -500], b, 10), [90, -40]);
});
