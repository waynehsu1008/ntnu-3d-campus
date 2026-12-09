// 街頭生活：行駛的汽車與機車、走路的行人、路邊停的機車、公車站、YouBike 站
import * as THREE from 'three';
import { buildPath, createAgent, stepAgent, agentPose, blockedBy } from '../logic/agents.js';
import { createNpc } from './character.js';

const CAR_KINDS = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential']);
const WALK_KINDS = new Set(['footway', 'pedestrian', 'path', 'living_street', 'service']);

function rand(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const lam = (color, extra) => new THREE.MeshLambertMaterial({ color, ...extra });
function part(geo, material, x, y, z, parent) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  parent.add(m); // 路上物件很多，不算陰影以維持效能
  return m;
}

const wheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.22, 12);
wheelGeo.rotateZ(Math.PI / 2);
const tire = lam(0x1b1d21);
const glass = lam(0x2b3a46, { emissive: 0x0a141c });

/** 小客車（含計程車），車頭朝 +z */
function makeCar(color, taxi) {
  const g = new THREE.Group();
  const body = lam(color);
  part(new THREE.BoxGeometry(1.8, 0.7, 4.3), body, 0, 0.6, 0, g);
  part(new THREE.BoxGeometry(1.6, 0.6, 2.2), glass, 0, 1.2, -0.2, g);
  part(new THREE.BoxGeometry(1.62, 0.08, 2.0), body, 0, 1.52, -0.2, g);
  for (const [x, z] of [[-0.85, 1.35], [0.85, 1.35], [-0.85, -1.35], [0.85, -1.35]]) part(wheelGeo, tire, x, 0.33, z, g);
  part(new THREE.BoxGeometry(1.5, 0.15, 0.05), lam(0xfff6d8, { emissive: 0x8a7a40 }), 0, 0.7, 2.16, g); // 車頭燈
  part(new THREE.BoxGeometry(1.5, 0.15, 0.05), lam(0xc0392b, { emissive: 0x500000 }), 0, 0.75, -2.16, g); // 車尾燈
  if (taxi) part(new THREE.BoxGeometry(0.5, 0.2, 0.25), lam(0xffffff, { emissive: 0x555555 }), 0, 1.66, -0.2, g);
  return g;
}

/** 機車加騎士（戴安全帽），車頭朝 +z */
function makeScooter(color, helmet, withRider = true) {
  const g = new THREE.Group();
  const paint = lam(color);
  part(new THREE.BoxGeometry(0.5, 0.45, 1.5), paint, 0, 0.55, 0, g);
  part(new THREE.BoxGeometry(0.45, 0.12, 0.7), lam(0x1d1f24), 0, 0.84, -0.2, g); // 座墊
  part(new THREE.BoxGeometry(0.42, 0.7, 0.25), paint, 0, 0.75, 0.62, g); // 車頭
  part(new THREE.BoxGeometry(0.75, 0.05, 0.05), lam(0x333333), 0, 1.15, 0.6, g); // 把手
  const w = new THREE.CylinderGeometry(0.24, 0.24, 0.12, 10);
  w.rotateZ(Math.PI / 2);
  part(w, tire, 0, 0.24, 0.6, g);
  part(w, tire, 0, 0.24, -0.6, g);
  if (withRider) {
    part(new THREE.CapsuleGeometry(0.2, 0.4, 3, 8), lam([0x2f3540, 0x6d8798, 0xc0392b, 0xe9e2d6][Math.floor(color % 4)]), 0, 1.3, -0.15, g);
    part(new THREE.SphereGeometry(0.19, 10, 8), lam(helmet), 0, 1.72, -0.12, g);
    part(new THREE.CapsuleGeometry(0.08, 0.4, 3, 6), lam(0x2f3540), -0.15, 0.95, 0.1, g).rotation.x = -1.2;
    part(new THREE.CapsuleGeometry(0.08, 0.4, 3, 6), lam(0x2f3540), 0.15, 0.95, 0.1, g).rotation.x = -1.2;
  }
  return g;
}

function textTexture(text, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 128);
  g.fillStyle = fg;
  g.font = 'bold 54px "Microsoft JhengHei", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 256, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** 公車站：站牌 + 候車亭 */
function makeBusStop(name) {
  const g = new THREE.Group();
  const metal = lam(0x5a6068);
  part(new THREE.BoxGeometry(3.2, 0.08, 1.4), lam(0x9fc3d6, { transparent: true, opacity: 0.6 }), 0, 2.5, 0, g);
  for (const x of [-1.5, 1.5]) part(new THREE.BoxGeometry(0.08, 2.5, 0.08), metal, x, 1.25, -0.6, g);
  part(new THREE.BoxGeometry(3.1, 1.6, 0.04), lam(0xbfe3f5, { transparent: true, opacity: 0.35 }), 0, 1.4, -0.65, g);
  part(new THREE.BoxGeometry(2.4, 0.08, 0.45), lam(0x9a6b43), 0, 0.5, -0.4, g);
  part(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 8), metal, 2.2, 1.4, 0.4, g);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.35), new THREE.MeshBasicMaterial({ map: textTexture(name, '#1f6fb5', '#ffffff'), side: THREE.DoubleSide }));
  sign.position.set(2.2, 2.75, 0.4);
  g.add(sign);
  return g;
}

/** YouBike 站：黃色腳踏車一排 + 服務機台 */
function makeBikeStation(name) {
  const g = new THREE.Group();
  const yellow = lam(0xf2c230);
  const frame = new THREE.BoxGeometry(0.06, 0.06, 1.0);
  const w = new THREE.TorusGeometry(0.3, 0.04, 6, 14);
  for (let i = 0; i < 8; i++) {
    const b = new THREE.Group();
    part(frame, yellow, 0, 0.6, 0, b).rotation.x = 0.2;
    part(w, tire, 0, 0.32, 0.5, b).rotation.y = Math.PI / 2;
    part(w, tire, 0, 0.32, -0.5, b).rotation.y = Math.PI / 2;
    part(new THREE.BoxGeometry(0.3, 0.2, 0.25), yellow, 0, 0.9, 0.5, b); // 車籃
    b.position.x = -3 + i * 0.75;
    g.add(b);
  }
  part(new THREE.BoxGeometry(0.6, 1.6, 0.4), lam(0xf2c230), -3.8, 0.8, 0, g);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.4), new THREE.MeshBasicMaterial({ map: textTexture('YouBike', '#f2c230', '#1f2328'), side: THREE.DoubleSide }));
  sign.position.set(-3.8, 1.95, 0);
  g.add(sign);
  g.userData.name = name;
  return g;
}

/**
 * 建立街頭生活。回傳 update(dt, playerPos, camPos)
 */
export function createStreetLife(scene, campus, { center = [0, 0], radius = 320, highQuality = true } = {}) {
  const r = rand(20261209);
  const near = (line) => line.some(([x, z]) => Math.hypot(x - center[0], z - center[1]) < radius);
  const carRoads = campus.roads.filter((rd) => CAR_KINDS.has(rd.kind) && rd.line.length >= 2 && near(rd.line)).map((rd) => ({ rd, path: buildPath(rd.line) })).filter((x) => x.path.length > 40);
  const walkRoads = campus.roads.filter((rd) => WALK_KINDS.has(rd.kind) && near(rd.line)).map((rd) => ({ rd, path: buildPath(rd.line) })).filter((x) => x.path.length > 15);

  // 依道路長度加權挑選
  const pickRoad = (list) => {
    const total = list.reduce((s, x) => s + x.path.length, 0);
    let t = r() * total;
    for (const x of list) if ((t -= x.path.length) <= 0) return x;
    return list.at(-1);
  };

  const vehicles = [];
  const carColors = [0xf4f4f2, 0x1f2328, 0x9aa0a6, 0xc0392b, 0x2f5fa3, 0xd9d0c4, 0x3c4a55];
  if (carRoads.length) {
    for (let i = 0; i < 26; i++) {
      const { rd, path } = pickRoad(carRoads);
      const taxi = r() < 0.2;
      const obj = makeCar(taxi ? 0xf2c230 : carColors[Math.floor(r() * carColors.length)], taxi);
      const agent = createAgent({ path, speed: 7 + r() * 4, offset: rd.width * 0.22, s: r() * path.length, dir: r() < 0.5 ? 1 : -1 });
      vehicles.push({ obj, agent, base: agent.speed });
      scene.add(obj);
    }
    // 台北特色：機車很多，靠路邊騎
    for (let i = 0; i < 40; i++) {
      const { rd, path } = pickRoad(carRoads);
      const obj = makeScooter([0xf4f4f2, 0x1f2328, 0xc0392b, 0x2f6db5, 0x9aa0a6, 0xe8b923][Math.floor(r() * 6)], [0xffffff, 0xe8b923, 0x2f6db5, 0x1f2328, 0xd94f8a][Math.floor(r() * 5)]);
      const agent = createAgent({ path, speed: 6 + r() * 4, offset: rd.width * 0.42, s: r() * path.length, dir: r() < 0.5 ? 1 : -1 });
      vehicles.push({ obj, agent, base: agent.speed });
      scene.add(obj);
    }
  }

  // 路人
  const walkers = [];
  if (walkRoads.length) {
    for (let i = 0; i < 34; i++) {
      const { rd, path } = pickRoad(walkRoads);
      const npc = createNpc(i * 17 + 3);
      const agent = createAgent({ path, speed: 1.1 + r() * 0.6, offset: (r() - 0.5) * Math.min(rd.width, 3), s: r() * path.length, dir: r() < 0.5 ? 1 : -1 });
      walkers.push({ npc, agent });
      scene.add(npc.object);
    }
  }

  // 路邊停的機車（沒有騎士），整排斜停
  const parked = new THREE.Group();
  for (const { rd, path } of carRoads) {
    for (let s = 10; s < path.length - 10; s += 22) {
      if (r() < 0.55) continue;
      const side = r() < 0.5 ? 1 : -1;
      const n = 3 + Math.floor(r() * 6);
      for (let k = 0; k < n; k++) {
        const ag = createAgent({ path, speed: 0, offset: side * (rd.width / 2 + 0.9), s: s + k * 0.8, dir: 1 });
        const { pos, heading } = agentPose(ag);
        const sc = makeScooter([0xf4f4f2, 0x1f2328, 0xc0392b, 0x2f6db5, 0x9aa0a6][Math.floor(r() * 5)], 0, false);
        sc.position.set(pos[0], 0.12, pos[1]);
        sc.rotation.y = heading + Math.PI / 2 + (side > 0 ? 0.35 : -0.35);
        parked.add(sc);
      }
    }
  }
  parked.traverse((o) => o.isMesh && (o.castShadow = false));
  scene.add(parked);

  for (const stop of campus.busStops ?? []) {
    const g = makeBusStop(stop.name);
    g.position.set(stop.p[0], 0.1, stop.p[1]);
    // 讓候車亭背對最近的道路
    let best = null;
    for (const { path } of carRoads) {
      for (let i = 1; i < path.pts.length; i++) {
        const a = path.pts[i - 1];
        const d = Math.hypot(a[0] - stop.p[0], a[1] - stop.p[1]);
        if (!best || d < best.d) best = { d, a, b: path.pts[i] };
      }
    }
    if (best) g.rotation.y = Math.atan2(best.b[0] - best.a[0], best.b[1] - best.a[1]) + Math.PI / 2;
    scene.add(g);
  }
  for (const st of campus.bikeStations ?? []) {
    const g = makeBikeStation(st.name);
    g.position.set(st.p[0], 0.1, st.p[1]);
    g.rotation.y = r() * Math.PI;
    scene.add(g);
  }

  if (!highQuality) scene.traverse((o) => o.isMesh && o.parent && vehicles.some((v) => v.obj === o.parent) && (o.castShadow = false));

  return {
    update(dt, playerPos, camPos) {
      for (const v of vehicles) {
        const pose = agentPose(v.agent);
        // 玩家擋在前面就停下來（禮讓行人）
        v.agent.paused = blockedBy(pose.pos, pose.forward, playerPos, 7, 1.6);
        stepAgent(v.agent, dt);
        const p = agentPose(v.agent);
        v.obj.position.set(p.pos[0], 0.12, p.pos[1]);
        v.obj.rotation.y = p.heading;
      }
      for (const w of walkers) {
        stepAgent(w.agent, dt);
        const p = agentPose(w.agent);
        w.npc.object.position.set(p.pos[0], 0.14, p.pos[1]);
        w.npc.object.rotation.y = p.heading;
        // 只有鏡頭附近的路人才算手腳動作，省效能
        const near = Math.hypot(p.pos[0] - camPos[0], p.pos[1] - camPos[1]) < 90;
        w.npc.object.visible = Math.hypot(p.pos[0] - camPos[0], p.pos[1] - camPos[1]) < 260;
        if (near) w.npc.update(dt, w.agent.speed);
      }
    },
  };
}
