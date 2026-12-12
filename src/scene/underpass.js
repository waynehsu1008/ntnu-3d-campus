// 地下道入口（參考臺北市傳統人行地下道特徵示意）：
// 磁磚矮牆＋石材頂帽、亮銀雙層不鏽鋼圓管扶手、入口黃黑警示與導盲磚、
// 圓弧鋼骨半透明採光雨遮、日光燈條、臺北市雙語藍底「人行地下道 / UNDERPASS」招牌與漸暗石階。
import * as THREE from 'three';
import { boxCapsule } from '../logic/collision.js';
import { mergeStatic } from './merge.js';

const lam = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });

/** 樓梯貼圖：上方淺色磨石子石階，往下一階比一階暗，最下面接近全黑，右側留腳踏車牽引斜坡帶 */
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
    g.fillStyle = `rgb(${shade(198)},${shade(194)},${shade(186)})`;
    g.fillRect(0, y, c.width, h);
    g.fillStyle = `rgb(${shade(116)},${shade(112)},${shade(106)})`; // 踏階前緣陰影
    g.fillRect(0, y + h * 0.78, c.width, h * 0.22);
    g.fillStyle = `rgb(${shade(232)},${shade(198)},${shade(52)})`; // 黃色止滑條
    g.fillRect(6, y + h * 0.1, c.width - 26, h * 0.09);
    // 右側腳踏車／行李平滑牽引斜槽
    g.fillStyle = `rgb(${shade(172)},${shade(170)},${shade(164)})`;
    g.fillRect(c.width - 18, y, 14, h);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 臺北市傳統地下道矮牆磁磚貼圖（淺米灰細格磁磚） */
function tileWallTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#c9c4b8';
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = '#a39e92';
  g.lineWidth = 2;
  for (let y = 0; y <= 128; y += 16) {
    g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke();
  }
  for (let x = 0; x <= 128; x += 32) {
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 1);
  return t;
}

/** 入口前端黃黑斜紋警示貼圖 */
function hazardTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#e5b818';
  g.fillRect(0, 0, 64, 128);
  g.fillStyle = '#202224';
  for (let y = -64; y < 192; y += 32) {
    g.beginPath();
    g.moveTo(0, y); g.lineTo(64, y + 24); g.lineTo(64, y + 40); g.lineTo(0, y + 16);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 臺北市藍底白字「人行地下道 / UNDERPASS」雙語指示牌 */
function signTexture() {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 84;
  const g = c.getContext('2d');
  g.fillStyle = '#18549e';
  g.fillRect(0, 0, 320, 84);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 3;
  g.strokeRect(4, 4, 312, 76);
  g.fillStyle = '#ffffff';
  g.font = 'bold 34px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('⇣ 人行地下道', 160, 32);
  g.font = 'bold 17px sans-serif';
  g.fillStyle = '#dce9f9';
  g.fillText('PEDESTRIAN UNDERPASS', 160, 63);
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
  const wallMat = new THREE.MeshLambertMaterial({ map: tileWallTexture() });
  const capMat = lam(0x7c7b77); // 矮牆頂部洗石子／花崗石壓條
  const steelMat = lam(0xd3d8de); // 亮銀不鏽鋼扶手與立柱
  const frameMat = lam(0x3a524c); // 深綠灰採光罩鋼骨
  const canopyMat = new THREE.MeshLambertMaterial({
    color: 0x89b3ac,
    transparent: true,
    opacity: 0.58,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff6dc }); // 雨遮下日光燈管
  const tactileMat = lam(0xe5bf24); // 入口警示導盲磚
  const stairMat = new THREE.MeshLambertMaterial({ map: stairTexture() });
  const signMat = new THREE.MeshBasicMaterial({ map: signTexture() });
  const hazardMat = new THREE.MeshBasicMaterial({ map: hazardTexture() });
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

    const box = (parent, sx, sy, sz, x, y, z, m) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
      mesh.position.set(x, y, z);
      parent.add(mesh);
    };
    const cyl = (parent, r, h, x, y, z, m, rx = 0, rz = 0) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), m);
      mesh.position.set(x, y, z);
      mesh.rotation.set(rx, 0, rz);
      parent.add(mesh);
    };

    const hw = w / 2 + 0.14;
    // 兩側磁磚矮牆＋石材頂帽＋亮銀雙層不鏽鋼扶手
    for (const x of [-hw, hw]) {
      box(eg, 0.24, 0.92, L + 0.24, x, 0.46, L / 2, wallMat);
      box(g, 0.3, 0.08, L + 0.3, x, 0.96, L / 2, capMat);
      // 雙層圓管不鏽鋼扶手（頂層＋中層）與立柱
      cyl(g, 0.026, L + 0.16, x, 1.18, L / 2, steelMat, Math.PI / 2);
      cyl(g, 0.018, L + 0.12, x, 1.07, L / 2, steelMat, Math.PI / 2);
      for (let z = 0.25; z < L; z += 1.4) cyl(g, 0.02, 0.22, x, 1.09, z, steelMat);
      // 矮牆前端黃黑警示條（面向行人來向）
      const haz = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.72), hazardMat);
      haz.position.set(x, 0.48, -0.13);
      haz.rotation.y = Math.PI;
      eg.add(haz);
    }
    // 樓梯最深處矮牆＋頂帽
    box(eg, w + 0.52, 0.96, 0.24, 0, 0.48, L + 0.12, wallMat);
    box(g, w + 0.58, 0.08, 0.3, 0, 0.98, L + 0.12, capMat);
    // 入口處黃色導盲磚條（貼地，不擋路）
    box(g, w, 0.02, 0.32, 0, 0.18, -0.22, tactileMat);

    // 圓弧鋼骨半透明採光雨遮（蓋住樓梯下半段）
    const z0 = L * 0.4;
    const rl = L - z0 + 0.55;
    const canopySpan = w + 0.85;
    const archR = canopySpan / 2;
    const archCenterY = 2.48;
    // 立柱與縱向橫樑
    for (const x of [-hw, hw]) {
      for (const z of [z0, z0 + rl * 0.5, L + 0.1]) cyl(g, 0.048, 1.62, x, 1.78, z, frameMat);
      box(g, 0.08, 0.09, rl + 0.1, x, archCenterY, z0 + rl / 2 - 0.15, frameMat);
    }
    // 半圓弧形採光罩（壓扁的半圓柱殼）
    const archGeo = new THREE.CylinderGeometry(archR, archR, rl, 12, 1, true, -Math.PI / 2, Math.PI);
    archGeo.rotateX(Math.PI / 2);
    archGeo.scale(1, 0.42, 1);
    const archMesh = new THREE.Mesh(archGeo, canopyMat);
    archMesh.position.set(0, archCenterY, z0 + rl / 2 - 0.15);
    eg.add(archMesh);
    // 弧形鋼骨肋條（每 1.3 公尺一道）
    const ribCount = Math.max(2, Math.round(rl / 1.3));
    for (let i = 0; i <= ribCount; i++) {
      const rz = z0 - 0.12 + (rl * i) / ribCount;
      const ribGeo = new THREE.TorusGeometry(archR, 0.032, 6, 12, Math.PI);
      ribGeo.scale(1, 0.42, 1);
      const rib = new THREE.Mesh(ribGeo, frameMat);
      rib.position.set(0, archCenterY, rz);
      g.add(rib);
    }
    // 雨遮下方日光燈管
    box(eg, 0.1, 0.05, rl * 0.65, 0, archCenterY + archR * 0.34, z0 + rl * 0.5 - 0.15, lampMat);

    // 臺北市雙語藍底白字指示牌掛在雨遮前緣，面向入口
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 0.46), signMat);
    sign.position.set(0, archCenterY - 0.04, z0 - 0.22);
    sign.rotation.y = Math.PI;
    eg.add(sign);
    // 招牌背面框架
    box(g, 1.79, 0.5, 0.05, 0, archCenterY - 0.04, z0 - 0.19, frameMat);

    // 樓梯漸暗石階貼圖平面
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
