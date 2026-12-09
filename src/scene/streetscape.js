// 街景：樹、斑馬線、標線、路燈、紅綠燈、圍牆。大量重複的物件用 InstancedMesh。
import * as THREE from 'three';
import { pointInPolygon, bbox, distance } from '../logic/geometry.js';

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
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshLambertMaterial({ color: 0x6b4f3a }), n);
  const crowns = new THREE.InstancedMesh(crownGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), n);
  const tops = new THREE.InstancedMesh(crown2Geo, new THREE.MeshLambertMaterial({ color: 0xffffff }), n);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const color = new THREE.Color();
  const greens = [0x4f8a3c, 0x5f9a45, 0x3f7a3a, 0x6aa04f];
  points.forEach(([x, z], i) => {
    const h = hash(x, z);
    const s = 0.7 + h * 0.5;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), h * Math.PI * 2);
    m.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s, s));
    trunks.setMatrixAt(i, m);
    crowns.setMatrixAt(i, m);
    tops.setMatrixAt(i, m);
    color.setHex(greens[Math.floor(h * greens.length) % greens.length]);
    crowns.setColorAt(i, color);
    tops.setColorAt(i, color.offsetHSL(0, 0, 0.05));
  });
  for (const mesh of [trunks, crowns, tops]) {
    mesh.castShadow = highQuality;
    mesh.receiveShadow = false;
    scene.add(mesh);
  }
  // 鏡頭鑽進樹冠時，把那棵樹暫時縮成 0（只更新有變化的樹）
  const matrices = points.map((_, i) => {
    const mm = new THREE.Matrix4();
    crowns.getMatrixAt(i, mm);
    return mm;
  });
  const hidden = new Set();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  return {
    meshes: [trunks, crowns, tops],
    hideNear(cam, radius = 4.5) {
      let changed = false;
      points.forEach(([x, z], i) => {
        const near = Math.hypot(x - cam.x, z - cam.z) < radius && cam.y < 8;
        if (near === hidden.has(i)) return;
        changed = true;
        if (near) hidden.add(i);
        else hidden.delete(i);
        for (const mesh of [trunks, crowns, tops]) mesh.setMatrixAt(i, near ? zero : matrices[i]);
      });
      if (changed) for (const mesh of [trunks, crowns, tops]) mesh.instanceMatrix.needsUpdate = true;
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
  for (const { p, dir, width } of crossings) {
    const n = [-dir[1], dir[0]];
    for (let w = -width / 2 + 0.6; w <= width / 2 - 0.6; w += 1.1) {
      quad(pos, [p[0] + n[0] * w, p[1] + n[1] * w], dir, n, 1.8, 0.3, 0);
    }
  }
  if (pos.length) scene.add(flatMesh(pos, 0xf4f4f0, 0.2));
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
  if (!points.length) return;
  const pole = new THREE.CylinderGeometry(0.08, 0.12, 6.5, 6);
  pole.translate(0, 3.25, 0);
  const arm = new THREE.BoxGeometry(1.4, 0.1, 0.1);
  arm.translate(0.6, 6.4, 0);
  const head = new THREE.BoxGeometry(0.6, 0.18, 0.3);
  head.translate(1.2, 6.3, 0);
  const metal = new THREE.MeshLambertMaterial({ color: 0x4a5058 });
  const light = new THREE.MeshLambertMaterial({ color: 0xfff6d8, emissive: 0x665c3a });
  addInstanced(scene, [pole, arm], metal, points);
  addInstanced(scene, [head], light, points);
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
export function addRooftops(scene, buildings, highQuality) {
  const tanks = [];
  const sheds = [];
  for (const b of buildings) {
    if (b.campus || b.parts || b.height < 7) continue;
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
    if (size > 9 && h > 0.55) sheds.push([cx - (h - 0.5) * size * 0.3, b.height, cz, Math.min(size * 0.6, 8), h]);
  }
  const tankGeo = new THREE.CylinderGeometry(0.8, 0.8, 1.5, 12);
  const tankMesh = new THREE.InstancedMesh(tankGeo, new THREE.MeshLambertMaterial({ color: 0xdfe3e6 }), tanks.length);
  const m = new THREE.Matrix4();
  tanks.forEach(([x, y, z], i) => tankMesh.setMatrixAt(i, m.makeTranslation(x, y, z)));
  const shedGeo = new THREE.BoxGeometry(1, 1, 1);
  shedGeo.translate(0, 0.5, 0);
  const shedMesh = new THREE.InstancedMesh(shedGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), sheds.length);
  const color = new THREE.Color();
  sheds.forEach(([x, y, z, s, h], i) => {
    m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(s, 2.6, s * 0.7));
    shedMesh.setMatrixAt(i, m);
    shedMesh.setColorAt(i, color.setHex([0x8fb3c9, 0xb9b6b0, 0x6f8fa8, 0xc9a98a][Math.floor(h * 4) % 4]));
  });
  for (const mesh of [tankMesh, shedMesh]) {
    mesh.castShadow = highQuality;
    scene.add(mesh);
  }
}
