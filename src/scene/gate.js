// 校門與紅磚圍牆的細節（示意，沒有對照實際照片）。位置由 src/logic/gate.js 算。
//   門柱：紅磚柱＋石材柱頭＋門燈，一根掛直式校名牌
//   伸縮門：收在門柱旁的不鏽鋼伸縮門，地上有軌道
//   警衛室：高度降成一層樓（OSM 沒有高度資料，原本用預設值 10 公尺），加屋簷與門牌
//   圍牆：紅磚矮牆＋磚柱＋鐵欄杆
import * as THREE from 'three';
import { canvasTexture } from './textures.js';

const SCHOOL_NAME = '國立臺灣師範大學';

/** 純紅磚（沒有窗戶），1 張貼圖＝1 公尺 × 1 公尺 */
export function plainBrickTexture() {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = '#d8cfc2'; // 磚縫
    g.fillRect(0, 0, s, s);
    const rows = 16;
    const h = s / rows;
    for (let r = 0; r < rows; r++) {
      const w = s / 4;
      for (let c = -1; c < 5; c++) {
        const x = c * w + (r % 2 ? w / 2 : 0);
        const v = 0.85 + ((r * 7 + c * 13) % 9) / 40;
        g.fillStyle = `rgb(${Math.round(168 * v)},${Math.round(66 * v)},${Math.round(48 * v)})`;
        g.fillRect(x + 2, r * h + 2, w - 4, h - 3);
      }
    }
  }, [1, 1]);
}

/** 鐵欄杆：透明背景上的直條＋上下橫桿，1 張貼圖＝1 公尺寬 */
function railingTexture() {
  const tex = canvasTexture(128, (g, s) => {
    g.clearRect(0, 0, s, s);
    g.fillStyle = '#2b2f33';
    g.fillRect(0, 4, s, 8);
    g.fillRect(0, s - 14, s, 8);
    for (let x = 4; x < s; x += 16) {
      g.fillRect(x, 4, 5, s - 10);
      // 矛頭
      g.beginPath(); g.moveTo(x - 2, 6); g.lineTo(x + 2.5, 0); g.lineTo(x + 7, 6); g.fill();
    }
  });
  tex.repeat.set(1, 1);
  return tex;
}

/** 直式校名牌：深色石板、金色字 */
function nameplateTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 512;
  const g = canvas.getContext('2d');
  g.fillStyle = '#3a3633';
  g.fillRect(0, 0, 128, 512);
  g.strokeStyle = '#b89b5e';
  g.lineWidth = 6;
  g.strokeRect(8, 8, 112, 496);
  g.fillStyle = '#e2c27a';
  g.font = 'bold 52px "Noto Serif TC", "PMingLiU", "Microsoft JhengHei", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const chars = [...SCHOOL_NAME];
  chars.forEach((ch, i) => g.fillText(ch, 64, 40 + (i * 432) / (chars.length - 1)));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function plateTexture(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 80;
  const g = canvas.getContext('2d');
  g.fillStyle = '#f4f1ea';
  g.fillRect(0, 0, 256, 80);
  g.fillStyle = '#7a2a1d';
  let px = 48;
  g.font = `bold ${px}px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
  while (px > 16 && g.measureText(text).width > 236) g.font = `bold ${--px}px "Noto Sans TC", "Microsoft JhengHei", sans-serif`; // 字太長就縮字
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 128, 42);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const yawOf = (dir) => Math.atan2(dir[0], dir[1]); // three.js rotation.y：物體 +z 朝向 dir

function box(w, h, d, mat, x, y, z, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

/**
 * @param {ReturnType<import('../logic/gate.js').findGate>} gate
 * @param {ReturnType<import('../logic/gate.js').gateFixtures>} fx
 */
export function addCampusGate(scene, gate, fx, { brickTex }) {
  const brick = new THREE.MeshLambertMaterial({ map: brickTex });
  const stone = new THREE.MeshLambertMaterial({ color: 0xe6e0d4 });
  const steel = new THREE.MeshLambertMaterial({ color: 0xb8bec4 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x2b2f33 });
  const lampMat = new THREE.MeshLambertMaterial({ color: 0xfff4d8, emissive: 0xffe2a0, emissiveIntensity: 0.3 });
  const yaw = yawOf(gate.out);
  const S = fx.pillarSize;

  // 門柱：紅磚柱身、石材底座與柱頭、柱頂門燈
  fx.pillars.forEach(([x, z], i) => {
    const g = new THREE.Group();
    g.position.set(x, 0.1, z);
    g.rotation.y = yaw;
    box(S + 0.2, 0.4, S + 0.2, stone, 0, 0.2, 0, g);
    const body = box(S, 3.0, S, brick, 0, 1.9, 0, g);
    box(S + 0.3, 0.25, S + 0.3, stone, 0, 3.52, 0, g);
    box(S * 0.6, 0.15, S * 0.6, stone, 0, 3.72, 0, g);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), lampMat);
    lamp.position.set(0, 4.0, 0);
    g.add(lamp);
    // 柱身貼圖照實際尺寸重複
    body.geometry.attributes.uv.array.forEach((v, k, arr) => (arr[k] = v * (k % 2 ? 3 : S)));
    if (i === 1) {
      // 直式校名牌：掛在朝校外那面（群組的 +z）
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 2.5), new THREE.MeshLambertMaterial({ map: nameplateTexture() }));
      plate.position.set(0, 1.95, S / 2 + 0.03);
      g.add(plate);
    }
    scene.add(g);
  });

  // 伸縮門（收起來的樣子）：一節一節的 X 形不鏽鋼，底下有輪子
  {
    const g = new THREE.Group();
    const [x, z] = fx.folded.center;
    g.position.set(x, 0.1, z);
    g.rotation.y = yawOf(gate.along) - Math.PI / 2; // 群組的 +x 沿著開口方向
    const L = fx.folded.len;
    const n = Math.round(L / 0.12);
    for (let i = 0; i <= n; i++) {
      const bar = box(0.04, 1.5, 0.04, steel, -L / 2 + (i * L) / n, 0.95, 0, g);
      bar.rotation.z = i % 2 ? 0.35 : -0.35;
    }
    box(L, 0.06, 0.08, steel, 0, 1.72, 0, g);
    box(L, 0.06, 0.08, steel, 0, 0.22, 0, g);
    box(0.5, 1.8, 0.5, new THREE.MeshLambertMaterial({ color: 0x9aa0a6 }), L / 2 + 0.25, 0.9, 0, g); // 門頭（控制箱）
    for (let i = 0; i <= n; i += 3) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 10), dark);
      w.rotation.x = Math.PI / 2;
      w.position.set(-L / 2 + (i * L) / n, 0.1, 0);
      g.add(w);
    }
    scene.add(g);
  }

  // 地上的伸縮門軌道：橫跨整個開口
  {
    const [e0, e1] = gate.edges;
    const len = Math.hypot(e1[0] - e0[0], e1[1] - e0[1]);
    const track = new THREE.Mesh(new THREE.BoxGeometry(len, 0.03, 0.12), dark);
    track.position.set((e0[0] + e1[0]) / 2, 0.16, (e0[1] + e1[1]) / 2);
    track.rotation.y = yawOf(gate.along) - Math.PI / 2;
    scene.add(track);
  }

  // 警衛室：屋簷＋門牌（朝校外那面）
  const plateMat = new THREE.MeshLambertMaterial({ map: plateTexture('警衛室') });
  for (const h of gate.houses) {
    const xs = h.poly.map((p) => p[0]);
    const zs = h.poly.map((p) => p[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
    const proj = (p, d) => (p[0] - cx) * d[0] + (p[1] - cz) * d[1];
    const front = Math.max(...h.poly.map((p) => proj(p, gate.out)));
    const halfW = Math.max(...h.poly.map((p) => Math.abs(proj(p, gate.along))));
    const halfD = Math.max(...h.poly.map((p) => Math.abs(proj(p, gate.out))));
    const g = new THREE.Group();
    g.position.set(cx, 0, cz);
    g.rotation.y = yaw;
    box(halfW * 2 + 0.8, 0.22, halfD * 2 + 1.2, stone, 0, GUARD_HEIGHT + 0.11, 0.3, g);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.44), plateMat);
    plate.position.set(0, GUARD_HEIGHT - 0.55, front + 0.04);
    g.add(plate);
    scene.add(g);
  }
}

/** 警衛室顯示的高度（公尺） */
export const GUARD_HEIGHT = 3.4;

/**
 * 紅磚圍牆：0.9 公尺紅磚矮牆、每 3 公尺一根磚柱、上面鐵欄杆（到 2 公尺高）
 * @param {{line:[number,number][]}[]} walls
 */
export function addBrickWalls(scene, walls, { brickTex }) {
  const base = [];
  const baseUv = [];
  const rail = [];
  const railUv = [];
  const posts = [];
  const H0 = 0.1; // 地面
  const BASE = 0.9;
  const TOP = 2.0;
  const T = 0.3; // 牆厚
  const quadV = (pos, uv, a, b, y0, y1, off, u0, u1) => {
    // 直立的長方形，沿 a→b、在法向偏移 off
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = (-(b[1] - a[1]) / len) * off;
    const nz = ((b[0] - a[0]) / len) * off;
    const A = [a[0] + nx, y0, a[1] + nz], B = [b[0] + nx, y0, b[1] + nz], C = [b[0] + nx, y1, b[1] + nz], D = [a[0] + nx, y1, a[1] + nz];
    pos.push(...A, ...B, ...C, ...A, ...C, ...D);
    uv.push(u0, y0, u1, y0, u1, y1, u0, y0, u1, y1, u0, y1);
  };
  for (const { line } of walls) {
    let u = 0;
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i];
      const b = line[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.2) continue;
      // 矮牆兩面＋頂
      for (const side of [-1, 1]) quadV(base, baseUv, a, b, H0, H0 + BASE, (side * T) / 2, u, u + len);
      const nx = -(b[1] - a[1]) / len;
      const nz = (b[0] - a[0]) / len;
      const tA = [a[0] + (nx * T) / 2, H0 + BASE, a[1] + (nz * T) / 2], tB = [b[0] + (nx * T) / 2, H0 + BASE, b[1] + (nz * T) / 2];
      const tC = [b[0] - (nx * T) / 2, H0 + BASE, b[1] - (nz * T) / 2], tD = [a[0] - (nx * T) / 2, H0 + BASE, a[1] - (nz * T) / 2];
      base.push(...tA, ...tB, ...tC, ...tA, ...tC, ...tD);
      baseUv.push(0, 0, len, 0, len, T, 0, 0, len, T, 0, T);
      // 鐵欄杆（雙面貼圖）
      quadV(rail, railUv, a, b, H0 + BASE, H0 + TOP, 0, u, u + len);
      // 磚柱：每 3 公尺一根，轉角一定有
      const n = Math.max(1, Math.round(len / 3));
      for (let k = 0; k <= n; k++) posts.push({ p: [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) });
      u += len;
    }
  }
  const make = (pos, uv, mat) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    scene.add(m);
  };
  if (base.length) make(base, baseUv, new THREE.MeshLambertMaterial({ map: brickTex, side: THREE.DoubleSide }));
  if (rail.length) make(rail, railUv, new THREE.MeshLambertMaterial({ map: railingTexture(), side: THREE.DoubleSide, alphaTest: 0.5 }));
  if (posts.length) {
    const postGeo = new THREE.BoxGeometry(0.45, TOP + 0.15, 0.45);
    postGeo.translate(0, (TOP + 0.15) / 2 + H0, 0);
    // 柱身 UV 用公尺，紅磚紋理才不會被拉長
    const uvA = postGeo.attributes.uv.array;
    for (let k = 0; k < uvA.length; k += 2) { uvA[k] *= 0.45; uvA[k + 1] *= TOP + 0.15; }
    const capGeo = new THREE.BoxGeometry(0.6, 0.12, 0.6);
    capGeo.translate(0, TOP + 0.21 + H0, 0);
    const im = new THREE.InstancedMesh(postGeo, new THREE.MeshLambertMaterial({ map: brickTex }), posts.length);
    const cap = new THREE.InstancedMesh(capGeo, new THREE.MeshLambertMaterial({ color: 0xe6e0d4 }), posts.length);
    const m = new THREE.Matrix4();
    posts.forEach(({ p, yaw }, i) => {
      m.makeRotationY(yaw);
      m.setPosition(p[0], 0, p[1]);
      im.setMatrixAt(i, m);
      cap.setMatrixAt(i, m);
    });
    im.castShadow = true;
    scene.add(im, cap);
  }
}
