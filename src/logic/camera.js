// 跟隨鏡頭：方向鍵照鏡頭方向換算，鏡頭又會慢慢轉到角色背後。
// 兩者同時作用時，按左右或後退會讓「左右／後」一直跟著鏡頭變，角色就繞圈或原地打轉。
// 所以只在「只按前進」或自動走路時讓鏡頭跟到背後；側移、後退時鏡頭不動。純函式，不依賴 Three.js。
//
// 角度慣例與 three.js rotation.y 相同：朝向 (sin a, cos a)。
// camYaw：鏡頭相對角色的位置角（鏡頭在角色的 (sin camYaw, cos camYaw) 方向），鏡頭往前看的方向是 camYaw + π。

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** 方向鍵 → 世界中的移動朝向；沒按回傳 null。mz：前 +1、後 −1；mx：右 +1、左 −1 */
export function moveHeading(camYaw, mx, mz) {
  if (!mx && !mz) return null;
  const f = camYaw + Math.PI; // 鏡頭往前看的方向
  const fx = Math.sin(f);
  const fz = Math.cos(f);
  // 畫面右方：前方順時針轉 90°（與 main.js 原本的 (-forward.z, forward.x) 相同）
  const x = fx * mz + -fz * mx;
  const z = fz * mz + fx * mx;
  return Math.atan2(x, z);
}

/** 這一格鏡頭要不要自動轉到角色背後 */
export function shouldFollow({ mx = 0, mz = 0, autoWalk = false }) {
  if (mx || mz) return mz > 0 && mx === 0;
  return autoWalk;
}

/** 鏡頭位置角往角色背後轉一點 */
export function followYaw(camYaw, playerYaw, dt, rate = 2.2) {
  const want = playerYaw + Math.PI;
  return camYaw + wrap(want - camYaw) * Math.min(1, dt * rate);
}

/** 角色平滑轉向目標朝向 */
export function turnToward(playerYaw, target, dt, rate = 14) {
  return playerYaw + wrap(target - playerYaw) * Math.min(1, dt * rate);
}
