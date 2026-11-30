#!/usr/bin/env python3
"""Tách các bảng asset UI Kit Thủy Mặc (Codex vẽ trên nền xanh) thành từng mảnh PNG RGBA.

Chạy:  python tools/uikit/cut.py --src <thư mục chứa A_buttons_tabs.png … F_textures_edges.png> --out <thư mục ra>
Nguồn KHÔNG nằm trong repo (ảnh AI qua lò rèn, xem docs/handbook/hand-painted-standard.md). Bảng ô → tên mảnh ở `tools/uikit/slices.json`.

Không cắt theo lưới cứng (ảnh Codex không đúng mã #00FF00 và vài thành phần lấn ranh ô), mà:
1. Key theo "độ xanh" g = G − max(R, B): nền xanh g lớn → alpha 0, mảnh (xám/mực/vàng/ngà) g ≈ 0 → alpha 1, mép chuyển mềm.
2. Despill: ép G ≤ max(R, B) + chút ở điểm mép để mất viền xanh.
3. Gom thành phần liên thông (sau khi nở vài điểm ảnh để dính cả giọt mực rời), gán mỗi thành phần vào ô theo trọng tâm, rồi cắt theo bbox thật của ô.
"""
import argparse
import json
import os
import sys
from collections import deque

import numpy as np
from PIL import Image

LO, HI = 28.0, 110.0  # ngưỡng độ xanh: ≤ LO giữ hẳn, ≥ HI bỏ hẳn


def key(rgb: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Trả (rgba float32 0..255, alpha 0..1) sau key + despill."""
    f = rgb.astype(np.float32)
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    gr = g - np.maximum(r, b)
    a = 1.0 - np.clip((gr - LO) / (HI - LO), 0.0, 1.0)
    # despill: phần xanh dư ở mép bị kéo về mức max(R,B)
    g2 = np.minimum(g, np.maximum(r, b) + np.where(a < 0.999, 0.0, 6.0))
    out = np.stack([r, g2, b], axis=-1)
    return out, a


def label(mask: np.ndarray, scale: int = 4, grow: int = 3) -> list[tuple[int, int, int, int, int, float, float]]:
    """Thành phần liên thông trên bản thu nhỏ (nở `grow` điểm). Trả [(x0,y0,x1,y1,diện_tích,cx,cy)] theo ảnh gốc."""
    h, w = mask.shape
    sh, sw = h // scale, w // scale
    small = mask[: sh * scale, : sw * scale].reshape(sh, scale, sw, scale).max(axis=(1, 3))
    m = small.copy()
    for _ in range(grow):  # nở 4-láng-giềng
        n = m.copy()
        n[1:, :] |= m[:-1, :]
        n[:-1, :] |= m[1:, :]
        n[:, 1:] |= m[:, :-1]
        n[:, :-1] |= m[:, 1:]
        m = n
    seen = np.zeros_like(m, dtype=bool)
    comps = []
    for y in range(sh):
        for x in range(sw):
            if not m[y, x] or seen[y, x]:
                continue
            q = deque([(y, x)])
            seen[y, x] = True
            pts = []
            while q:
                cy, cx = q.popleft()
                pts.append((cy, cx))
                for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                    if 0 <= ny < sh and 0 <= nx < sw and m[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True
                        q.append((ny, nx))
            ys = [p[0] for p in pts]
            xs = [p[1] for p in pts]
            comps.append((min(xs) * scale, min(ys) * scale, (max(xs) + 1) * scale, (max(ys) + 1) * scale, len(pts), float(np.mean(xs)) * scale, float(np.mean(ys)) * scale))
    return comps


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--spec', default=os.path.join(os.path.dirname(__file__), 'slices.json'))
    ap.add_argument('--min-area', type=int, default=40, help='diện tích tối thiểu (ô bản thu nhỏ) để tính là một thành phần')
    a = ap.parse_args()
    spec = json.load(open(a.spec, encoding='utf-8'))
    os.makedirs(a.out, exist_ok=True)
    problems = 0
    for sheet, cfg in spec['sheets'].items():
        path = os.path.join(a.src, cfg['file'])
        im = Image.open(path).convert('RGB')
        W, H = im.size
        cols, rows = cfg['cols'], cfg['rows']
        cw, ch = W / cols, H / rows
        if cfg.get('raw'):
            # ô texture: cắt nguyên ô, không key
            for cell in cfg['cells']:
                r, c, name = cell['r'], cell['c'], cell['name']
                box = (int(c * cw), int(r * ch), int((c + 1) * cw), int((r + 1) * ch))
                im.crop(box).save(os.path.join(a.out, name + '.png'))
                print(f'{sheet} raw {name} {box}')
            continue
        rgb = np.asarray(im)
        out, alpha = key(rgb)
        mask = alpha > 0.5
        comps = [c for c in label(mask) if c[4] >= a.min_area]
        by_cell: dict[tuple[int, int], list] = {}
        for comp in comps:
            cx, cy = comp[5], comp[6]
            cell = (min(rows - 1, int(cy // ch)), min(cols - 1, int(cx // cw)))
            by_cell.setdefault(cell, []).append(comp)
        want = {(c['r'], c['c']): c['name'] for c in cfg['cells']}
        for cell, name in want.items():
            cs = by_cell.get(cell)
            if not cs:
                print(f'!! {sheet} ô {cell} ({name}): không thấy thành phần', file=sys.stderr)
                problems += 1
                continue
            x0 = min(c[0] for c in cs)
            y0 = min(c[1] for c in cs)
            x1 = max(c[2] for c in cs)
            y1 = max(c[3] for c in cs)
            pad = 3
            x0, y0, x1, y1 = max(0, x0 - pad), max(0, y0 - pad), min(W, x1 + pad), min(H, y1 + pad)
            rgba = np.dstack([np.clip(out[y0:y1, x0:x1], 0, 255), alpha[y0:y1, x0:x1, None] * 255.0]).astype(np.uint8)
            # xóa phần thuộc ô khác lọt vào bbox (mảnh lấn ranh): chỉ giữ alpha gần thành phần của ô này → đơn giản: bỏ pixel nằm ngoài bbox các thành phần khác
            for other_cell, ocs in by_cell.items():
                if other_cell == cell:
                    continue
                for oc in ocs:
                    ox0, oy0, ox1, oy1 = oc[0] - x0, oc[1] - y0, oc[2] - x0, oc[3] - y0
                    if ox1 <= 0 or oy1 <= 0 or ox0 >= rgba.shape[1] or oy0 >= rgba.shape[0]:
                        continue
                    # chỉ xoá phần giao nằm hoàn toàn ngoài bbox của ô này (tránh ăn vào mảnh đúng)
                    ix0, iy0 = max(ox0, 0), max(oy0, 0)
                    ix1, iy1 = min(ox1, rgba.shape[1]), min(oy1, rgba.shape[0])
                    rgba[iy0:iy1, ix0:ix1, 3] = 0
            # cắt khít theo alpha thật (bbox thành phần rộng hơn mảnh ~12 điểm ảnh do nở mặt nạ; mảnh lát/9-slice cần mép phẳng sát biên)
            ys, xs = np.where(rgba[..., 3] > 8)
            if len(xs):
                tp = 2
                ty0, ty1 = max(0, ys.min() - tp), min(rgba.shape[0], ys.max() + 1 + tp)
                tx0, tx1 = max(0, xs.min() - tp), min(rgba.shape[1], xs.max() + 1 + tp)
                rgba = rgba[ty0:ty1, tx0:tx1]
            Image.fromarray(rgba, 'RGBA').save(os.path.join(a.out, name + '.png'))
            extra = '' if len(cs) == 1 else f' ({len(cs)} thành phần gộp)'
            print(f'{sheet} {name}: {rgba.shape[1]}x{rgba.shape[0]}{extra}')
        for cell, cs in by_cell.items():
            if cell not in want:
                print(f'?? {sheet} ô {cell}: thành phần thừa không có tên ({len(cs)})', file=sys.stderr)
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main())
