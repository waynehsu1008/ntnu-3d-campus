// 步伐：依移動速度挑動作（待機／走路／跑步）並算播放倍率，讓腳踩地時的速度等於身體前進的速度，腳步不會滑。
import { POSE_STRIDE } from './pose.js';

/** 各日漫模型的動作原速（公尺/秒，對應每秒 1 個完整步態週期的距離） */
export const STRIDES = {
  'anime-boy-hoodie': { walk: POSE_STRIDE.walk, run: POSE_STRIDE.run },
  'anime-boy-shirt': { walk: POSE_STRIDE.walk, run: POSE_STRIDE.run },
  'anime-girl-long': { walk: POSE_STRIDE.walk * 0.94, run: POSE_STRIDE.run * 0.95 },
  'anime-girl-bob': { walk: POSE_STRIDE.walk * 0.94, run: POSE_STRIDE.run * 0.95 },
  'anime-girl-casual': { walk: POSE_STRIDE.walk * 0.94, run: POSE_STRIDE.run * 0.95 },
  'anime-girl-ponytail': { walk: POSE_STRIDE.walk * 0.94, run: POSE_STRIDE.run * 0.95 },
  'anime-girl-punk': { walk: POSE_STRIDE.walk * 0.94, run: POSE_STRIDE.run * 0.95 },
};
/** 主角移動速度（公尺/秒）：室外走 4、衝刺 7；室內乘 0.45 */
export const PLAYER_SPEED = { walk: 4, run: 7, indoor: 0.45 };

const DEFAULT_STRIDE = { walk: POSE_STRIDE.walk, run: POSE_STRIDE.run };

export const strideOf = (model) => STRIDES[model] ?? DEFAULT_STRIDE;

const IDLE_BELOW = 0.15; // 低於這個速度算站著
const TO_RUN = 1.7; // 超過走路原速的 1.7 倍改跑步
const TO_WALK = 1.5; // 跑步中降到走路原速的 1.5 倍以下才改回走路（避免在臨界速度來回切換）
const LIMITS = { walk: [0.35, 1.85], run: [0.6, 2.6] }; // 倍率上下限，涵蓋路人慢走與主角室外步行／衝刺

/**
 * @param {number} speed 實際移動速度（公尺/秒）
 * @param {{walk:number, run:number}} stride 動作原速
 * @param {'idle'|'walk'|'run'} [prev] 上一格的動作（決定臨界速度要不要切換）
 * @returns {{clip: 'idle'|'walk'|'run', timeScale: number, slip: number}} slip：腳步滑動比例（0 表示完全貼地）
 */
export function gaitFor(speed, stride, prev = 'idle') {
  if (!(speed >= IDLE_BELOW)) return { clip: 'idle', timeScale: 1, slip: 0 };
  const toRun = prev === 'run' ? TO_WALK : TO_RUN;
  const clip = speed > stride.walk * toRun ? 'run' : 'walk';
  const ideal = speed / stride[clip];
  const [lo, hi] = LIMITS[clip];
  const timeScale = Math.min(hi, Math.max(lo, ideal));
  return { clip, timeScale, slip: Math.abs(1 - timeScale / ideal) };
}
