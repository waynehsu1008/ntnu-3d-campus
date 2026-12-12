// 校內步道旁的長椅、垃圾桶、花台（位置由 src/logic/props.js 決定）；同一種用 InstancedMesh 一次畫完
import * as THREE from 'three';
import { boxCapsule, post } from '../logic/collision.js';
import { mergeStatic } from './merge.js';
import { attachInstancedOutline } from './animeStyle.js';

const lam = (color) => new THREE.MeshLambertMaterial({ color });

/** 每種小物的零件：幾何（本地座標，+z 朝步道）＋材質 */
function parts(kind) {
  const P = [];
  const box = (w, h, d, x, y, z, m) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    P.push([g, m]);
  };
  if (kind === 'bench') {
    const wood = lam(0x9a6b43);
    const iron = lam(0x2f3336);
    for (const z of [-0.15, 0, 0.15]) box(1.6, 0.04, 0.12, 0, 0.45, z, wood); // 座板
    for (const y of [0.62, 0.78]) box(1.6, 0.1, 0.03, 0, y, -0.24, wood); // 椅背
    for (const x of [-0.7, 0.7]) {
      box(0.05, 0.45, 0.42, x, 0.225, 0, iron);
      box(0.05, 0.45, 0.04, x, 0.68, -0.26, iron);
    }
  } else if (kind === 'bin') {
    const g = new THREE.CylinderGeometry(0.24, 0.21, 0.8, 12);
    g.translate(0, 0.4, 0);
    P.push([g, lam(0x2f6b45)]);
    const lid = new THREE.CylinderGeometry(0.26, 0.26, 0.06, 12);
    lid.translate(0, 0.83, 0);
    P.push([lid, lam(0x3a3f44)]);
  } else {
    box(1.4, 0.45, 0.8, 0, 0.225, 0, lam(0xb8b2a6)); // 洗石子花台
    const s = new THREE.SphereGeometry(0.42, 10, 8);
    s.scale(1.5, 0.75, 0.85);
    s.translate(0, 0.68, 0);
    P.push([s, lam(0x4f8a3c)]);
    const f = new THREE.SphereGeometry(0.12, 6, 5);
    for (const [x, z, c] of [[-0.35, 0.18, 0xe85a7a], [0.3, -0.12, 0xf2c94c], [0.05, 0.25, 0xf2f2f2]]) {
      const g = f.clone();
      g.translate(x, 0.92, z);
      P.push([g, lam(c)]);
    }
  }
  return P;
}

/**
 * @param {{kind:string, p:[number,number], heading:number}[]} props
 * @returns {object[]} 碰撞用的膠囊
 */
export function addCampusProps(scene, props) {
  const colliders = [];
  const m = new THREE.Matrix4();
  for (const kind of ['bench', 'bin', 'planter']) {
    const list = props.filter((x) => x.kind === kind);
    if (!list.length) continue;
    for (const [geo, mat] of parts(kind)) {
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((x, i) => {
        m.makeRotationY(x.heading);
        m.setPosition(x.p[0], 0.026, x.p[1]);
        mesh.setMatrixAt(i, m);
      });
      mesh.castShadow = true;
      scene.add(mesh);
      scene.add(attachInstancedOutline(mesh, 0.016));
    }
    for (const x of list) {
      // 本地 x 軸（長邊）在世界的方向角：heading 是 +z 的方向，長邊垂直於它
      if (kind === 'bin') colliders.push(post(x.p, 0.28));
      else colliders.push(boxCapsule(x.p, x.heading + Math.PI / 2, kind === 'bench' ? 1.6 : 1.4, kind === 'bench' ? 0.5 : 0.8));
    }
  }
  return colliders;
}

/** 腳踏車停車架＋停著的腳踏車（每架 5 台、顏色不同）；回傳碰撞膠囊 */
export function addBikeRacks(scene, racks) {
  const colliders = [];
  const metal = lam(0x8d939a);
  const tire = lam(0x1d1f22);
  const frames = [0x2f6db5, 0xc0392b, 0x1f2328, 0xe8b923, 0x9aa0a6, 0x3d7a4a].map(lam);
  const wheel = new THREE.TorusGeometry(0.32, 0.035, 6, 16);
  const spokeGeo = new THREE.BoxGeometry(0.015, 0.6, 0.015);
  const basketGeo = new THREE.BoxGeometry(0.32, 0.2, 0.24);
  const all = new THREE.Group(); // 暫時組起來算位置，最後合併
  for (const [ri, r] of racks.entries()) {
    const g = new THREE.Group();
    g.position.set(r.p[0], 0.06, r.p[1]);
    g.rotation.y = Math.atan2(r.along[0], r.along[1]) - Math.PI / 2; // 群組 x 軸沿著停車架
    const rail = new THREE.Mesh(new THREE.BoxGeometry(5, 0.05, 0.05), metal);
    rail.position.set(0, 0.35, 0);
    g.add(rail);
    for (let i = 0; i < 5; i++) {
      if ((ri + i) % 4 === 3) continue; // 有的位置是空的
      const b = new THREE.Group();
      b.position.set(-2 + i, 0, 0);
      for (const z of [-0.5, 0.5]) {
        const w = new THREE.Mesh(wheel, tire);
        w.rotation.y = Math.PI / 2;
        w.position.set(0, 0.34, z);
        b.add(w);
        // 輪輻（十字）
        for (const rx of [0, Math.PI / 2]) {
          const sp = new THREE.Mesh(spokeGeo, metal);
          sp.position.set(0, 0.34, z);
          sp.rotation.x = rx;
          b.add(sp);
        }
      }
      if ((ri + i) % 2 === 0) {
        const basket = new THREE.Mesh(basketGeo, tire);
        basket.position.set(0, 0.82, 0.62);
        b.add(basket);
      }
      const fm = frames[(ri * 5 + i) % frames.length];
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.85), fm);
      top.position.set(0, 0.62, 0);
      const down = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.7), fm);
      down.position.set(0, 0.48, 0.1);
      down.rotation.x = 0.55;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.22), tire);
      seat.position.set(0, 0.8, -0.32);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.03, 0.03), metal);
      bar.position.set(0, 0.86, 0.42);
      b.add(top, down, seat, bar);
      g.add(b);
    }
    all.add(g);
    colliders.push(boxCapsule(r.p, Math.atan2(r.along[0], r.along[1]), 5.2, 1.4));
  }
  // 依材質合併成少數幾個網格（每台腳踏車分開畫會多出幾百次繪製）
  const merged = mergeStatic(all, { castShadow: true });
  scene.add(merged);
  return colliders;
}

/** 牆腳的矮灌木（一叢一叢，顏色略有不同）；回傳碰撞用的柱子 */
export function addHedges(scene, spots) {
  if (!spots.length) return [];
  const geo = new THREE.IcosahedronGeometry(0.55, 1);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xffffff }), spots.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  const greens = [0x3f7a3a, 0x4a8a3f, 0x357033, 0x55933f];
  spots.forEach((s, i) => {
    const k = (Math.sin(s.p[0] * 12.9898 + s.p[1] * 78.233) * 43758.5453) % 1;
    const h = Math.abs(k);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.heading);
    m.compose(new THREE.Vector3(s.p[0], 0.42, s.p[1]), q, new THREE.Vector3(1.25 + h * 0.3, 0.75 + h * 0.25, 0.95));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.setHex(greens[Math.floor(h * greens.length) % greens.length]));
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  return spots.map((s) => post(s.p, 0.45));
}

/** 草地邊緣的矮路緣石（洗石子色），一種幾何用 InstancedMesh 一次畫完；矮到可以跨過，不算碰撞 */
export function addLawnCurbs(scene, segs) {
  if (!segs.length) return;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mesh = new THREE.InstancedMesh(geo, lam(0xcdc6b6), segs.length);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  segs.forEach(({ a, b }, i) => {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    q.setFromAxisAngle(up, Math.atan2(dx, dz));
    m.compose(new THREE.Vector3((a[0] + b[0]) / 2, 0.1, (a[1] + b[1]) / 2), q, new THREE.Vector3(0.16, 0.13, len + 0.16));
    mesh.setMatrixAt(i, m);
  });
  mesh.receiveShadow = true;
  scene.add(mesh);
}
