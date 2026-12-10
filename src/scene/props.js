// 校內步道旁的長椅、垃圾桶、花台（位置由 src/logic/props.js 決定）；同一種用 InstancedMesh 一次畫完
import * as THREE from 'three';
import { boxCapsule, post } from '../logic/collision.js';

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
        m.setPosition(x.p[0], 0.06, x.p[1]);
        mesh.setMatrixAt(i, m);
      });
      mesh.castShadow = true;
      scene.add(mesh);
    }
    for (const x of list) {
      // 本地 x 軸（長邊）在世界的方向角：heading 是 +z 的方向，長邊垂直於它
      if (kind === 'bin') colliders.push(post(x.p, 0.28));
      else colliders.push(boxCapsule(x.p, x.heading + Math.PI / 2, kind === 'bench' ? 1.6 : 1.4, kind === 'bench' ? 0.5 : 0.8));
    }
  }
  return colliders;
}
