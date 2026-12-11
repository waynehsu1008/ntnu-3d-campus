// 道路細節的位置：停止線、機車停等區、車道線、紅線、人孔蓋、排水溝蓋。純函式，不依賴 Three.js。
// 依台灣常見的標線畫法示意，不代表實際路段的標線配置。
//
// 矩形統一用 {c:[x,z], u:[ux,uz], hu, hv}：中心、長邊方向（單位向量）、沿 u 的半長、沿法向的半寬。

const CAR_KINDS = new Set(['primary', 'secondary', 'tertiary', 'residential', 'unclassified']);
const MAIN_KINDS = new Set(['primary', 'secondary']);
export const CROSSING_HALF = 1.8; // 斑馬線沿道路方向的半寬（與 streetscape.addCrossings 相同）

const rect = (c, u, hu, hv) => ({ c, u, hu, hv });
const nearCrossing = (pt, crossings, r) => crossings.some(({ p }) => Math.hypot(p[0] - pt[0], p[1] - pt[1]) < r);
const add = (p, v, k) => [p[0] + v[0] * k, p[1] + v[1] * k];

/** 道路上每一段：起點、方向、長度、法向 */
function* segments(road) {
  for (let i = 0; i < road.line.length - 1; i++) {
    const a = road.line[i];
    const b = road.line[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 1) continue;
    const d = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    yield { a, b, len, d, n: [-d[1], d[0]] };
  }
}

/**
 * 斑馬線所在的車道：離斑馬線中心 maxDist 內、方向一致的汽車道。找不到（例如斜穿路口）回傳 null
 * （斑馬線資料的 width 是穿越道長度，斜穿路口時會比路寬大很多，不能當路寬）
 */
export function roadAt(p, dir, roads, maxDist = 3) {
  let best = null;
  for (const r of roads) {
    if (!CAR_KINDS.has(r.kind)) continue;
    for (const { a, len, d } of segments(r)) {
      if (Math.abs(d[0] * dir[0] + d[1] * dir[1]) < 0.9) continue;
      const t = Math.max(0, Math.min(len, (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]));
      const dist = Math.hypot(a[0] + d[0] * t - p[0], a[1] + d[1] * t - p[1]);
      if (dist < maxDist && (!best || dist < best.dist)) best = { road: r, dist };
    }
  }
  return best?.road ?? null;
}

/**
 * 整理 OSM 的斑馬線（原始資料有的標在校內車道、人行道上，有的穿越道橫跨好幾條路，也有重複的）：
 * - 只留在一般汽車道上的（離中心線 maxDist 內）；校內車道（service）、人行道上的不畫
 * - 優先找方向一致的道路（斑馬線長條沿著道路方向）；路口附近方向不明時取最近的道路
 * - 中心貼到道路中心線、方向改成道路方向、長度＝路寬（不再蓋到人行道）
 * - 同一條路上相距 minGap 公尺內的只留一個
 * @returns {{p:[number,number], dir:[number,number], width:number}[]}
 */
export function tidyCrossings(crossings, roads, { maxDist = 4, minGap = 9 } = {}) {
  const out = [];
  for (const { p, dir } of crossings) {
    let best = null;
    for (const r of roads) {
      if (!CAR_KINDS.has(r.kind)) continue;
      for (const { a, len, d } of segments(r)) {
        const t = Math.max(0, Math.min(len, (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]));
        const q = [a[0] + d[0] * t, a[1] + d[1] * t];
        const dist = Math.hypot(q[0] - p[0], q[1] - p[1]);
        if (dist > maxDist) continue;
        const aligned = Math.abs(d[0] * dir[0] + d[1] * dir[1]) >= 0.85;
        // 方向一致的優先；同樣一致（或都不一致）時取近的
        const score = dist + (aligned ? 0 : 100);
        if (!best || score < best.score) best = { score, road: r, q, d };
      }
    }
    if (!best) continue;
    const c = [Math.round(best.q[0] * 10) / 10, Math.round(best.q[1] * 10) / 10];
    if (out.some((o) => o.road === best.road && Math.hypot(o.p[0] - c[0], o.p[1] - c[1]) < minGap)) continue;
    out.push({ p: c, dir: [Math.round(best.d[0] * 100) / 100, Math.round(best.d[1] * 100) / 100], width: best.road.width, road: best.road });
  }
  return out.map(({ road, ...x }) => x);
}

/** 單向道在 p 附近那一段的行車方向（折線方向） */
function travelDir(road, p) {
  let best = null;
  for (const { a, len, d } of segments(road)) {
    const t = Math.max(0, Math.min(len, (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]));
    const dist = Math.hypot(a[0] + d[0] * t - p[0], a[1] + d[1] * t - p[1]);
    if (!best || dist < best.dist) best = { dist, d };
  }
  return best.d;
}

/**
 * 斑馬線前的停止線與機車停等區（台灣右側通行：往 +dir 的車道在法向 n=(-dir.z, dir.x) 那一側）
 * 8 公尺以上的路才畫停止線；10 公尺以上、而且是有紅綠燈的路口（signals 25 公尺內），在停止線與斑馬線之間加機車停等區
 */
export function stopMarks(crossings, roads, { signals = [], minWidth = 8, boxDepth = 4 } = {}) {
  const stopLines = [];
  const scooterBoxes = [];
  for (const { p, dir } of crossings) {
    const road = roadAt(p, dir, roads);
    if (!road || road.width < minWidth) continue;
    const width = road.width;
    const n = [-dir[1], dir[0]];
    const signalled = signals.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 25);
    if (road.oneway) {
      // 單向道：車只從一頭來（折線方向＝行車方向），停止線、停等區只畫在來車那一側，橫跨整個路面
      const d = travelDir(road, p);
      const back = [-d[0], -d[1]];
      const across = [-d[1], d[0]];
      const half = width / 2 - 0.3;
      const boxFront = CROSSING_HALF + 0.6;
      if (width >= 10 && signalled) {
        scooterBoxes.push(rect(add(p, back, boxFront + boxDepth / 2), across, half, boxDepth / 2));
        stopLines.push(rect(add(p, back, boxFront + boxDepth + 0.25), across, half, 0.2));
      } else {
        stopLines.push(rect(add(p, back, boxFront + 0.25), across, half, 0.2));
      }
      continue;
    }
    for (const side of [1, -1]) {
      // side=1：往 +dir 行駛的車從 p - dir 方向過來，車道在 +n 側
      const back = [-dir[0] * side, -dir[1] * side];
      const lane = [n[0] * side, n[1] * side];
      const halfLane = width / 4 - 0.25;
      const laneMid = add(p, lane, width / 4);
      const boxFront = CROSSING_HALF + 0.6;
      if (width >= 10 && signalled) {
        // 停等區：白框，前緣離斑馬線 0.6 公尺
        scooterBoxes.push(rect(add(laneMid, back, boxFront + boxDepth / 2), lane, halfLane, boxDepth / 2));
        stopLines.push(rect(add(laneMid, back, boxFront + boxDepth + 0.25), lane, halfLane, 0.2));
      } else {
        stopLines.push(rect(add(laneMid, back, boxFront + 0.25), lane, halfLane, 0.2));
      }
    }
  }
  return { stopLines, scooterBoxes };
}

/** 主要道路的白色車道虛線（雙黃線兩側各一條），14 公尺以上才畫；斑馬線前後 clear 公尺內斷開（停止線、停等區的位置） */
export function laneDashes(roads, { crossings = [], clear = 9, minWidth = 14, dash = 4, gap = 6 } = {}) {
  const out = [];
  for (const r of roads) {
    if (!MAIN_KINDS.has(r.kind) || r.width < minWidth) continue;
    for (const { a, len, d, n } of segments(r)) {
      for (const off of [-r.width / 4, r.width / 4]) {
        for (let t = gap / 2; t + dash < len; t += dash + gap) {
          const c = add(add(a, d, t + dash / 2), n, off);
          if (!nearCrossing(c, crossings, clear + dash / 2)) out.push(rect(c, d, dash / 2, 0.08));
        }
      }
    }
  }
  return out;
}

/** 路緣紅線（禁止臨時停車）：主要道路兩側，貼著路緣內側 */
export function curbRedLines(roads) {
  const out = [];
  for (const r of roads) {
    if (!MAIN_KINDS.has(r.kind)) continue;
    for (const { a, len, d, n } of segments(r)) {
      for (const side of [-1, 1]) out.push(rect(add(add(a, d, len / 2), n, side * (r.width / 2 - 0.3)), d, len / 2, 0.08));
    }
  }
  return out;
}

/** 人孔蓋：車道中央附近，每隔約 spacing 公尺一個，避開斑馬線 */
export function manholes(roads, crossings, { spacing = 28 } = {}) {
  const out = [];
  for (const r of roads) {
    if (!CAR_KINDS.has(r.kind) || r.width < 6) continue;
    let carry = spacing / 2;
    for (const { a, len, d, n } of segments(r)) {
      for (let t = carry; t < len; t += spacing) {
        const side = out.length % 2 ? 1 : -1;
        const pt = add(add(a, d, t), n, side * r.width * 0.22);
        if (!nearCrossing(pt, crossings, 7)) out.push(pt);
        carry = t + spacing - len;
      }
      if (carry > len) carry -= len;
    }
  }
  return out;
}

/** 路邊排水溝蓋：貼著路緣，方向沿道路，每隔約 spacing 公尺一個 */
export function drainGrates(roads, crossings, { spacing = 15 } = {}) {
  const out = [];
  for (const r of roads) {
    if (!CAR_KINDS.has(r.kind) || r.width < 7) continue;
    for (const { a, len, d, n } of segments(r)) {
      for (let t = spacing / 2; t < len; t += spacing) {
        for (const side of [-1, 1]) {
          const c = add(add(a, d, t), n, side * (r.width / 2 - 0.45));
          if (!nearCrossing(c, crossings, 5)) out.push(rect(c, d, 0.5, 0.22));
        }
      }
    }
  }
  return out;
}
