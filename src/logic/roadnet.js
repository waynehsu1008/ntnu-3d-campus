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
      edges.push({ a, b, len, width: r.width, oneway: !!r.oneway });
      nodes[a].edges.push(id);
      nodes[b].edges.push(id);
    }
  }
  return { nodes, edges };
}

/** 車輛：在 edge 上從 from 節點往另一端走了 t 公尺（單行道強制順向） */
export function createVehicle(graph, edgeId, { forward = true, t = 0, speed = 8, laneRatio = 0.22 } = {}) {
  const e = graph.edges[edgeId];
  const fwd = e.oneway ? true : forward;
  const ratio = e.oneway ? laneRatio : Math.abs(laneRatio);
  return { edge: edgeId, from: fwd ? e.a : e.b, t: Math.min(t, e.len), speed, laneRatio: ratio, waiting: false, ended: false };
}

const other = (e, n) => (e.a === n ? e.b : e.a);

/** 抵達節點時挑下一條邊：嚴禁逆向進入單行道；優先不回頭、偏好直行；無路可走時雙向道才掉頭 */
export function nextEdge(graph, edgeId, atNode, rnd = Math.random) {
  const cur = graph.edges[edgeId];
  const back = graph.nodes[cur.a === atNode ? cur.b : cur.a].p;
  const here = graph.nodes[atNode].p;
  const inDir = [here[0] - back[0], here[1] - back[1]];
  const canTake = (id) => {
    const e = graph.edges[id];
    return !e.oneway || e.a === atNode;
  };
  const choices = graph.nodes[atNode].edges.filter((id) => id !== edgeId && canTake(id));
  if (!choices.length) return cur.oneway ? null : edgeId; // 單行道盡頭不可逆向掉頭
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
    // 接近有號誌的路口：紅燈時停在停止線前；若已越過停止線進入路口中央則繼續通過清空路口
    if (!canEnter(toNode, pose.forward)) {
      const stopAt = Math.max(0, e.len - stopGap);
      if (v.t <= stopAt + 0.5) {
        if (v.t < stopAt) v.t = Math.min(stopAt, v.t + move);
        v.waiting = v.t >= stopAt - 1e-6;
        return v;
      }
    }
    if (move < remaining) {
      v.t += move;
      return v;
    }
    move -= remaining;
    const next = nextEdge(graph, v.edge, toNode, rnd);
    if (next == null) {
      // 單行道開到地圖邊界盡頭：不可逆向掉頭，改派發至另一條合法道路起點繼續順向行駛
      const nid = Math.floor(rnd() * graph.edges.length) % graph.edges.length;
      const ne = graph.edges[nid];
      v.edge = nid;
      v.from = ne.oneway ? ne.a : (rnd() < 0.5 ? ne.a : ne.b);
      if (!ne.oneway) v.laneRatio = Math.abs(v.laneRatio);
      v.t = 0;
      return v;
    }
    v.edge = next;
    v.from = toNode;
    if (!graph.edges[next].oneway) v.laneRatio = Math.abs(v.laneRatio);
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

/** 這個方向還要紅燈幾秒（行人可以橫越這條路的剩餘時間）；不是紅燈回傳 0 */
export function redLeft(t, axis) {
  if (signalState(t, axis) !== 'red') return 0;
  const half = SIGNAL_CYCLE.green + SIGNAL_CYCLE.yellow;
  const phase = ((t % (half * 2)) + half * 2) % (half * 2);
  return half - (phase < half ? phase : phase - half);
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

/**
 * 紅綠燈配置：OSM 的號誌點分給「路口」或「路段中間的行人穿越道」
 * - 號誌 8 公尺內有斑馬線、而且那條斑馬線離最近的路口超過 20 公尺 → 路段中間的穿越道號誌
 * - 否則找 nodeDist 內最近的路口（3 條路以上的節點）
 * - 還是沒有，crossDist 內有斑馬線就當穿越道號誌
 * 穿越道號誌也對應一個路網節點（離斑馬線最近、12 公尺內），車子在那裡照燈號停。
 * @returns {{intersections:Set<number>, midblock:{node:number, p:[number,number], dir:[number,number], width:number}[]}}
 */
export function signalPlan(graph, signals, crossings, { nodeDist = 25, crossDist = 15 } = {}) {
  const intersections = new Set();
  const midblock = [];
  const junctions = graph.nodes.map((n, i) => i).filter((i) => graph.nodes[i].edges.length >= 3);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const nearest = (p, list, f) => {
    let best = null;
    for (const x of list) {
      const d = dist(p, f(x));
      if (!best || d < best.d) best = { x, d };
    }
    return best;
  };
  const addMid = (c) => {
    if (midblock.some((m) => m.p === c.p)) return;
    const nn = nearest(c.p, graph.nodes.map((n, i) => i), (i) => graph.nodes[i].p);
    if (!nn || nn.d > 12) return;
    midblock.push({ node: nn.x, p: c.p, dir: c.dir, width: c.width });
  };
  for (const s of signals) {
    const c = nearest(s, crossings, (x) => x.p);
    const j = nearest(s, junctions, (i) => graph.nodes[i].p);
    if (c && c.d < 8) {
      const cj = nearest(c.x.p, junctions, (i) => graph.nodes[i].p);
      if (!cj || cj.d > 20) {
        addMid(c.x);
        continue;
      }
    }
    if (j && j.d < nodeDist) intersections.add(j.x);
    else if (c && c.d < crossDist) addMid(c.x);
  }
  return { intersections, midblock };
}

/**
 * 路口四個角的燈桿：每兩條相鄰道路之間的角落一根，站在兩條路的路面外
 * 每根桿子管兩個方向：arm（懸臂伸到 a 路上方，燈面朝 a 路來車）與 b 路的燈；行人燈分別橫過 a、b 兩條路
 * @returns {{p:[number,number], a:{u:[number,number], axis:string, armTo:[number,number]}, b:{u:[number,number], axis:string}}[]}
 */
export function cornerPoles(graph, node, { margin = 1.6 } = {}) {
  const P = graph.nodes[node].p;
  const legs = graph.nodes[node].edges.map((id) => {
    const e = graph.edges[id];
    const o = graph.nodes[e.a === node ? e.b : e.a].p;
    const L = Math.hypot(o[0] - P[0], o[1] - P[1]) || 1;
    const u = [(o[0] - P[0]) / L, (o[1] - P[1]) / L];
    return { u, w: e.width, ang: Math.atan2(u[1], u[0]) };
  }).sort((x, y) => x.ang - y.ang);
  const poles = [];
  for (let i = 0; i < legs.length; i++) {
    const a = legs[i];
    const b = legs[(i + 1) % legs.length];
    const th = (((b.ang - a.ang) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    if (th < 0.5 || th > Math.PI + 0.3) continue; // 太窄的角、或另一邊沒有路（T 字路口的直線側另外處理）
    let bis = [a.u[0] + b.u[0], a.u[1] + b.u[1]];
    let bl = Math.hypot(bis[0], bis[1]);
    if (bl < 0.2) {
      bis = [-a.u[1], a.u[0]]; // 一直線的兩條路：取 a 的左側（逆時針）
      bl = 1;
    }
    bis = [bis[0] / bl, bis[1] / bl];
    const half = Math.max(a.w, b.w) / 2 + margin;
    const d = Math.min(half / Math.max(Math.sin(th / 2), 0.35), half * 2.2);
    const p = [P[0] + bis[0] * d, P[1] + bis[1] * d];
    // 懸臂：從桿子往 a 路中心線伸過去一半多一點
    const t = (p[0] - P[0]) * a.u[0] + (p[1] - P[1]) * a.u[1];
    const foot = [P[0] + a.u[0] * t, P[1] + a.u[1] * t];
    const armTo = [p[0] + (foot[0] - p[0]) * 0.6, p[1] + (foot[1] - p[1]) * 0.6];
    poles.push({ p, a: { u: a.u, axis: axisOf(a.u), armTo }, b: { u: b.u, axis: axisOf(b.u) } });
  }
  return poles;
}

/**
 * 路段中間穿越道的兩根燈桿：兩側路邊各一根，懸臂伸到該側車道上方
 * 台灣靠右行駛：往 +dir 的車道在 n=(-dir.z, dir.x) 那側，所以 n 側的燈面朝 -dir（面對往 +dir 開來的車）
 */
export function crossingPoles({ p, dir, width }, { margin = 1.2 } = {}) {
  const n = [-dir[1], dir[0]];
  return [1, -1].map((s) => {
    const off = width / 2 + margin;
    const pos = [p[0] + n[0] * off * s, p[1] + n[1] * off * s];
    const armTo = [p[0] + n[0] * (width / 4) * s, p[1] + n[1] * (width / 4) * s];
    const face = [-dir[0] * s, -dir[1] * s];
    return { p: pos, face, axis: axisOf(dir), armTo, across: [-n[0] * s, -n[1] * s] };
  });
}

/** 點到路網上最近的路面邊緣還有多遠（負數＝在路面上） */
function clearance(graph, p) {
  let best = Infinity;
  for (const e of graph.edges) {
    const a = graph.nodes[e.a].p;
    const b = graph.nodes[e.b].p;
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const L2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / L2));
    const d = Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1]) - e.width / 2;
    if (d < best) best = d;
  }
  return best;
}

/**
 * 全部的紅綠燈桿：路口角落＋穿越道兩側。站在路面上的不要（雙向分隔的大路口，節點之間的「角」其實在路中間），
 * 跟別根距離 minGap 內的只留一根。
 */
export function signalPoles(graph, plan, { minGap = 4, minClear = 0.3 } = {}) {
  const kept = [];
  const ok = (p) => clearance(graph, p) >= minClear && !kept.some((k) => Math.hypot(k.p[0] - p[0], k.p[1] - p[1]) < minGap);
  for (const n of plan.intersections) {
    for (const c of cornerPoles(graph, n)) if (ok(c.p)) kept.push({ type: 'corner', node: n, ...c });
  }
  for (const m of plan.midblock) {
    // 穿越道的桿子可以站在中央分隔島上（路面外就好）
    for (const c of crossingPoles(m)) if (ok(c.p)) kept.push({ type: 'mid', ...c });
  }
  return kept;
}
