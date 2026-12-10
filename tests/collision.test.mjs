import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  createColliders, moveCircle, blocked, insideSolid, post, boxCapsule, campusColliders, campusBarriers, roomColliders,
} from '../src/logic/collision.js';
import { pointInPolygon } from '../src/logic/geometry.js';

const R = 0.35;
// 10×10 的方形建築，x、z 都在 0～10
const square = [[0, 0], [10, 0], [10, 10], [0, 10]];
const world = createColliders({ polygons: [square] });

/** 每格走一小步，模擬按住方向鍵 */
function walk(w, start, dir, speed, seconds, dynamic = []) {
  let p = start;
  for (let t = 0; t < seconds; t += 1 / 60) p = moveCircle(w, p, [dir[0] * speed / 60, dir[1] * speed / 60], R, dynamic);
  return p;
}

test('正面撞牆會停在牆外一個半徑的位置', () => {
  const p = walk(world, [-5, 5], [1, 0], 4, 3);
  assert.ok(Math.abs(p[0] - -R) < 0.01, `停在 x=${p[0]}`);
  assert.ok(Math.abs(p[1] - 5) < 1e-6);
});

test('斜著撞牆會沿牆滑動', () => {
  const p = walk(world, [-3, 2], [Math.SQRT1_2, Math.SQRT1_2], 4, 1);
  assert.ok(p[0] <= -R + 0.01, '不能進牆');
  assert.ok(p[1] > 2 + 2.5, `沒有沿牆滑動：z=${p[1]}`);
});

test('從緊貼牆線的位置斜著往牆走，會沿牆滑動而不是卡住（行政大樓入口的情況）', () => {
  for (const poly of [square, [...square].reverse()]) {
    const w = createColliders({ polygons: [poly] });
    const start = [5, -0.003]; // 幾乎在下緣牆線上
    const p = walk(w, start, [0.89, 0.45], 4, 1);
    assert.equal(insideSolid(w, p), false, '跑進建築裡');
    assert.ok(p[0] > 7, `沒有沿牆滑動，停在 ${p}`);
    assert.ok(p[1] <= -R + 0.01, `和牆重疊：z=${p[1]}`);
  }
});

test('一步跨很大也穿不過薄牆', () => {
  const thin = createColliders({ lines: [{ line: [[0, -10], [0, 10]], r: 0.05 }] });
  const p = moveCircle(thin, [-1, 0], [5, 0], R);
  assert.ok(p[0] < 0, `穿牆到 x=${p[0]}`);
  const p2 = moveCircle(world, [-1, 5], [30, 0], R);
  assert.ok(p2[0] < 0, `穿過建築到 x=${p2[0]}`);
});

test('跑到牆角不會卡進去', () => {
  const p = walk(world, [-3, -3], [Math.SQRT1_2, Math.SQRT1_2], 7, 2);
  assert.equal(insideSolid(world, p), false);
  assert.ok(Math.hypot(p[0], p[1]) >= R - 0.01, `離角落 ${Math.hypot(p[0], p[1])}`);
});

test('樹、燈桿是圓柱，撞到會繞開', () => {
  const tree = createColliders({ capsules: [post([5, 0], 0.25)] });
  const stopped = walk(tree, [0, 0], [1, 0], 4, 2);
  assert.ok(stopped[0] < 5 - 0.25 - R + 0.01, `穿過樹幹到 x=${stopped[0]}`);
  // 稍微偏一點就會被推到旁邊繞過去
  const around = walk(tree, [0, 0.2], [1, 0], 4, 3);
  assert.ok(around[0] > 6, `沒有繞過去：x=${around[0]}`);
});

test('會動的障礙（車子）也擋得住', () => {
  const empty = createColliders({});
  const car = boxCapsule([5, 0], Math.PI / 2, 4.6, 1.8); // 車頭朝 +x
  assert.ok(Math.abs(car.bx - car.ax - 2.8) < 1e-9);
  const p = walk(empty, [0, 0], [1, 0], 4, 3, [car]);
  assert.ok(p[0] < 5 - 2.3 - R + 0.01, `穿過車子到 x=${p[0]}`);
});

test('沒有障礙時照常移動', () => {
  const p = moveCircle(world, [-5, -5], [1, 0.5], R);
  assert.deepEqual(p.map((v) => +v.toFixed(6)), [-4, -4.5]);
});

test('空間索引只回傳附近的東西，但碰撞結果和不用索引一樣', () => {
  const posts = [];
  for (let i = 0; i < 200; i++) posts.push(post([(i % 20) * 5, Math.floor(i / 20) * 5], 0.3));
  const indexed = createColliders({ capsules: posts }, 8);
  const flat = createColliders({ capsules: posts }, 1e6);
  for (let k = 0; k < 50; k++) {
    const start = [k * 1.7 % 95, (k * 3.1) % 45];
    const a = walk(indexed, start, [0.6, 0.8], 5, 0.5);
    const b = walk(flat, start, [0.6, 0.8], 5, 0.5);
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-9, `${start}`);
  }
});

test('室內：走不出房間、穿不過家具', () => {
  const desk = [[-1, -0.5], [1, -0.5], [1, 0.5], [-1, 0.5]];
  const room = roomColliders([desk], { minX: -5, maxX: 5, minZ: -4, maxZ: 4 });
  const wall = walk(room, [0, -2], [0, -1], 3, 3);
  assert.ok(wall[1] >= -4 + R - 0.01, `走出房間到 z=${wall[1]}`);
  const p = walk(room, [0, -2], [0, 1], 3, 3);
  assert.ok(p[1] <= -0.5 - R + 0.01, `穿過桌子到 z=${p[1]}`);
});

// ---------- 真實校園資料 ----------
const campus = JSON.parse(fs.readFileSync(new URL('../src/data/campus.json', import.meta.url), 'utf8'));
const campusWorld = campusColliders(campus);

test('出生點沒有卡在任何障礙物裡', () => {
  assert.equal(blocked(campusWorld, campus.meta.spawn, R), false);
});

test('校園資料：建築、水池、圍牆、樹、路燈、號誌都有碰撞', () => {
  const { polygons, lines } = campusBarriers(campus);
  assert.ok(polygons.length >= campus.buildings.length + 1, '水池沒有算進去');
  assert.equal(lines.length, campus.barriers.length);
  const posts = campus.trees.length + campus.lamps.length + campus.signals.length;
  assert.ok(campusWorld.count > posts + 4000, `障礙物只有 ${campusWorld.count} 個`);
});

test('往每棟校內建築直直走過去都會被外牆擋下', () => {
  for (const b of campus.buildings.filter((x) => x.campus)) {
    const xs = b.poly.map((p) => p[0]);
    const zs = b.poly.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    // 從建築外 6 公尺處，朝中心衝刺 5 秒
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const start = [dx > 0 ? Math.min(...xs) - 6 : dx < 0 ? Math.max(...xs) + 6 : cx, dz > 0 ? Math.min(...zs) - 6 : dz < 0 ? Math.max(...zs) + 6 : cz];
      if (blocked(campusWorld, start, R)) continue;
      const end = walk(campusWorld, start, [dx, dz], 7, 5);
      assert.equal(pointInPolygon(end, b.poly), false, `${b.name ?? b.id} 從 ${start} 走進去了`);
    }
  }
});

test('每個建築入口都站得住：被牆推開後離門口不到 1 公尺（按 E 進入的範圍是 3.5 公尺）', async () => {
  const { buildPlaces, entranceFor } = await import('../src/logic/places.js');
  const { createGrid, reachableMask, NAV_CELL_SIZE } = await import('../src/logic/nav.js');
  const guide = JSON.parse(fs.readFileSync(new URL('../src/data/guide.json', import.meta.url), 'utf8'));
  const { polygons, lines } = campusBarriers(campus);
  const grid = createGrid(campus.meta.bounds, NAV_CELL_SIZE, polygons, lines);
  const mask = reachableMask(grid, campus.meta.spawn);
  for (const place of buildPlaces(campus, guide)) {
    const e = entranceFor(grid, mask, place);
    const p = moveCircle(campusWorld, e.pos, [0, 0], R);
    assert.equal(insideSolid(campusWorld, p), false, place.name);
    assert.ok(Math.hypot(p[0] - e.pos[0], p[1] - e.pos[1]) < 1, `${place.name} 門口被擋住`);
  }
});

test('校門：加上門柱與伸縮門後，從和平東路走得進校門', async () => {
  const { findGate, gateFixtures } = await import('../src/logic/gate.js');
  const gate = findGate(campus.buildings, campus.meta.spawn);
  const fx = gateFixtures(gate);
  const extra = [...fx.pillars.map((p) => post(p, fx.pillarSize / 2 + 0.15)), boxCapsule(fx.folded.center, Math.atan2(gate.along[0], gate.along[1]), fx.folded.len + 0.5, 0.5)];
  const w = campusColliders(campus, { capsules: extra });
  const start = [gate.center[0] + gate.out[0] * 6, gate.center[1] + gate.out[1] * 6];
  assert.equal(blocked(w, start, R), false, '門外的起點被擋住');
  const end = walk(w, start, [-gate.out[0], -gate.out[1]], 4, 4);
  const inward = -((end[0] - gate.center[0]) * gate.out[0] + (end[1] - gate.center[1]) * gate.out[1]);
  assert.ok(inward > 5, `只走到門內 ${inward.toFixed(1)} 公尺`);
  // 門柱本身擋得住
  const p = fx.pillars[0];
  const hit = walk(w, [p[0] + gate.out[0] * 4, p[1] + gate.out[1] * 4], [-gate.out[0], -gate.out[1]], 4, 3);
  assert.ok(Math.hypot(hit[0] - p[0], hit[1] - p[1]) >= fx.pillarSize / 2 + R, '穿過門柱');
});
