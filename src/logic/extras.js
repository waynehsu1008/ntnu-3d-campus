// 依街景照片替個別建築加的立體配件：擺在哪裡、會不會擋路。純函式，不依賴 Three.js。
//   colonnade：科技與工程學院正面一排落地的灰色混凝土柱（照片上柱子在外牆前、一路到頂）
//   acUnits：牆上的冷氣室外機（科工學院、機械大樓的照片都有很多）
//   museumPortal：師大美術館入口凸出的黑色方框門廊
import { closestPointOnSegment, pointInPolygon } from './geometry.js';
import { post, capsule } from './collision.js';

/** 入口所在的那面牆：牆上的點、沿牆方向、朝外法向、整段牆的兩端 */
export function entranceWall(polys, entrancePos) {
  let best = null;
  for (const poly of polys) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const q = closestPointOnSegment(entrancePos, a, b);
      const d = Math.hypot(q[0] - entrancePos[0], q[1] - entrancePos[1]);
      if (!best || d < best.d) best = { q, d, a, b, poly };
    }
  }
  const len = Math.hypot(best.b[0] - best.a[0], best.b[1] - best.a[1]) || 1;
  const along = [(best.b[0] - best.a[0]) / len, (best.b[1] - best.a[1]) / len];
  let out = [-along[1], along[0]];
  // 法向要朝建築外：往外走一點不能在建築裡
  const probe = [best.q[0] + out[0] * 0.5, best.q[1] + out[1] * 0.5];
  if (pointInPolygon(probe, best.poly)) out = [-out[0], -out[1]];
  return { point: best.q, along, out, a: best.a, b: best.b, len };
}

/**
 * 柱列：沿入口那面牆，往外 offset 公尺，每 spacing 公尺一根；門口左右 clear 公尺內不放
 * @returns {[number,number][]}
 */
export function colonnadePosts(wall, { spacing = 6, offset = 1.6, margin = 1.5, clear = 3 } = {}) {
  const out = [];
  const t0 = (wall.point[0] - wall.a[0]) * wall.along[0] + (wall.point[1] - wall.a[1]) * wall.along[1];
  for (let t = margin; t <= wall.len - margin + 1e-9; t += spacing) {
    if (Math.abs(t - t0) < clear) continue;
    out.push([wall.a[0] + wall.along[0] * t + wall.out[0] * offset, wall.a[1] + wall.along[1] * t + wall.out[1] * offset]);
  }
  return out;
}

/** 固定種子的亂數 */
function rand(seed) {
  let s = Math.floor(seed * 2 ** 31) || 7;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/**
 * 冷氣機：每面夠長的牆、每層、每隔約 every 公尺，有 prob 的機率掛一台（一樓以上，不擋路）
 * @returns {{p:[number,number], y:number, yaw:number}[]} yaw：three.js rotation.y，機器正面朝外
 */
export function acUnitSpots(poly, height, seed, { every = 4.5, prob = 0.4, floorH = 3.6 } = {}) {
  const r = rand(seed);
  const out = [];
  const floors = Math.max(1, Math.floor(height / floorH));
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 4) continue;
    const along = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    let n = [-along[1], along[0]];
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (pointInPolygon([mid[0] + n[0] * 0.5, mid[1] + n[1] * 0.5], poly)) n = [-n[0], -n[1]];
    for (let t = every / 2; t < len - 1; t += every) {
      for (let f = 1; f < floors; f++) {
        if (r() > prob) continue;
        out.push({ p: [a[0] + along[0] * t + n[0] * 0.25, a[1] + along[1] * t + n[1] * 0.25], y: f * floorH + 0.9, yaw: Math.atan2(n[0], n[1]) });
      }
    }
  }
  return out;
}

/**
 * 美術館門廊：從入口外牆往外凸出的方框。回傳尺寸與兩側牆的碰撞（中間留開口）
 */
export function museumPortal(wall, { width = 5.2, depth = 2.4, opening = 3.0 } = {}) {
  const side = (s) => {
    const x = (s * (width + opening)) / 4; // 側牆中心（開口與外框之間）
    const base = [wall.point[0] + wall.along[0] * x, wall.point[1] + wall.along[1] * x];
    return capsule(base, [base[0] + wall.out[0] * depth, base[1] + wall.out[1] * depth], (width - opening) / 4);
  };
  return { width, depth, opening, height: 4.4, colliders: [side(-1), side(1)] };
}

/** 柱子的碰撞（方柱寬 0.9 公尺，用半徑 0.5 的圓近似） */
export const postColliders = (posts, r = 0.5) => posts.map((p) => post(p, r));

/**
 * 師大綜合大樓（H201，和平東路一段 129 號）1 樓南立面商店街配置（依 2025/1 Google 街景由西到東排列）。
 * 所有區塊 span 加總為 1.0，覆蓋整條 53.9 公尺南側門面。
 */
export const ZONGHE_SHOPS = [
  { id: 'saizeriya', name: '薩莉亞', sub: 'Saizeriya', span: 0.16, kind: 'saizeriya', bg: '#f4f7f2', fg: '#1d7a3e', accent: '#c92a2a' },
  { id: 'tsudin', name: '紀咖啡 TSUDIN', sub: 'COFFEE & CAFE', span: 0.16, kind: 'tsudin', bg: '#201e1c', fg: '#f6f3ec', accent: '#c9a66b' },
  { id: 'starbucks', name: 'STARBUCKS', sub: 'COFFEE', span: 0.11, kind: 'starbucks', bg: '#1b1d1b', fg: '#f4f6f4', accent: '#00704a' },
  { id: 'lobby', name: '國立臺灣師範大學綜合大樓', sub: '水粵香', span: 0.21, kind: 'lobby', bg: '#f5f0e8', fg: '#3b2c26', accent: '#a82328' },
  { id: '7eleven', name: '7-ELEVEN', sub: 'CITY CAFE', span: 0.17, kind: 'seven', bg: '#f8faf8', fg: '#007a4d', accent: '#f37021' },
  { id: 'donburi', name: '街口炙燒', sub: '— 炙燒專賣 —', span: 0.09, kind: 'donburi', bg: '#5e2324', fg: '#f8f2e6', accent: '#d9a452' },
  { id: 'sanshang', name: '三商巧福', sub: '原汁牛肉麵', span: 0.10, kind: 'sanshang', bg: '#dc4a24', fg: '#ffffff', accent: '#ffd36b' },
];

/**
 * 依綜合大樓南牆幾何算出 1 樓商店街、柱列、戶外陽傘桌椅、兩端 FORTUNE PLAZA 導覽柱與電話亭位置（純函式）。
 * 所有前突擺設皆避開正門中央入口（開間 5），不阻擋進出動線。
 */
export function zongheArcadeLayout(wall) {
  const { a, along, out, len } = wall;
  const pt = (s, d = 0) => [a[0] + along[0] * s + out[0] * d, a[1] + along[1] * s + out[1] * d];

  const shops = [];
  let acc = 0;
  for (const shop of ZONGHE_SHOPS) {
    const start = acc * len;
    const width = shop.span * len;
    const centerS = start + width / 2;
    shops.push({ ...shop, start, width, centerS, center: pt(centerS, 0.18) });
    acc += shop.span;
  }

  // 結構柱列（沿牆 11 等分，避開正門開口正中央）
  const pillars = [];
  const lobby = shops.find((s) => s.id === 'lobby');
  for (let i = 0; i <= 11; i++) {
    const s = (len * i) / 11;
    if (lobby && Math.abs(s - (lobby.start + lobby.width * 0.36)) < 2.1) continue;
    pillars.push({ s, p: pt(s, 0.38) });
  }

  // 戶外陽傘桌椅（星巴克 1 把深綠傘、7-ELEVEN 2 把米白 CITY CAFE 傘，位在店門外 2.3m 寬闊廣場）
  const sb = shops.find((s) => s.id === 'starbucks');
  const sv = shops.find((s) => s.id === '7eleven');
  const umbrellas = [
    ...(sb ? [{ p: pt(sb.centerS, 2.2), color: '#1b6b42', trim: '#144f30', brand: 'starbucks' }] : []),
    ...(sv ? [
      { p: pt(sv.start + sv.width * 0.25, 2.2), color: '#f3efe6', trim: '#c7bfb0', brand: 'citycafe' },
      { p: pt(sv.start + sv.width * 0.72, 2.2), color: '#f3efe6', trim: '#c7bfb0', brand: 'citycafe' },
    ] : []),
  ];

  // 東西兩端直立式 FORTUNE PLAZA 店家導覽燈箱柱（貼兩端退縮空地，不擋主要步道）
  const pylons = [pt(0.9, 1.5), pt(len - 0.9, 1.5)];
  // 東側人行道邊經典公共電話亭（約在 7-ELEVEN 與街口炙燒之間前側）
  const phoneBooth = sv ? pt(sv.start + sv.width * 0.92, 3.1) : pt(len * 0.78, 3.1);

  const colliders = [
    ...umbrellas.map((u) => post(u.p, 0.55)),
    ...pylons.map((p) => post(p, 0.45)),
    post(phoneBooth, 0.55),
  ];

  return { shops, pillars, umbrellas, pylons, phoneBooth, lobby, colliders };
}

/** 師大樂智樓（H103）1 樓商店街門面配置（由北到南面向師大路側：全家、郵局、學餐） */
export const LEZHI_SHOPS = [
  { id: 'familymart', name: '全家 FamilyMart', sub: '24H 便利商店 · ATM', span: 0.34, kind: 'familymart', bg: '#f6faf7', fg: '#0071bc', accent: '#009944' },
  { id: 'post', name: '中華郵政 臺北師大郵局', sub: '郵政 · 儲匯 · ATM', span: 0.32, kind: 'post', bg: '#f4f8f5', fg: '#006b3f', accent: '#008c4f' },
  { id: 'canteen', name: '師大學生餐廳', sub: '自助餐 · 麵食 · 午餐便當', span: 0.34, kind: 'canteen', bg: '#f7f1e8', fg: '#7c3416', accent: '#d96b27' },
];

/**
 * 依樂智樓東牆幾何算出 1 樓全家／郵局／學餐門面、騎樓柱列與郵筒位置（純函式）
 */
export function lezhiArcadeLayout(wall) {
  const { a, along, out, len } = wall;
  const pt = (s, d = 0) => [a[0] + along[0] * s + out[0] * d, a[1] + along[1] * s + out[1] * d];

  const shops = [];
  let acc = 0;
  for (const shop of LEZHI_SHOPS) {
    const start = acc * len;
    const width = shop.span * len;
    const centerS = start + width / 2;
    shops.push({ ...shop, start, width, centerS, center: pt(centerS, 0.16) });
    acc += shop.span;
  }

  const pillars = [];
  for (let i = 0; i <= 8; i++) {
    const s = (len * i) / 8;
    pillars.push({ s, p: pt(s, 0.36) });
  }

  const postShop = shops.find((s) => s.id === 'post');
  const postBox = postShop ? pt(postShop.start + postShop.width * 0.82, 1.35) : pt(len * 0.5, 1.35);
  const colliders = [post(postBox, 0.35)];

  return { shops, pillars, postBox, colliders };
}
