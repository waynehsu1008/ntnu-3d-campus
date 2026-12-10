// 路網：把道路折線接成圖（共用 OSM 節點的地方就是路口），車輛可以在路口轉彎，也會看紅綠燈。

const key = ([x, z]) => `${Math.round(x * 10)},${Math.round(z * 10)}`;

/**
 * @param {Array<{line:[number,number][], width:number}>} roads
 * @returns {{nodes:{p:[number,number], edges:number[]}[], edges:{a:number,b:number,len:number,width:number}[]}}
 */
export function buildRoadGraph(roads, bounds = null) {
  const inside = ([x, z]) => !bounds || (x >= bounds.minX && x <= bounds.maxX && z >= bounds.minZ && z <= bounds.maxZ);
  const nodes = [];
  const index = new Map();
  const edges = [];
  const nodeOf = (p) => {
    const k = key(p);
    if (!index.has(k)) {
      index.set(k, nodes.length);
      nodes.push({ p: [p[0], p[1]], edges: [] });
    }
    return index.get(k);
  };
  for (const r of roads) {
    for (let i = 1; i < r.line.length; i++) {
      // 只收地圖範圍內的路段；範圍邊緣就成了死路，車子會掉頭
      if (!inside(r.line[i - 1]) || !inside(r.line[i])) continue;
      const a = nodeOf(r.line[i - 1]);
      const b = nodeOf(r.line[i]);
      if (a === b) continue;
      const len = Math.hypot(nodes[b].p[0] - nodes[a].p[0], nodes[b].p[1] - nodes[a].p[1]);
      const id = edges.length;
      edges.push({ a, b, len, width: r.width });
      nodes[a].edges.push(id);
      nodes[b].edges.push(id);
    }
  }
  return { nodes, edges };
}

/** 車輛：在 edge 上從 from 節點往另一端走了 t 公尺 */
export function createVehicle(graph, edgeId, { forward = true, t = 0, speed = 8, laneRatio = 0.22 } = {}) {
  const e = graph.edges[edgeId];
  return { edge: edgeId, from: forward ? e.a : e.b, t: Math.min(t, e.len), speed, laneRatio, waiting: false };
}

const other = (e, n) => (e.a === n ? e.b : e.a);

/** 抵達節點時挑下一條邊：優先不回頭、偏好直行；死路才掉頭 */
export function nextEdge(graph, edgeId, atNode, rnd = Math.random) {
  const cur = graph.edges[edgeId];
  const back = graph.nodes[cur.a === atNode ? cur.b : cur.a].p;
  const here = graph.nodes[atNode].p;
  const inDir = [here[0] - back[0], here[1] - back[1]];
  const choices = graph.nodes[atNode].edges.filter((id) => id !== edgeId);
  if (!choices.length) return edgeId; // 死路：掉頭
  // 直行的權重高，轉彎的權重低，避免車子一直繞圈
  const weights = choices.map((id) => {
    const e = graph.edges[id];
    const to = graph.nodes[other(e, atNode)].p;
    const out = [to[0] - here[0], to[1] - here[1]];
    const cos = (inDir[0] * out[0] + inDir[1] * out[1]) / ((Math.hypot(...inDir) * Math.hypot(...out)) || 1);
    return cos > 0.7 ? 4 : cos > -0.3 ? 1 : 0.15;
  });
  let r = rnd() * weights.reduce((s, w) => s + w, 0);
  for (let i = 0; i < choices.length; i++) if ((r -= weights[i]) <= 0) return choices[i];
  return choices.at(-1);
}

/** 目前位置（靠右偏移）、面向、行進方向 */
export function vehiclePose(graph, v) {
  const e = graph.edges[v.edge];
  const A = graph.nodes[v.from].p;
  const B = graph.nodes[other(e, v.from)].p;
  const f = e.len ? v.t / e.len : 0;
  const fx = (B[0] - A[0]) / (e.len || 1);
  const fz = (B[1] - A[1]) / (e.len || 1);
  const off = e.width * v.laneRatio;
  return {
    pos: [A[0] + (B[0] - A[0]) * f - fz * off, A[1] + (B[1] - A[1]) * f + fx * off],
    heading: Math.atan2(fx, fz),
    forward: [fx, fz],
    toNode: other(e, v.from),
    remaining: e.len - v.t,
  };
}

/**
 * 前進 dt 秒。canEnter(nodeId, forward) 回傳 false 時停在節點前（紅燈）。
 */
export function stepVehicle(graph, v, dt, { canEnter = () => true, rnd = Math.random, stopGap = 3 } = {}) {
  let move = v.speed * dt;
  v.waiting = false;
  for (let guard = 0; guard < 8 && move > 0; guard++) {
    const e = graph.edges[v.edge];
    const toNode = other(e, v.from);
    const remaining = e.len - v.t;
    const pose = vehiclePose(graph, v);
    // 接近有號誌的路口：紅燈就停在停止線前
    if (!canEnter(toNode, pose.forward)) {
      const stopAt = Math.max(0, e.len - stopGap);
      if (v.t < stopAt) v.t = Math.min(stopAt, v.t + move);
      v.waiting = v.t >= stopAt - 1e-6;
      return v;
    }
    if (move < remaining) {
      v.t += move;
      return v;
    }
    move -= remaining;
    const next = nextEdge(graph, v.edge, toNode, rnd);
    v.edge = next;
    v.from = toNode;
    v.t = 0;
  }
  return v;
}

// ---------- 紅綠燈 ----------
export const SIGNAL_CYCLE = { green: 14, yellow: 3 }; // 秒；南北向與東西向輪流

/** axis：'ns' 南北向或 'ew' 東西向；t：秒 */
export function signalState(t, axis) {
  const half = SIGNAL_CYCLE.green + SIGNAL_CYCLE.yellow;
  const phase = ((t % (half * 2)) + half * 2) % (half * 2);
  const nsTurn = phase < half;
  const local = nsTurn ? phase : phase - half;
  const mine = (axis === 'ns') === nsTurn;
  if (!mine) return 'red';
  return local < SIGNAL_CYCLE.green ? 'green' : 'yellow';
}

/** 行進方向屬於南北向還是東西向 */
export function axisOf([fx, fz]) {
  return Math.abs(fz) >= Math.abs(fx) ? 'ns' : 'ew';
}

/** 把紅綠燈位置對應到最近的路網節點（太遠就不算） */
export function signalNodes(graph, signals, maxDist = 14) {
  const set = new Set();
  for (const s of signals) {
    let best = -1;
    let bd = maxDist;
    graph.nodes.forEach((n, i) => {
      const d = Math.hypot(n.p[0] - s[0], n.p[1] - s[1]);
      if (d < bd && n.edges.length >= 3) {
        bd = d;
        best = i;
      }
    });
    if (best >= 0) set.add(best);
  }
  return set;
}
