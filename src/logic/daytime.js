// 日夜：依真實時間（台北）算出太陽高度、光線強度、是否開燈。純函式，可測試。
// 簡化模型：6:00 日出、18:00 日落，正午太陽最高；黃昏與清晨各有 1 小時漸變。

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/**
 * @param {number} hours 0～24（可含小數，例如 18.5 = 18:30）
 * @returns {{elevation:number, azimuth:number, day:number, lightsOn:boolean, phase:'night'|'dawn'|'day'|'dusk'}}
 * elevation：太陽仰角（度，負值在地平線下）；day：0 夜晚 ～ 1 白天，用來混合光線與顏色
 */
export function sunState(hours) {
  const h = ((hours % 24) + 24) % 24;
  // 6 點在東方地平線、12 點最高、18 點在西方地平線
  const elevation = Math.sin(((h - 6) / 12) * Math.PI) * 70;
  const azimuth = ((h - 6) / 12) * 180; // 0 東 → 180 西
  const day = smooth(-6, 8, elevation);
  let phase = 'night';
  if (elevation > 8) phase = 'day';
  else if (elevation > -6) phase = h < 12 ? 'dawn' : 'dusk';
  return { elevation, azimuth, day, lightsOn: elevation < 4, phase };
}

/** 依 day（0～1）混合兩個顏色（0xRRGGBB） */
export function mixColor(night, dayColor, t) {
  const c = (v, s) => (v >> s) & 255;
  const m = (s) => Math.round(c(night, s) + (c(dayColor, s) - c(night, s)) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
}

/** 時間切換按鈕：現在時間 → 白天 → 黃昏 → 夜晚 → 現在時間… hour 為 null 表示跟現在的時間 */
export const TIME_MODES = [
  { key: 'now', label: '現在', hour: null },
  { key: 'day', label: '白天', hour: 14 },
  { key: 'dusk', label: '黃昏', hour: 18 },
  { key: 'night', label: '夜晚', hour: 21 },
];
export function nextTimeMode(key) {
  const i = TIME_MODES.findIndex((m) => m.key === key);
  return TIME_MODES[(i + 1) % TIME_MODES.length];
}
