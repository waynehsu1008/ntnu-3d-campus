// 各大樓的樓層資料（src/data/floors.json，照校方和平校區分佈圖抄錄）：樓層清單、每層的教室與單位、找處室。
// 純函式，不依賴 Three.js。

/** 樓層標籤 → 排序用數字：B2=-2、B1=-1、1F=1 */
export const floorNum = (label) => (String(label).startsWith('B') ? -Number(String(label).slice(1)) : Number(label));
export const floorLabel = (n) => (n < 0 ? `B${-n}` : String(n));

/**
 * 這棟樓有哪些樓層（由低到高）。圖上列全的用圖；只列部分的（partial）補到 OSM 推算的樓層數
 * @param {object|undefined} entry floors.json 的一棟
 * @param {number} estimated 由 OSM 高度推算的樓層數
 */
export function floorList(entry, estimated) {
  const keys = Object.keys(entry?.floors ?? {}).map(floorNum);
  const basements = keys.filter((n) => n < 0);
  const top = Math.max(1, ...keys.filter((n) => n > 0), entry && !entry.partial ? 1 : estimated);
  const out = [...new Set(basements)].sort((a, b) => a - b);
  for (let f = 1; f <= top; f++) out.push(f);
  return out;
}

/** 某層的門：先教室（照編號），再單位（同名只留一個）。沒有資料回傳空陣列 */
export function floorDoors(entry, floor) {
  const f = entry?.floors?.[floorLabel(floor)];
  if (!f) return [];
  const rooms = [...(f.rooms ?? [])].map((code) => ({ kind: 'room', label: code }));
  const units = [...new Set(f.units ?? [])].map((name) => ({ kind: 'unit', label: name }));
  return [...rooms, ...units];
}

function normalize(text) {
  return String(text ?? '').normalize('NFKC').toLowerCase().replace(/臺/g, '台').replace(/[\s（）()]/g, '');
}

/**
 * 找處室、系所、教室（例如「註冊組」「英語學系」「勤301」）
 * @returns {{placeId:string, floor:number, label:string, kind:'room'|'unit'}[]} 完全相符優先，最多 limit 筆
 */
export function searchUnits(data, query, limit = 6) {
  const q = normalize(query);
  if (q.length < 2) return [];
  const hits = [];
  for (const [placeId, entry] of Object.entries(data.buildings)) {
    for (const [label, f] of Object.entries(entry.floors)) {
      for (const d of floorDoors(entry, floorNum(label))) {
        const k = normalize(d.label);
        const score = k === q ? 3 : k.startsWith(q) ? 2 : k.includes(q) ? 1 : 0;
        if (score) hits.push({ placeId, floor: floorNum(label), label: d.label, kind: d.kind, score });
      }
    }
  }
  hits.sort((a, b) => b.score - a.score || a.label.length - b.label.length || a.floor - b.floor);
  return hits.slice(0, limit).map(({ score, ...h }) => h);
}

/** 單位門後面的示意室內類型 */
export function unitInterior(name) {
  if (/演講|劇場|會議廳|演講堂/.test(name)) return 'auditorium';
  if (/展覽|校史/.test(name)) return 'gallery';
  if (/商場|商店|餐飲|郵局/.test(name)) return 'restaurant';
  if (/教室/.test(name)) return 'classroom';
  if (/停車場/.test(name)) return null;
  return 'office';
}
