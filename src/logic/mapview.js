// 大地圖、平面圖的檢視：縮放、平移、螢幕與地圖座標換算、分辨點一下或拖曳。純函式，不依賴 DOM。
// view = { s: 每個地圖像素在螢幕上幾個像素, ox, oy: 地圖原點在螢幕上的位置 }

export const MIN_ZOOM_FACTOR = 1; // 最小縮放：整張圖剛好放進畫面
export const MAX_ZOOM = 6; // 最大縮放：螢幕像素／地圖像素

/** 整張內容（cw × ch）放進畫面（W × H），四周留 pad */
export function fitView(cw, ch, W, H, pad = 20) {
  const s = Math.min((W - pad * 2) / cw, (H - pad * 2) / ch);
  return { s, ox: (W - cw * s) / 2, oy: (H - ch * s) / 2 };
}

export const toScreen = (v, [mx, my]) => [v.ox + mx * v.s, v.oy + my * v.s];
export const toMap = (v, [sx, sy]) => [(sx - v.ox) / v.s, (sy - v.oy) / v.s];

/**
 * 限制縮放範圍、不讓內容整個拖出畫面：內容比畫面小時置中，比畫面大時邊緣不能離開畫面
 */
export function clampView(v, cw, ch, W, H, { maxZoom = MAX_ZOOM, pad = 20 } = {}) {
  const fit = fitView(cw, ch, W, H, pad);
  const s = Math.min(Math.max(v.s, fit.s * MIN_ZOOM_FACTOR), Math.max(maxZoom, fit.s));
  const axis = (o, size, screen) => {
    const len = size * s;
    if (len <= screen - pad * 2) return (screen - len) / 2;
    return Math.min(pad, Math.max(screen - pad - len, o));
  };
  // 縮放改變時以畫面中心為準調整原點
  const k = s / v.s;
  const ox = W / 2 - (W / 2 - v.ox) * k;
  const oy = H / 2 - (H / 2 - v.oy) * k;
  return { s, ox: axis(ox, cw, W), oy: axis(oy, ch, H) };
}

/** 以螢幕上某一點為中心縮放（滾輪、雙指）：那一點下面的地圖位置不動 */
export function zoomAt(v, factor, [sx, sy]) {
  const s = v.s * factor;
  return { s, ox: sx - (sx - v.ox) * factor, oy: sy - (sy - v.oy) * factor };
}

export const panBy = (v, dx, dy) => ({ ...v, ox: v.ox + dx, oy: v.oy + dy });

/** 讓地圖上某一點移到畫面中央（「回到我的位置」） */
export function centerOn(v, [mx, my], W, H) {
  return { ...v, ox: W / 2 - mx * v.s, oy: H / 2 - my * v.s };
}

/** 按下到放開移動不到 tol 像素、而且不超過 maxMs 毫秒，才算點一下（否則是拖曳） */
export function isTap(down, up, { tol = 6, maxMs = 600 } = {}) {
  return Math.hypot(up.x - down.x, up.y - down.y) <= tol && up.t - down.t <= maxMs;
}

/** 俯瞰時鏡頭中心不能拖出地圖範圍（四周留 pad 公尺） */
export function clampTarget([x, z], { minX, maxX, minZ, maxZ }, pad = 0) {
  return [Math.min(maxX - pad, Math.max(minX + pad, x)), Math.min(maxZ - pad, Math.max(minZ + pad, z))];
}
