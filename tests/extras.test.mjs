import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { entranceWall, colonnadePosts, acUnitSpots, museumPortal, postColliders, ZONGHE_SHOPS, zongheArcadeLayout, LEZHI_SHOPS, lezhiArcadeLayout } from '../src/logic/extras.js';
import { campusColliders, moveCircle, insideSolid, createColliders } from '../src/logic/collision.js';
import { pointInPolygon } from '../src/logic/geometry.js';
import { buildPlaces, entranceFor } from '../src/logic/places.js';
import { createGrid, reachableMask, NAV_CELL_SIZE } from '../src/logic/nav.js';
import { campusBarriers } from '../src/logic/collision.js';

const load = (f) => JSON.parse(fs.readFileSync(new URL(`../src/data/${f}`, import.meta.url), 'utf8'));
const campus = load('campus.json');
const places = buildPlaces(campus, load('guide.json'));
const { polygons, lines } = campusBarriers(campus);
const grid = createGrid(campus.meta.bounds, NAV_CELL_SIZE, polygons, lines);
const mask = reachableMask(grid, campus.meta.spawn);
const placeOf = (id) => {
  const p = places.find((x) => x.id === id);
  p.entrance = entranceFor(grid, mask, p);
  return p;
};

test('科技與工程學院（H207）補進地圖：有入口、是地點', () => {
  const p = placeOf('H207');
  assert.ok(p, 'H207 不是地點');
  assert.ok(p.entrance, 'H207 沒有走得到的入口');
});

test('入口牆的法向朝外', () => {
  for (const id of ['H206', 'H207', 'H208']) {
    const p = placeOf(id);
    const w = entranceWall(p.polys, p.entrance.pos);
    const outside = [w.point[0] + w.out[0] * 1, w.point[1] + w.out[1] * 1];
    assert.equal(p.polys.some((poly) => pointInPolygon(outside, poly)), false, id);
  }
});

test('柱列：在建築外、避開門口，且從入口外面走得到門口', () => {
  const p = placeOf('H207');
  const w = entranceWall(p.polys, p.entrance.pos);
  const posts = colonnadePosts(w);
  assert.ok(posts.length >= 2, `只有 ${posts.length} 根柱子`);
  for (const q of posts) {
    assert.equal(p.polys.some((poly) => pointInPolygon(q, poly)), false, '柱子在建築裡');
    assert.ok(Math.hypot(q[0] - w.point[0], q[1] - w.point[1]) > 2.5, '柱子擋在門口');
  }
  const world = campusColliders(campus, { capsules: postColliders(posts) });
  // 從門口正前方 6 公尺走向門口
  let pos = [p.entrance.pos[0] + w.out[0] * 6, p.entrance.pos[1] + w.out[1] * 6];
  for (let t = 0; t < 6; t += 1 / 60) {
    const d = Math.hypot(p.entrance.pos[0] - pos[0], p.entrance.pos[1] - pos[1]);
    if (d < 0.3) break;
    pos = moveCircle(world, pos, [((p.entrance.pos[0] - pos[0]) / d) * (4 / 60), ((p.entrance.pos[1] - pos[1]) / d) * (4 / 60)], 0.35);
  }
  assert.ok(Math.hypot(p.entrance.pos[0] - pos[0], p.entrance.pos[1] - pos[1]) < 3.5, '走不到門口（按 E 進入的範圍是 3.5 公尺）');
});

test('冷氣機：貼在外牆外側、一樓以上、同一個種子位置固定', () => {
  const b = campus.buildings.find((x) => x.ref === 'H208');
  const spots = acUnitSpots(b.poly, b.height, 0.3);
  assert.ok(spots.length > 10);
  assert.deepEqual(spots, acUnitSpots(b.poly, b.height, 0.3));
  for (const s of spots) {
    assert.ok(s.y > 3.6, '冷氣機掛太低會擋路');
    assert.equal(pointInPolygon(s.p, b.poly), false, '冷氣機在牆裡面');
  }
});

test('美術館門廊：兩側牆擋得住，中間開口走得進去', () => {
  const p = placeOf('H206');
  const w = entranceWall(p.polys, p.entrance.pos);
  const portal = museumPortal(w);
  const world = createColliders({ capsules: portal.colliders });
  // 從開口正前方直直走向牆：不會被側牆擋住
  let pos = [w.point[0] + w.out[0] * 5, w.point[1] + w.out[1] * 5];
  for (let t = 0; t < 2; t += 1 / 60) pos = moveCircle(world, pos, [-w.out[0] * (3 / 60), -w.out[1] * (3 / 60)], 0.35);
  const depth = (pos[0] - w.point[0]) * w.out[0] + (pos[1] - w.point[1]) * w.out[1];
  assert.ok(depth < 0.5, `進不了門廊，停在牆外 ${depth.toFixed(2)} 公尺`);
  // 從側邊撞過去會被擋
  const sideStart = [w.point[0] + w.out[0] * 1.2 + w.along[0] * 5, w.point[1] + w.out[1] * 1.2 + w.along[1] * 5];
  let q = sideStart;
  for (let t = 0; t < 2; t += 1 / 60) q = moveCircle(world, q, [-w.along[0] * (3 / 60), -w.along[1] * (3 / 60)], 0.35);
  const lateral = (q[0] - w.point[0]) * w.along[0] + (q[1] - w.point[1]) * w.along[1];
  assert.ok(lateral > portal.opening / 2, `穿過門廊側牆，到了 ${lateral.toFixed(2)}`);
  assert.equal(insideSolid(world, q), false);
});

test('綜合大樓 1 樓商店街配置：7 大門面比例合為 1、涵蓋真實店家且戶外擺設不擋正門入口', () => {
  const sum = ZONGHE_SHOPS.reduce((s, x) => s + x.span, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9, `比例總和應為 1（實際 ${sum}）`);
  const ids = ZONGHE_SHOPS.map((x) => x.id);
  for (const id of ['saizeriya', 'tsudin', 'starbucks', 'lobby', '7eleven', 'donburi', 'sanshang']) {
    assert.ok(ids.includes(id), `缺少店家 ${id}`);
  }
  const p = placeOf('H201');
  const southWall = entranceWall(p.polys, [127.3, -85]);
  assert.ok(southWall && southWall.len > 50);
  const layout = zongheArcadeLayout(southWall);
  assert.equal(layout.shops.length, ZONGHE_SHOPS.length);
  assert.equal(layout.pylons.length, 2);
  assert.ok(layout.umbrellas.length >= 3);
  // 戶外陽傘、導覽柱與電話亭都不應落在建築內部，也不擋在正門大廳正前方
  const lobbyFront = [layout.lobby.center[0] - southWall.along[0] * 1.5, layout.lobby.center[1] - southWall.along[1] * 1.5];
  for (const u of layout.umbrellas) {
    assert.equal(p.polys.some((poly) => pointInPolygon(u.p, poly)), false, '陽傘不應在建築內');
    assert.ok(Math.hypot(u.p[0] - lobbyFront[0], u.p[1] - lobbyFront[1]) > 3.0, '陽傘不應擋住正門大廳');
  }
});

test('樂智樓 1 樓生活機能配置：涵蓋全家、郵局與學生餐廳，郵筒位於建築外側', () => {
  const sum = LEZHI_SHOPS.reduce((s, x) => s + x.span, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9, `比例總和應為 1（實際 ${sum}）`);
  const ids = LEZHI_SHOPS.map((x) => x.id);
  for (const id of ['familymart', 'post', 'canteen']) {
    assert.ok(ids.includes(id), `缺少店家 ${id}`);
  }
  const p = placeOf('H103');
  const eastWall = entranceWall(p.polys, [35, -5]);
  assert.ok(eastWall && eastWall.len > 35);
  const layout = lezhiArcadeLayout(eastWall);
  assert.equal(layout.shops.length, LEZHI_SHOPS.length);
  assert.equal(p.polys.some((poly) => pointInPolygon(layout.postBox, poly)), false, '郵筒應在建築外側');
});

test('誠大樓（H106）貳樓餐廳立面法向朝東面向師大路', () => {
  const p = placeOf('H106');
  const eastWall = entranceWall(p.polys, [50, 65]);
  assert.ok(eastWall, '應找到誠大樓東側外牆');
  assert.ok(eastWall.out[0] > 0.9, `誠大樓外牆應朝東（+x）面向師大路，目前 out=${eastWall.out}`);
});
