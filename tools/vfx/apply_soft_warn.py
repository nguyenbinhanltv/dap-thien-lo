"""Áp chuẩn vạch báo ĐỎ MỎNG (`soft-warn.json`) lên file fx đã có (cho file bộ sinh không sinh ra được). Dùng: python tools/vfx/apply_soft_warn.py [tên...] (mặc định cả danh sách)."""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mon_helpers as H  # noqa: E402

names = sys.argv[1:] or json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'soft-warn.json'), encoding='utf8'))['names']
for n in names:
    p = os.path.join(H.OUT, n + '.json')
    j = json.load(open(p, encoding='utf8'))
    j['events'] = H.soft_warn(n, j['events'])
    with open(p, 'w', encoding='utf8', newline='\n') as f:
        json.dump(j, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print('mỏng', n)
