// 可探索活動範圍（已解鎖區域）與未解鎖邊界阻擋的純函式邏輯，不依賴 Three.js。

export const PLAY_BOUNDS = {
  minX: -245,
  maxX: 295,
  minZ: -245,
  maxZ: 278,
};

/** 判斷座標是否位於已解鎖探索範圍內 */
export function inPlayArea([x, z], bounds = PLAY_BOUNDS) {
  return x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ;
}

/** 判斷建築多邊形是否屬於已解鎖範圍（中心點在範圍內即套用精細街區貼圖） */
export function buildingInPlayArea(poly, bounds = PLAY_BOUNDS) {
  if (!poly?.length) return false;
  let sx = 0;
  let sz = 0;
  for (const [x, z] of poly) {
    sx += x;
    sz += z;
  }
  return inPlayArea([sx / poly.length, sz / poly.length], bounds);
}

/** 將玩家位置限制在已解鎖範圍內；若觸及邊界則 clamped 為 true */
export function clampToPlayArea([x, z], bounds = PLAY_BOUNDS, margin = 0.6) {
  const minX = bounds.minX + margin;
  const maxX = bounds.maxX - margin;
  const minZ = bounds.minZ + margin;
  const maxZ = bounds.maxZ - margin;
  const cx = Math.min(maxX, Math.max(minX, x));
  const cz = Math.min(maxZ, Math.max(minZ, z));
  return {
    pos: [cx, cz],
    clamped: cx !== x || cz !== z,
  };
}
