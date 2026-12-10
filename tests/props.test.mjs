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
