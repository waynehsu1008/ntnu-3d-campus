// 場景互動（長椅坐下、YouBike 借車／騎乘／還車）的純函式邏輯，不依賴 Three.js。

export const SIT_DISTANCE = 2.1;
export const BIKE_STATION_DISTANCE = 3.8;
export const PARKED_BIKE_DISTANCE = 2.4;
export const BIKE_SPEED_MULTIPLIER = 2.05;

/**
 * 尋找距離玩家最近且在可坐範圍內的長椅
 * @param {[number, number]} pos
 * @param {{p:[number, number], heading:number}[]} benches
 * @param {number} [maxDist]
 */
export function nearestBench(pos, benches, maxDist = SIT_DISTANCE) {
  let best = null;
  let bestDist = maxDist;
  for (const bench of benches ?? []) {
    const d = Math.hypot(bench.p[0] - pos[0], bench.p[1] - pos[1]);
    if (d < bestDist) {
      bestDist = d;
      best = bench;
    }
  }
  if (!best) return null;
  const h = best.heading ?? 0;
  return {
    bench: best,
    dist: bestDist,
    // 座板中心略往椅前偏移 0.06m，讓背部自然靠在椅背前
    seatPos: [best.p[0] + Math.sin(h) * 0.06, best.p[1] + Math.cos(h) * 0.06],
    seatHeading: h,
  };
}

/**
 * 尋找距離玩家最近且在可借／還車範圍內的 YouBike 站
 * @param {[number, number]} pos
 * @param {{name:string, p:[number, number]}[]} stations
 * @param {number} [maxDist]
 */
export function nearestBikeStation(pos, stations, maxDist = BIKE_STATION_DISTANCE) {
  let best = null;
  let bestDist = maxDist;
  for (const station of stations ?? []) {
    const d = Math.hypot(station.p[0] - pos[0], station.p[1] - pos[1]);
    if (d < bestDist) {
      bestDist = d;
      best = station;
    }
  }
  return best ? { station: best, dist: bestDist } : null;
}

/** 計算下車時把腳踏車整齊停在玩家右側旁的位置 */
export function parkedBikeSpot(pos, heading = 0, offset = 0.78) {
  return {
    p: [pos[0] + Math.cos(heading) * offset, pos[1] - Math.sin(heading) * offset],
    heading,
  };
}

/** 檢查玩家是否靠近已停放在路邊的 YouBike */
export function nearestParkedBike(pos, parkedBike, maxDist = PARKED_BIKE_DISTANCE) {
  if (!parkedBike?.p) return null;
  const dist = Math.hypot(parkedBike.p[0] - pos[0], parkedBike.p[1] - pos[1]);
  return dist < maxDist ? { bike: parkedBike, dist } : null;
}

/**
 * 決定戶外互動提示按鈕的動作與文案
 * @returns {{kind:string, label:string, detail?:string}|null}
 */
export function promptForOutdoor({ nearDoor, nearWalker, sitting, riding, moving = false, nearBikeStation, nearParkedBike, nearBench }) {
  if (sitting) return { kind: 'stand', label: '起身' };
  if (nearDoor) return { kind: 'door', label: '進入', detail: nearDoor.entrance?.name ?? nearDoor.place?.name ?? '' };
  if (nearBikeStation) {
    return {
      kind: riding ? 'returnBike' : 'rideBike',
      label: riding ? '還車' : '借 YouBike',
      detail: nearBikeStation.station?.name ?? '',
    };
  }
  if (riding) return moving ? null : { kind: 'dismount', label: '停放下車' };
  if (nearParkedBike) return { kind: 'remount', label: '騎上 YouBike' };
  if (nearBench) return { kind: 'sit', label: '坐下' };
  if (nearWalker) return { kind: 'talk', label: '聊天' };
  return null;
}
