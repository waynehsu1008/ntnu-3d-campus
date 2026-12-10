import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildPlanFloor, planRects, planObstacles, doorInside, doorOutside, roomAt, corridorStyles, styleAt } from '../src/logic/planfloor.js';
import { createGrid, findPath, isWalkable } from '../src/logic/nav.js';
import { createColliders, moveCircle, blocked } from '../src/logic/collision.js';

const plans = JSON.parse(fs.readFileSync(new URL('../src/data/plans.json', import.meta.url), 'utf8'));
const allFloors = Object.entries(plans.buildings).flatMap(([id, b]) => Object.entries(b.floors).map(([k, f]) => ({ id, k, f })));

test('平面圖資料：每層都有出生點、比例，矩形種類合法、座標合理', () => {
  assert.ok(allFloors.length >= 15, `只有 ${allFloors.length} 層`);
  for (const { id, k, f } of allFloors) {
    assert.ok(f.s > 0.02 && f.s < 0.1, `${id} ${k} 比例 ${f.s}`);
    assert.equal(f.spawn.length, 2);
    for (const r of f.rects) {
      assert.ok('RCSEWV'.includes(r[0]), `${id} ${k} 種類 ${r[0]}`);
      assert.ok(r[3] > r[1] && r[4] > r[2], `${id} ${k} ${r[5] || r[6] || r[0]} 寬或高是 0`);
    }
  }
});

test('出生點在走廊上，不在牆或家具裡', () => {
  for (const { id, k, f } of allFloors) {
    const L = buildPlanFloor(f);
    const { rects } = planRects(f);
    assert.ok(rects.some((r) => r.kind === 'C' && L.spawn[0] > r.x0 && L.spawn[0] < r.x1 && L.spawn[1] > r.z0 && L.spawn[1] < r.z1), `${id} ${k} 出生點不在走廊`);
    const world = createColliders(planObstacles(L));
    assert.equal(blocked(world, L.spawn, 0.3), false, `${id} ${k} 出生點卡住`);
  }
});

test('每一間有名稱的房間都有門，而且從出生點走得進去', () => {
  for (const { id, k, f } of allFloors) {
    const L = buildPlanFloor(f);
    const named = L.rects.filter((r) => r.kind === 'R' && (r.code || r.name));
    const obs = planObstacles(L);
    const grid = createGrid(L.bounds, 0.2, obs.polygons, obs.lines);
    for (const r of named) {
      const door = L.doors.find((d) => d.rect === r.id);
      assert.ok(door, `${id} ${k} ${r.code || r.name} 沒有門`);
      const goal = doorInside(door, 0.6);
      const path = findPath(grid, L.spawn, goal);
      assert.ok(path, `${id} ${k} 走不到 ${r.code || r.name}`);
      const end = path.at(-1);
      assert.ok(Math.hypot(end[0] - goal[0], end[1] - goal[1]) < 0.5, `${id} ${k} ${r.code || r.name} 只走到 ${end}`);
    }
  }
});

test('門真的開著：用碰撞從門外走到門內不會被牆擋住', () => {
  for (const { id, k, f } of allFloors) {
    const L = buildPlanFloor(f);
    const world = createColliders(planObstacles(L));
    for (const d of L.doors) {
      let p = doorOutside(d, 0.9);
      if (blocked(world, p, 0.3)) continue; // 門外剛好是樓梯或家具（另一個測試保證走得到）
      const goal = doorInside(d, 0.9);
      for (let t = 0; t < 2; t += 1 / 60) {
        const dist = Math.hypot(goal[0] - p[0], goal[1] - p[1]);
        if (dist < 0.05) break;
        const step = Math.min(dist, 2 / 60);
        p = moveCircle(world, p, [((goal[0] - p[0]) / dist) * step, ((goal[1] - p[1]) / dist) * step], 0.3);
      }
      assert.ok(Math.hypot(goal[0] - p[0], goal[1] - p[1]) < 0.4, `${id} ${k} ${d.label} 的門走不過去`);
    }
  }
});

test('牆擋得住：從走廊直直撞向沒有門的房間牆壁不會穿過去', () => {
  const L = buildPlanFloor(plans.buildings.H208.floors['2']);
  const world = createColliders(planObstacles(L));
  const r = L.rects.find((x) => x.code === 'TC219');
  const door = L.doors.find((d) => d.rect === r.id);
  // 從走廊、離門 3 公尺的地方往房間裡衝
  let p = [door.x + door.n[0] * 0.8 + (door.n[1] ? 3 : 0), door.z + door.n[1] * 0.8 + (door.n[0] ? 3 : 0)];
  const before = roomAt(L, p);
  for (let t = 0; t < 2; t += 1 / 60) p = moveCircle(world, p, [-door.n[0] * (4 / 60), -door.n[1] * (4 / 60)], 0.3);
  assert.equal(before, null);
  assert.notEqual(roomAt(L, p)?.id, r.id, '穿牆進了 TC219');
});

test('同名的房間（TD405 兩塊）之間不隔牆；家具不擋門口', () => {
  const L = buildPlanFloor(plans.buildings.H207.floors.TD4);
  const parts = L.rects.filter((r) => r.code === 'TD405');
  assert.equal(parts.length, 2);
  for (const f of L.furniture) {
    for (const d of L.doors) {
      const inner = doorInside(d, 0.6);
      const inside = Math.abs(inner[0] - f.x) < f.w / 2 + 0.3 && Math.abs(inner[1] - f.z) < f.d / 2 + 0.3;
      assert.equal(inside, false, `${d.label} 門口被家具擋住`);
    }
  }
  assert.equal(isWalkable(createGrid(L.bounds, 0.2, planObstacles(L).polygons, planObstacles(L).lines), L.spawn), true);
});

test('走廊那面的牆有標方向（face 指向走廊），走廊樣式依照片設定', () => {
  const styles = JSON.parse(fs.readFileSync(new URL('../src/data/styles.json', import.meta.url), 'utf8'));
  assert.equal(styles.buildings.H207.interior.corridor, 'mixed');
  assert.equal(styles.buildings.H208.interior.corridor, 'white');
  for (const [id, b] of Object.entries(plans.buildings)) {
    for (const [fl, floor] of Object.entries(b.floors)) {
      const L = buildPlanFloor(floor);
      const faced = L.walls.filter((w) => w.face);
      assert.ok(faced.length > 0, `${id} ${fl} 沒有朝走廊的牆`);
      for (const w of faced) {
        // 走廊自己的外牆緊貼走廊（0.15 m 內），房間的牆與走廊之間可能有描圖縫（0.6 m 內）
        const at = (k) => [(w.a[0] + w.b[0]) / 2 + w.face[0] * k, (w.a[1] + w.b[1]) / 2 + w.face[1] * k];
        const inC = (m) => L.rects.some((r) => r.kind === 'C' && m[0] >= r.x0 - 0.01 && m[0] <= r.x1 + 0.01 && m[1] >= r.z0 - 0.01 && m[1] <= r.z1 + 0.01);
        const m = at(0.6);
        assert.ok(inC(at(0.15)) || inC(m),
          `${id} ${fl} 牆 (${m.map((v) => v.toFixed(1))}) 的 face 沒有指向走廊`);
      }
    }
  }
});

test('科工大樓走廊兩種樣式混搭：同一層兩種都有、每層搭配不同、結果固定', () => {
  const floors = Object.entries(plans.buildings.H207.floors);
  const patterns = new Set();
  for (const [key, floor] of floors) {
    const L = buildPlanFloor(floor);
    const st = corridorStyles(L, 'mixed', `H207|${key}`);
    const cs = L.rects.filter((r) => r.kind === 'C');
    assert.equal(st.size, cs.length);
    if (cs.length > 1) assert.equal(new Set(st.values()).size, 2, `${key} 只有一種樣式`);
    assert.deepEqual([...st], [...corridorStyles(L, 'mixed', `H207|${key}`)], '同樣條件要得到同樣結果');
    patterns.add([...st.values()].join(','));
    // 走廊裡任一點都查得到樣式
    const c = cs[0];
    assert.ok(['white', 'wood'].includes(styleAt(L, st, [(c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2])));
  }
  assert.ok(patterns.size > 1, '每層都一樣');
  const one = buildPlanFloor(plans.buildings.H208.floors['1']);
  assert.ok([...corridorStyles(one, 'white').values()].every((v) => v === 'white'));
});
