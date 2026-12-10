import test from 'node:test';
import assert from 'node:assert/strict';
import { moveHeading, shouldFollow, followYaw, turnToward } from '../src/logic/camera.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const close = (a, b, eps = 1e-6) => Math.abs(wrap(a - b)) < eps;

/** 模擬按住方向鍵 seconds 秒：回傳角色總共轉了幾度、最後走的方向、鏡頭轉了幾度 */
function hold(mx, mz, seconds, { follow = shouldFollow } = {}) {
  let cam = Math.PI; // 鏡頭在角色南邊（-z），往北看
  let yaw = 0; // 角色面向北（+z）
  let turned = 0;
  let camTurn = 0;
  let heading = null;
  for (let t = 0; t < seconds; t += 1 / 60) {
    heading = moveHeading(cam, mx, mz);
    const ny = turnToward(yaw, heading, 1 / 60);
    turned += Math.abs(wrap(ny - yaw));
    yaw = ny;
    if (follow({ mx, mz })) {
      const nc = followYaw(cam, yaw, 1 / 60);
      camTurn += Math.abs(wrap(nc - cam));
      cam = nc;
    }
  }
  return { turnedDeg: (turned * 180) / Math.PI, camDeg: (camTurn * 180) / Math.PI, heading, yaw };
}

test('方向鍵照鏡頭方向換算：前、後、左、右', () => {
  const cam = Math.PI; // 鏡頭在南邊往北看
  assert.ok(close(moveHeading(cam, 0, 1), 0)); // 前 → 北
  assert.ok(close(moveHeading(cam, 0, -1), Math.PI)); // 後 → 南
  assert.ok(close(moveHeading(cam, 1, 0), -Math.PI / 2)); // 右 → x 負向（three.js 由上往下看時鏡頭往 +z 看，右手邊是 -x）
  assert.ok(close(moveHeading(cam, -1, 0), Math.PI / 2));
  assert.equal(moveHeading(cam, 0, 0), null);
});

test('只按前進或自動走路時鏡頭才跟到背後', () => {
  assert.equal(shouldFollow({ mz: 1 }), true);
  assert.equal(shouldFollow({ autoWalk: true }), true);
  assert.equal(shouldFollow({ mz: -1 }), false);
  assert.equal(shouldFollow({ mx: 1 }), false);
  assert.equal(shouldFollow({ mx: 1, mz: 1 }), false);
  assert.equal(shouldFollow({}), false);
});

test('按住後退 3 秒：角色轉身一次（180°）就直直走，不會原地打轉', () => {
  const r = hold(0, -1, 3);
  assert.ok(r.turnedDeg < 185, `轉了 ${r.turnedDeg.toFixed(0)}°`);
  assert.ok(close(r.heading, Math.PI, 1e-3), '方向跑掉了');
  // 舊做法（不管按什麼鏡頭都跟）會一直轉
  const old = hold(0, -1, 3, { follow: () => true });
  assert.ok(old.turnedDeg > 360, `舊做法只轉了 ${old.turnedDeg.toFixed(0)}°，測試沒抓到問題`);
});

test('按住右鍵 5 秒：轉 90° 後直直往右走，不會繞圈', () => {
  const r = hold(1, 0, 5);
  assert.ok(r.turnedDeg < 95, `轉了 ${r.turnedDeg.toFixed(0)}°`);
  assert.equal(r.camDeg, 0);
  const old = hold(1, 0, 5, { follow: () => true });
  assert.ok(old.turnedDeg > 360, `舊做法只轉了 ${old.turnedDeg.toFixed(0)}°`);
});

test('只按前進：不轉向，鏡頭維持在背後', () => {
  const r = hold(0, 1, 3);
  assert.ok(r.turnedDeg < 1);
  assert.ok(close(r.heading, 0, 1e-6));
});
