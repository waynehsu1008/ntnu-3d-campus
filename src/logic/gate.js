// 校門：由 OSM 的兩間「警衛室」推出大門位置、朝向與開口寬度。純函式，不依賴 Three.js。
// 只用地圖資料推位置；門柱、伸縮門、校名牌的樣式是示意，沒有對照實際照片。

const centroid = (poly) => [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];

/**
 * @param {{id:string, name?:string, poly:[number,number][]}[]} buildings
 * @param {[number,number]} outside 校外的一點（例如出生點），用來決定大門朝外的方向
 * @returns {null | {center:[number,number], along:[number,number], out:[number,number], opening:number, houses:{id:string, poly:[number,number][]}[], edges:[[number,number],[number,number]]}}
 *   along：從一間警衛室指向另一間；out：大門朝校外；edges：開口兩側（緊貼警衛室）的地面點
 */
export function findGate(buildings, outside, maxGap = 40) {
  const houses = buildings.filter((b) => b.name === '警衛室');
  let best = null;
  for (let i = 0; i < houses.length; i++) {
    for (let j = i + 1; j < houses.length; j++) {
      const a = centroid(houses[i].poly);
      const b = centroid(houses[j].poly);
      const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d < maxGap && (!best || d < best.d)) best = { d, A: houses[i], B: houses[j], a, b };
    }
  }
  if (!best) return null;
  const { A, B, a, b, d } = best;
  const along = [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
  // 開口：A 在 along 方向的最遠點 ～ B 在 along 方向的最近點
  const proj = (p) => (p[0] - a[0]) * along[0] + (p[1] - a[1]) * along[1];
  const aEnd = Math.max(...A.poly.map(proj));
  const bStart = Math.min(...B.poly.map(proj));
  const opening = bStart - aEnd;
  if (opening <= 2) return null;
  const mid = (aEnd + bStart) / 2;
  const center = [a[0] + along[0] * mid, a[1] + along[1] * mid];
  let out = [-along[1], along[0]];
  if ((outside[0] - center[0]) * out[0] + (outside[1] - center[1]) * out[1] < 0) out = [-out[0], -out[1]];
  const at = (t) => [a[0] + along[0] * t, a[1] + along[1] * t];
  return { center, along, out, opening, houses: [A, B].map((h) => ({ id: h.id, poly: h.poly })), edges: [at(aEnd), at(bStart)] };
}

/**
 * 門柱、伸縮門的位置（世界座標）。門柱貼著警衛室，不擋開口中間
 * @returns {{pillars:[number,number][], pillarSize:number, folded:{center:[number,number], len:number}, sign:{center:[number,number]}}}
 */
export function gateFixtures(gate, pillarSize = 1.0) {
  const [e0, e1] = gate.edges;
  const { along, out } = gate;
  const inset = pillarSize / 2;
  const pillars = [
    [e0[0] + along[0] * inset, e0[1] + along[1] * inset],
    [e1[0] - along[0] * inset, e1[1] - along[1] * inset],
  ];
  // 伸縮門收在第一根門柱旁，沿著開口方向折起來；校名牌掛在另一根門柱朝外那面
  const len = Math.min(2.4, gate.opening * 0.25);
  const folded = { center: [pillars[0][0] + along[0] * (inset + len / 2) - out[0] * 0.3, pillars[0][1] + along[1] * (inset + len / 2) - out[1] * 0.3], len };
  const sign = { center: [pillars[1][0] + out[0] * (pillarSize / 2 + 0.03), pillars[1][1] + out[1] * (pillarSize / 2 + 0.03)] };
  // 中央車道電動柵欄（左右兩側保留行人小入口寬度 pedestrianGap）
  const span = Math.hypot(pillars[1][0] - pillars[0][0], pillars[1][1] - pillars[0][1]);
  const pedestrianGap = Math.min(2.0, Math.max(1.4, span * 0.16));
  const laneHalf = Math.max(1.8, span / 2 - pillarSize / 2 - pedestrianGap);
  return { pillars, pillarSize, folded, sign, pedestrianGap, laneHalf };
}

/** 計算校門電動柵欄應抬起的角度（0 = 放下阻擋車道，1 = 完全升起放行） */
export function barrierLiftTarget(gate, playerPos, triggerDist = 7.5) {
  if (!gate || !playerPos) return 0;
  const d = Math.hypot(playerPos[0] - gate.center[0], playerPos[1] - gate.center[1]);
  return d <= triggerDist ? 1 : 0;
}

/** 圖書館校區和平東路入口（雙車道出入口＋中央分隔島＋兩側行人小入口）幾何資訊 */
export function libraryGateSpec() {
  // 依圖書館校區雙車道（w206087119 / w592105245）由北往南朝和平東路一段方向向量 [-0.15, +0.99]
  const len = Math.hypot(-0.15, 0.99);
  const out = [-0.15 / len, 0.99 / len];
  const along = [out[1], -out[0]];
  return {
    center: [85.0, -86.5],
    out,
    along,
    medianHalf: 1.6,
    laneHalf: 6.9,
    pedestrianGap: 1.6,
  };
}
