// 依街景照片加的建築配件（位置由 src/logic/extras.js 算，有測試）：
// 科工學院的落地柱列與入口台階、牆上的冷氣室外機、美術館的黑色方框門廊與屋頂綠化
import * as THREE from 'three';
import { canvasTexture } from './textures.js';

const concrete = new THREE.MeshLambertMaterial({ color: 0xbdbdb8 });
const yawOf = (dir) => Math.atan2(dir[0], dir[1]);

function box(w, h, d, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/** 柱列＋柱頂橫樑＋入口台階 */
export function addColonnade(scene, wall, posts, height) {
  const g = new THREE.Group();
  for (const [x, z] of posts) {
    const c = box(0.9, height, 0.9, concrete, x, height / 2, z, g);
    c.rotation.y = yawOf(wall.out);
  }
  // 柱頂橫樑：沿牆一整條，再用短樑接回外牆
  if (posts.length >= 2) {
    const proj = posts.map(([x, z]) => (x - wall.a[0]) * wall.along[0] + (z - wall.a[1]) * wall.along[1]);
    const t0 = Math.min(...proj) - 0.45;
    const t1 = Math.max(...proj) + 0.45;
    const off = (posts[0][0] - wall.a[0]) * wall.out[0] + (posts[0][1] - wall.a[1]) * wall.out[1];
    const mid = (t0 + t1) / 2;
    const beam = box(t1 - t0, 0.8, 0.9, concrete, wall.a[0] + wall.along[0] * mid + wall.out[0] * off, height - 0.4, wall.a[1] + wall.along[1] * mid + wall.out[1] * off, g);
    beam.rotation.y = yawOf(wall.out);
    for (const [x, z] of posts) {
      const tie = box(0.5, 0.6, off, concrete, x - wall.out[0] * (off / 2), height - 0.5, z - wall.out[1] * (off / 2), g);
      tie.rotation.y = yawOf(wall.out);
    }
  }
  // 入口台階：門前三階（街景照片上有）
  const stepMat = new THREE.MeshLambertMaterial({ color: 0xc9c6bf });
  for (let i = 0; i < 3; i++) {
    const d = 1.2 - i * 0.4;
    const s = box(6.5 - i * 0.4, 0.12, d, stepMat, 0, 0.06 + i * 0.12, 0, g);
    s.position.set(wall.point[0] + wall.out[0] * (d / 2), 0.1 + i * 0.12, wall.point[1] + wall.out[1] * (d / 2));
    s.rotation.y = yawOf(wall.out);
  }
  scene.add(g);
}

function acTexture() {
  return canvasTexture(128, (g, s) => {
    g.fillStyle = '#e7e7e2';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#c9c9c3';
    g.fillRect(0, s - 10, s, 10);
    // 風扇網罩
    g.fillStyle = '#5a5d60';
    g.beginPath();
    g.arc(s * 0.38, s * 0.5, s * 0.32, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#a8aaa8';
    g.lineWidth = 3;
    for (const r of [0.1, 0.2, 0.3]) {
      g.beginPath();
      g.arc(s * 0.38, s * 0.5, s * r, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = '#9da0a2';
    for (let y = 20; y < s - 20; y += 8) g.fillRect(s * 0.78, y, s * 0.16, 3);
  });
}

/** 冷氣室外機（InstancedMesh，正面有風扇） */
export function addAcUnits(scene, spots) {
  if (!spots.length) return;
  const geo = new THREE.BoxGeometry(0.85, 0.6, 0.32);
  const tex = acTexture();
  const side = new THREE.MeshLambertMaterial({ color: 0xdcdcd6 });
  const front = new THREE.MeshLambertMaterial({ map: tex });
  const im = new THREE.InstancedMesh(geo, [side, side, side, side, front, side], spots.length);
  const m = new THREE.Matrix4();
  spots.forEach((s, i) => {
    m.makeRotationY(s.yaw);
    m.setPosition(s.p[0], s.y, s.p[1]);
    im.setMatrixAt(i, m);
  });
  im.castShadow = true;
  scene.add(im);
}

/** 美術館：入口黑色方框門廊、耐候鋼內襯、玻璃門；屋頂邊緣一圈綠化 */
export function addMuseumPortal(scene, wall, portal, roofEdges) {
  const g = new THREE.Group();
  g.position.set(wall.point[0], 0.1, wall.point[1]);
  g.rotation.y = yawOf(wall.out); // 群組的 +z 朝外
  const black = new THREE.MeshLambertMaterial({ color: 0x2a2c2e });
  const corten = new THREE.MeshLambertMaterial({ color: 0x7a3a22 });
  const { width: W, depth: D, height: H, opening: O } = portal;
  const sideW = (W - O) / 2;
  for (const s of [-1, 1]) box(sideW, H, D, black, s * (O / 2 + sideW / 2), H / 2, D / 2, g);
  box(W, H - 3.2, D, black, 0, 3.2 + (H - 3.2) / 2, D / 2, g);
  // 門框內側鏽紅鋼板、玻璃門、地上深色石材
  for (const s of [-1, 1]) box(0.05, 3.2, D, corten, s * (O / 2 - 0.03), 1.6, D / 2, g);
  box(O - 0.1, 2.9, 0.06, new THREE.MeshLambertMaterial({ color: 0x1b2126, emissive: 0x0e1a22 }), 0, 1.45, 0.1, g);
  box(0.04, 2.9, 0.08, new THREE.MeshLambertMaterial({ color: 0x8a8f96 }), 0, 1.45, 0.14, g);
  box(W + 2, 0.04, D + 2.5, new THREE.MeshLambertMaterial({ color: 0x8c8a86 }), 0, 0.02, D / 2 + 0.6, g);
  scene.add(g);

  // 屋頂綠化：沿最高屋頂的邊緣種一圈灌木（街景照片屋頂邊上有植物）
  const bush = new THREE.MeshLambertMaterial({ color: 0x4f7a3a });
  const geo = new THREE.IcosahedronGeometry(0.55, 0);
  const spots = [];
  for (const { poly, y } of roofEdges) {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let t = 0.6; t < len - 0.6; t += 1.1) spots.push([a[0] + ((b[0] - a[0]) * t) / len, y + 0.35, a[1] + ((b[1] - a[1]) * t) / len]);
    }
  }
  if (spots.length) {
    const im = new THREE.InstancedMesh(geo, bush, spots.length);
    const m = new THREE.Matrix4();
    spots.forEach(([x, y, z], i) => {
      m.makeScale(1, 0.7 + ((i * 37) % 10) / 25, 1);
      m.setPosition(x, y, z);
      im.setMatrixAt(i, m);
    });
    scene.add(im);
  }
}

/**
 * 師大總圖書館（H202，依 2025/2 與 2011/3 Google 街景）：
 * 1. 南側（面向和平東路）西側塔樓頂白色立體「NTNU」字牌
 * 2. 屋頂中央大型透光採光天窗（1～8 樓中空採光）
 * 3. 北側圓弧正門上方橫式由右至左金色「館書圖」門楣牌
 */
export function addLibraryDetails(scene, building, wall) {
  if (!building) return;
  const poly = building.poly;
  const minX = Math.min(...poly.map((p) => p[0]));
  const maxX = Math.max(...poly.map((p) => p[0]));
  const minZ = Math.min(...poly.map((p) => p[1]));
  const maxZ = Math.max(...poly.map((p) => p[1]));
  const cx = (minX + maxX) / 2;
  const cz = (minZ + maxZ) / 2;
  const topY = Math.max(...(building.parts ?? [building]).map((p) => p.height));

  // 1. 南立面西塔樓頂白色「NTNU」字牌（面向和平東路 +z）
  const ntnuCanvas = document.createElement('canvas');
  ntnuCanvas.width = 256;
  ntnuCanvas.height = 96;
  const ng = ntnuCanvas.getContext('2d');
  ng.clearRect(0, 0, 256, 96);
  ng.fillStyle = 'rgba(0,0,0,0.32)';
  ng.font = 'bold 64px "Arial Black", "Noto Sans TC", sans-serif';
  ng.textAlign = 'center';
  ng.textBaseline = 'middle';
  ng.fillText('NTNU', 130, 52);
  ng.fillStyle = '#f5f5f2';
  ng.fillText('NTNU', 128, 48);
  const ntnuTex = new THREE.CanvasTexture(ntnuCanvas);
  ntnuTex.colorSpace = THREE.SRGBColorSpace;
  const ntnuSign = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 2.7),
    new THREE.MeshBasicMaterial({ map: ntnuTex, transparent: true }),
  );
  ntnuSign.position.set(minX + (maxX - minX) * 0.22, topY - 2.4, maxZ + 0.14);
  scene.add(ntnuSign);

  // 2. 屋頂中央大型透光採光天窗
  const skyW = Math.min(18, (maxX - minX) * 0.36);
  const skyD = Math.min(14, (maxZ - minZ) * 0.34);
  const frameMat = new THREE.MeshLambertMaterial({ color: 0x52575c });
  const glassMat = new THREE.MeshLambertMaterial({ color: 0x8fb5c9, emissive: 0x1a3040, emissiveIntensity: 0.25 });
  const skylight = new THREE.Group();
  skylight.position.set(cx, topY + 0.35, cz);
  box(skyW, 0.7, skyD, frameMat, 0, 0, 0, skylight);
  box(skyW - 0.8, 0.25, skyD - 0.8, glassMat, 0, 0.42, 0, skylight);
  for (let i = -2; i <= 2; i++) box(0.22, 0.32, skyD - 0.6, frameMat, (skyW / 6) * i, 0.45, 0, skylight);
  scene.add(skylight);

  // 3. 北側圓弧正門上方橫式由右至左金色「館書圖」門楣
  if (wall) {
    const titleCanvas = document.createElement('canvas');
    titleCanvas.width = 384;
    titleCanvas.height = 96;
    const tg = titleCanvas.getContext('2d');
    tg.fillStyle = '#8b523f';
    tg.fillRect(0, 0, 384, 96);
    tg.font = 'bold 58px "DFKai-SB", "Noto Serif TC", serif';
    tg.textAlign = 'center';
    tg.textBaseline = 'middle';
    ['館', '書', '圖'].forEach((ch, i) => {
      const x = 96 + i * 96;
      tg.fillStyle = 'rgba(40,25,12,0.55)';
      tg.fillText(ch, x + 2, 52);
      tg.fillStyle = '#e2c268';
      tg.fillText(ch, x, 48);
    });
    const titleTex = new THREE.CanvasTexture(titleCanvas);
    titleTex.colorSpace = THREE.SRGBColorSpace;
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(4.2, 1.05),
      new THREE.MeshLambertMaterial({ map: titleTex }),
    );
    plaque.position.set(wall.point[0] + wall.out[0] * 0.14, 4.7, wall.point[1] + wall.out[1] * 0.14);
    plaque.rotation.y = yawOf(wall.out);
    scene.add(plaque);
  }
}
