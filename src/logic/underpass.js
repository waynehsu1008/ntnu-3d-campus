// 地下道：OSM 標 tunnel=yes 的步道在地面下，不畫成人行道；接到地下道的樓梯畫成往下走的入口，
// 走到入口按 E 可以從另一頭出來。純函式，不依賴 Three.js。

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export const isTunnel = (r) => r.tunnel === true;

/**
 * 找出接到地下道的樓梯
 * @returns {{top:[number,number], bottom:[number,number], dir:[number,number], length:number, width:number, group:number}[]}
 *   top：地面那一端；bottom：接到地下道那一端；dir：由 top 往 bottom 的單位向量；group：同一組地下道（互通）
 */
export function underpassStairs(roads, tol = 0.8) {
  const tunnels = roads.filter(isTunnel);
  // 地下道彼此相接的分成一組（union-find）
  const parent = tunnels.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < tunnels.length; i++) {
    for (let j = i + 1; j < tunnels.length; j++) {
      if (tunnels[i].line.some((p) => tunnels[j].line.some((q) => dist(p, q) < tol))) parent[find(i)] = find(j);
    }
  }
  const out = [];
  for (const s of roads) {
    if (s.kind !== 'steps' || s.line.length < 2) continue;
    const ends = [s.line[0], s.line[s.line.length - 1]];
    for (let e = 0; e < 2; e++) {
      const t = tunnels.findIndex((tw) => tw.line.some((p) => dist(p, ends[e]) < tol));
      if (t < 0) continue;
      const bottom = ends[e];
      const top = ends[1 - e];
      const length = dist(top, bottom);
      if (length < 0.5) continue;
      out.push({ top, bottom, dir: [(bottom[0] - top[0]) / length, (bottom[1] - top[1]) / length], length, width: s.width, group: find(t) });
      break;
    }
  }
  return out;
}

/** 從第 i 個入口走進去，從同一組地下道裡離入口最遠的那個出口出來；沒有就回傳 -1 */
export function underpassExit(stairs, i) {
  let best = -1;
  let far = 0;
  stairs.forEach((s, j) => {
    if (j === i || s.group !== stairs[i].group) return;
    const d = dist(s.top, stairs[i].top);
    if (d > far) {
      far = d;
      best = j;
    }
  });
  return best;
}

/** 出口站的位置：樓梯頂端再往外走 step 公尺，面向外面（three.js rotation.y） */
export function exitPose(stair, step = 1.6) {
  const [dx, dz] = stair.dir;
  return { pos: [stair.top[0] - dx * step, stair.top[1] - dz * step], heading: Math.atan2(-dx, -dz) };
}
