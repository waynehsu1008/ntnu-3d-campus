// 分享連結：?place=H202 直接選到那棟樓，?room=誠306 直接顯示教室卡片。純函式。

/** @returns {{place:string|null, room:string|null}} */
export function parseDeepLink(search) {
  const q = new URLSearchParams(search);
  const place = (q.get('place') ?? '').trim().toUpperCase();
  const room = (q.get('room') ?? '').trim();
  return { place: /^H\d{3}$/.test(place) ? place : null, room: room ? room.slice(0, 40) : null };
}

/** 產生分享用的網址（保留網站路徑、去掉其他參數） */
export function shareUrl(origin, pathname, { place = null, room = null } = {}) {
  const q = new URLSearchParams();
  if (place) q.set('place', place);
  if (room) q.set('room', room);
  const s = q.toString();
  return `${origin}${pathname}${s ? `?${s}` : ''}`;
}
