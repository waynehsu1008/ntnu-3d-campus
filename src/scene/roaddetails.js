// 道路細節：停止線、機車停等區、車道虛線、路緣紅線、人孔蓋、排水溝蓋、補丁柏油。
// 位置由 src/logic/roadmarks.js 算（有測試），這裡只負責畫。同一種東西合併成一個網格，物件數少。
import * as THREE from 'three';
import { canvasTexture, rng } from './textures.js';
import { stopMarks, manholes, drainGrates, laneArrows, busBays } from '../logic/roadmarks.js';

const MARK_Y = 0.046; // 與 streetscape 的標線同高（柏油在 0.036，壓薄讓角色鞋底不沉沒）

/** 矩形 {c,u,hu,hv} → 兩個朝上的三角形（含 0～1 的 UV） */
function pushRect(pos, uv, { c, u, hu, hv }, y, flipV = false) {
  const n = [-u[1], u[0]];
  const p = (a, b) => [c[0] + u[0] * hu * a + n[0] * hv * b, y, c[1] + u[1] * hu * a + n[1] * hv * b];
  const A = p(-1, -1), B = p(1, -1), C = p(1, 1), D = p(-1, 1);
  // three.js 的 y 朝上，(A→B)×(A→C) 的 y 分量要是正的才朝上
  const up = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]) > 0;
  if (up) pos.push(...A, ...B, ...C, ...A, ...C, ...D);
  else pos.push(...A, ...C, ...B, ...A, ...D, ...C);
  if (uv) {
    const q = up ? [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1] : [0, 0, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1];
    for (let i = 0; i < q.length; i += 2) uv.push(q[i], flipV ? 1 - q[i + 1] : q[i + 1]);
  }
}

function mesh(pos, uv, material, y = 0) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, material);
  m.position.y = y;
  m.receiveShadow = true;
  return m;
}

/** 機車停等區的白框：四條邊 */
function boxOutline(r, w = 0.1) {
  const { c, u, hu, hv } = r;
  const n = [-u[1], u[0]];
  const at = (a, b) => [c[0] + u[0] * a + n[0] * b, c[1] + u[1] * a + n[1] * b];
  return [
    { c: at(0, hv - w), u, hu, hv: w },
    { c: at(0, -hv + w), u, hu, hv: w },
    { c: at(hu - w, 0), u, hu: w, hv },
    { c: at(-hu + w, 0), u, hu: w, hv },
  ];
}

/** 停等區裡的機車圖示（白色清晰剪影＋「機車停等區」字樣），透明背景 */
function scooterDecalTexture() {
  return canvasTexture(512, (g, s) => {
    g.clearRect(0, 0, s, s);
    g.fillStyle = 'rgba(248,248,244,0.96)';
    g.strokeStyle = 'rgba(248,248,244,0.96)';
    // 機車側面剪影（臺灣道路標線風格：簡潔俐落輪廓）
    g.lineWidth = s * 0.036;
    g.beginPath(); g.arc(s * 0.28, s * 0.50, s * 0.095, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(s * 0.72, s * 0.50, s * 0.095, 0, Math.PI * 2); g.stroke();
    // 車身與踏板
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(s * 0.24, s * 0.42);
    g.lineTo(s * 0.44, s * 0.34);
    g.lineTo(s * 0.54, s * 0.46);
    g.lineTo(s * 0.67, s * 0.46);
    g.lineTo(s * 0.63, s * 0.22);
    g.stroke();
    // 把手與座椅
    g.fillRect(s * 0.24, s * 0.30, s * 0.21, s * 0.055);
    g.fillRect(s * 0.55, s * 0.19, s * 0.15, s * 0.042);
    g.font = `900 ${Math.round(s * 0.155)}px "Noto Sans TC", "Microsoft JhengHei", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('機車停等區', s / 2, s * 0.80);
  });
}

/**
 * 車道方向箭頭貼圖（+x 指向行車前方；因 CanvasTexture flipY=true，Canvas 頂部 y=0 對應駕駛右手邊＝右轉，底部 y=H 對應左手邊＝左轉）
 * 採高解析度與加粗筆劃（符合臺灣道路標線清晰比例），俯瞰與平視皆銳利醒目。
 */
function arrowTexture(kind = 'through') {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(248,248,244,0.97)';
  g.strokeStyle = 'rgba(248,248,244,0.97)';
  g.lineCap = 'butt';
  g.lineJoin = 'miter';
  const cy = 128;
  const head = (x, y, dx, dy, sz = 52) => {
    const nx = -dy;
    const ny = dx;
    g.beginPath();
    g.moveTo(x + dx * sz * 1.25, y + dy * sz * 1.25);
    g.lineTo(x - dx * sz * 0.38 + nx * sz * 0.85, y - dy * sz * 0.38 + ny * sz * 0.85);
    g.lineTo(x - dx * sz * 0.38 - nx * sz * 0.85, y - dy * sz * 0.38 - ny * sz * 0.85);
    g.closePath();
    g.fill();
  };
  const turnBranch = (dirSign) => {
    // dirSign = -1 朝 y=0（右轉）；dirSign = +1 朝 y=256（左轉）
    g.lineWidth = 34;
    g.beginPath();
    g.moveTo(192, cy);
    g.quadraticCurveTo(308, cy, 326, cy + dirSign * 66);
    g.stroke();
    head(328, cy + dirSign * 70, 0.16, dirSign * 0.98, 40);
  };
  const hasThrough = kind === 'through' || kind === 'through_left' || kind === 'through_right';
  const hasLeft = kind === 'left' || kind === 'through_left' || kind === 'left_right';
  const hasRight = kind === 'right' || kind === 'through_right' || kind === 'left_right';

  // 加粗主幹
  g.fillRect(24, cy - 20, hasThrough ? 350 : 214, 40);
  if (hasThrough) head(412, cy, 1, 0, 56);
  if (hasRight) turnBranch(-1);
  if (hasLeft) turnBranch(1);

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** 「公車停靠區」鮮明黃色大字（沿貼圖 +x 寫，配 flipV=true 讓路旁與駕駛皆正向閱讀） */
function busBayTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffd230';
  g.font = '900 84px "Microsoft JhengHei", "Noto Sans TC", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('公車停靠區', 256, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** 人孔蓋：鑄鐵圓蓋、同心圓紋、中間字樣 */
function manholeTexture() {
  return canvasTexture(128, (g, s) => {
    const c = s / 2;
    g.fillStyle = '#3b3d40';
    g.beginPath(); g.arc(c, c, c - 1, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#5a5d62';
    g.lineWidth = 4;
    for (const r of [c - 6, c * 0.7, c * 0.45]) { g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke(); }
    g.lineWidth = 3;
    for (let a = 0; a < Math.PI; a += Math.PI / 6) {
      g.beginPath(); g.moveTo(c + Math.cos(a) * c * 0.45, c + Math.sin(a) * c * 0.45); g.lineTo(c + Math.cos(a) * (c - 8), c + Math.sin(a) * (c - 8)); g.stroke();
      g.beginPath(); g.moveTo(c - Math.cos(a) * c * 0.45, c - Math.sin(a) * c * 0.45); g.lineTo(c - Math.cos(a) * (c - 8), c - Math.sin(a) * (c - 8)); g.stroke();
    }
    g.fillStyle = '#6a6d72';
    g.font = `bold ${s * 0.16}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('污水', c, c);
  });
}

/** 排水溝蓋：鐵柵 */
function grateTexture() {
  return canvasTexture(128, (g, s) => {
    g.fillStyle = '#2f3134';
    g.fillRect(0, 0, s, s);
    g.fillStyle = '#121314';
    for (let x = 10; x < s - 6; x += 12) g.fillRect(x, 12, 6, s - 24);
    g.strokeStyle = '#55585d';
    g.lineWidth = 6;
    g.strokeRect(3, 3, s - 6, s - 6);
  });
}

/** 補過的柏油：深色不規則塊 */
function patchTexture() {
  return canvasTexture(128, (g, s) => {
    g.clearRect(0, 0, s, s);
    const r = rng(5);
    g.fillStyle = 'rgba(52,55,60,0.55)';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const rad = s * (0.36 + r() * 0.12);
      g.lineTo(s / 2 + Math.cos(a) * rad, s / 2 + Math.sin(a) * rad);
    }
    g.fill();
    for (let i = 0; i < 300; i++) {
      g.fillStyle = `rgba(30,30,34,${0.15 + r() * 0.2})`;
      g.fillRect(s * 0.2 + r() * s * 0.6, s * 0.2 + r() * s * 0.6, 2, 2);
    }
  });
}

/**
 * @param {THREE.Scene} scene
 * @param {{roads, crossings, signals, busStops}} campus
 * @param {(p:[number,number]) => boolean} [nearby] 只畫這個範圍內的細節（省效能）
 */
export function addRoadDetails(scene, campus, nearby = () => true) {
  const { roads, crossings = [], signals = [] } = campus;
  const keep = (r) => nearby(r.c);

  // 白色：停止線、停等區外框、車道虛線
  const { stopLines, scooterBoxes } = stopMarks(crossings, roads, { signals });
  const boxes = scooterBoxes.filter(keep);
  const white = [];
  // 車道虛線、路緣紅線改由 roadlines.js 畫成連續的線（scene/streetscape.js addRoadLines）
  for (const r of [...stopLines.filter(keep), ...boxes.flatMap((b) => boxOutline(b))]) pushRect(white, null, r, 0);
  if (white.length) scene.add(mesh(white, null, new THREE.MeshLambertMaterial({ color: 0xf2f2ee }), MARK_Y + 0.004));

  // 停等區裡的機車圖示：給等紅燈的騎士看。b.u 是騎士的右手方向（文字由左往右），
  // 寬度達 9 公尺以上的多車道停等區並排 2 組圖示，較窄的停等區置中 1 組，比例自然不拉扁。
  const decal = [];
  const decalUv = [];
  for (const b of boxes) {
    const sz = Math.min(b.hv * 0.88, b.hu * 0.78, 1.75);
    const offsets = b.hu >= 4.5 ? [-b.hu * 0.45, b.hu * 0.45] : [0];
    for (const off of offsets) {
      const c = [b.c[0] + b.u[0] * off, b.c[1] + b.u[1] * off];
      pushRect(decal, decalUv, { c, u: b.u, hu: sz, hv: sz }, 0, true);
    }
  }
  if (decal.length) {
    scene.add(mesh(decal, decalUv, new THREE.MeshLambertMaterial({ map: scooterDecalTexture(), transparent: true, depthWrite: false }), MARK_Y + 0.006));
  }

  // 停止線後面每個車道的方向箭頭（依種類分組合併，支援直行、左轉、右轉、直左、直右、左右）
  const byKind = new Map();
  for (const a of laneArrows(crossings, roads, { signals }).filter(keep)) {
    const k = a.kind ?? 'through';
    if (!byKind.has(k)) byKind.set(k, { pos: [], uv: [] });
    const g = byKind.get(k);
    pushRect(g.pos, g.uv, a, 0);
  }
  for (const [k, { pos, uv }] of byKind) {
    scene.add(mesh(pos, uv, new THREE.MeshLambertMaterial({ map: arrowTexture(k), transparent: true, depthWrite: false }), MARK_Y + 0.006));
  }

  // 公車停靠區：黃框＋正向閱讀的清晰黃字（flipV=true 修正文字上下顛倒）
  const bays = busBays(campus.busStops ?? [], roads).filter(keep);
  const yellow = [];
  for (const b of bays) for (const r of boxOutline(b, 0.14)) pushRect(yellow, null, r, 0);
  if (yellow.length) scene.add(mesh(yellow, null, new THREE.MeshLambertMaterial({ color: 0xffd230 }), MARK_Y + 0.005));
  const bayText = [];
  const bayUv = [];
  for (const b of bays) pushRect(bayText, bayUv, { c: b.c, u: b.u, hu: Math.min(b.hu - 1.2, 4.4), hv: Math.min(b.hv - 0.25, 0.95) }, 0, true);
  if (bayText.length) scene.add(mesh(bayText, bayUv, new THREE.MeshLambertMaterial({ map: busBayTexture(), transparent: true, depthWrite: false }), MARK_Y + 0.007));

  // 排水溝蓋
  const grates = [];
  const grateUv = [];
  for (const r of drainGrates(roads, crossings).filter(keep)) pushRect(grates, grateUv, r, 0);
  if (grates.length) scene.add(mesh(grates, grateUv, new THREE.MeshLambertMaterial({ map: grateTexture() }), MARK_Y + 0.003));

  // 人孔蓋（圓形，用 InstancedMesh）與柏油補丁
  const holes = manholes(roads, crossings).filter((p) => nearby(p));
  if (holes.length) {
    const geo = new THREE.CircleGeometry(0.45, 20);
    geo.rotateX(-Math.PI / 2);
    const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ map: manholeTexture() }), holes.length);
    const m = new THREE.Matrix4();
    holes.forEach(([x, z], i) => {
      m.makeRotationY((i * 2.399) % (Math.PI * 2));
      m.setPosition(x, MARK_Y + 0.003, z);
      im.setMatrixAt(i, m);
    });
    im.receiveShadow = true;
    scene.add(im);

    // 每隔兩個人孔蓋，旁邊有一塊補過的柏油
    const patch = [];
    const patchUv = [];
    const r = rng(17);
    holes.forEach(([x, z], i) => {
      if (i % 2) return;
      const a = r() * Math.PI;
      pushRect(patch, patchUv, { c: [x + (r() - 0.5) * 3, z + (r() - 0.5) * 3], u: [Math.cos(a), Math.sin(a)], hu: 1.2 + r() * 1.5, hv: 0.8 + r() }, 0);
    });
    scene.add(mesh(patch, patchUv, new THREE.MeshLambertMaterial({ map: patchTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 0.039));
  }
}
