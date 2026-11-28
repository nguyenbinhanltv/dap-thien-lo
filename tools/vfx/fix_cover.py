"""Gỡ CHE THÂN cho timeline vụ nổ vòng tròn của quái (`mon_boom_circle__*`), không phụ thuộc hướng camera.

Dùng: python tools/vfx/fix_cover.py <tên timeline không đuôi .json> [...]   (chạy từ gốc repo; sửa tại chỗ trong packages/content/data/fx)
Sau đó: thêm tên vào tools/vfx/hand-fixed.json (bộ sinh sẽ không ghi đè), `pnpm content:check`, rồi chấm cổng
`pnpm shots dienvo --query "style=dahoa&mute=1" --fx <tên,...> --gate 1 --floor light --repeat 3` (che ≤ 45%, nổi ≥ 13%).

Quy tắc (số đo 28/11 ở docs/handbook/dien-vo-truong.md):
- lớp phẳng (billboard:false): hạ sát đất 0,06 + 0,02·k để thân nạn nhân che lại chúng;
- sprite đứng ở TÂM: thu nửa cạnh ≤ 1,6, nâng đáy lên 1 m trên đất, rút ≤ 0,45 s;
- sprite đứng quanh tâm: đẩy ra vành (2,6..3,4 m) và thu nửa cạnh ≤ d/1,6 (đỉnh sprite không chiếu lên tâm ở camera nghiêng 52°).
Lưu ý: `scale` của sprite là NỬA cạnh quad. Quy tắc không đụng decal và alpha: fx còn che vì lớp nước/khói đặc thì chỉnh alpha tay."""
import json, math, os, sys

FX = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'packages', 'content', 'data', 'fx')


def fix(n):
    d=json.load(open(os.path.join(FX, n + '.json'), encoding='utf-8')); k=0; ch=0
    for e in d['events']:
        if e['type']!='mesh' or 'offset' not in e or 'scale' not in e: continue
        o=e['offset']; s=e['scale']
        if e.get('billboard') is False:
            ny=round(0.06+0.02*k,2); k+=1
            if o[1]>ny: o[1]=ny; ch+=1
            continue
        dist=math.hypot(o[0],o[2]); base=o[1]/s if s else 1
        if dist<0.35:
            ns=min(s,1.6); e['scale']=round(ns,3)
            if 'scaleTo' in e: e['scaleTo']=round(e['scaleTo']*ns/s,3)
            o[1]=round(ns+1.0,3); e['dur']=min(e.get('dur',1),0.45); ch+=1
        elif dist<4.5:
            nd=min(3.4,max(dist,2.6)); ns=min(s,round(nd/1.6,3))
            if nd!=dist or ns!=s:
                f=nd/dist; o[0]=round(o[0]*f,3); o[2]=round(o[2]*f,3)
                e['scale']=ns
                if 'scaleTo' in e: e['scaleTo']=round(e['scaleTo']*ns/s,3)
                o[1]=round(base*ns,3); ch+=1
    open(os.path.join(FX, n + '.json'), 'w', encoding='utf-8', newline='\n').write(json.dumps(d,ensure_ascii=False,indent=1)+"\n")
    return ch
for n in sys.argv[1:]: print(n, fix(n))
