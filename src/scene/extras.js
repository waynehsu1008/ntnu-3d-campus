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
