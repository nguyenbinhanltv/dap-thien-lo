"""Khử nền chroma xanh bảng phông Codex (e01 đồi thấp, e02 núi cao, e03 vách thông) thành 3 phông 4096×768 có alpha cho Sandbox v2
(sbx_backdrop_{xa,giua,gan}_v01): xa = e01 (đồi thấp nhạt), giữa = e02 (cụm núi xám lục), gần = e03 (vách thông hai bên); thứ tự theo prompt gốc.
Chạy: python tools/sbx-tiles/make_backdrop.py <thư mục ảnh concept> [<thư mục ra>]; ra mặc định ../dtl-asset-source/2d/sandbox. Ảnh nguồn/ra không commit (Q2).
Cắt: giữ phần dưới ảnh có núi (bỏ trời xanh trống); e03 cao hơn nên ép dọc nhẹ để giữ ngọn thông trong 4096×768.
"""
import sys
import numpy as np
from PIL import Image

src = sys.argv[1].rstrip('/') + '/'
out = (sys.argv[2] if len(sys.argv) > 2 else '../dtl-asset-source/2d/sandbox').rstrip('/') + '/'
W, H = 4096, 768

# (tệp nguồn, id ra, số hàng giữ từ đáy; None = vừa đúng tỉ lệ 4096:768 không ép)
JOBS = [
    ('e01-phong.png', 'sbx_backdrop_xa_v01', None),
    ('e02-phong.png', 'sbx_backdrop_giua_v01', None),
    ('e03-phong.png', 'sbx_backdrop_gan_v01', 510),
]


def tame_warm(a):
    """HPL2: môi trường không có đỏ/cam bão hòa. Giấy kem và nét vàng nóng bị kéo về độ bão hòa HSL ≤ 0,38 (giữ nguyên độ sáng) ở dải hue ≤ 50° / ≥ 340°."""
    mx, mn = a.max(2), a.min(2)
    d = mx - mn
    mid = (mx + mn) / 2
    sat = d / np.maximum(255.0 - np.abs(2 * mid - 255.0), 1e-3)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    h = np.where(mx == r, ((g - b) / np.maximum(d, 1e-3)) % 6, np.where(mx == g, (b - r) / np.maximum(d, 1e-3) + 2, (r - g) / np.maximum(d, 1e-3) + 4)) * 60
    warm = (d > 1e-3) & ((h <= 50) | (h >= 340)) & (sat > 0.38)
    k = np.where(warm, 0.38 / np.maximum(sat, 1e-3), 1.0)[..., None]
    return mid[..., None] + (a - mid[..., None]) * k


def key(rgb):
    """Alpha theo độ 'xanh lá' vượt hai kênh còn lại; khử viền xanh (despill) ở điểm bán trong suốt."""
    a = rgb.astype(np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    green = g - np.maximum(r, b)
    alpha = 1.0 - np.clip((green - 25.0) / 90.0, 0.0, 1.0)
    spill = np.clip(g - np.maximum(r, b), 0, None) * (alpha < 1.0)
    a[..., 1] = g - spill
    return tame_warm(a), alpha


for fn, id_, rows in JOBS:
    im = Image.open(src + fn).convert('RGB')
    w, h = im.size
    keep = rows or int(round(w * H / W))
    keep = min(keep, h)
    im = im.crop((0, h - keep, w, h)).resize((W, H), Image.LANCZOS)
    rgb, alpha = key(np.asarray(im))
    # co alpha 1 điểm ảnh để mất nốt viền xanh
    al = Image.fromarray((alpha * 255).astype(np.uint8)).filter(__import__('PIL.ImageFilter', fromlist=['x']).MinFilter(3))
    rgba = np.dstack([rgb.clip(0, 255).astype(np.uint8), np.asarray(al)])
    Image.fromarray(rgba, 'RGBA').save(out + id_ + '.png')
    print(id_, rgba.shape, 'opaque %.1f%%' % ((rgba[..., 3] > 8).mean() * 100))
