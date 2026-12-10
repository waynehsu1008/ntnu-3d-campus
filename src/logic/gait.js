// 步伐：依移動速度挑動作（待機／走路／跑步）並算播放倍率，讓腳踩地時的速度等於身體前進的速度，腳步不會滑。
//
// STRIDES 是在瀏覽器實測的「動作原速」：播放 1 倍時，著地那隻腳相對身體往後移動的速度（公尺/秒，身高縮放到 1.72 公尺）。
// 量法：逐格播放 Walk／Run，取腳骨頭離地 2 公分內的那幾格，算水平位移 ÷ 時間，左右腳平均。

/** 各模型的動作原速（公尺/秒） */
export const STRIDES = {
  'man-casual': { walk: 1.29, run: 2.81 },
  'man-hoodie': { walk: 1.28, run: 2.79 },
  'man-suit': { walk: 1.29, run: 2.81 },
  'man-beach': { walk: 1.28, run: 2.79 },
  'man-punk': { walk: 1.21, run: 2.64 },
  'woman-dress': { walk: 1.04, run: 2.28 },
  'woman-casual': { walk: 1.04, run: 2.27 },
  'woman-suit': { walk: 1.04, run: 2.28 },
  'woman-punk': { walk: 0.98, run: 2.29 },
};
/** 主角移動速度（公尺/秒）：室外走 4、衝刺 7；室內乘 0.45 */
export const PLAYER_SPEED = { walk: 4, run: 7, indoor: 0.45 };

const DEFAULT_STRIDE = { walk: 1.2, run: 2.6 };

export const strideOf = (model) => STRIDES[model] ?? DEFAULT_STRIDE;

const IDLE_BELOW = 0.15; // 低於這個速度算站著
const TO_RUN = 1.7; // 超過走路原速的 1.7 倍改跑步
const TO_WALK = 1.5; // 跑步中降到走路原速的 1.5 倍以下才改回走路（避免在臨界速度來回切換）
const LIMITS = { walk: [0.5, 1.75], run: [0.6, 2.6] }; // 倍率上下限，太快太慢都很怪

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
