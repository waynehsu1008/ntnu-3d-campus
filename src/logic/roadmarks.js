// 道路細節的位置：停止線、機車停等區、車道線、紅線、人孔蓋、排水溝蓋。純函式，不依賴 Three.js。
// 依台灣常見的標線畫法示意，不代表實際路段的標線配置。
//
// 矩形統一用 {c:[x,z], u:[ux,uz], hu, hv}：中心、長邊方向（單位向量）、沿 u 的半長、沿法向的半寬。
import { fillMissingLanes } from './roadlines.js';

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

/**
 * 繪製斑馬線用：將同一組過馬路但因雙向車道拆成兩段、中間留有 0.5～8 m 空白的斑馬線連成單一連續斑馬線，
 * 不在中間留下「讓人停在上面」的斷開區。
 */
export function crossingsWithBridges(crossings) {
  const out = [...(crossings ?? [])];
  for (let i = 0; i < crossings.length; i++) {
    const a = crossings[i];
    const n = [-a.dir[1], a.dir[0]];
    for (let j = i + 1; j < crossings.length; j++) {
      const b = crossings[j];
      if (Math.abs(a.dir[0] * b.dir[0] + a.dir[1] * b.dir[1]) < 0.9) continue;
      const dx = b.p[0] - a.p[0];
      const dz = b.p[1] - a.p[1];
      const along = Math.abs(dx * a.dir[0] + dz * a.dir[1]);
      if (along > 3.5) continue;
      const across = dx * n[0] + dz * n[1];
      const gap = Math.abs(across) - (a.width + b.width) / 2;
      if (gap > 0.2 && gap < 8) {
        const sign = across >= 0 ? 1 : -1;
        const edgeA = (a.width / 2) * sign;
        const edgeB = across - (b.width / 2) * sign;
        const midN = (edgeA + edgeB) / 2;
        out.push({
          p: [a.p[0] + n[0] * midN + a.dir[0] * ((dx * a.dir[0] + dz * a.dir[1]) / 2), a.p[1] + n[1] * midN + a.dir[1] * ((dx * a.dir[0] + dz * a.dir[1]) / 2)],
          dir: a.dir,
          width: Math.abs(edgeB - edgeA) + 1.2,
        });
      }
    }
  }
  return out;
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
 * 判斷位置 pt 是否落在任何「與本路方向不同（交叉）」的汽車道路面範圍內（用來排除十字路口中央，避免在出口側斑馬線誤畫停止線、停等區與箭頭）。
 */
export function inCrossRoad(pt, dir, roads, margin = 2.0) {
  for (const r of roads) {
    if (!CAR_KINDS.has(r.kind)) continue;
    for (const { a, len, d } of segments(r)) {
      // 同向平行道路不算交叉路口
      if (Math.abs(d[0] * dir[0] + d[1] * dir[1]) > 0.78) continue;
      const t = Math.max(0, Math.min(len, (pt[0] - a[0]) * d[0] + (pt[1] - a[1]) * d[1]));
      const dist = Math.hypot(a[0] + d[0] * t - pt[0], a[1] + d[1] * t - pt[1]);
      if (dist < r.width / 2 + margin) return true;
    }
  }
  return false;
}

/** 判斷某斑馬線沿來車反方向 back 退後的位置是否位在交叉路口內部（出口側斑馬線不畫停止線、停等區與箭頭） */
function isJunctionExitSide(p, back, dir, roads, crossings) {
  const probeNear = add(p, back, CROSSING_HALF + 3.2);
  const probeMid = add(p, back, CROSSING_HALF + 6.0);
  if (inCrossRoad(probeNear, dir, roads, 2.2) || inCrossRoad(probeMid, dir, roads, 1.4)) return true;
  // 若退後處直接撞上另一條同路斑馬線（例如兩條斑馬線夾著短短路口）也視為出口側不畫
  if (crossings.some((x) => x.p !== p && Math.hypot(x.p[0] - probeNear[0], x.p[1] - probeNear[1]) < CROSSING_HALF + 2.0)) return true;
  return false;
}

/**
 * 斑馬線前的停止線與機車停等區（台灣右側通行：往 +dir 的車道在法向 n=(-dir.z, dir.x) 那一側）
 * 8 公尺以上的路才畫停止線；10 公尺以上、而且是有紅綠燈的路口（signals 25 公尺內），在停止線與斑馬線之間加機車停等區。
 * 僅繪製於進入路口的來車側，出口側（後方即十字路口中央）不畫停止線與停等區。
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
      if (isJunctionExitSide(p, back, d, roads, crossings)) continue;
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
      if (isJunctionExitSide(laneMid, back, dir, roads, crossings)) continue;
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

/**
 * 依斑馬線前方路口的真實道路分支，判斷可直行／左轉／右轉（遵守單向道方向，不指向逆向車道）。
 * 座標慣例：行車方向 d，駕駛右手邊法向 side = [-d[1], d[0]]（cross > 0 為右轉、cross < 0 為左轉）。
 * @returns {{left:boolean, through:boolean, right:boolean}}
 */
export function junctionTurns(p, d, road, roads, { lookAhead = 12, radius = 14 } = {}) {
  const side = [-d[1], d[0]];
  const center = add(p, d, lookAhead);
  let left = false;
  let through = false;
  let right = false;

  const checkBranch = (v) => {
    const dot = v[0] * d[0] + v[1] * d[1];
    const cross = v[0] * side[0] + v[1] * side[1];
    if (dot > 0.72) through = true;
    else if (Math.abs(dot) < 0.72 && cross < -0.5) left = true;
    else if (Math.abs(dot) < 0.72 && cross > 0.5) right = true;
  };

  for (const r of roads) {
    if (!CAR_KINDS.has(r.kind)) continue;
    for (const { a, b, len, d: sd } of segments(r)) {
      const t = Math.max(0, Math.min(len, (center[0] - a[0]) * sd[0] + (center[1] - a[1]) * sd[1]));
      const q = [a[0] + sd[0] * t, a[1] + sd[1] * t];
      if (Math.hypot(q[0] - center[0], q[1] - center[1]) > radius) continue;
      // 該分支必須從路口往外延伸一段距離（排除只開進路口就終止的單向端）
      const remFwd = len - t;
      const remBack = t;
      if (remFwd > 3 || Math.hypot(b[0] - center[0], b[1] - center[1]) > radius * 0.7) {
        checkBranch(sd);
      }
      if (!r.oneway && (remBack > 3 || Math.hypot(a[0] - center[0], a[1] - center[1]) > radius * 0.7)) {
        checkBranch([-sd[0], -sd[1]]);
      }
    }
  }
  return { left, through, right };
}

/**
 * 依車道編號（k=0 最內側左道，k=lanes-1 最外側右道）與路口轉向決定箭頭種類
 * @returns {'through'|'left'|'right'|'through_left'|'through_right'|'left_right'}
 */
export function arrowKindForLane(k, lanes, turns) {
  const { left, through, right } = turns;
  if (!through) {
    if (left && right) {
      if (lanes === 1) return 'left_right';
      return k < lanes / 2 ? 'left' : 'right';
    }
    if (left) return 'left';
    if (right) return 'right';
    return 'through';
  }
  if (lanes === 1) return 'through';
  if (k === 0 && left) return lanes >= 4 ? 'left' : 'through_left';
  if (k === lanes - 1 && right) return 'through_right';
  return 'through';
}

/**
 * 停止線後面每個車道的方向箭頭（10 公尺以上的路）：車道數照 OSM 的 lanes（缺漏時由同名鄰接段補齊），
 * 箭頭種類依前方路口實際可轉向自動分配（直行、左轉、右轉、直左、直右、左右）。
 * 箭頭 u 指向行車方向。離其他斑馬線太近（會壓到）的不畫。
 * @returns {{c:[number,number], u:[number,number], hu:number, hv:number, kind:string}[]}
 */
export function laneArrows(crossings, roads, { signals = [], minWidth = 10, boxDepth = 4, gap = 4.5, length = 5 } = {}) {
  const filled = fillMissingLanes(roads);
  const out = [];
  const boxFront = CROSSING_HALF + 0.6;
  const onSameRoad = (q, road) => {
    for (const r of filled) {
      if (r !== road && (!road.name || r.name !== road.name || !!r.oneway !== !!road.oneway)) continue;
      for (const { a, len, d } of segments(r)) {
        const t = (q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1];
        if (t < 0 || t > len) continue;
        if (Math.hypot(a[0] + d[0] * t - q[0], a[1] + d[1] * t - q[1]) < r.width / 2) return true;
      }
    }
    return false;
  };
  for (const { p, dir } of crossings) {
    const road = roadAt(p, dir, filled);
    if (!road || road.width < minWidth) continue;
    const w = road.width;
    const signalled = signals.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 25);
    const dist = (w >= 10 && signalled ? boxFront + boxDepth + 0.25 : boxFront + 0.25) + gap + length / 2;
    // 每個方向：[行車方向, 車道所在的一側, 這個方向的路寬, 車道數, 從哪裡開始量]
    const groups = [];
    if (road.oneway) {
      const d = travelDir(road, p);
      const lanes = road.lanes ?? Math.max(2, Math.round(w / 3.5));
      groups.push({ d, side: [-d[1], d[0]], start: -w / 2, span: w, lanes });
    } else {
      const n = [-dir[1], dir[0]];
      const perSide = road.lanes ? Math.max(1, Math.round(road.lanes / 2)) : w >= 14 ? 2 : 1;
      for (const s of [1, -1]) groups.push({ d: [dir[0] * s, dir[1] * s], side: [n[0] * s, n[1] * s], start: 0, span: w / 2, lanes: perSide });
    }
    for (const { d, side, start, span, lanes } of groups) {
      const back = [-d[0], -d[1]];
      // 出口側斑馬線（後方為十字路口中央）不畫轉彎箭頭
      if (isJunctionExitSide(p, back, d, filled, crossings)) continue;
      const laneW = span / lanes;
      const turns = junctionTurns(p, d, road, filled);
      for (let k = 0; k < lanes; k++) {
        const c = add(add(p, d, -dist), side, start + laneW * (k + 0.5));
        if (!onSameRoad(c, road)) continue;
        if (inCrossRoad(c, d, filled, 2.0)) continue;
        if (crossings.some((x) => x.p !== p && Math.hypot(x.p[0] - c[0], x.p[1] - c[1]) < CROSSING_HALF + length)) continue;
        const kind = arrowKindForLane(k, lanes, turns);
        const maxHv = kind === 'through' ? 0.72 : 1.15;
        out.push({ ...rect(c, d, length / 2, Math.min(maxHv, laneW * 0.44)), kind });
      }
    }
  }
  return out;
}

/**
 * 公車站旁的「公車停靠區」：站牌最近的汽車道上，靠站牌那側的路邊，長 15 公尺的黃框
 * @returns {{c:[number,number], u:[number,number], hu:number, hv:number}[]}
 */
export function busBays(busStops, roads, { maxDist = 15, length = 15, depth = 2.8 } = {}) {
  const out = [];
  for (const { p } of busStops) {
    let best = null;
    for (const r of roads) {
      if (!CAR_KINDS.has(r.kind) || r.width < 8) continue;
      const segs = [...segments(r)];
      const total = segs.reduce((acc, g) => acc + g.len, 0);
      if (total < length) continue;
      let s0 = 0;
      for (const { a, len, d, n } of segs) {
        const t = Math.max(0, Math.min(len, (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]));
        const q = [a[0] + d[0] * t, a[1] + d[1] * t];
        const dist = Math.hypot(q[0] - p[0], q[1] - p[1]);
        // 停靠區整個要在這條路上：太靠近路的兩端就往內挪
        const shift = Math.max(length / 2 - (s0 + t), 0) - Math.max(s0 + t - (total - length / 2), 0);
        if (dist < maxDist && (!best || dist < best.dist)) best = { dist, q: add(q, d, shift), d, n, w: r.width };
        s0 += len;
      }
    }
    if (!best) continue;
    const s = (p[0] - best.q[0]) * best.n[0] + (p[1] - best.q[1]) * best.n[1] >= 0 ? 1 : -1;
    out.push(rect(add(best.q, best.n, s * (best.w / 2 - depth / 2 - 0.35)), best.d, length / 2, depth / 2));
  }
  return out;
}

/**
 * 判斷位置 pos 是否適合停放路邊機車（純函式）：
 * - 禁止停在主要紅線幹道（primary／secondary）與單向分隔島大馬路（如和平東路中央分隔島與斑馬線旁）
 * - 禁止停在校園內（inCampus）
 * - 必須遠離斑馬線、公車站、主幹道與交叉路口
 */
export function canParkScooterAt(pos, road, { roads = [], crossings = [], busStops = [], inCampus = () => false } = {}) {
  if (!road || MAIN_KINDS.has(road.kind) || road.oneway) return false;
  if (inCampus(pos)) return false;
  if (crossings.some(({ p }) => Math.hypot(p[0] - pos[0], p[1] - pos[1]) < 13)) return false;
  if (busStops.some(({ p }) => Math.hypot(p[0] - pos[0], p[1] - pos[1]) < 11)) return false;
  for (const r of roads) {
    if (!CAR_KINDS.has(r.kind)) continue;
    const isMain = MAIN_KINDS.has(r.kind);
    if (r === road && !isMain) continue;
    for (const { a, len, d } of segments(r)) {
      const t = Math.max(0, Math.min(len, (pos[0] - a[0]) * d[0] + (pos[1] - a[1]) * d[1]));
      const dist = Math.hypot(a[0] + d[0] * t - pos[0], a[1] + d[1] * t - pos[1]);
      if (isMain && dist < r.width / 2 + 6) return false;
      if (!isMain && dist < r.width / 2 + 3.5) return false;
    }
  }
  return true;
}

/**
 * 計算路邊設施（YouBike 站、公車候車亭）在人行道上的安全位置與朝向（純函式）：
 * - 站台長邊（本地 X 軸）一律平行最近道路，本地 +Z 面向馬路，絕不斜插進車道
 * - 若原始 OSM 座標因車道寬度而落入柏油路面，自動往外側人行道推開，確保距離所有汽車道 >= w/2 + halfDepth + clearance
 * @returns {{ pos: [number, number], heading: number }}
 */
export function placeCurbsideStation(pos, roads, { halfDepth = 0.85, clearance = 0.5, maxRoadDist = 20 } = {}) {
  const carSegs = [];
  for (const r of roads) {
    if (!CAR_KINDS.has(r.kind)) continue;
    for (const seg of segments(r)) carSegs.push({ ...seg, w: r.width, road: r });
  }
  let best = null;
  for (const seg of carSegs) {
    const t = Math.max(0, Math.min(seg.len, (pos[0] - seg.a[0]) * seg.d[0] + (pos[1] - seg.a[1]) * seg.d[1]));
    const q = [seg.a[0] + seg.d[0] * t, seg.a[1] + seg.d[1] * t];
    const dist = Math.hypot(pos[0] - q[0], pos[1] - q[1]);
    if (!best || dist < best.dist) best = { dist, q, seg };
  }
  if (!best || best.dist > maxRoadDist) {
    // 離汽車道很遠（如校外巷弄內站點），維持原位但仍對齊最近道路方向（不隨機亂轉）
    const d = best?.seg.d ?? [1, 0];
    return { pos: [...pos], heading: Math.atan2(-d[1], d[0]) };
  }
  const { q, seg } = best;
  const need = seg.w / 2 + halfDepth + clearance;
  const sideDot = (pos[0] - q[0]) * seg.n[0] + (pos[1] - q[1]) * seg.n[1];
  const pref = sideDot >= 0 ? 1 : -1;

  const hitsAnyRoad = (pt, ignoreRoad) => {
    for (const s of carSegs) {
      if (s.road === ignoreRoad) continue;
      const t = Math.max(0, Math.min(s.len, (pt[0] - s.a[0]) * s.d[0] + (pt[1] - s.a[1]) * s.d[1]));
      const c = [s.a[0] + s.d[0] * t, s.a[1] + s.d[1] * t];
      if (Math.hypot(pt[0] - c[0], pt[1] - c[1]) < s.w / 2 + halfDepth) return true;
    }
    return false;
  };

  let chosenSide = pref;
  let placed = best.dist >= need ? [...pos] : [q[0] + seg.n[0] * pref * need, q[1] + seg.n[1] * pref * need];
  if (hitsAnyRoad(placed, seg.road)) {
    const alt = [q[0] - seg.n[0] * pref * need, q[1] - seg.n[1] * pref * need];
    if (!hitsAnyRoad(alt, seg.road)) {
      chosenSide = -pref;
      placed = alt;
    }
  }
  // 本地 +Z 面向馬路（與推出方向相反），本地 X 軸即完全平行道路
  const toRoad = [-seg.n[0] * chosenSide, -seg.n[1] * chosenSide];
  return { pos: placed, heading: Math.atan2(toRoad[0], toRoad[1]) };
}
