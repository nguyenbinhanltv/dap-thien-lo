#!/usr/bin/env python3
"""Đóng gói các mảnh UI Kit Thủy Mặc (đã tách bằng cut.py) thành WebP băm tên + manifest cho client.

Chạy:  python tools/uikit/pack.py --cut <thư mục ra của cut.py>
Ra:
- apps/client/public/assets/ui/tm/<tên>.<sha10>.webp  (NHỊ PHÂN, không commit: `pnpm assets:push` đẩy lên R2, sổ khóa `assets/asset-lock.json` giữ băm)
- apps/client/src/ui/u2/tm/kit.json                    (manifest commit: tên → đường dẫn tương đối `assets/ui/tm/…`, kích thước gốc, nhóm preload)
Danh sách mảnh đóng gói ở `tools/uikit/ship.json` (chỉ mảnh có dùng, giữ tải nhẹ). Texture lát: phản chiếu 2×2 từ tâm ô (luôn liền mạch).

Thêm mảnh mà KHÔNG mã hóa lại mảnh cũ (giữ nguyên tên băm, không đẩy lại R2):
  python tools/uikit/pack.py --add <thư mục PNG> --max 128 ico_user ico_bag ...
  Mỗi PNG được cắt theo bbox alpha, thu sao cho cạnh dài ≤ --max, rồi ghi WebP băm tên; tên mới nối vào `ship.json` + `kit.json`.
"""
import argparse
import hashlib
import json
import os
import sys

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PUB = os.path.join(ROOT, 'apps', 'client', 'public', 'assets', 'ui', 'tm')
MANIFEST = os.path.join(ROOT, 'apps', 'client', 'src', 'ui', 'u2', 'tm', 'kit.json')


def mirror_tile(img: Image.Image, size: int) -> Image.Image:
    """Cắt vuông ở tâm, thu về size/2, ghép 2×2 có lật → liền mạch tuyệt đối khi lát."""
    w, h = img.size
    s = min(w, h)
    sq = img.crop(((w - s) // 2, (h - s) // 2, (w - s) // 2 + s, (h - s) // 2 + s)).resize((size // 2, size // 2), Image.LANCZOS)
    out = Image.new('RGB', (size, size))
    out.paste(sq, (0, 0))
    out.paste(sq.transpose(Image.FLIP_LEFT_RIGHT), (size // 2, 0))
    out.paste(sq.transpose(Image.FLIP_TOP_BOTTOM), (0, size // 2))
    out.paste(sq.transpose(Image.ROTATE_180), (size // 2, size // 2))
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--cut')
    ap.add_argument('--add', help='thư mục PNG: chỉ thêm các mảnh nêu tên, giữ nguyên mảnh cũ')
    ap.add_argument('--max', type=int, default=0, help='cạnh dài tối đa (px) khi --add; 0 = giữ cỡ gốc')
    ap.add_argument('names', nargs='*')
    ap.add_argument('--ship', default=os.path.join(os.path.dirname(__file__), 'ship.json'))
    ap.add_argument('--quality', type=int, default=82)
    a = ap.parse_args()
    ship = json.load(open(a.ship, encoding='utf-8'))
    os.makedirs(PUB, exist_ok=True)
    if a.add:
        return add(a, ship)
    if not a.cut:
        ap.error('cần --cut (đóng gói lại toàn bộ) hoặc --add (thêm mảnh)')
    for f in os.listdir(PUB):  # dọn bản cũ (tên băm đổi khi ảnh đổi)
        if f.endswith('.webp'):
            os.remove(os.path.join(PUB, f))
    sprites: dict[str, dict] = {}
    total = 0
    for name in ship['sprites']:
        src = os.path.join(a.cut, name + '.png')
        if not os.path.exists(src):
            print(f'!! thiếu {name}.png', file=sys.stderr)
            return 1
        im = Image.open(src).convert('RGBA')
        tmp = os.path.join(PUB, '_tmp.webp')
        im.save(tmp, 'WEBP', quality=a.quality, method=6, alpha_quality=95)
        data = open(tmp, 'rb').read()
        os.remove(tmp)
        h = hashlib.sha256(data).hexdigest()[:10]
        fn = f'{name}.{h}.webp'
        open(os.path.join(PUB, fn), 'wb').write(data)
        sprites[name] = {'file': 'assets/ui/tm/' + fn, 'w': im.width, 'h': im.height}
        total += len(data)
    for name, cfg in ship['textures'].items():
        src = os.path.join(a.cut, cfg['from'] + '.png')
        im = mirror_tile(Image.open(src).convert('RGB'), cfg['size'])
        tmp = os.path.join(PUB, '_tmp.webp')
        im.save(tmp, 'WEBP', quality=a.quality, method=6)
        data = open(tmp, 'rb').read()
        os.remove(tmp)
        h = hashlib.sha256(data).hexdigest()[:10]
        fn = f'{name}.{h}.webp'
        open(os.path.join(PUB, fn), 'wb').write(data)
        sprites[name] = {'file': 'assets/ui/tm/' + fn, 'w': im.width, 'h': im.height}
        total += len(data)
    manifest = {'preload': ship['preload'], 'sprites': sprites}
    os.makedirs(os.path.dirname(MANIFEST), exist_ok=True)
    open(MANIFEST, 'w', encoding='utf-8', newline='\n').write(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    print(f'{len(sprites)} mảnh, tổng {total // 1024} KB -> {PUB}')
    pre = sum(os.path.getsize(os.path.join(PUB, os.path.basename(sprites[n]['file']))) for n in ship['preload'])
    print(f'preload {len(ship["preload"])} mảnh, {pre // 1024} KB')
    return 0


def add(a, ship) -> int:
    """Thêm mảnh mới vào manifest hiện có; mảnh cũ giữ nguyên tệp + băm."""
    manifest = json.load(open(MANIFEST, encoding='utf-8'))
    added = 0
    for name in a.names:
        src = os.path.join(a.add, name + '.png')
        if not os.path.exists(src):
            print(f'!! thiếu {name}.png', file=sys.stderr)
            return 1
        im = Image.open(src).convert('RGBA')
        bb = im.getbbox()
        if bb:
            im = im.crop(bb)
        if a.max and max(im.size) > a.max:
            r = a.max / max(im.size)
            im = im.resize((max(1, round(im.width * r)), max(1, round(im.height * r))), Image.LANCZOS)
        tmp = os.path.join(PUB, '_tmp.webp')
        im.save(tmp, 'WEBP', quality=a.quality, method=6, alpha_quality=95)
        data = open(tmp, 'rb').read()
        os.remove(tmp)
        old = manifest['sprites'].get(name)
        if old and os.path.exists(os.path.join(ROOT, 'apps', 'client', 'public', old['file'])):
            os.remove(os.path.join(ROOT, 'apps', 'client', 'public', old['file']))
        fn = f'{name}.{hashlib.sha256(data).hexdigest()[:10]}.webp'
        open(os.path.join(PUB, fn), 'wb').write(data)
        manifest['sprites'][name] = {'file': 'assets/ui/tm/' + fn, 'w': im.width, 'h': im.height}
        if name not in ship['sprites']:
            ship['sprites'].append(name)
        added += len(data)
    open(MANIFEST, 'w', encoding='utf-8', newline='\n').write(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    open(a.ship, 'w', encoding='utf-8', newline='\n').write(json.dumps(ship, ensure_ascii=False, indent=2) + '\n')
    print(f'thêm {len(a.names)} mảnh, {added // 1024} KB -> {PUB}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
