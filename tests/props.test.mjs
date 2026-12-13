import test from 'node:test';
import assert from 'node:assert/strict';
import { campusProps } from '../src/logic/props.js';

test('步道小物：沿步道兩側交替擺、不放在不能放的地方、彼此至少隔 6 公尺、面向步道', () => {
  const roads = [{ kind: 'footway', width: 2, line: [[0, 0], [100, 0]] }, { kind: 'primary', width: 16, line: [[0, 50], [100, 50]] }];
  const props = campusProps(roads, ([x]) => x < 70, () => true);
  assert.ok(props.length >= 3);
  for (const p of props) {
    assert.ok(p.p[0] < 70, '放到不能放的地方');
    assert.ok(Math.abs(Math.abs(p.p[1]) - 2) < 0.01, '離步道中心線 路寬/2＋1');
    const facing = [Math.sin(p.heading), Math.cos(p.heading)];
    assert.ok(facing[1] * -Math.sign(p.p[1]) > 0.99, '沒有面向步道');
  }
  assert.ok(props.some((p) => p.p[1] > 0) && props.some((p) => p.p[1] < 0), '左右交替');
  assert.ok(props.every((p) => p.p[1] !== 50), '大馬路不放');
  for (let i = 1; i < props.length; i++) assert.ok(Math.hypot(props[i].p[0] - props[i - 1].p[0], props[i].p[1] - props[i - 1].p[1]) >= 6);
});

test('腳踏車停車架：在門口旁、往外、整排都放得下', async () => {
  const { bikeRackSpots } = await import('../src/logic/props.js');
  // 入口在 (0,0) 面向 +z 的建築（facing=0），往外是 -z
  const spots = bikeRackSpots([{ pos: [0, 0], facing: 0 }], ([x, z]) => z < -1 && x > -20);
  assert.equal(spots.length, 1);
  assert.ok(Math.abs(spots[0].p[1] + 3) < 0.01, '應該在門外 3 公尺');
  assert.ok(Math.abs(spots[0].p[0]) >= 5, '不擋門口');
  assert.equal(bikeRackSpots([{ pos: [0, 0], facing: 0 }], () => false).length, 0);
});

test('行道樹：路邊人行道上的才放樹穴，草地裡、離路太遠、在路面上的不放', async () => {
  const { streetTrees } = await import('../src/logic/props.js');
  const roads = [{ kind: 'secondary', width: 14, line: [[0, 0], [100, 0]] }];
  const areas = [{ kind: 'park', poly: [[60, 5], [90, 5], [90, 30], [60, 30]] }];
  const out = streetTrees([[10, 9], [70, 9], [10, 30], [10, 2]], roads, areas);
  assert.deepEqual(out, [[10, 9]]);
});

test('草地邊緣灌木：只種在靠近建築那一側的草地邊、往草地內、不擋門口', async () => {
  const { hedgeSpots } = await import('../src/logic/props.js');
  const building = [[0, 0], [20, 0], [20, 10], [0, 10]];
  const lawn = [[-5, 13], [25, 13], [25, 40], [-5, 40]]; // 草地在建築北邊，中間隔 3 公尺鋪面
  const spots = hedgeSpots([building], [lawn], [[10, 12]]);
  assert.ok(spots.length > 5);
  for (const s of spots) {
    assert.ok(s.p[1] > 13 && s.p[0] > -5 && s.p[0] < 25, `應該在草地裡 ${s.p}`);
    assert.ok(Math.hypot(s.p[0] - 10, s.p[1] - 12) >= 5, '擋到門口');
  }
  assert.ok(spots.filter((s) => s.p[1] < 14.5).length >= spots.length * 0.7, '大多數沿著靠建築的那一邊');
  assert.ok(spots.every((s) => s.p[1] < 25), '離建築太遠的草地邊不種');
});

test('clearTrees：使用者指定範圍內的樹拿掉，其他不動', async () => {
  const { clearTrees } = await import('../src/logic/props.js');
  const trees = [[0, 0], [3, 0], [10, 0]];
  assert.deepEqual(clearTrees(trees, [{ center: [1, 0], radius: 2.5 }]), [[10, 0]]);
  assert.deepEqual(clearTrees(trees), trees);
});

test('校園資料：科工 TD 區入口前的樹拿掉、展示車不壓到建築', async () => {
  const fs = await import('node:fs');
  const { clearTrees } = await import('../src/logic/props.js');
  const { pointInPolygon } = await import('../src/logic/geometry.js');
  const campus = JSON.parse(fs.readFileSync(new URL('../src/data/campus.json', import.meta.url)));
  const styles = JSON.parse(fs.readFileSync(new URL('../src/data/styles.json', import.meta.url)));
  const left = clearTrees(campus.trees, styles.showcase.clearTrees);
  assert.equal(campus.trees.length - left.length, 3);
  for (const car of styles.showcase.cars) {
    const [x, z] = car.p;
    const fx = Math.sin(car.heading) * 2.3;
    const fz = Math.cos(car.heading) * 2.3;
    const sx = Math.cos(car.heading); // 車子本地 +x 在世界的方向
    const sz = -Math.sin(car.heading);
    const pts = [[x + fx, z + fz], [x - fx, z - fz], [x, z]];
    for (const k of [-3.0, 1.5]) for (const [px, pz] of [...pts]) pts.push([px + sx * k, pz + sz * k]); // 地墊兩側（含拆下來的零件）
    for (const q of pts) {
      assert.ok(!campus.buildings.some((b) => pointInPolygon(q, b.poly)), `${car.kind} 壓到建築`);
    }
  }
});

test('lawnCurbs：沿草地邊緣、步道穿過的地方斷開', async () => {
  const { lawnCurbs } = await import('../src/logic/props.js');
  const lawn = [[0, 0], [10, 0], [10, 10], [0, 10]];
  assert.equal(lawnCurbs([lawn], []).length, 4);
  const path = { line: [[5, -3], [5, 13]], width: 2 }; // 南北穿過草地
  const segs = lawnCurbs([lawn], [path]);
  assert.equal(segs.length, 6, '上下兩條邊各斷成兩段');
  for (const s of segs) for (const p of [s.a, s.b]) assert.ok(Math.abs(p[0] - 5) >= 1.3 - 1e-9, '斷口留出步道寬度');
});

test('clearOfRoads：路面（含步道）和路緣外 clearance 內都不行，地下道不算', async () => {
  const { clearOfRoads } = await import('../src/logic/props.js');
  const free = clearOfRoads([{ kind: 'footway', width: 2, line: [[0, 0], [10, 0]] }, { kind: 'footway', width: 2, tunnel: true, line: [[0, 20], [10, 20]] }], 0.5);
  assert.equal(free([5, 0]), false);
  assert.equal(free([5, 1.4]), false);
  assert.equal(free([5, 1.6]), true);
  assert.equal(free([5, 20]), true);
});

test('shouldHideTreeCanopy：只有鏡頭真正鑽進樹冠內部才隱藏，角色靠近或一般經過不消失', async () => {
  const { shouldHideTreeCanopy } = await import('../src/logic/props.js');
  // 鏡頭離樹 2.5～4 公尺（一般走路經過樹旁）：不應隱藏
  assert.equal(shouldHideTreeCanopy([10, 10], { x: 12.5, y: 2.8, z: 10 }), false);
  assert.equal(shouldHideTreeCanopy([10, 10], { x: 11.8, y: 2.8, z: 10 }), false);
  // 鏡頭低於樹冠或高於樹冠（俯瞰）：不應隱藏
  assert.equal(shouldHideTreeCanopy([10, 10], { x: 10.5, y: 1.2, z: 10 }), false);
  assert.equal(shouldHideTreeCanopy([10, 10], { x: 10.5, y: 7.5, z: 10 }), false);
  // 鏡頭本體真正卡進樹冠球心內部（< 1.45m 且在樹冠高度層）：暫時隱藏樹冠避免擋死畫面
  assert.equal(shouldHideTreeCanopy([10, 10], { x: 10.8, y: 3.5, z: 10 }), true);
});

test('tidyTrees：將咬進車道邊緣的行道樹推回人行道，並剔除車道正中央、斑馬線與宿舍內異常樹', async () => {
  const fs = await import('node:fs');
  const { tidyTrees } = await import('../src/logic/props.js');
  const { pointInPolygon } = await import('../src/logic/geometry.js');
  const campus = JSON.parse(fs.readFileSync(new URL('../src/data/campus.json', import.meta.url)));
  const dormRing = campus.meta.campusRings[2];
  const cleaned = tidyTrees(campus.trees, campus.roads, { crossings: campus.crossings, excludePolys: [dormRing] });
  assert.ok(cleaned.length > 400);
  // 驗證整理後所有樹都不在主要／次要車道（primary/secondary/tertiary/service）的半寬以內、不在宿舍區內、也不在斑馬線上
  const carRoads = campus.roads.filter((r) => !r.tunnel && ['primary', 'secondary', 'tertiary', 'service'].includes(r.kind));
  for (const [tx, tz] of cleaned) {
    assert.equal(pointInPolygon([tx, tz], dormRing), false, '宿舍區內不應有樹');
    for (const cw of campus.crossings) {
      const dx = tx - cw.p[0];
      const dz = tz - cw.p[1];
      const u = dx * cw.dir[0] + dz * cw.dir[1];
      const v = dx * -cw.dir[1] + dz * cw.dir[0];
      assert.ok(Math.abs(u) >= (cw.width ?? 3.6) / 2 + 1.0 || Math.abs(v) >= (cw.length ?? 8) / 2 + 1.0, '樹不應種在斑馬線上');
    }
    for (const r of carRoads) {
      for (let i = 0; i < r.line.length - 1; i++) {
        const [x1, z1] = r.line[i];
        const [x2, z2] = r.line[i + 1];
        const dx = x2 - x1;
        const dz = z2 - z1;
        const L2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((tx - x1) * dx + (tz - z1) * dz) / L2));
        const d = Math.hypot(tx - (x1 + t * dx), tz - (z1 + t * dz));
        assert.ok(d >= r.width / 2 + 0.35, `樹 [${tx.toFixed(1)}, ${tz.toFixed(1)}] 仍壓在道路 ${r.name ?? r.kind} 上 (d=${d.toFixed(2)})`);
      }
    }
  }
});
