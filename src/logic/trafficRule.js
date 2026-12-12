// 交通違規（闖紅燈退回與扣分）與被車撞觸發對話的純函式邏輯，不依賴 Three.js。
import { signalState, axisOf } from './roadnet.js';
import { stopMarks } from './roadmarks.js';

export const SAFETY_SCORE_INIT = 100;
export const RED_LIGHT_PENALTY = 10;

/**
 * 將有號誌的斑馬線合併為完整單次穿越區域（本校斑馬線非兩段式，跨分隔島的兩段視為同一條，退回時一律退回外側人行道）。
 * 註：crossings 的 dir 是行車方向，人走的方向垂直於 dir（即法向 [-dir[1], dir[0]]），length 是橫越長度、width 是斑馬線寬度。
 * @param {{p:[number,number], dir:[number,number], length:number, width:number}[]} crossings
 */
export function buildCrosswalkZones(crossings) {
  const used = new Set();
  const zones = [];
  const list = crossings ?? [];
  for (let i = 0; i < list.length; i++) {
    if (used.has(i)) continue;
    used.add(i);
    const base = list[i];
    const d = base.dir;
    const n = [-d[1], d[0]]; // 過馬路軸向（單位向量）
    const group = [base];
    for (let j = i + 1; j < list.length; j++) {
      if (used.has(j)) continue;
      const o = list[j];
      const dot = Math.abs(d[0] * o.dir[0] + d[1] * o.dir[1]);
      if (dot < 0.9) continue;
      const dx = o.p[0] - base.p[0];
      const dz = o.p[1] - base.p[1];
      const alongRoad = Math.abs(dx * d[0] + dz * d[1]);
      const acrossRoad = Math.abs(dx * n[0] + dz * n[1]);
      const maxSpan = (base.length + o.length) * 0.5 + 10;
      if (alongRoad < 4 && acrossRoad < maxSpan) {
        used.add(j);
        group.push(o);
      }
    }
    // 計算整組沿過馬路軸 n 的最小／最大邊界，以及沿車道軸 d 的中心與半寬
    let minN = Infinity;
    let maxN = -Infinity;
    let sumD = 0;
    let maxHalfW = 0;
    for (const c of group) {
      const pn = c.p[0] * n[0] + c.p[1] * n[1];
      const pd = c.p[0] * d[0] + c.p[1] * d[1];
      minN = Math.min(minN, pn - c.length / 2);
      maxN = Math.max(maxN, pn + c.length / 2);
      sumD += pd;
      maxHalfW = Math.max(maxHalfW, (c.width ?? 3) / 2);
    }
    const avgD = sumD / group.length;
    const centerN = (minN + maxN) / 2;
    zones.push({
      center: [d[0] * avgD + n[0] * centerN, d[1] * avgD + n[1] * centerN],
      dir: d,
      walkAxis: n,
      axis: axisOf(d),
      halfWidth: maxHalfW,
      halfLength: (maxN - minN) / 2,
    });
  }
  return zones;
}

/** 判斷座標是否落在某個完整斑馬線區域內，並回傳區域內相對座標 */
export function pointInCrosswalkZone(pos, zone, margin = 0.15) {
  const dx = pos[0] - zone.center[0];
  const dz = pos[1] - zone.center[1];
  const u = dx * zone.dir[0] + dz * zone.dir[1]; // 沿車道寬度方向
  const v = dx * zone.walkAxis[0] + dz * zone.walkAxis[1]; // 沿過馬路方向
  if (Math.abs(u) <= zone.halfWidth + margin && Math.abs(v) <= zone.halfLength) {
    return { u, v };
  }
  return null;
}

/** 計算退回斑馬線外側人行道的位置（依進入側或較近的外端退回，絕不退在馬路中央） */
export function retreatPosFromZone(zone, v, retreatGap = 0.9) {
  const side = v >= 0 ? 1 : -1;
  const distN = zone.halfLength + retreatGap;
  const uClamped = 0;
  return [
    zone.center[0] + zone.walkAxis[0] * side * distN + zone.dir[0] * uClamped,
    zone.center[1] + zone.walkAxis[1] * side * distN + zone.dir[1] * uClamped,
  ];
}

/**
 * 檢查玩家是否剛在紅燈時踏入斑馬線
 * @returns {{zone:object, retreatPos:[number,number]}|null}
 */
export function checkRedLightViolation({ pos, prevPos, zones, clockT, riding = false }) {
  for (const zone of zones ?? []) {
    const insideNow = pointInCrosswalkZone(pos, zone);
    if (!insideNow) continue;
    const insidePrev = prevPos ? pointInCrosswalkZone(prevPos, zone, 0.35) : null;
    // 只在紅燈時剛從外側踏入斑馬線才算違規；綠燈走到一半變紅燈不退回
    if (insidePrev) continue;
    // 行人綠燈條件：橫越的該軸向汽車燈為 red
    if (signalState(clockT, zone.axis) === 'red') continue;
    // 依踏入前的座標決定退回哪一側外側人行道
    const refPos = prevPos ?? pos;
    const vRef = (refPos[0] - zone.center[0]) * zone.walkAxis[0] + (refPos[1] - zone.center[1]) * zone.walkAxis[1];
    return {
      zone,
      retreatPos: retreatPosFromZone(zone, vRef, riding ? 1.2 : 0.9),
    };
  }
  return null;
}

/**
 * 檢查玩家是否撞到正在移動中的車輛，並計算往車側彈開的位移向量
 * @param {[number,number]} pos
 * @param {{pos:[number,number], heading:number, len:number, width:number, speed:number, kind:'car'|'scooter'}[]} vehicles
 */
export function hitMovingVehicle(pos, vehicles, { playerRadius = 0.45, margin = 0.42 } = {}) {
  for (const v of vehicles ?? []) {
    if (!(v.speed > 0.25 || v.active)) continue;
    const dx = pos[0] - v.pos[0];
    const dz = pos[1] - v.pos[1];
    // heading 為車頭朝向（+z 旋轉 heading）：forward = [sin(h), cos(h)], right = [cos(h), -sin(h)]
    const sh = Math.sin(v.heading);
    const ch = Math.cos(v.heading);
    const fwd = dx * sh + dz * ch;
    const lat = dx * ch - dz * sh;
    const halfLen = (v.len ?? 4) / 2 + playerRadius + margin;
    const halfWid = (v.width ?? 1.8) / 2 + playerRadius + margin;
    if (Math.abs(fwd) <= halfLen && Math.abs(lat) <= halfWid) {
      const side = lat >= 0 ? 1 : -1;
      return {
        vehicle: v,
        push: [ch * side * 1.15, -sh * side * 1.15],
      };
    }
  }
  return null;
}

const CAR_SCOLD = [
  '同學！走路看路好不好，差點煞不住！',
  '喂！不要突然衝到車道上啦，很危險耶！',
  '嚇死我了！和平東路車很多，過馬路小心一點！',
];

const SCOOTER_SCOLD = [
  '同學！不要突然衝出來啦，差點撞到你！',
  '喂喂喂！看路啊，煞車差點鎖死！',
  '拜託看清楚再走，這樣很危險耶！',
];

const BIKE_SCOLD = [
  '騎 YouBike 要注意路況，別往車道裡鑽！',
  '同學騎慢一點！汽車死角很多很危險！',
];

/** 依車種與是否騎車挑選被撞罵人台詞 */
export function pickTrafficScold(kind, { riding = false, count = 0 } = {}) {
  if (riding) {
    return { speaker: '路過駕駛', text: BIKE_SCOLD[count % BIKE_SCOLD.length] };
  }
  if (kind === 'scooter') {
    return { speaker: '機車騎士', text: SCOOTER_SCOLD[count % SCOOTER_SCOLD.length] };
  }
  return { speaker: '汽車駕駛', text: CAR_SCOLD[count % CAR_SCOLD.length] };
}

/**
 * 找出有紅綠燈號誌的停止線中心點，供車輛在紅／黃燈時準確停在斑馬線前的停止線後方
 */
export function stopLineSpots(crossings, roads, signals = [], maxSignalDist = 28) {
  const { stopLines } = stopMarks(crossings ?? [], roads ?? [], { signals });
  const spots = [];
  for (const r of stopLines) {
    const [cx, cz] = r.c;
    if (signals.some((q) => Math.hypot(q[0] - cx, q[1] - cz) < maxSignalDist)) {
      spots.push([cx, cz]);
    }
  }
  return spots;
}

/** 判斷車輛前方是否有紅／黃燈停止線需要停等（車頭距離停止線 0.1～2.1 公尺內） */
export function shouldStopAtLine(pos, forward, len, stopSpots) {
  for (const [sx, sz] of stopSpots ?? []) {
    const dx = sx - pos[0];
    const dz = sz - pos[1];
    const along = dx * forward[0] + dz * forward[1];
    if (along < len / 2 + 0.1 || along > len / 2 + 2.1) continue;
    const side = Math.abs(dx * -forward[1] + dz * forward[0]);
    if (side < 1.65) return true;
  }
  return false;
}
