// 背景音樂（BGM）原創曲譜、狀態與偏好設定的純函式邏輯，不依賴 DOM 或 Audio API，可在 Node 測試。

export const BGM_TRACK = {
  title: '和平微風（原創校園 Lo-fi）',
  mode: 'synth',
  bpm: 92,
  defaultVolume: 0.32,
};

export const BGM_STORAGE_KEY = 'campus.bgmMuted';

/** MIDI 音高轉頻率（Hz，A4 = 69 = 440Hz） */
export function midiToFreq(midi) {
  return 440 * 2 ** ((midi - 69) / 12);
}

/**
 * 8 小節原創 F 大調和弦進行（每小節 8 個八分音符，共 64 步）：
 * Bbmaj7 → C9 → Am7 → Dm9 → Gm7 → C7 → Fmaj7 → Fmaj7/Eb
 */
export const BGM_CHORDS = [
  { step: 0, bass: 46, notes: [53, 57, 60, 62] },   // Bbmaj7
  { step: 8, bass: 48, notes: [52, 55, 58, 62] },   // C9
  { step: 16, bass: 45, notes: [52, 55, 60, 64] },  // Am7
  { step: 24, bass: 50, notes: [53, 57, 60, 64] },  // Dm9
  { step: 32, bass: 43, notes: [53, 58, 62, 65] },  // Gm7
  { step: 40, bass: 48, notes: [52, 55, 58, 60] },  // C7
  { step: 48, bass: 41, notes: [52, 57, 60, 65] },  // Fmaj7
  { step: 56, bass: 41, notes: [53, 57, 60, 64] },  // Fmaj7 turnaround
];

/** 原創校園漫步主旋律（[步數 0..63, MIDI 音高, 拍長(八分音符數)]） */
export const BGM_MELODY = [
  [0, 69, 2], [2, 72, 2], [4, 74, 3], [7, 72, 1],
  [8, 69, 2], [10, 67, 2], [12, 69, 4],
  [16, 67, 2], [18, 69, 2], [20, 72, 3], [23, 69, 1],
  [24, 67, 2], [26, 65, 2], [28, 64, 4],
  [32, 65, 2], [34, 67, 2], [36, 69, 3], [39, 72, 1],
  [40, 74, 2], [42, 72, 2], [44, 69, 2], [46, 67, 2],
  [48, 69, 3], [51, 67, 1], [52, 65, 4],
  [58, 67, 2], [60, 69, 2], [62, 72, 2],
];

export const BGM_TOTAL_STEPS = 64;

/** 依目前日夜程度（0=夜晚、1=白天）回傳濾波器截止頻率與輕打擊開關 */
export function bgmMoodForDaylight(daylight = 1) {
  const d = Number.isFinite(daylight) ? Math.min(1, Math.max(0, daylight)) : 1;
  if (d >= 0.7) return { cutoff: 2400, drums: true, mood: 'day' };
  if (d >= 0.25) return { cutoff: 1650, drums: true, mood: 'dusk' };
  return { cutoff: 1150, drums: false, mood: 'night' };
}

/** 解析 localStorage 的靜音設定，預設為 false（開啟） */
export function parseBgmMuted(raw) {
  return raw === 'true' || raw === '1';
}

/** 序列化靜音設定為 localStorage 字串 */
export function serializeBgmMuted(muted) {
  return muted ? '1' : '0';
}

/** 將音量限制在 0～1 之間；非有限數字時回傳預設值 */
export function clampVolume(v, fallback = BGM_TRACK.defaultVolume) {
  if (!Number.isFinite(v)) return fallback;
  return Math.min(1, Math.max(0, v));
}

/** 是否應在首次使用者互動時自動開始播放 */
export function shouldAutoStartBgm({ muted, missing = false, started }) {
  return !muted && !missing && !started;
}

/** 計算工具列音樂按鈕的顯示文字與無障礙屬性 */
export function bgmButtonState({ muted, missing = false }) {
  if (missing) {
    return {
      label: '音樂不可用',
      title: '目前瀏覽器不支援 Web Audio API',
      pressed: false,
    };
  }
  if (muted) {
    return {
      label: '音樂：關',
      title: `開啟背景音樂 (B)｜${BGM_TRACK.title}`,
      pressed: true,
    };
  }
  return {
    label: '音樂：開',
    title: `關閉背景音樂 (B)｜${BGM_TRACK.title}`,
    pressed: false,
  };
}
