// 課表教室代號：把「一 1-2 本部 誠1-01」「誠306」「綜1001」這類寫法拆成大樓、樓層、教室，
// 再對照 src/data/rooms.json（有出處的已知教室）與 floors.json（校方分佈圖）。純函式，不依賴 Three.js。
import { floorList, floorDoors } from './floors.js';
//
// 規則依臺師大開課查詢的說明：教室碼 = 大樓 + 樓層 + 兩碼流水號（可再接一個英文字母，例如 正402A）。
// 有連字號時（誠1-01）連字號前是樓層；沒有時（綜1001）最後兩碼是流水號，前面都是樓層。

const DAYS = '一二三四五六日';

function normalize(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .replace(/[－—–]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

/**
 * 解析課表上的上課時間地點，或單純的教室代號
 * @param {string} text
 * @param {string[]} prefixes 認得的大樓字首（rooms.json 的 buildings）
 * @returns {null | {room: null | {prefix, floor:number, floorLabel:string, serial:string, code:string},
 *   day: string|null, periods: [string,string]|null, campus: string|null, selfArranged: boolean}}
 */
export function parseSchedule(text, prefixes) {
  const s = normalize(text);
  if (!s) return null;
  const day = s.match(new RegExp(`(^|\\s)([${DAYS}])\\s*(?=[0-9A-D])`))?.[2] ?? null;
  const p = s.match(/(?:^|[一二三四五六日\s])([0-9]{1,2}|[A-D])\s*-\s*([0-9]{1,2}|[A-D])(?=\s|$)/);
  const campus = s.match(/本部|公館|林口/)?.[0] ?? null;
  const selfArranged = /11111|教室自排/.test(s);
  const pre = prefixes.map((c) => c.normalize('NFKC')).join('');
  let room = null;
  // 有連字號：誠1-01、正4-02A、教B1-01
  let m = pre && s.match(new RegExp(`([${pre}])\\s*(B?[0-9]{1,2})\\s*-\\s*([0-9]{2}[A-Z]?)(?![0-9])`));
  // 沒有連字號：誠306、綜1001、正402A
  if (!m && pre) m = s.match(new RegExp(`([${pre}])\\s*(B?[0-9]{1,2})([0-9]{2}[A-Z]?)(?![0-9])`));
  if (m) {
    const floorLabel = m[2];
    const floor = floorLabel.startsWith('B') ? -Number(floorLabel.slice(1)) : Number(floorLabel);
    if (floor !== 0) room = { prefix: m[1], floor, floorLabel, serial: m[3], code: `${m[1]}${floorLabel}${m[3]}` };
  }
  if (!room && !selfArranged) return null;
  return { room, day, periods: p ? [p[1], p[2]] : null, campus, selfArranged };
}

/** 由建築高度推算樓層數（每層約 3.6 公尺） */
export const floorsFromHeight = (height) => Math.max(1, Math.round((height ?? 3.6) / 3.6));

/** 節次 → 「08:10–10:00」；查不到回傳 null */
export function periodTime(periods, table) {
  if (!periods) return null;
  const a = table[periods[0]];
  const b = table[periods[1]];
  return a && b ? `${a[0]}–${b[1]}` : null;
}

/**
 * 對照資料，產生給使用者看的結果
 * @param {ReturnType<typeof parseSchedule>} parsed
 * @param {object} data rooms.json
 * @param {(placeId:string) => {name:string, height:number}|undefined} placeOf
 * @param {object} [floorsData] floors.json：有這棟的資料時，樓層數與教室以分佈圖為準
 * @returns {{ok:boolean, placeId?:string, floor?:number, floors?:number, code?:string, title:string, lines:string[], known?:object}}
 */
export function describeRoom(parsed, data, placeOf, floorsData = null) {
  if (!parsed) return { ok: false, title: '看不懂這個代號', lines: ['可以輸入課表上的教室，例如「誠306」或「一 1-2 本部 誠1-01」'] };
  const lines = [];
  const time = periodTime(parsed.periods, data.periods);
  if (parsed.day || time) lines.push(`上課時間：${parsed.day ? `星期${parsed.day} ` : ''}${parsed.periods ? `第 ${parsed.periods[0]}–${parsed.periods[1]} 節` : ''}${time ? `（${time}）` : ''}`);
  if (parsed.campus && parsed.campus !== '本部') {
    return { ok: false, title: `${parsed.campus}校區的課`, lines: [...lines, `這個導覽目前只有和平校區（本部），${parsed.campus}校區還沒有做。`] };
  }
  if (!parsed.room) {
    return { ok: false, title: '教室自排', lines: [...lines, '課表寫「11111／教室自排」表示教室由系所安排，請洽開課系所辦公室。（臺師大開課查詢說明）'] };
  }
  const { prefix, floor, floorLabel, serial, code } = parsed.room;
  const b = data.buildings[prefix];
  const place = b && placeOf(b.place);
  if (!b || !place) return { ok: false, title: `找不到「${prefix}」開頭的大樓`, lines };
  const entry = floorsData?.buildings?.[b.place];
  const floors = entry ? Math.max(...floorList(entry, floorsFromHeight(place.height))) : floorsFromHeight(place.height);
  const known = data.rooms.find((r) => r.code === code);
  const onMap = entry && floorDoors(entry, floor).some((d) => d.label === code);
  const where = `${place.name} ${floor < 0 ? `地下 ${-floor}` : floor} 樓`;
  lines.push(`位置：${where}，${serial} 號教室`);
  if (!b.confirmed) lines.push(`「${prefix}」對應${b.name}是依大樓名稱推測，還沒在課表上看到實例，請再確認。`);
  if (floor > floors) lines.push(`注意：${entry ? '校方分佈圖上' : '地圖資料推算'}${place.name}只有 ${floors} 層，${floor} 樓可能不存在，請再核對課表。`);
  if (onMap) lines.push(`校方分佈圖上有這間教室（${floorsData.sources[entry.source]?.title ?? entry.source}）`);
  else if (known) lines.push(`這間教室有出處：${data.sources[known.source]?.title ?? known.source}`);
  else if (entry && floor <= floors) lines.push('校方分佈圖的這一層沒有列出這個編號，請再核對課表。');
  return { ok: true, placeId: b.place, floor, floors: Math.max(floors, floor), code, floorLabel, title: `${code}`, lines, known: known ?? null, onMap: Boolean(onMap) };
}

/** 某棟大樓某層已知（有出處）的教室流水號 */
export function knownSerials(data, prefix, floor) {
  const out = [];
  for (const r of data.rooms) {
    const p = parseSchedule(r.code, [prefix]);
    if (p?.room && p.room.prefix === prefix && p.room.floor === floor) out.push(p.room.serial);
  }
  return out;
}

/** 大樓代號 → 字首（反查） */
export function prefixOf(data, placeId) {
  return Object.entries(data.buildings).find(([, b]) => b.place === placeId)?.[0] ?? null;
}
