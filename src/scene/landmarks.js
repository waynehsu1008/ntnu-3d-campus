// 建築入口（哥德式門廊／現代雨遮）、名稱招牌、行政大樓鐘樓
import * as THREE from 'three';
import { closestPointOnSegment } from '../logic/geometry.js';

/** 外牆上離入口最近的點，與從牆面往外的方向 */
export function doorFrame(place) {
  const e = place.entrance.pos;
  let best = null;
  for (const poly of place.polys) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const q = closestPointOnSegment(e, a, b);
      const d = Math.hypot(q[0] - e[0], q[1] - e[1]);
      if (!best || d < best.d) best = { q, d, a, b };
    }
  }
  const len = Math.hypot(best.b[0] - best.a[0], best.b[1] - best.a[1]) || 1;
  let n = [-(best.b[1] - best.a[1]) / len, (best.b[0] - best.a[0]) / len];
  if (n[0] * (e[0] - best.q[0]) + n[1] * (e[1] - best.q[1]) < 0) n = [-n[0], -n[1]];
  return { wall: best.q, out: n, angle: Math.atan2(n[0], n[1]) };
}

const SIGN_FONT = '"Microsoft JhengHei", "Noto Sans TC", sans-serif';
const SIGN_H = 1.15; // 招牌高度（公尺）
const SIGN_MAX_W = 7.4; // 招牌最寬（公尺），再長就縮字

/** 招牌貼圖：板子寬度跟著字數變（字多的招牌不會被切掉），回傳貼圖與寬高比 */
function signTexture(text, historic) {
  const H = 128;
  const probe = document.createElement('canvas').getContext('2d');
  let px = 64;
  probe.font = `bold ${px}px ${SIGN_FONT}`;
  const maxW = Math.floor((SIGN_MAX_W / SIGN_H) * H);
  const W = Math.min(maxW, Math.max(512, Math.ceil(probe.measureText(text).width + 96)));
  while (px > 24 && probe.measureText(text).width > W - 80) probe.font = `bold ${--px}px ${SIGN_FONT}`;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = historic ? '#f3eee6' : '#1f2328';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = historic ? '#8f3a28' : '#e8792b';
  g.lineWidth = 8;
  g.strokeRect(6, 6, W - 12, H - 12);
  g.fillStyle = historic ? '#5a2418' : '#ffffff';
  g.font = `bold ${px}px ${SIGN_FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, W / 2, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return { map: t, aspect: W / H };
}

const m = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });

function box(w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 尖拱形的門洞（平面） */
function pointedArch(w, h, color) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(-w / 2, h * 0.6);
  s.quadraticCurveTo(-w / 2, h * 0.95, 0, h);
  s.quadraticCurveTo(w / 2, h * 0.95, w / 2, h * 0.6);
  s.lineTo(w / 2, 0);
  s.closePath();
  return new THREE.Mesh(new THREE.ShapeGeometry(s), m(color));
}

/**
 * 在入口加上門廊或雨遮與招牌。回傳 Group（已放到牆面位置、面向外側）。
 * materials: { brick, trim }
 */
export function buildEntrance(place, style, materials) {
  const f = doorFrame(place);
  const g = new THREE.Group();
  g.position.set(f.wall[0], 0, f.wall[1]);
  g.rotation.y = f.angle; // 區域座標：+z 朝外
  const historic = style.entrance === 'gothicPorch';
  if (historic) {
    // 往外凸出的磚造門廊，頂端城垛
    const porchH = 6.5;
    g.add(box(6, porchH, 2.2, materials.brick, 0, porchH / 2, 1.1));
    for (let x = -2.5; x <= 2.5; x += 1.25) g.add(box(0.7, 0.8, 0.5, materials.brick, x, porchH + 0.4, 2));
    g.add(box(6.3, 0.25, 2.4, materials.trim, 0, porchH, 1.1));
    // 兩側尖塔
    for (const x of [-3, 3]) {
      g.add(box(0.8, porchH + 1.6, 0.8, materials.brick, x, (porchH + 1.6) / 2, 2.1));
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.2, 4), materials.trim);
      cap.position.set(x, porchH + 2.2, 2.1);
      cap.rotation.y = Math.PI / 4;
      g.add(cap);
    }
    const trimArch = pointedArch(3.2, 4.6, 0xefe8dc);
    trimArch.position.set(0, 0, 2.22);
    const arch = pointedArch(2.6, 4.2, 0x2b2420);
    arch.position.set(0, 0, 2.24);
    g.add(trimArch, arch);
  } else {
    // 現代雨遮：混凝土板 + 兩根柱子 + 玻璃門
    g.add(box(5.5, 0.3, 3, materials.trim, 0, 3.4, 1.5));
    for (const x of [-2.4, 2.4]) g.add(box(0.25, 3.4, 0.25, m(0x6b7078), x, 1.7, 2.8));
    g.add(box(3, 2.6, 0.08, m(0x9fc3d6, { transparent: true, opacity: 0.7, emissive: 0x1a2a33 }), 0, 1.3, 0.06));
    g.add(box(0.06, 2.6, 0.1, m(0x3b3b3b), 0, 1.3, 0.1));
  }
  // 招牌
  const { map, aspect } = signTexture(place.name, historic);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(SIGN_H * aspect, SIGN_H), new THREE.MeshBasicMaterial({ map }));
  sign.position.set(0, historic ? 5.2 : 4.3, historic ? 2.25 : 3.02);
  g.add(sign);
  return g;
}

/** 行政大樓中央的城垛塔樓與頂端的鐘 */
export function buildTower(place, style, materials) {
  const f = doorFrame(place);
  const g = new THREE.Group();
  g.position.set(f.wall[0], 0, f.wall[1]);
  g.rotation.y = f.angle;
  const H = place.height + (style.tower.extra ?? 8);
  // 塔身往建築內側退 3.5 公尺
  g.add(box(7, H, 7, materials.brick, 0, H / 2, -3.5));
  for (const y of [H * 0.35, H * 0.7]) g.add(box(7.2, 0.35, 7.2, materials.trim, 0, y, -3.5));
  for (let i = -3; i <= 3; i += 1.5) {
    for (const [x, z] of [[i, 0], [i, -7], [-3.3, -3.5 + i], [3.3, -3.5 + i]]) g.add(box(0.7, 0.9, 0.7, materials.brick, x, H + 0.45, z));
  }
  // 窄長尖拱窗
  for (const y of [H * 0.5, H * 0.78]) {
    const w = pointedArch(1.1, 2.4, 0x2f3d48);
    w.position.set(0, y, 0.02);
    g.add(w);
  }
  if (style.tower.bell) {
    // 頂樓的鐘（自由之鐘）：鐘架 + 青銅鐘
    for (const x of [-1, 1]) g.add(box(0.2, 2.2, 0.2, materials.trim, x, H + 1.1, -3.5));
    g.add(box(2.4, 0.25, 0.6, materials.trim, 0, H + 2.2, -3.5));
    const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.65, 1, 16, 1, true), m(0x8a6a2e, { side: THREE.DoubleSide }));
    bell.position.set(0, H + 1.5, -3.5);
    g.add(bell);
  }
  return g;
}
