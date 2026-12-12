// 操場細節：跑道白色分道線與起跑線、內場草皮割草條紋、足球場標線、兩座球門（位置由 src/logic/track.js 推算）
import * as THREE from 'three';
import { principalFrame, laneLines, pitchLines } from '../logic/track.js';
import { pointInPolygon } from '../logic/geometry.js';

/** 折線 → 平貼地面的細長帶子（多條合成一個幾何） */
function ribbons(polylines, width, y) {
  const pos = [];
  for (const line of polylines) {
    for (let i = 0; i < line.length - 1; i++) {
      const [ax, az] = line[i];
      const [bx, bz] = line[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 1e-3) continue;
      const nx = (-(bz - az) / L) * (width / 2);
      const nz = ((bx - ax) / L) * (width / 2);
      pos.push(ax + nx, y, az + nz, bx + nx, y, bz + nz, bx - nx, y, bz - nz, ax + nx, y, az + nz, bx - nx, y, bz - nz, ax - nx, y, az - nz);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function addTrackDetails(scene, campus) {
  const track = campus.areas.find((a) => a.kind === 'track');
  if (!track) return;
  // 內場：跑道範圍裡面最大的草地（OSM 的「運動場」）
  const infield = campus.areas
    .filter((a) => a.kind === 'pitch' && pointInPolygon(a.poly[0], track.poly))
    .sort((a, b) => b.poly.length - a.poly.length)[0];
  if (!infield) return;
  const white = new THREE.MeshBasicMaterial({ color: 0xf4f4f0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
  const lanes = laneLines(infield.poly);
  scene.add(new THREE.Mesh(ribbons(lanes, 0.06, 0.027), white));
  const fr = principalFrame(infield.poly);
  // 起跑線：長軸一端的直道上，橫跨所有分道
  const at = (a, b) => [fr.c[0] + fr.u[0] * a + fr.v[0] * b, fr.c[1] + fr.u[1] * a + fr.v[1] * b];
  const startA = fr.hu * 0.35;
  scene.add(new THREE.Mesh(ribbons([[at(startA, fr.hv + 0.2), at(startA, fr.hv + 0.3 + 6 * 1.22)]], 0.1, 0.029), white));

  // 割草條紋：沿長軸每 5 公尺深淺交替（只畫在內場裡）
  const { lines, L, W, P } = pitchLines(fr);
  const stripes = [];
  for (let a = -L / 2, k = 0; a < L / 2; a += 5, k++) {
    if (k % 2) continue;
    const a1 = Math.min(a + 5, L / 2);
    stripes.push([P((a + a1) / 2, -W / 2), P((a + a1) / 2, W / 2)]);
  }
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0x2f5d26, transparent: true, opacity: 0.16, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  scene.add(new THREE.Mesh(ribbons(stripes, 5, 0.033), stripeMat));
  // 足球場標線
  scene.add(new THREE.Mesh(ribbons(lines, 0.12, 0.036), white));
  // 球門：白色門柱與橫樑、灰色球網
  const post = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const net = new THREE.MeshLambertMaterial({ color: 0xdddddd, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
  const gw = 7.32 * (W / 68);
  for (const s of [-1, 1]) {
    const g = new THREE.Group();
    const [x, z] = P((s * L) / 2, 0);
    g.position.set(x, 0, z);
    // 群組的 x 軸沿球門線（短軸 v），-z 軸朝球場外（長軸方向）
    g.rotation.y = Math.atan2(-fr.v[1], fr.v[0]);
    const out = -s; // 群組 z 軸是 -u，球場外是 s*u
    for (const b of [-gw / 2, gw / 2]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.44, 8), post);
      m.position.set(b, 1.22, 0);
      g.add(m);
      // 球網側面
      const side = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 2.44), net);
      side.rotation.y = Math.PI / 2;
      side.position.set(b, 1.22, out * 0.9);
      g.add(side);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(gw, 0.12, 0.12), post);
    bar.position.set(0, 2.44, 0);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(gw, 2.44), net);
    back.position.set(0, 1.22, out * 1.8);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(gw, 1.8), net);
    top.rotation.x = Math.PI / 2;
    top.position.set(0, 2.44, out * 0.9);
    g.add(bar, back, top);
    scene.add(g);
  }
}
