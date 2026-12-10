// 建築外觀與室內設定：合併預設值與個別建築設定
export function styleFor(placeId, styles) {
  const d = styles.default;
  const s = styles.buildings?.[placeId] ?? {};
  return {
    facade: s.facade ?? d.facade,
    roof: s.roof ?? d.roof,
    entrance: s.entrance ?? d.entrance,
    parapet: s.parapet ?? 'plain',
    tower: s.tower ?? null,
    doors: s.doors ?? null, // 指定位置的入口（多個門、各自進到哪一層）
    extras: s.extras ?? null, // 依街景加的立體配件：colonnade（落地柱列）、acUnits（冷氣機）、museumPortal（美術館門廊）
    interior: { ...d.interior, ...(s.interior ?? {}) },
  };
}

/** 字串轉成 0～1 的固定亂數種子（同一棟建築每次一樣） */
export function seedOf(text) {
  let h = 2166136261;
  for (const ch of String(text)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 2 ** 32;
}
