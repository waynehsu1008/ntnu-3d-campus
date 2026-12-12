// 校門與紅磚圍牆（依 2025/2 Google 街景和平東路一段 162 號重塑）：
//   大門牌樓：4 座厚實三段式門柱（淺灰洗石子基座＋紅棕面磚＋淺灰清水混凝土凹凸城垛冠部），
//             中央車道與左右側門上方由淺灰混凝土大橫梁相連，中央橫梁鑲由右至左橫式金色「學大範師灣臺立國」
//   雙開鐵門：深黑色垂直細柵欄門＋頂端金色矛頭尖飾（敞開停在門柱內側）
//   警衛室：左右對稱 2 層樓高紅棕面磚量體＋淺灰基座與城垛頂冠＋1/2 樓白鋁框矩形窗
//   圍牆：淺灰石材基座＋紅磚矮牆＋磚柱＋黑色細柵欄
import * as THREE from 'three';
import { canvasTexture } from './textures.js';

const SCHOOL_NAME_RTL = '學大範師灣臺立國';

/** 純紅棕色面磚（沒有窗戶），1 張貼圖＝1 公尺 × 1 公尺 */
export function plainBrickTexture() {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = '#cfc5b8'; // 磚縫
    g.fillRect(0, 0, s, s);
    const rows = 16;
    const h = s / rows;
    for (let r = 0; r < rows; r++) {
      const w = s / 4;
      for (let c = -1; c < 5; c++) {
        const x = c * w + (r % 2 ? w / 2 : 0);
        const v = 0.86 + ((r * 7 + c * 13) % 9) / 42;
        g.fillStyle = `rgb(${Math.round(166 * v)},${Math.round(78 * v)},${Math.round(54 * v)})`;
        g.fillRect(x + 2, r * h + 2, w - 4, h - 3);
      }
    }
  }, [1, 1]);
}

/** 淺灰清水混凝土／洗石子貼圖（校門基座、橫梁、城垛頂冠） */
function concreteTexture() {
  return canvasTexture(128, (g, s) => {
    g.fillStyle = '#aba9a1';
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 900; i++) {
      const v = 148 + ((i * 37) % 42);
      g.fillStyle = `rgb(${v},${v - 1},${v - 4})`;
      g.fillRect((i * 53) % s, (i * 97) % s, 2, 2);
    }
    // 細緻垂直板模縫線
    g.fillStyle = 'rgba(0,0,0,0.08)';
    for (let x = 0; x < s; x += 32) g.fillRect(x, 0, 1, s);
  }, [2, 2]);
}

/** 鐵欄杆：透明背景上的黑色垂直細柵欄＋上下橫桿＋金色矛頭（大門／圍牆用） */
function railingTexture(goldTips = false) {
  const tex = canvasTexture(128, (g, s) => {
    g.clearRect(0, 0, s, s);
    g.fillStyle = '#1e2226';
    g.fillRect(0, 10, s, 7);
    g.fillRect(0, s - 14, s, 8);
    for (let x = 6; x < s; x += 14) {
      g.fillStyle = '#1e2226';
      g.fillRect(x, 10, 4, s - 16);
      g.fillStyle = goldTips ? '#d4af4a' : '#1e2226';
      g.beginPath();
      g.moveTo(x - 2, 10);
      g.lineTo(x + 2, 1);
      g.lineTo(x + 6, 10);
      g.fill();
    }
  });
  tex.repeat.set(1, 1);
  return tex;
}

/** 正門中央橫梁上的橫式金色浮雕校名（由右至左：學大範師灣臺立國） */
function lintelSignTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 180;
  const g = canvas.getContext('2d');
  g.fillStyle = '#a8a69e';
  g.fillRect(0, 0, 1024, 180);
  // 細微混凝土石粒質感
  for (let i = 0; i < 1600; i++) {
    const v = 148 + ((i * 29) % 36);
    g.fillStyle = `rgb(${v},${v - 1},${v - 4})`;
    g.fillRect((i * 73) % 1024, (i * 41) % 180, 2, 2);
  }
  // 凹框線
  g.strokeStyle = 'rgba(65,62,56,0.45)';
  g.lineWidth = 4;
  g.strokeRect(18, 16, 988, 148);
  g.font = 'bold 74px "DFKai-SB", "BiauKai", "Noto Serif TC", "PMingLiU", serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const chars = [...SCHOOL_NAME_RTL];
  const padX = 110;
  chars.forEach((ch, i) => {
    const x = padX + (i * (1024 - padX * 2)) / (chars.length - 1);
    // 浮雕深色底影
    g.fillStyle = 'rgba(42,34,20,0.65)';
    g.fillText(ch, x + 3, 96);
    // 立體金色字面
    g.fillStyle = '#d9b756';
    g.fillText(ch, x, 92);
  });
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 警衛室正面雙層白色鋁框推拉窗貼圖 */
function guardWindowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 160;
  const g = c.getContext('2d');
  g.fillStyle = '#e8e8e2';
  g.fillRect(0, 0, 128, 160);
  g.fillStyle = '#33404a';
  g.fillRect(10, 10, 50, 140);
  g.fillRect(68, 10, 50, 140);
  g.fillStyle = 'rgba(200,220,235,0.22)';
  g.fillRect(14, 14, 18, 132);
  g.fillRect(72, 14, 18, 132);
  g.fillStyle = '#d5d5ce';
  g.fillRect(0, 76, 128, 7);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 左側門柱內側小型金框校徽門牌 */
function badgeTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 80;
  const g = c.getContext('2d');
  g.fillStyle = '#c9a64c';
  g.fillRect(0, 0, 128, 80);
  g.fillStyle = '#263a5c';
  g.fillRect(6, 6, 116, 68);
  g.fillStyle = '#f2d98a';
  g.beginPath(); g.arc(64, 30, 14, 0, Math.PI * 2); g.fill();
  g.font = 'bold 15px "Noto Sans TC", sans-serif';
  g.textAlign = 'center';
  g.fillText('和平東路一段162號', 64, 62);
  const tex = new THREE.CanvasTexture(c);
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

/** 依街景畫一座三段式校門門柱（淺灰石材基座＋紅棕面磚＋淺灰凹凸城垛冠部） */
function buildGatePillar(S, totalH, brick, stone, parent, x = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const baseH = 1.45;
  const crownH = 1.65;
  const midH = Math.max(2.0, totalH - baseH - crownH);
  // 底部略外凸洗石子基座
  box(S + 0.16, baseH, S + 0.16, stone, 0, baseH / 2, 0, g);
  // 中段紅棕面磚
  const body = box(S, midH, S, brick, 0, baseH + midH / 2, 0, g);
  body.geometry.attributes.uv.array.forEach((v, k, arr) => (arr[k] = v * (k % 2 ? midH : S)));
  // 頂部淺灰混凝土凹凸城垛冠部
  const cy = baseH + midH;
  box(S + 0.14, 0.24, S + 0.14, stone, 0, cy + 0.12, 0, g); // 冠部線腳
  box(S + 0.06, crownH - 0.35, S + 0.06, stone, 0, cy + 0.24 + (crownH - 0.35) / 2, 0, g);
  // 城垛中央凸起與兩側階梯
  box(S * 0.48, 0.34, S + 0.08, stone, 0, cy + crownH - 0.05, 0, g);
  for (const sx of [-S * 0.38, S * 0.38]) box(S * 0.26, 0.2, S + 0.08, stone, sx, cy + crownH - 0.12, 0, g);
  parent.add(g);
}

/**
 * 依 2025/2 Google 街景重建師大校門大門牌樓、2 層樓警衛室與敞開的黑鐵尖矛門
 * @param {ReturnType<import('../logic/gate.js').findGate>} gate
 * @param {ReturnType<import('../logic/gate.js').gateFixtures>} fx
 */
export function addCampusGate(scene, gate, fx, { brickTex }) {
  const brick = new THREE.MeshLambertMaterial({ map: brickTex });
  const stone = new THREE.MeshLambertMaterial({ map: concreteTexture() });
  const dark = new THREE.MeshLambertMaterial({ color: 0x22262a });
  const gateLeafMat = new THREE.MeshLambertMaterial({ map: railingTexture(true), side: THREE.DoubleSide, alphaTest: 0.5 });
  const stripeMat = new THREE.MeshLambertMaterial({ color: 0xebebe6 });
  const winMat = new THREE.MeshLambertMaterial({ map: guardWindowTexture() });
  const yaw = yawOf(gate.out);
  const S = Math.max(1.35, fx.pillarSize);
  const mainSpan = Math.hypot(fx.pillars[1][0] - fx.pillars[0][0], fx.pillars[1][1] - fx.pillars[0][1]);
  const PILLAR_H = 7.4; // 街景雙層大門牌樓高度（約 7.4m）

  // 1. 兩座中央主要門柱（夾住車道大門，位置對齊 fx.pillars 與碰撞）
  fx.pillars.forEach(([x, z], i) => {
    const g = new THREE.Group();
    g.position.set(x, 0.1, z);
    g.rotation.y = yaw;
    buildGatePillar(S, PILLAR_H, brick, stone, g);
    if (i === 0) {
      // 門柱朝外的小型金色門牌匾額
      const badge = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.42), new THREE.MeshLambertMaterial({ map: badgeTexture() }));
      badge.position.set(0, 2.35, S / 2 + 0.02);
      g.add(badge);
    }
    scene.add(g);
  });

  // 2. 橫跨中央大門上方的淺灰混凝土大橫梁＋由右至左橫式金色「學大範師灣臺立國」
  {
    const g = new THREE.Group();
    g.position.set(gate.center[0], 0.1, gate.center[1]);
    g.rotation.y = yaw;
    const beamW = mainSpan + S * 0.4;
    const beamH = 1.28;
    const beamY = 5.45; // 淨高 ~4.8m，大型車輛與人物可自由穿過
    box(beamW, beamH, 1.08, stone, 0, beamY, 0, g);
    // 橫梁頂部線腳
    box(beamW + 0.1, 0.14, 1.2, stone, 0, beamY + beamH / 2 + 0.06, 0, g);
    // 中央橫式金色浮雕校名（朝校外 +z）
    const signW = Math.min(beamW - 1.4, 9.2);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(signW, beamH * 0.88), new THREE.MeshLambertMaterial({ map: lintelSignTexture() }));
    sign.position.set(0, beamY, 0.56);
    g.add(sign);
    // 校內側也掛同樣的橫梁飾面
    const signBack = new THREE.Mesh(new THREE.PlaneGeometry(signW, beamH * 0.88), new THREE.MeshLambertMaterial({ map: lintelSignTexture() }));
    signBack.position.set(0, beamY, -0.56);
    signBack.rotation.y = Math.PI;
    g.add(signBack);
    scene.add(g);
  }

  // 3. 中央雙開黑鐵柵欄門（敞開在兩根主柱內側，頂端帶金色矛頭尖飾）＋地面白色減速條紋
  {
    const g = new THREE.Group();
    g.position.set(gate.center[0], 0.1, gate.center[1]);
    g.rotation.y = yaw;
    const leafLen = Math.min(2.6, gate.opening * 0.2);
    const halfOpen = mainSpan / 2 - S / 2 - 0.15;
    for (const side of [-1, 1]) {
      const leaf = new THREE.Mesh(new THREE.PlaneGeometry(leafLen, 2.35), gateLeafMat);
      leaf.position.set(side * halfOpen, 1.28, -leafLen / 2 - 0.1);
      leaf.rotation.y = Math.PI / 2;
      g.add(leaf);
    }
    // 門內側車道地面白色減速條紋（依街景）
    const stripCount = Math.max(4, Math.floor((mainSpan - 2.5) / 1.5));
    for (let i = 0; i < stripCount; i++) {
      const x = -((stripCount - 1) * 1.35) / 2 + i * 1.35;
      box(0.45, 0.02, 1.6, stripeMat, x, 0.07, 1.5, g);
    }
    scene.add(g);
  }

  // 4. 兩側 2 層樓高紅棕面磚警衛室：淺灰石材基座、淺灰城垛女兒牆、1/2 樓白鋁框雙開窗與側門連接橫梁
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
    g.position.set(cx, 0.1, cz);
    g.rotation.y = yaw;
    // 淺灰石材基座圍邊
    box(halfW * 2 + 0.18, 1.3, halfD * 2 + 0.18, stone, 0, 0.65, 0, g);
    // 頂部淺灰混凝土線腳＋城垛女兒牆
    box(halfW * 2 + 0.28, 0.26, halfD * 2 + 0.28, stone, 0, GUARD_HEIGHT + 0.12, 0, g);
    box(halfW * 2 + 0.14, 0.95, halfD * 2 + 0.14, stone, 0, GUARD_HEIGHT + 0.72, 0, g);
    // 面對和平東路側 1、2 樓白色鋁框推拉窗
    for (const wy of [2.15, 4.55]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.45), winMat);
      win.position.set(0, wy, front + 0.05);
      g.add(win);
    }
    scene.add(g);
  }
}

/** 警衛室顯示的高度（公尺，依 2025/2 Google 街景為 2 層樓紅棕面磚建築） */
export const GUARD_HEIGHT = 6.0;

/**
 * 紅磚圍牆（依街景）：淺灰石材基座＋紅棕面磚矮牆＋磚柱（石材壓頂）＋黑色垂直細柵欄
 * @param {{line:[number,number][]}[]} walls
 */
export function addBrickWalls(scene, walls, { brickTex }) {
  const base = [];
  const baseUv = [];
  const rail = [];
  const railUv = [];
  const posts = [];
  const H0 = 0.1;
  const BASE = 0.95;
  const TOP = 2.05;
  const T = 0.32;
  const quadV = (pos, uv, a, b, y0, y1, off, u0, u1) => {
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
      for (const side of [-1, 1]) quadV(base, baseUv, a, b, H0, H0 + BASE, (side * T) / 2, u, u + len);
      const nx = -(b[1] - a[1]) / len;
      const nz = (b[0] - a[0]) / len;
      const tA = [a[0] + (nx * T) / 2, H0 + BASE, a[1] + (nz * T) / 2], tB = [b[0] + (nx * T) / 2, H0 + BASE, b[1] + (nz * T) / 2];
      const tC = [b[0] - (nx * T) / 2, H0 + BASE, b[1] - (nz * T) / 2], tD = [a[0] - (nx * T) / 2, H0 + BASE, a[1] - (nz * T) / 2];
      base.push(...tA, ...tB, ...tC, ...tA, ...tC, ...tD);
      baseUv.push(0, 0, len, 0, len, T, 0, 0, len, T, 0, T);
      quadV(rail, railUv, a, b, H0 + BASE, H0 + TOP, 0, u, u + len);
      const n = Math.max(1, Math.round(len / 3.2));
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
  if (rail.length) make(rail, railUv, new THREE.MeshLambertMaterial({ map: railingTexture(false), side: THREE.DoubleSide, alphaTest: 0.5 }));
  if (posts.length) {
    const postGeo = new THREE.BoxGeometry(0.46, TOP + 0.16, 0.46);
    postGeo.translate(0, (TOP + 0.16) / 2 + H0, 0);
    const uvA = postGeo.attributes.uv.array;
    for (let k = 0; k < uvA.length; k += 2) { uvA[k] *= 0.46; uvA[k + 1] *= TOP + 0.16; }
    const capGeo = new THREE.BoxGeometry(0.6, 0.14, 0.6);
    capGeo.translate(0, TOP + 0.23 + H0, 0);
    const im = new THREE.InstancedMesh(postGeo, new THREE.MeshLambertMaterial({ map: brickTex }), posts.length);
    const cap = new THREE.InstancedMesh(capGeo, new THREE.MeshLambertMaterial({ color: 0xb4b1a8 }), posts.length);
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
