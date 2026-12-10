# 把現場拍的「平面配置暨緊急疏散方向圖」照片整理成乾淨的平面圖（像掃描檔、配合網站配色），輸出到 assets/plans/
# 步驟：裁出平面圖區域 → 去除光線不均（除以模糊背景）→ 自動扶正 → 黑線轉成深藍、底色轉成米白，紅綠標示保留顏色
# 用法：python scripts/clean-plan-photos.py <照片資料夾>
# 輸出不帶 EXIF（拍攝時間、地點等資訊）
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1]
OUT = os.path.join(HERE, '..', 'assets', 'plans')
# 照片檔 → 樓層；crop：平面圖在 450×600 縮圖上的範圍（左、上、右、下），只取平面圖、不含標題與圖例
PHOTOS = json.load(open(os.path.join(HERE, 'plan-photos.json'), encoding='utf-8'))

INK = np.array([43, 53, 80], dtype=np.float32)  # #2b3550
PAPER = np.array([251, 248, 241], dtype=np.float32)  # #fbf8f1


def flatten(gray):
    """除以大範圍模糊的背景，讓紙面變成一樣白"""
    bg = np.asarray(Image.fromarray(gray).filter(ImageFilter.GaussianBlur(45)), dtype=np.float32)
    return np.clip(gray.astype(np.float32) / np.maximum(bg, 1) * 255, 0, 255)


def best_angle(norm):
    """試 -3°～3°，選橫線、直線最整齊（投影最集中）的角度"""
    small = Image.fromarray((norm < 150).astype(np.uint8) * 255).resize((norm.shape[1] // 4, norm.shape[0] // 4))
    best = (0, -1)
    for a in np.arange(-3, 3.01, 0.2):
        m = np.asarray(small.rotate(a, resample=Image.BILINEAR, fillcolor=0), dtype=np.float32)
        score = m.sum(axis=1).var() + m.sum(axis=0).var()
        if score > best[1]:
            best = (a, score)
    return best[0]


def clean(path, crop):
    im = ImageOps.exif_transpose(Image.open(path)).convert('RGB')
    k = im.width / 450
    m = 10
    box = (int((crop[0] - m) * k), int((crop[1] - m) * k), int((crop[2] + m) * k), int((crop[3] + m) * k))
    im = im.crop(box)
    a = best_angle(flatten(np.asarray(im.convert('L'))))
    im = im.rotate(a, resample=Image.BICUBIC, fillcolor=(235, 235, 235))
    rgb = np.asarray(im, dtype=np.float32)
    norm = flatten(np.asarray(im.convert('L')))
    # 墨色深淺 → 0～1（反鋸齒）
    ink = np.clip((205 - norm) / 95, 0, 1)[..., None]
    # 有顏色的標示（紅色消防栓、綠色逃生出口、現在位置）：保留原色、加深飽和
    mx = rgb.max(axis=2)
    mn = rgb.min(axis=2)
    sat = (mx - mn) / np.maximum(mx, 1)
    colored = ((sat > 0.32) & (mx > 60))[..., None]
    vivid = np.clip((rgb - mn[..., None]) * 1.6 + mn[..., None] * 0.55, 0, 255)
    out = PAPER * (1 - ink) + INK * ink
    out = np.where(colored, PAPER * (1 - np.maximum(ink, 0.85)) + vivid * np.maximum(ink, 0.85), out)
    img = Image.fromarray(out.astype(np.uint8))
    # 裁掉四周空白（留 30 像素）
    mask = (ink[..., 0] > 0.35) | colored[..., 0]
    ys, xs = np.nonzero(mask[20:-20, 20:-20])
    x0, x1 = xs.min() + 20 - 30, xs.max() + 20 + 30
    y0, y1 = ys.min() + 20 - 30, ys.max() + 20 + 30
    img = img.crop((max(0, x0), max(0, y0), min(img.width, x1), min(img.height, y1)))
    img.thumbnail((1400, 1400), Image.LANCZOS)
    return img, a


if __name__ == '__main__':
    for name, spec in PHOTOS.items():
        img, a = clean(os.path.join(SRC, spec['file']), spec['crop'])
        out = os.path.join(OUT, name + '.jpg')
        img.save(out, 'JPEG', quality=88, optimize=True, progressive=True)
        print(name, img.size, f'扶正 {a:+.1f}°', os.path.getsize(out) // 1024, 'KB')
