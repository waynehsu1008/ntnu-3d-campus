// 連按兩下方向鍵就跑步：同一個方向鍵在時間窗內按兩次 → 跑步，放開所有方向鍵才停止。
export const DIRECTION_KEYS = ['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'];

export function createRunDetector(windowMs = 300) {
  const lastDown = new Map();
  const held = new Set();
  let running = false;
  return {
    /** 呼叫端要先濾掉按住不放的自動重複（KeyboardEvent.repeat） */
    keyDown(key, t) {
      if (!DIRECTION_KEYS.includes(key)) return running;
      const prev = lastDown.get(key);
      if (prev !== undefined && t - prev <= windowMs) running = true;
      lastDown.set(key, t);
      held.add(key);
      return running;
    },
    keyUp(key) {
      held.delete(key);
      if (held.size === 0) running = false;
      return running;
    },
    reset() {
      held.clear();
      running = false;
    },
    isRunning: () => running,
  };
}
