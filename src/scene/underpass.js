// 地下道入口（依 2025/1 Google 街景師大和平人行地下道入口重建）：
//   深黑色拋光花崗石低矮基座＋無框透明玻璃護欄、端頭淺灰石材方柱、
//   銀色不鏽鋼圓管內側扶手、白色鋼構方柱與斜向細鋼拉桿（張力拉桿）懸吊的微傾斜清透玻璃平板雨遮、
//   右側白色主立柱掛小型白底藍字地下道標誌。
import * as THREE from 'three';
import { boxCapsule } from '../logic/collision.js';
import { mergeStatic } from './merge.js';

const lam = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });

/** 樓梯貼圖：上方淺色石階，往下一階比一階暗，最下面接近全黑 */
function stairTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const g = c.getContext('2d');
  const steps = 16;
  for (let i = 0; i < steps; i++) {
    const k = 1 - i / (steps - 1);
    const shade = (v) => Math.round(v * (0.1 + 0.9 * k * k));
    const y = (i * c.height) / steps;
    const h = c.height / steps;
    g.fillStyle = `rgb(${shade(196)},${shade(194)},${shade(188)})`;
    g.fillRect(0, y, c.width, h);
    g.fillStyle = `rgb(${shade(116)},${shade(114)},${shade(110)})`;
    g.fillRect(0, y + h * 0.78, c.width, h * 0.22);
    g.fillStyle = `rgb(${shade(232)},${shade(198)},${shade(52)})`; // 黃色止滑條
    g.fillRect(6, y + h * 0.1, c.width - 26, h * 0.08);
    g.fillStyle = `rgb(${shade(172)},${shade(170)},${shade(165)})`; // 牽引斜坡帶
    g.fillRect(c.width - 18, y, 14, h);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 入口上方小型白底藍框雙語「人行地下道 / UNDERPASS」導引牌（依 2025/1 街景配色） */
function signTexture() {
  const c = document.createElement('canvas');
  c.width = 280;
  c.height = 76;
  const g = c.getContext('2d');
  g.fillStyle = '#f5f7fa';
  g.fillRect(0, 0, 280, 76);
  g.strokeStyle = '#1d5ca8';
  g.lineWidth = 5;
  g.strokeRect(4, 4, 272, 68);
  g.fillStyle = '#1d5ca8';
  g.font = 'bold 30px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('⇣ 人行地下道', 140, 29);
  g.font = 'bold 15px sans-serif';
  g.fillText('UNDERPASS', 140, 56);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 白色鋼柱上掛的小型直式白底藍圖示標牌（依街景右側主立柱） */
function pillarSignTexture() {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 144;
  const g = c.getContext('2d');
  g.fillStyle = '#f7f9fc';
  g.fillRect(0, 0, 96, 144);
  g.strokeStyle = '#1d5ca8';
  g.lineWidth = 4;
  g.strokeRect(3, 3, 90, 138);
  g.fillStyle = '#1d5ca8';
  g.font = 'bold 20px "Noto Sans TC", sans-serif';
  g.textAlign = 'center';
  g.fillText('地下道', 48, 34);
  // 樓梯向下箭頭示意圖示
  g.fillRect(22, 62, 16, 8);
  g.fillRect(36, 74, 16, 8);
  g.fillRect(50, 86, 22, 8);
  g.font = 'bold 14px sans-serif';
  g.fillText('⇣', 48, 122);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * @param {ReturnType<import('../logic/underpass.js').underpassStairs>} stairs
 * @returns {import('../logic/collision.js').Capsule[]} 碰撞（整個樓梯口擋住，只能從入口按 E）
 */
export function addUnderpassStairs(scene, stairs) {
  if (!stairs.length) return [];
  const solid = new THREE.Group();
  const extra = new THREE.Group();
  const graniteMat = lam(0x272a2e); // 深黑色拋光花崗石矮牆基座（依街景）
  const stonePostMat = lam(0x9a9891); // 端頭淺灰石材方柱
  const whiteSteel = lam(0xedeff2); // 白色鋼構主立柱、橫梁與斜向拉桿
  const steelRail = lam(0xd4dae0); // 銀色不鏽鋼圓管扶手
  const glassRailMat = new THREE.MeshLambertMaterial({
    color: 0xc8dedc,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const canopyGlassMat = new THREE.MeshLambertMaterial({
    color: 0xd0e2df,
    transparent: true,
    opacity: 0.48,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const stairMat = new THREE.MeshLambertMaterial({ map: stairTexture() });
  const signMat = new THREE.MeshBasicMaterial({ map: signTexture() });
  const pillarSignMat = new THREE.MeshBasicMaterial({ map: pillarSignTexture() });
  const colliders = [];

  for (const s of stairs) {
    const w = Math.max(2, s.width);
    const L = s.length;
    const g = new THREE.Group();
    g.position.set(s.top[0], 0, s.top[1]);
    g.rotation.y = Math.atan2(s.dir[0], s.dir[1]); // 本地 +z：由地面往下的方向

    const eg = new THREE.Group();
    eg.position.copy(g.position);
    eg.rotation.copy(g.rotation);

    const box = (parent, sx, sy, sz, x, y, z, m, rx = 0) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
      mesh.position.set(x, y, z);
      mesh.rotation.x = rx;
      parent.add(mesh);
    };
    const cyl = (parent, r, h, x, y, z, m, rx = 0, rz = 0) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), m);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, 0, rz);
      parent.add(mesh);
    };

    const hw = w / 2 + 0.14;
    // 1. 深黑色拋光花崗石低矮基座（0.52m）＋上方無框透明玻璃護欄（0.58m）＋內側銀色不鏽鋼扶手
    for (const x of [-hw, hw]) {
      box(g, 0.24, 0.52, L + 0.24, x, 0.26, L / 2, graniteMat);
      // 透明玻璃護欄
      const glassPanel = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.58, L + 0.12), glassRailMat);
      glassPanel.position.set(x, 0.81, L / 2);
      eg.add(glassPanel);
      // 不鏽鋼玻璃夾具（每 1.4m 一組）
      for (let z = 0.5; z < L; z += 1.4) box(g, 0.08, 0.09, 0.07, x, 0.56, z, steelRail);
      // 內側銀色不鏽鋼圓管扶手
      const innerX = x > 0 ? x - 0.16 : x + 0.16;
      cyl(g, 0.022, L - 0.1, innerX, 0.92, L / 2, steelRail, Math.PI / 2);
      for (let z = 0.4; z < L; z += 1.6) cyl(g, 0.016, 0.14, (x + innerX) / 2, 0.92, z, steelRail, 0, Math.PI / 2);
      // 兩側端頭淺灰石材方柱（依街景）
      box(g, 0.34, 1.15, 0.34, x, 0.575, L + 0.18, stonePostMat);
    }
    // 樓梯最深處深黑花崗石矮牆＋玻璃護欄
    box(g, w + 0.52, 0.52, 0.24, 0, 0.26, L + 0.12, graniteMat);
    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.58, 0.03), glassRailMat);
    backGlass.position.set(0, 0.81, L + 0.12);
    eg.add(backGlass);

    // 2. 白色鋼構主立柱＋斜向張力鋼拉桿＋微傾斜清透玻璃平板雨遮（依 2025/1 街景）
    const z0 = L * 0.22; // 入口前端即可見兩根高聳白色主方柱
    const rl = L - z0 + 0.65;
    const roofW = w + 1.1;
    const roofY = 2.75;
    const tilt = -0.08; // 往後方微微傾斜排水

    for (const x of [-hw - 0.05, hw + 0.05]) {
      // 前端兩根高聳白色方柱（延伸至雨遮上方供斜拉桿懸吊）
      box(g, 0.13, 3.35, 0.13, x, 1.675, z0, whiteSteel);
      // 後端兩根白色支撐立柱
      box(g, 0.12, 2.58, 0.12, x, 1.29, L + 0.12, whiteSteel);
      // 縱向白色雨遮邊梁
      box(g, 0.09, 0.1, rl, x, roofY - 0.12, z0 + rl / 2 - 0.15, whiteSteel, tilt);
      // 白色斜向細鋼拉桿：從前柱頂端斜拉到雨遮中後段（街景最大視覺特徵！）
      const tieLen = Math.hypot(rl * 0.58, 0.72);
      cyl(g, 0.018, tieLen, x, roofY + 0.22, z0 + rl * 0.29, whiteSteel, Math.PI / 2 + 0.22);
    }
    // 橫向白色肋條（支撐玻璃平板）
    const crossCount = Math.max(3, Math.round(rl / 1.4));
    for (let i = 0; i <= crossCount; i++) {
      const cz = z0 - 0.1 + (rl * i) / crossCount;
      const cy = roofY - 0.05 + (cz - (z0 + rl / 2)) * tilt;
      box(g, roofW, 0.07, 0.07, 0, cy, cz, whiteSteel);
    }
    // 微傾斜清透半透明玻璃平板遮雨棚
    const glassRoof = new THREE.Mesh(new THREE.BoxGeometry(roofW + 0.1, 0.04, rl + 0.12), canopyGlassMat);
    glassRoof.position.set(0, roofY, z0 + rl / 2 - 0.15);
    glassRoof.rotation.x = tilt;
    eg.add(glassRoof);

    // 3. 指示牌：右側白色主立柱掛小型白底藍字地下道標誌＋雨遮前緣白底藍框雙語牌
    const pSign = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.48), pillarSignMat);
    pSign.position.set(hw + 0.05, 1.95, z0 - 0.08);
    pSign.rotation.y = Math.PI;
    eg.add(pSign);

    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.42), signMat);
    sign.position.set(0, roofY - 0.28, z0 - 0.16);
    sign.rotation.y = Math.PI;
    eg.add(sign);

    // 4. 樓梯漸暗石階貼圖平面
    const step = new THREE.Mesh(new THREE.PlaneGeometry(w, L), stairMat);
    step.rotation.x = -Math.PI / 2;
    step.position.set(0, 0.17, L / 2);
    eg.add(step);

    solid.add(g);
    extra.add(eg);

    const mid = [s.top[0] + (s.dir[0] * L) / 2, s.top[1] + (s.dir[1] * L) / 2];
    colliders.push(boxCapsule(mid, g.rotation.y, L + 0.4, w + 0.6));
  }

  scene.add(mergeStatic(solid, { castShadow: true }));
  scene.add(extra);
  return colliders;
}
