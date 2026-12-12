// 街景：樹、斑馬線、標線、路燈、紅綠燈、圍牆。大量重複的物件用 InstancedMesh。
import * as THREE from 'three';
import { pointInPolygon, bbox, distance } from '../logic/geometry.js';
import { offsetLine } from '../logic/roadlines.js';
import { shouldHideTreeCanopy } from '../logic/props.js';
import { crossingsWithBridges } from '../logic/roadmarks.js';
import { ANIME_PALETTE } from '../logic/animeStyle.js';
import { attachInstancedOutline } from './animeStyle.js';

function hash(x, z) {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** 公園、樹林裡依密度補種樹；回傳 [x,z] 陣列 */
export function scatterTrees(areas, spacing) {
  const out = [];
  for (const area of areas) {
    if (!['park', 'forest'].includes(area.kind)) continue;
    const step = area.kind === 'forest' ? spacing * 0.7 : spacing;
    const box = bbox(area.poly);
    for (let x = box.minX + step / 2; x < box.maxX; x += step) {
      for (let z = box.minZ + step / 2; z < box.maxZ; z += step) {
        const p = [x + (hash(x, z) - 0.5) * step * 0.8, z + (hash(z, x) - 0.5) * step * 0.8];
        if (pointInPolygon(p, area.poly)) out.push(p);
      }
    }
  }
  return out;
}

export function addTrees(scene, points, highQuality) {
  const n = points.length;
  const trunkGeo = new THREE.CylinderGeometry(0.14, 0.22, 2.8, 6);
  trunkGeo.translate(0, 1.4, 0);
  const crownGeo = new THREE.IcosahedronGeometry(1.7, 1);
  crownGeo.translate(0, 3.9, 0);
  const crown2Geo = new THREE.IcosahedronGeometry(1.15, 1);
  crown2Geo.translate(0.6, 4.9, 0.3);
  // 第三團樹冠（闊葉樹看起來比較蓬）與高瘦的尖頂樹（約四分之一）
  const crown3Geo = new THREE.IcosahedronGeometry(1.05, 1);
  crown3Geo.translate(-0.85, 4.2, -0.55);
  const coneGeo = new THREE.ConeGeometry(1.25, 4.6, 8);
  coneGeo.translate(0, 4.7, 0);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x6b4f3a }), n);
  const crowns = new THREE.InstancedMesh(crownGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), n);
  const tops = new THREE.InstancedMesh(crown2Geo, new THREE.MeshLambertMaterial({ color: 0xffffff }), n);
  const sides = new THREE.InstancedMesh(crown3Geo, new THREE.MeshLambertMaterial({ color: 0xffffff }), n);
  const cones = new THREE.InstancedMesh(coneGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), n);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const color = new THREE.Color();
  const greens = ANIME_PALETTE.foliageGreens;
  const zero0 = new THREE.Matrix4().makeScale(0, 0, 0);
  const baseMatrices = [];
  const isColumnar = [];
  const hasSide = [];
  points.forEach(([x, z], i) => {
    const h = hash(x, z);
    const h2 = hash(z * 1.7 + 3, x * 0.3 - 1);
    const s = 0.7 + h * 0.5;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), h * Math.PI * 2);
    // 樹冠稍微壓扁或拉高，每棵不一樣
    m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s * (0.9 + h2 * 0.25), s));
    baseMatrices.push(m.clone());
    trunks.setMatrixAt(i, m);
    const columnar = h2 < 0.25;
    const sideOn = !columnar && h2 <= 0.85;
    isColumnar.push(columnar);
    hasSide.push(sideOn);
    crowns.setMatrixAt(i, columnar ? zero0 : m);
    tops.setMatrixAt(i, columnar ? zero0 : m);
    sides.setMatrixAt(i, sideOn ? m : zero0);
    cones.setMatrixAt(i, columnar ? m : zero0);
    color.setHex(greens[Math.floor(h * greens.length) % greens.length]);
    crowns.setColorAt(i, color);
    cones.setColorAt(i, color.clone().offsetHSL(0.02, 0, -0.05));
    tops.setColorAt(i, color.clone().offsetHSL(0, 0, 0.05));
    sides.setColorAt(i, color.clone().offsetHSL(-0.01, 0.02, -0.03));
  });
  for (const mesh of [sides, cones]) {
    mesh.castShadow = highQuality;
    mesh.userData.animeKind = 'foliage';
    scene.add(mesh);
    scene.add(attachInstancedOutline(mesh, 0.055));
  }
  for (const mesh of [trunks, crowns, tops]) {
    mesh.castShadow = highQuality;
    mesh.receiveShadow = false;
    mesh.userData.animeKind = mesh === trunks ? 'world' : 'foliage';
    scene.add(mesh);
    scene.add(attachInstancedOutline(mesh, mesh === trunks ? 0.028 : 0.06));
  }
  // 只有鏡頭真正鑽進樹冠內部（< 1.45m 且在樹冠高度層）才暫時隱藏樹冠避免整片綠色遮畫面；
  // 角色貼近樹旁時絕不讓樹消失，且樹幹永遠保留在原地
  const canopyMeshes = [crowns, tops, sides, cones];
  const hidden = new Set();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  return {
    meshes: [trunks, ...canopyMeshes],
    hideNear(cam, radius = 1.45) {
      let changed = false;
      points.forEach((pt, i) => {
        const near = shouldHideTreeCanopy(pt, cam, { radius });
        if (near === hidden.has(i)) return;
        changed = true;
        if (near) hidden.add(i);
        else hidden.delete(i);
        const bm = baseMatrices[i];
        crowns.setMatrixAt(i, near || isColumnar[i] ? zero : bm);
        tops.setMatrixAt(i, near || isColumnar[i] ? zero : bm);
        sides.setMatrixAt(i, near || !hasSide[i] ? zero : bm);
        cones.setMatrixAt(i, near || !isColumnar[i] ? zero : bm);
      });
      if (changed) for (const mesh of canopyMeshes) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

function quad(pos, c, dirU, dirV, hu, hv, y) {
  const p = (su, sv) => [c[0] + dirU[0] * hu * su + dirV[0] * hv * sv, y, c[1] + dirU[1] * hu * su + dirV[1] * hv * sv];
  const a = p(-1, -1), b = p(1, -1), cc = p(1, 1), d = p(-1, 1);
  // 依面朝上的順序輸出
  const cross = (b[2] - a[2]) * (cc[0] - a[0]) - (b[0] - a[0]) * (cc[2] - a[2]);
  if (cross >= 0) pos.push(...a, ...b, ...cc, ...a, ...cc, ...d);
  else pos.push(...a, ...cc, ...b, ...a, ...d, ...cc);
}

function flatMesh(pos, color, y) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const normals = new Float32Array(pos.length);
  for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color }));
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

/** 斑馬線：沿道路方向的白色長條，橫跨整個路面 */
export function addCrossings(scene, crossings) {
  const pos = [];
  for (const { p, dir, width } of crossingsWithBridges(crossings)) {
    const n = [-dir[1], dir[0]];
    for (let w = -width / 2 + 0.6; w <= width / 2 - 0.6; w += 1.1) {
      quad(pos, [p[0] + n[0] * w, p[1] + n[1] * w], dir, n, 1.8, 0.3, 0);
    }
  }
  if (pos.length) {
    const m = flatMesh(pos, 0xf4f4f0, 0.052);
    m.material.polygonOffset = true;
    m.material.polygonOffsetFactor = -3;
    scene.add(m);
  }
}

/** 道路標線：主要道路畫黃色雙實線，其他車道畫白色虛線 */
export function addRoadMarkings(scene, roads) {
  const white = [];
  const yellow = [];
  for (const r of roads) {
    if (r.width < 7 || ['footway', 'path', 'steps', 'pedestrian', 'cycleway', 'service'].includes(r.kind)) continue;
    const main = ['primary', 'secondary'].includes(r.kind);
    for (let i = 0; i < r.line.length - 1; i++) {
      const a = r.line[i];
      const b = r.line[i + 1];
      const len = distance(a, b);
      if (len < 1) continue;
      const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      const n = [-d[1], d[0]];
      if (main) {
        for (const off of [-0.2, 0.2]) {
          quad(yellow, [(a[0] + b[0]) / 2 + n[0] * off, (a[1] + b[1]) / 2 + n[1] * off], d, n, len / 2, 0.07, 0);
        }
      } else {
        for (let t = 2; t < len - 2; t += 7) {
          quad(white, [a[0] + d[0] * t, a[1] + d[1] * t], d, n, 1.5, 0.08, 0);
        }
      }
    }
  }
  if (white.length) scene.add(flatMesh(white, 0xf2f2ee, 0.19));
  if (yellow.length) scene.add(flatMesh(yellow, 0xe8b923, 0.19));
}

export function addLamps(scene, points) {
  if (!points.length) return { setNight() {} };
  const pole = new THREE.CylinderGeometry(0.08, 0.12, 6.5, 6);
  pole.translate(0, 3.25, 0);
  const arm = new THREE.BoxGeometry(1.4, 0.1, 0.1);
  arm.translate(0.6, 6.4, 0);
  const head = new THREE.BoxGeometry(0.6, 0.18, 0.3);
  head.translate(1.2, 6.3, 0);
  const metal = new THREE.MeshLambertMaterial({ color: 0x4a5058 });
  const light = new THREE.MeshLambertMaterial({ color: 0xfff6d8, emissive: 0xffe2a0, emissiveIntensity: 0.2 });
  addInstanced(scene, [pole, arm], metal, points);
  addInstanced(scene, [head], light, points);
  // 夜間路燈照在地上的光圈（假光：半透明疊加，比真的燈光省效能）
  const pool = new THREE.CircleGeometry(5, 24);
  pool.rotateX(-Math.PI / 2);
  const poolMat = new THREE.MeshBasicMaterial({ color: 0xffd08a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const pools = new THREE.InstancedMesh(pool, poolMat, points.length);
  const m = new THREE.Matrix4();
  points.forEach(([x, z], i) => {
    m.makeTranslation(x + 1.2, 0.25, z);
    pools.setMatrixAt(i, m);
  });
  scene.add(pools);
  return {
    setNight(f) {
      light.emissiveIntensity = 0.2 + f * 2.5;
      poolMat.opacity = f * 0.35;
      pools.visible = f > 0.02;
    },
  };
}

export function addSignals(scene, points) {
  if (!points.length) return;
  const pole = new THREE.CylinderGeometry(0.1, 0.12, 4.2, 6);
  pole.translate(0, 2.1, 0);
  const box = new THREE.BoxGeometry(0.35, 1, 0.3);
  box.translate(0, 3.8, 0.2);
  addInstanced(scene, [pole], new THREE.MeshLambertMaterial({ color: 0x5a6068 }), points);
  addInstanced(scene, [box], new THREE.MeshLambertMaterial({ color: 0xc7a42a }), points);
}

function addInstanced(scene, geos, material, points) {
  for (const geo of geos) {
    const mesh = new THREE.InstancedMesh(geo, material, points.length);
    const m = new THREE.Matrix4();
    points.forEach(([x, z], i) => {
      m.makeRotationY(hash(x, z) * Math.PI * 2);
      m.setPosition(x, 0, z);
      mesh.setMatrixAt(i, m);
    });
    mesh.castShadow = true;
    scene.add(mesh);
  }
}

/** 圍牆與欄杆 */
export function addBarriers(scene, barriers) {
  const wall = [];
  const fence = [];
  for (const b of barriers) {
    const h = b.kind === 'wall' ? 2 : 1.4;
    const target = b.kind === 'wall' ? wall : fence;
    for (let i = 0; i < b.line.length - 1; i++) {
      const [x1, z1] = b.line[i];
      const [x2, z2] = b.line[i + 1];
      target.push(x1, 0, z1, x2, 0, z2, x2, h, z2, x1, 0, z1, x2, h, z2, x1, h, z1);
    }
  }
  const make = (pos, mat) => {
    if (!pos.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    scene.add(mesh);
  };
  make(wall, new THREE.MeshLambertMaterial({ color: 0xc9c2b6, side: THREE.DoubleSide }));
  make(fence, new THREE.MeshLambertMaterial({ color: 0x2f4a3a, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }));
}

/** 校外建築屋頂：水塔、冷氣室外機、鐵皮頂樓加蓋（台北街景常見） */
export function addRooftops(scene, buildings, highQuality, include = (b) => !b.campus) {
  const tanks = [];
  const sheds = [];
  for (const b0 of buildings) {
    if (!include(b0) || b0.height < 7) continue;
    // 有分段的建築用最高那一段的屋頂
    const b = b0.parts?.length ? b0.parts.reduce((a, p) => (p.height > a.height ? p : a)) : b0;
    if (b.height < 7) continue;
    let cx = 0, cz = 0;
    for (const [x, z] of b.poly) { cx += x; cz += z; }
    cx /= b.poly.length;
    cz /= b.poly.length;
    if (!pointInPolygon([cx, cz], b.poly)) continue;
    const box = bbox(b.poly);
    const size = Math.min(box.maxX - box.minX, box.maxZ - box.minZ);
    if (size < 6) continue;
    const h = hash(cx, cz);
    tanks.push([cx + (h - 0.5) * size * 0.4, b.height + 0.9, cz + (hash(cz, cx) - 0.5) * size * 0.4]);
    if (size > 9 && h > 0.55) {
      let bestL = 0;
      let yaw = 0;
      for (let i = 0; i < b.poly.length; i++) {
        const p0 = b.poly[i];
        const p1 = b.poly[(i + 1) % b.poly.length];
        const dx = p1[0] - p0[0];
        const dz = p1[1] - p0[1];
        const l = Math.hypot(dx, dz);
        if (l > bestL) {
          bestL = l;
          yaw = Math.atan2(dx, dz);
        }
      }
      sheds.push([cx - (h - 0.5) * size * 0.3, b.height, cz, Math.min(size * 0.6, 8), h, yaw]);
    }
  }
  const tankGeo = new THREE.CylinderGeometry(0.8, 0.8, 1.5, 12);
  const tankMesh = new THREE.InstancedMesh(tankGeo, new THREE.MeshLambertMaterial({ color: 0xdfe3e6 }), tanks.length);
  const m = new THREE.Matrix4();
  tanks.forEach(([x, y, z], i) => tankMesh.setMatrixAt(i, m.makeTranslation(x, y, z)));
  const shedGeo = new THREE.BoxGeometry(1, 1, 1);
  shedGeo.translate(0, 0.5, 0);
  const shedMesh = new THREE.InstancedMesh(shedGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), sheds.length);
  const color = new THREE.Color();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  sheds.forEach(([x, y, z, s, h, yaw], i) => {
    q.setFromAxisAngle(up, yaw);
    m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, 2.6, s * 0.7));
    shedMesh.setMatrixAt(i, m);
    shedMesh.setColorAt(i, color.setHex([0x8fb3c9, 0xb9b6b0, 0x6f8fa8, 0xc9a98a][Math.floor(h * 4) % 4]));
  });
  for (const mesh of [tankMesh, shedMesh]) {
    mesh.castShadow = highQuality;
    scene.add(mesh);
  }
}

// ---------- 台北街景細節 ----------

/** 直立式招牌貼圖：直寫的店名 */
function verticalSignTexture(text, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 320;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, 96, 320);
  g.strokeStyle = 'rgba(255,255,255,0.6)';
  g.lineWidth = 4;
  g.strokeRect(4, 4, 88, 312);
  g.fillStyle = fg;
  g.font = 'bold 60px "Microsoft JhengHei", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  [...text].forEach((ch, i, arr) => g.fillText(ch, 48, 160 + (i - (arr.length - 1) / 2) * 70));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const SIGNS = [
  ['牛肉麵', '#c0392b', '#fff'], ['補習班', '#1f6fb5', '#fff'], ['咖啡', '#3b2a20', '#f3e1b5'], ['牙醫', '#ffffff', '#1f6fb5'],
  ['書局', '#2f8f5b', '#fff'], ['眼鏡', '#e8b923', '#1f2328'], ['滷味', '#e8792b', '#fff'], ['租屋', '#8e44ad', '#fff'],
];

/**
 * 臨街建築外牆掛直立招牌（往街道方向突出）
 * @param roads 車道（用來判斷哪一面朝街）
 */
export function addVerticalSigns(scene, buildings, roads, center, radius = 300) {
  const segs = [];
  for (const r of roads) for (let i = 1; i < r.line.length; i++) segs.push([r.line[i - 1], r.line[i]]);
  const perMat = SIGNS.map(() => []);
  for (const b of buildings) {
    if (b.campus || b.height < 9) continue;
    const c0 = b.poly[0];
    if (Math.hypot(c0[0] - center[0], c0[1] - center[1]) > radius) continue;
    // 找最靠近車道的那面牆
    let best = null;
    for (let i = 0; i < b.poly.length; i++) {
      const a = b.poly[i];
      const bb = b.poly[(i + 1) % b.poly.length];
      const len = Math.hypot(bb[0] - a[0], bb[1] - a[1]);
      if (len < 4) continue;
      const mid = [(a[0] + bb[0]) / 2, (a[1] + bb[1]) / 2];
      for (const [p, q] of segs) {
        const dx = q[0] - p[0], dz = q[1] - p[1];
        const L2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((mid[0] - p[0]) * dx + (mid[1] - p[1]) * dz) / L2));
        const d = Math.hypot(mid[0] - (p[0] + t * dx), mid[1] - (p[1] + t * dz));
        if (d < 14 && (!best || d < best.d)) best = { d, a, b: bb, mid, len, road: [p[0] + t * dx, p[1] + t * dz] };
      }
    }
    if (!best) continue;
    const ux = (best.b[0] - best.a[0]) / best.len;
    const uz = (best.b[1] - best.a[1]) / best.len;
    let nx = -uz, nz = ux;
    if (nx * (best.road[0] - best.mid[0]) + nz * (best.road[1] - best.mid[1]) < 0) { nx = -nx; nz = -nz; }
    const count = Math.min(3, Math.floor(best.len / 6));
    for (let k = 0; k < count; k++) {
      const along = (k - (count - 1) / 2) * 5;
      const h = hash(best.mid[0] + k, best.mid[1]);
      perMat[Math.floor(h * SIGNS.length) % SIGNS.length].push({
        x: best.mid[0] + ux * along + nx * 0.6, z: best.mid[1] + uz * along + nz * 0.6,
        y: 5.5 + h * 3, angle: Math.atan2(nx, nz),
      });
    }
  }
  const geo = new THREE.BoxGeometry(0.15, 3, 0.9);
  const m = new THREE.Matrix4();
  perMat.forEach((list, i) => {
    if (!list.length) return;
    const [text, bg, fg] = SIGNS[i];
    const tex = verticalSignTexture(text, bg, fg);
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ map: tex, emissive: 0x222222, emissiveMap: tex }), list.length);
    list.forEach((s, j) => {
      m.makeRotationY(s.angle);
      m.setPosition(s.x, s.y, s.z);
      mesh.setMatrixAt(j, m);
    });
    scene.add(mesh);
  });
}

/** 人行道緣石：沿車道兩側的淺色細條，讓路面和人行道分得出來 */
export function addCurbs(scene, roads) {
  const pos = [];
  for (const r of roads) {
    if (r.width < 7) continue;
    for (let i = 1; i < r.line.length; i++) {
      const a = r.line[i - 1];
      const b = r.line[i];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.5) continue;
      const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      const n = [-d[1], d[0]];
      for (const side of [-1, 1]) {
        const off = side * (r.width / 2);
        quad(pos, [(a[0] + b[0]) / 2 + n[0] * off, (a[1] + b[1]) / 2 + n[1] * off], d, n, len / 2, 0.18, 0);
      }
    }
  }
  if (pos.length) scene.add(flatMesh(pos, 0xd9d6cf, 0.042));
}

/**
 * 連續的道路標線（由 src/logic/roadlines.js 算好）：每條線是一條帶子，轉角斜接，不會斷開或重疊
 * @param {{color:string, width:number, line:[number,number][]}[]} lines
 */
export function addRoadLines(scene, lines, y = 0.2) {
  const COLORS = { white: 0xf2f2ee, yellow: 0xf2c230, red: 0xc0392b, curb: 0xd9d6cf };
  const byColor = new Map();
  for (const l of lines) {
    const L = offsetLine(l.line, l.width / 2);
    const R = offsetLine(l.line, -l.width / 2);
    const pos = byColor.get(l.color) ?? [];
    for (let i = 1; i < l.line.length; i++) {
      pos.push(L[i - 1][0], y, L[i - 1][1], R[i][0], y, R[i][1], L[i][0], y, L[i][1]);
      pos.push(L[i - 1][0], y, L[i - 1][1], R[i - 1][0], y, R[i - 1][1], R[i][0], y, R[i][1]);
    }
    byColor.set(l.color, pos);
  }
  for (const [color, pos] of byColor) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: COLORS[color] ?? 0xffffff, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.receiveShadow = true;
    scene.add(m);
  }
}

/** 行道樹的方形樹穴：深色土面＋淺色水泥框（只放在人行道上的樹，草地上的不放） */
export function addTreePits(scene, points) {
  if (!points.length) return;
  const soil = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.02, 1.1), new THREE.MeshLambertMaterial({ color: 0x4a3b2e }), points.length);
  const rim = new THREE.InstancedMesh(new THREE.BoxGeometry(1.3, 0.026, 1.3), new THREE.MeshLambertMaterial({ color: 0xb9b4aa }), points.length);
  const m = new THREE.Matrix4();
  points.forEach(([x, z], i) => {
    m.makeTranslation(x, 0.036, z);
    soil.setMatrixAt(i, m);
    m.makeTranslation(x, 0.03, z);
    rim.setMatrixAt(i, m);
  });
  soil.receiveShadow = rim.receiveShadow = true;
  scene.add(rim, soil);
}
