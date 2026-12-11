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
