// 師大經典帽 T（NTNU Hoodie）貼圖合成：
// 以 VRoid 帽 T 原始白色褶皺貼圖為底，保留布料陰影與立體褶皺，
// 疊色染成師大紅／丈青藍／質感麻灰／燕麥白，並於前胸與後背（避開垂帽）印上美式學院風 NTNU 字樣與 1922 創校年份。
import * as THREE from 'three';

const cache = new Map(); // style.id → CanvasTexture

/** 在畫布上畫出一道拱形排列的學院風大寫字母（如 NTNU） */
function drawArchedText(ctx, text, cx, cy, radius, spreadRad, { font, fill, stroke, strokeWidth }) {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chars = [...text];
  const n = chars.length;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0 : (i / (n - 1)) - 0.5;
    const angle = t * spreadRad;
    ctx.save();
    ctx.translate(cx + Math.sin(angle) * radius, cy - Math.cos(angle) * radius + radius);
    ctx.rotate(angle);
    if (stroke && strokeWidth > 0) {
      ctx.lineWidth = strokeWidth;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = stroke;
      ctx.strokeText(chars[i], 0, 0);
    }
    ctx.fillStyle = fill;
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

/** 繪製簡約師大古蹟三拱門線條意象小徽記 */
function drawArchEmblem(ctx, cx, cy, w, h, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.5, w * 0.055);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 底座雙橫線
  const baseY = cy + h * 0.45;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.52, baseY);
  ctx.lineTo(cx + w * 0.52, baseY);
  ctx.stroke();

  // 中央主拱與左右雙側拱（呼應行政大樓紅樓三拱門）
  const arches = [
    { ox: -w * 0.28, aw: w * 0.19, ah: h * 0.62 },
    { ox: 0, aw: w * 0.24, ah: h * 0.82 },
    { ox: w * 0.28, aw: w * 0.19, ah: h * 0.62 },
  ];
  for (const a of arches) {
    const x = cx + a.ox;
    const r = a.aw * 0.5;
    const topY = baseY - a.ah + r;
    ctx.beginPath();
    ctx.moveTo(x - r, baseY);
    ctx.lineTo(x - r, topY);
    ctx.arc(x, topY, r, Math.PI, 0, false);
    ctx.lineTo(x + r, baseY);
    ctx.stroke();
  }
  ctx.restore();
}

/** 建立獨立的「師大帽 T 印花」離屏畫布（前胸或後背共用設計語彙） */
function renderCampusGraphic(style, { variant = 'front', size = 512 } = {}) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const cx = size * 0.5;

  if (variant === 'front') {
    // 經典美式大學帽 T 胸前排版：拱形粗體 NTNU（字距清晰分明）+ 飾線 + TAIWAN NORMAL + EST. 1922
    drawArchedText(ctx, 'NTNU', cx, size * 0.35, size * 0.62, 0.56, {
      font: `900 ${Math.round(size * 0.178)}px Georgia, "Times New Roman", serif`,
      fill: style.ink,
      stroke: style.outline,
      strokeWidth: size * 0.014,
    });

    // 上下金／副色細飾線與校名縮寫
    ctx.strokeStyle = style.accent;
    ctx.lineWidth = size * 0.011;
    ctx.beginPath();
    ctx.moveTo(size * 0.18, size * 0.54);
    ctx.lineTo(size * 0.82, size * 0.54);
    ctx.stroke();

    ctx.fillStyle = style.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(size * 0.068)}px "Trebuchet MS", "Segoe UI", sans-serif`;
    ctx.fillText('TAIWAN NORMAL', cx, size * 0.625);

    ctx.fillStyle = style.accent;
    ctx.font = `700 ${Math.round(size * 0.056)}px Georgia, "Times New Roman", serif`;
    ctx.fillText('—  EST. 1922  —', cx, size * 0.73);
  } else {
    // 後背設計（位於垂帽下方中背位置）：拱形 NTNU + 師大紅樓三拱門意象 + TAIWAN NORMAL 1922
    drawArchedText(ctx, 'NTNU', cx, size * 0.27, size * 0.64, 0.56, {
      font: `900 ${Math.round(size * 0.175)}px Georgia, "Times New Roman", serif`,
      fill: style.ink,
      stroke: style.outline,
      strokeWidth: size * 0.014,
    });

    drawArchEmblem(ctx, cx, size * 0.54, size * 0.36, size * 0.18, style.accent);

    ctx.fillStyle = style.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(size * 0.062)}px "Trebuchet MS", "Segoe UI", sans-serif`;
    ctx.fillText('NATIONAL TAIWAN NORMAL', cx, size * 0.74);

    ctx.fillStyle = style.accent;
    ctx.font = `700 ${Math.round(size * 0.055)}px Georgia, "Times New Roman", serif`;
    ctx.fillText('EST. 1922', cx, size * 0.84);
  }
  return c;
}

/**
 * 依據原始 VRoid 帽 T 貼圖與師大帽 T 款式，合成專屬日漫師大帽 T CanvasTexture（依 style.id 快取）。
 * @param {THREE.Texture} baseTex 原始 M00_006_01_Tops_01_CLOTH 貼圖
 * @param {{ id: string, base: string, ink: string, accent: string, outline: string, stringColor: string }} style
 */
export function ntnuHoodieTexture(baseTex, style) {
  if (!baseTex?.image || !style) return baseTex;
  const key = `${baseTex.uuid}|${style.id}`;
  if (cache.has(key)) return cache.get(key);

  const img = baseTex.image;
  const S = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');

  // 1. 先鋪原始白色布料褶皺陰影底圖，再用 multiply 染出經典帽 T 布色（100% 保留手繪日漫褶皺陰影）
  ctx.drawImage(img, 0, 0, S, S);
  ctx.globalCompositeOperation = 'multiply';
  ctx.fillStyle = style.base;
  ctx.fillRect(0, 0, S, S);

  // 略加一點低飽和柔光讓深色布料（師大紅／丈青藍）保有日漫清透色階、不發悶
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = style.lift ?? 'rgba(255,255,255,0.04)';
  ctx.fillRect(0, 0, S, S);
  ctx.globalCompositeOperation = 'source-over';

  // 2. 兩條帽 T 抽繩區（UV: u ∈ [0.335..0.365] & [0.635..0.665], v ∈ [0.425..0.625]）還原為米白棉繩＋淡金繩頭
  const drawCord = (uCenter) => {
    const x = Math.round((uCenter - 0.014) * S);
    const w = Math.round(0.028 * S);
    const y = Math.round(0.425 * S);
    const h = Math.round(0.2 * S);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.drawImage(img, 0, 0, S, S);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = style.stringColor;
    ctx.fillRect(x, y, w, h);
    ctx.globalCompositeOperation = 'source-over';
    // 繩頭淡金屬套管
    ctx.fillStyle = style.accent;
    ctx.fillRect(x, Math.round(0.602 * S), w, Math.round(0.022 * S));
    ctx.restore();
  };
  drawCord(0.35);
  drawCord(0.65);

  // 3. 胸前正中央經典師大印花（u: 0.38..0.62, v: 0.555..0.745，完美落在領口下方與袋鼠口袋上方）
  const frontGraphic = renderCampusGraphic(style, { variant: 'front', size: 512 });
  ctx.save();
  ctx.globalAlpha = 0.94;
  ctx.drawImage(frontGraphic, S * 0.382, S * 0.555, S * 0.236, S * 0.205);
  ctx.restore();

  // 4. 後背正中央師大印花（避開垂帽 v < 0.59；VRoid UV 後背沿中線拆成左半 u=0.8934 與右半 u=0.1066）
  const backGraphic = renderCampusGraphic(style, { variant: 'back', size: 512 });
  const halfW = S * 0.118;
  const backY = S * 0.618;
  const backH = S * 0.195;
  ctx.save();
  ctx.globalAlpha = 0.92;
  // 左半張印花貼齊左半背中線 (u = 0.8934)
  ctx.drawImage(backGraphic, 0, 0, 256, 512, S * 0.8934 - halfW, backY, halfW, backH);
  // 右半張印花貼齊右半背中線 (u = 0.1066)
  ctx.drawImage(backGraphic, 256, 0, 256, 512, S * 0.1066, backY, halfW, backH);
  ctx.restore();

  // 5. 左袖上臂袖章小刺繡（`1922` 小標，u ≈ 0.845, v ≈ 0.205）
  ctx.save();
  ctx.translate(S * 0.848, S * 0.215);
  ctx.fillStyle = style.accent;
  ctx.font = `700 ${Math.round(S * 0.018)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('1922', 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = baseTex.flipY; // 與 glTF UV 方向完全一致（glTF 為 false）
  tex.wrapS = baseTex.wrapS;
  tex.wrapT = baseTex.wrapT;
  tex.anisotropy = 4;
  tex.needsUpdate = true;

  cache.set(key, tex);
  return tex;
}
