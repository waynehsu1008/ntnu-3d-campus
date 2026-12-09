// 地點搜尋：支援中文名稱、建築代號（H202）、別名，忽略大小寫、全形與「臺／台」差異。

export function normalize(text) {
  return String(text ?? '')
    .normalize('NFKC') // 全形英數 → 半形
    .toLowerCase()
    .replace(/臺/g, '台')
    .replace(/\s+/g, '');
}

/**
 * @param {Array<{id:string,name:string,ref?:string|null,aliases?:string[]}>} places
 * @param {string} query
 * @returns 依相符程度排序的地點（完全相符 > 開頭相符 > 包含）
 */
export function searchPlaces(places, query, limit = 8) {
  const q = normalize(query);
  if (!q) return [];
  const scored = [];
  for (const place of places) {
    const keys = [place.name, place.ref, ...(place.aliases ?? [])].filter(Boolean).map(normalize);
    let score = 0;
    for (const k of keys) {
      if (k === q) score = Math.max(score, 3);
      else if (k.startsWith(q)) score = Math.max(score, 2);
      else if (k.includes(q)) score = Math.max(score, 1);
    }
    if (score) scored.push({ place, score });
  }
  scored.sort((a, b) => b.score - a.score || a.place.name.length - b.place.name.length);
  return scored.slice(0, limit).map((s) => s.place);
}
