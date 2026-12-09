// 存檔：存在瀏覽器 localStorage。讀到壞掉或舊版的存檔時回到預設值，不讓遊戲當掉。

export const SAVE_KEY = 'ntnu-3d-campus-save';
export const SAVE_VERSION = 1;

export function defaultSave() {
  return { version: SAVE_VERSION, visited: [], player: null };
}

const isPoint = (p) => Array.isArray(p) && p.length === 2 && p.every((v) => Number.isFinite(v));

/** 驗證並清理存檔內容；不合法時回傳 null */
export function parseSave(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object' || data.version !== SAVE_VERSION) return null;
  if (!Array.isArray(data.visited)) return null;
  return {
    version: SAVE_VERSION,
    visited: [...new Set(data.visited.filter((v) => typeof v === 'string'))],
    player: isPoint(data.player) ? data.player : null,
  };
}

export function serializeSave({ visited, player }) {
  return JSON.stringify({
    version: SAVE_VERSION,
    visited: [...visited],
    player: isPoint(player) ? player.map((v) => Math.round(v * 10) / 10) : null,
  });
}

/** storage 可注入（測試用假物件）；localStorage 被停用時也不會丟錯 */
export function loadSave(storage) {
  try {
    const text = storage?.getItem(SAVE_KEY);
    if (text == null) return { save: defaultSave(), status: 'new' };
    const save = parseSave(text);
    return save ? { save, status: 'loaded' } : { save: defaultSave(), status: 'corrupt' };
  } catch {
    return { save: defaultSave(), status: 'unavailable' };
  }
}

export function writeSave(storage, state) {
  try {
    storage.setItem(SAVE_KEY, serializeSave(state));
    return true;
  } catch {
    return false;
  }
}

export function clearSave(storage) {
  try {
    storage.removeItem(SAVE_KEY);
    return true;
  } catch {
    return false;
  }
}
