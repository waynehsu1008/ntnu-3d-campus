// 背景音樂（BGM）狀態與偏好設定的純函式邏輯，不依賴 DOM 或 Audio API，可在 Node 測試。

export const BGM_TRACK = {
  title: 'Be The Star（Start! Be the star!）',
  src: './assets/audio/be-the-star.mp3',
  defaultVolume: 0.35,
};

export const BGM_STORAGE_KEY = 'campus.bgmMuted';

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
export function shouldAutoStartBgm({ muted, missing, started }) {
  return !muted && !missing && !started;
}

/** 計算工具列音樂按鈕的顯示文字與無障礙屬性 */
export function bgmButtonState({ muted, missing }) {
  if (missing) {
    return {
      label: '音樂未放置',
      title: `尚未放置音檔（請將音檔放到 assets/audio/be-the-star.mp3）`,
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
