import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { doorFromSpec, wallNear, osmDoorsFor } from '../src/logic/entrances.js';
import { buildPlaces } from '../src/logic/places.js';
import { styleFor } from '../src/logic/styles.js';
import { createGrid, reachableMask, NAV_CELL_SIZE } from '../src/logic/nav.js';
import { campusBarriers, campusColliders, blocked } from '../src/logic/collision.js';
import { pointInPolygon } from '../src/logic/geometry.js';
import { planRects } from '../src/logic/planfloor.js';
import { applyPassages } from '../src/logic/passages.js';
import { isWalkable } from '../src/logic/nav.js';

const load = (f) => JSON.parse(fs.readFileSync(new URL(`../src/data/${f}`, import.meta.url), 'utf8'));
const campus = load('campus.json');
const styles = load('styles.json');
// 跟 main.js 一樣：穿廊一樓挑空
Object.assign(campus, applyPassages(campus, styles.passages));
const plans = load('plans.json');
const places = buildPlaces(campus, load('guide.json'));
const { polygons, lines } = campusBarriers(campus);
const grid = createGrid(campus.meta.bounds, NAV_CELL_SIZE, polygons, lines);
const mask = reachableMask(grid, campus.meta.spawn);
const withDoors = places.filter((p) => styleFor(p.id, styles).doors);

test('指定的入口都貼在外牆外、走得到，進門的樓層在平面圖裡', () => {
  assert.ok(withDoors.length >= 2);
  for (const p of withDoors) {
    for (const d of styleFor(p.id, styles).doors) {
      const e = doorFromSpec(p.polys, d.near, grid, mask);
      assert.ok(e, `${d.name} 找不到走得到的門外位置`);
      assert.ok(Math.hypot(e.pos[0] - e.wall[0], e.pos[1] - e.wall[1]) < 4, `${d.name} 離牆太遠`);
      assert.ok(Math.hypot(e.wall[0] - d.near[0], e.wall[1] - d.near[1]) < 3, `${d.name} 貼到的牆離指定位置太遠`);
      assert.equal(p.polys.some((poly) => pointInPolygon(e.pos, poly)), false, `${d.name} 在建築裡`);
      const floor = plans.buildings[p.id]?.floors[d.floor];
      assert.ok(floor, `${d.name} 的樓層 ${d.floor} 不在平面圖裡`);
      if (d.spawn) {
        const { rects, toMeters } = planRects(floor);
        const s = toMeters(...d.spawn);
        assert.ok(rects.some((r) => r.kind === 'C' && s[0] > r.x0 && s[0] < r.x1 && s[1] > r.z0 && s[1] < r.z1), `${d.name} 的出生點不在走廊`);
      }
    }
  }
});

test('科工大樓大門在西側（面向羅馬廣場），TD 區入口在東南側；機械大樓正門在南側、側門在北側', () => {
  const door = (id, i) => {
    const p = places.find((x) => x.id === id);
    return doorFromSpec(p.polys, styleFor(id, styles).doors[i].near, grid, mask);
  };
  const main = door('H207', 0);
  assert.ok(main.out[0] < -0.8, '科工大門不是朝西');
  assert.ok(main.pos[0] < 180, `科工大門在 x=${main.pos[0]}`);
  const td = door('H207', 1);
  assert.ok(td.out[1] > 0.8 && td.pos[0] > 205, 'TD 區入口不在東南側');
  const south = door('H208', 0);
  assert.ok(south.out[1] > 0.8 && south.pos[1] > -90, '機械大樓正門不在南側');
  const north = door('H208', 1);
  assert.ok(north.out[1] < -0.8, '機械大樓側門不在北側');
});

test('貼牆：法向朝外', () => {
  const p = places.find((x) => x.id === 'H207');
  const w = wallNear(p.polys, [170, -155]);
  assert.ok(w.out[0] < 0);
});

const osm = load('entrances.json');

test('OSM 入口：保留授權標示，每個用到的入口都在門外走得到的位置', () => {
  assert.match(osm.meta.attribution, /OpenStreetMap/);
  let used = 0;
  for (const p of places) {
    if (styleFor(p.id, styles).doors) continue;
    for (const d of osmDoorsFor(p, osm.entrances, places)) {
      used++;
      const e = doorFromSpec(p.polys, d.near, grid, mask);
      assert.ok(e, `${d.name} 找不到走得到的門外位置`);
      assert.ok(Math.hypot(e.pos[0] - e.wall[0], e.pos[1] - e.wall[1]) < 4, `${d.name} 離牆太遠`);
      assert.equal(p.polys.some((poly) => pointInPolygon(e.pos, poly)), false, `${d.name} 在建築裡`);
    }
  }
  assert.ok(used >= 10, `只用到 ${used} 個 OSM 入口`);
});

test('圖書館正門在北側弧面（OSM 主入口），不是南側', () => {
  const lib = places.find((x) => x.id === 'H202');
  const [d] = osmDoorsFor(lib, osm.entrances, places);
  const e = doorFromSpec(lib.polys, d.near, grid, mask);
  assert.ok(e.out[1] < -0.8, '圖書館正門不是朝北');
  assert.ok(e.pos[1] < -130, `圖書館正門在 z=${e.pos[1]}`);
});

test('OSM 入口：有主入口只用主入口；兩棟相連處的門不算任何一棟的', () => {
  const sq = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  const a = { id: 'A', name: '甲樓', polys: [sq(0, 0, 10, 10)] };
  const b = { id: 'B', name: '乙樓', polys: [sq(10, 0, 20, 10)] };
  const pts = [
    { id: 1, p: [5, 10.5], kind: 'yes' },
    { id: 2, p: [0, 5], kind: 'main' },
    { id: 3, p: [10, 5], kind: 'yes' }, // 甲乙相連處
    { id: 4, p: [15, 30], kind: 'main' }, // 太遠
  ];
  assert.deepEqual(osmDoorsFor(a, pts, [a, b]).map((d) => d.near), [[0, 5]]);
  const bd = osmDoorsFor(b, pts, [a, b]);
  assert.equal(bd.length, 0);
  const noMain = osmDoorsFor(a, pts.filter((e) => e.kind === 'yes'), [a, b]);
  assert.deepEqual(noMain.map((d) => d.name), ['甲樓']);
});

test('穿廊與羅馬廣場柱廊：一樓走得過去、柱子擋路，機械大樓北側入口就在穿廊下的樓梯口', () => {
  const open = campus.buildings.filter((b) => b.open);
  assert.equal(open.length, 7, '科工與機械穿廊 2 塊＋羅馬廣場東西兩側柱廊 5 塊');
  for (const b of open) assert.ok(b.parts[0].minH >= 3, '二樓樓板或頂蓋要在頭頂上');
  // 羅馬廣場大外框為 plaza，不與內部幾何草坪重疊成整片綠地
  const roman = campus.areas.find((a) => a.id === 'w592227591');
  assert.equal(roman?.kind, 'plaza');
  // 穿廊底下走得到
  assert.ok(isWalkable(grid, [186, -130]) && isWalkable(grid, [187, -124]));
  const col = campusColliders(campus, { trees: [], lamps: [], signals: [] });
  for (const p of campus.pillars) assert.equal(blocked(col, p, 0.3), true, `柱子 ${p} 沒有擋路`);
  assert.equal(blocked(col, [186.5, -130], 0.3), false, '穿廊底下被擋住');
  const h208 = places.find((x) => x.id === 'H208');
  const north = doorFromSpec(h208.polys, styleFor('H208', styles).doors[1].near, grid, mask);
  assert.ok(Math.hypot(north.pos[0] - 189, north.pos[1] + 119.5) < 1.2, `北側入口跑到 ${north.pos}`);
});
