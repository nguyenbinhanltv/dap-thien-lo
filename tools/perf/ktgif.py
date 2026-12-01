"""Ghép ảnh khung của `pnpm shots ktlab` thành bảng khung (sheet) và/hoặc GIF.
   python tools/perf/ktgif.py <thư mục ảnh> <tiền tố> [--sheet out.png] [--gif out.gif] [--fps 15] [--cols 7] [--scale 0.5]
Đầu vào: <tiền tố>-000.png ... Chạy bằng Python có Pillow."""
import argparse
import glob
import os

from PIL import Image

ap = argparse.ArgumentParser()
ap.add_argument('dir')
ap.add_argument('prefix')
ap.add_argument('--sheet')
ap.add_argument('--gif')
ap.add_argument('--fps', type=float, default=15)
ap.add_argument('--cols', type=int, default=7)
ap.add_argument('--scale', type=float, default=0.5)
ap.add_argument('--skip', type=int, default=0, help='bỏ N khung đầu')
a = ap.parse_args()

files = sorted(glob.glob(os.path.join(a.dir, a.prefix + '-*.png')))[a.skip:]
ims = [Image.open(f).convert('RGB') for f in files]
if not ims:
    raise SystemExit('không có ảnh')
w, h = ims[0].size
sw, sh = int(w * a.scale), int(h * a.scale)
if a.sheet:
    rows = (len(ims) + a.cols - 1) // a.cols
    sheet = Image.new('RGB', (a.cols * sw, rows * sh), (255, 255, 255))
    for i, im in enumerate(ims):
        sheet.paste(im.resize((sw, sh)), ((i % a.cols) * sw, (i // a.cols) * sh))
    sheet.save(a.sheet)
    print('sheet', sheet.size, len(ims))
if a.gif:
    fr = [im.resize((sw, sh)).quantize(colors=128, dither=Image.Dither.NONE) for im in ims]
    fr[0].save(a.gif, save_all=True, append_images=fr[1:], duration=int(1000 / a.fps), loop=0, optimize=True)
    print('gif', a.gif, os.path.getsize(a.gif) // 1024, 'KB')
