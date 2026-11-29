"""Cắt bảng concept Codex (d01 2×2, d06) thành 4 tấm sàn lặp 1024² cho Sandbox v2 (sbx_tex_{paper,earth,slate,water}_v01).
Làm liền mí bằng trộn với bản dịch nửa ô; riêng giấy kéo về dải giấy→loang của Thủy Mặc (để qua `pnpm sbx:check`: không đỏ/cam, palette ΔE ≤ 8).
Chạy: python tools/sbx-tiles/make_tiles.py <thư mục ảnh concept> [<thư mục ra>]; ra mặc định ../dtl-asset-source/2d/sandbox. Ảnh nguồn/ra không commit (Q2).
"""
import sys
import numpy as np
from PIL import Image

src = sys.argv[1].rstrip('/') + '/'
out = (sys.argv[2] if len(sys.argv) > 2 else '../dtl-asset-source/2d/sandbox').rstrip('/') + '/'


def seamless(a):
    h, w = a.shape[:2]

    def ramp(n):
        t = np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / (n / 2), 0, 1)
        return t * t * (3 - 2 * t)

    m = (ramp(w)[None, :] * ramp(h)[:, None])[..., None]
    r = np.roll(np.roll(a, h // 2, 0), w // 2, 1)
    return a * m + r * (1 - m)


def save(a, name):
    Image.fromarray(seamless(a).clip(0, 255).astype(np.uint8)).save(out + name)


d1 = Image.open(src + 'd01-vat-lieu.png').convert('RGB')
w = d1.size[0] // 2
for name, box in {'earth': (0, 0, w, w), 'slate': (w, 0, 2 * w, w), 'water': (w, w, 2 * w, 2 * w)}.items():
    save(np.asarray(d1.crop(box).resize((1024, 1024), Image.LANCZOS)).astype(np.float32), f'sbx_tex_{name}_v01.png')

d6 = Image.open(src + 'd06-giay-xuyen.png').convert('RGB').resize((1024, 1024), Image.LANCZOS)
L = np.asarray(d6).astype(np.float32).mean(2)
L = L / L.mean()
paper = np.array([240, 234, 223], np.float32)
wash = np.array([165, 170, 161], np.float32)
t = np.clip((1 - L) * 3.0, 0, 0.6)[..., None]
save(paper * (1 - t) + wash * t, 'sbx_tex_paper_v01.png')
