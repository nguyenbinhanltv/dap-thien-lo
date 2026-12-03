# Thú bốn chân (báo, sói, hổ…) từ lưới Tripo KHÔNG xương (`prep/bake.glb` của tripo_prep_mon.py) → GLB có xương tối giản + 5 clip
# thủ tục cùng tên bảng clip thú của client (WOLF_CLIPS: idle, run, attack, hit_light, death). Dùng thay Tripo Auto Rig (tốn credit,
# xương lạ) khi chỉ cần dáng đi/vồ đọc được ở camera trên cao.
#
# Dùng:
#   blender -b --factory-startup --python tools/blender/beast_rig.py -- <bake.glb> <out.glb> <cấu hình.json> [--sheet <thư mục>]
#   hoặc job trong tools/blender/run.mjs (`extra: ['--cfg', 'repo:tools/blender/skins/<tên>_beast.json']`)
#
# Cấu hình (tools/blender/skins/<tên>_beast.json), tọa độ Blender của bake.glb (mét, z = 0 mặt đất, đầu nhìn -Y, trái +X):
#   id, tex (cạnh texture tối đa)
#   spine: [mông, giữa lưng, ngực]   hai xương thân "hips" (mông → giữa) và "chest" (giữa → ngực)
#   neck:  [gốc cổ, gốc đầu, mũi]    xương "neck" và "head"
#   tail:  [gốc, …, chóp]            chuỗi xương "tail_0..n" (con của hips)
#   legs:  [{name, pts: [vai/hông, khuỷu/gối, cổ chân, mũi bàn], pair: "A"|"B", front: bool}]  ba đốt mỗi chân; cặp chéo A/B bước so le
#   gait:  {swing, lift, cycle}    biên độ quạt chân (độ), gập khi nhấc (độ), chu kỳ clip run (giây)
# Trọng số: mỗi đỉnh lấy chuỗi xương gần nhất (khoảng cách tới đoạn xương, chân bị phạt khi đỉnh cao hơn đỉnh chân để sườn không theo
# chân; đuôi/cổ bị phạt ở phía thân), rồi trộn 2 xương gần nhất trong chuỗi đó + xương thân nối với nó (nghịch đảo lũy thừa 4).
# Clip 30 khung/giây; góc quanh trục thế giới đổi sang trục cục bộ của xương (q = M⁻¹·R·M). Không ngẫu nhiên. In tốc độ tự nhiên
# của run để đặt refSpeed ở client.
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index('--') + 1:]
if '--src' in argv:  # qua tools/blender/run.mjs: <out.glb> --src <bake.glb> --cfg <cấu hình.json>
    OUT, IN, CFG = argv[0], argv[argv.index('--src') + 1], json.load(open(argv[argv.index('--cfg') + 1], encoding='utf-8'))
else:
    IN, OUT, CFG = argv[0], argv[1], json.load(open(argv[2], encoding='utf-8'))
SHEET = argv[argv.index('--sheet') + 1] if '--sheet' in argv else None
ID = CFG['id']
FPS = 30


def log(m):
    print(f'[beast_rig] {m}', flush=True)


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=IN)
ms = [o for o in bpy.data.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in ms:
    o.select_set(True)
bpy.context.view_layer.objects.active = ms[0]
if len(ms) > 1:
    bpy.ops.object.join()
BODY = bpy.context.view_layer.objects.active
for o in list(bpy.data.objects):
    if o is not BODY:
        bpy.data.objects.remove(o, do_unlink=True)
BODY.parent = None
BODY.data.transform(BODY.matrix_world)
BODY.matrix_world = Matrix.Identity(4)
BODY.name = BODY.data.name = ID

# ---------- xương ----------
V3 = lambda p: Vector([float(x) for x in p])
SP = [V3(p) for p in CFG['spine']]
NK = [V3(p) for p in CFG['neck']]
TL = [V3(p) for p in CFG['tail']]
LEGS = CFG['legs']
arm_data = bpy.data.armatures.new(f'{ID}_rig')
ARM = bpy.data.objects.new(f'{ID}_rig', arm_data)
bpy.context.collection.objects.link(ARM)
bpy.context.view_layer.objects.active = ARM
bpy.ops.object.mode_set(mode='EDIT')
eb = arm_data.edit_bones
SEGS = {}  # tên → (đầu, đuôi, chuỗi)
PARENT_CHAIN = {}  # chuỗi → xương thân nối với nó


def bone(name, h, t, parent, chain, connect=False):
    b = eb.new(name)
    b.head, b.tail = h, t
    if parent is not None:
        b.parent = parent
        b.use_connect = connect
    SEGS[name] = (np.array(h), np.array(t), chain)
    return b


mid = SP[1]
root = eb.new('root')
root.head, root.tail = Vector((mid.x, mid.y, 0)), Vector((mid.x, mid.y, 0.1))
hips = bone('hips', SP[0], SP[1], root, 'body')
chest = bone('chest', SP[1], SP[2], hips, 'body', True)
neck = bone('neck', NK[0], NK[1], chest, 'neck')
bone('head', NK[1], NK[2], neck, 'neck', True)
PARENT_CHAIN['neck'] = ['chest']
par = hips
for i in range(len(TL) - 1):
    par = bone(f'tail_{i}', TL[i], TL[i + 1], par, 'tail', i > 0)
PARENT_CHAIN['tail'] = ['hips']
for L in LEGS:
    pts = [V3(p) for p in L['pts']]
    par = chest if L.get('front') else hips
    PARENT_CHAIN[L['name']] = [par.name]
    for si in range(3):
        par = bone(f'{L["name"]}_{si}', pts[si], pts[si + 1], par, L['name'], si > 0)
PARENT_CHAIN['body'] = []
bpy.ops.object.mode_set(mode='OBJECT')

# ---------- trọng số ----------
V = np.array([v.co[:] for v in BODY.data.vertices])
N = len(V)


def seg_dist(P, a, b):
    ab = b - a
    t = np.clip(((P - a) @ ab) / max(ab @ ab, 1e-9), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * ab), axis=1)


names = list(SEGS)
chains = [SEGS[n][2] for n in names]
D = np.stack([seg_dist(V, SEGS[n][0], SEGS[n][1]) for n in names], axis=1)
P = np.zeros_like(D)  # phạt dùng để CHỌN chuỗi (không dùng khi trộn)
for j, n in enumerate(names):
    c = chains[j]
    if c in [L['name'] for L in LEGS]:
        top = float(next(L for L in LEGS if L['name'] == c)['pts'][0][2])
        P[:, j] = 2.0 * np.maximum(0, V[:, 2] - (top - 0.04))
    elif c == 'tail':
        P[:, j] = 3.0 * np.maximum(0, (TL[0].y + 0.04) - V[:, 1])
    elif c == 'neck':
        P[:, j] = 3.0 * np.maximum(0, V[:, 1] - (NK[0].y + 0.04))
near_chain = np.array(chains)[np.argmin(D + P, axis=1)]
W = np.zeros_like(D)
inv = 1.0 / np.maximum(D, 0.01) ** 4
for c in set(chains):
    sel = near_chain == c
    allowed = np.array([(ch == c) or (n in PARENT_CHAIN.get(c, [])) for n, ch in zip(names, chains)])
    sub = inv[sel][:, allowed]
    keep = np.argsort(-sub, axis=1)[:, :2]
    m = np.zeros_like(sub, dtype=bool)
    np.put_along_axis(m, keep, True, axis=1)
    sub = np.where(m, sub, 0)
    sub /= np.maximum(sub.sum(1, keepdims=True), 1e-12)
    tmp = np.zeros((sel.sum(), len(names)))
    tmp[:, allowed] = sub
    W[sel] = tmp
for j, n in enumerate(names):
    vg = BODY.vertex_groups.new(name=n)
    for i in np.nonzero(W[:, j] > 1e-3)[0]:
        vg.add([int(i)], float(W[i, j]), 'REPLACE')
md = BODY.modifiers.new('arm', 'ARMATURE')
md.object = ARM
BODY.parent = ARM
bpy.context.view_layer.objects.active = BODY
bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
bpy.ops.object.vertex_group_normalize_all(lock_active=False)
cnt = {c: int((near_chain == c).sum()) for c in sorted(set(chains))}
log(f'{len(arm_data.bones)} xương, {N} đỉnh, {len(BODY.data.polygons)} tam giác; đỉnh theo chuỗi {cnt}')

# ---------- texture ----------
TEX = int(CFG.get('tex', 1024))
for img in bpy.data.images:
    if img.type == 'IMAGE' and img.size[0] and max(img.size) > TEX:
        k = TEX / max(img.size)
        img.scale(int(img.size[0] * k), int(img.size[1] * k))
        log(f'texture {img.name} → {tuple(img.size)}')

# ---------- clip ----------
pb = ARM.pose.bones
REST = {p.name: p.bone.matrix_local.to_3x3() for p in pb}
ZA, XA, YA = Vector((0, 0, 1)), Vector((1, 0, 0)), Vector((0, 1, 0))
TAILS = [f'tail_{i}' for i in range(len(TL) - 1)]
LEGINFO = [{'names': [f'{L["name"]}_{i}' for i in range(3)], 'pair': L.get('pair', 'A'), 'front': bool(L.get('front')),
            'len': sum((V3(L['pts'][i + 1]) - V3(L['pts'][i])).length for i in range(3))} for L in LEGS]
G = CFG.get('gait', {})
SW, LF, CYC = float(G.get('swing', 24)), float(G.get('lift', 40)), float(G.get('cycle', 0.5))
H = float(mid.z)


def rq(name, axis, deg):
    M = REST[name]
    return M.inverted() @ Matrix.Rotation(math.radians(deg), 3, axis) @ M


def leg(spec, L, swing=0.0, lift=0.0):
    """swing > 0: quạt chân về trước (-Y); lift > 0: gập khuỷu/cổ chân, bàn chân nhấc lên và về sau."""
    n = L['names']
    spec.setdefault(n[0], []).append((XA, -swing))
    spec.setdefault(n[1], []).append((XA, lift))
    spec.setdefault(n[2], []).append((XA, -0.6 * lift if L['front'] else 0.5 * lift))


def tail(spec, sway, lift=0.0):
    for i, nm in enumerate(TAILS):
        spec.setdefault(nm, []).extend([(ZA, sway * (0.6 + 0.4 * i)), (XA, lift)])


def pose(spec):
    loc = spec.get('_loc', {})
    for p in pb:
        p.rotation_mode = 'QUATERNION'
        m = Matrix.Identity(3)
        for axis, deg in spec.get(p.name, []):
            m = rq(p.name, axis, deg) @ m
        p.rotation_quaternion = m.to_quaternion()
        d = loc.get(p.name)
        p.location = (REST[p.name].inverted() @ Vector(d)) if d else (0, 0, 0)


def sm(u):
    u = min(1.0, max(0.0, u))
    return u * u * (3 - 2 * u)


def key(t, ks):
    if t <= ks[0][0]:
        return ks[0][1]
    for (t0, a), (t1, b) in zip(ks, ks[1:]):
        if t <= t1:
            return a + (b - a) * sm((t - t0) / (t1 - t0))
    return ks[-1][1]


CLIPS = {}
ARM.animation_data_create()


def clip(name, seconds, fn, loop=False):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    ARM.animation_data.action = act
    n = max(2, round(seconds * FPS))
    for f in range(n + 1):
        t = (f % n) / n if loop else f / n
        pose(fn(t))
        for p in pb:
            p.keyframe_insert('rotation_quaternion', frame=f)
            p.keyframe_insert('location', frame=f)
    act.frame_range = (0, n)
    tr = ARM.animation_data.nla_tracks.new()
    tr.name = name
    tr.strips.new(name, 0, act)
    ARM.animation_data.action = None
    CLIPS[name] = round(n / FPS, 3)


def idle(t):  # thở (ngực nhấp nhô), đầu ngó qua lại chậm, đuôi vẫy
    w = 2 * math.pi * t
    s = {'chest': [(XA, 1.2 * math.sin(w))], 'head': [(ZA, 10 * math.sin(w)), (XA, 3 * math.sin(2 * w))],
         'neck': [(ZA, 4 * math.sin(w))], '_loc': {'root': (0, 0, 0.006 * H * math.sin(2 * w))}}
    tail(s, 9 * math.sin(w + 0.6), 2 * math.sin(2 * w))
    return s


clip('idle', 3.0, idle, loop=True)


def run(t):  # nước kiệu: cặp chéo A/B so le; lưng gợn, đầu giữ ổn, đuôi vẫy ngược nhịp
    s = {}
    for L in LEGINFO:
        ph = (t + (0.5 if L['pair'] == 'B' else 0.0)) % 1.0
        if ph < 0.5:  # chạm đất: quạt từ trước ra sau
            leg(s, L, swing=SW * (1 - 4 * ph))
        else:  # nhấc lên, đưa về trước
            u = (ph - 0.5) / 0.5
            leg(s, L, swing=SW * (2 * sm(u) - 1), lift=LF * math.sin(math.pi * u))
    w = 2 * math.pi * t
    s['hips'] = [(XA, 2.5 * math.sin(2 * w))]
    s['chest'] = [(XA, -2.5 * math.sin(2 * w))]
    s['head'] = [(XA, 2 * math.sin(2 * w))]
    tail(s, 10 * math.sin(w + 1.2), -4)
    s['_loc'] = {'root': (0, 0, 0.025 * H * abs(math.sin(w)))}
    return s


clip('run', CYC, run, loop=True)
LEGLEN = float(np.mean([L['len'] for L in LEGINFO]))
SPEED = 2 * LEGLEN * math.sin(math.radians(SW)) / (CYC * 0.5)


def attack(t):  # nép thấp dồn lực → vồ tới (chạm 0,45 s: chân trước vươn, đầu chúc cắn) → về
    k = lambda *ks: key(t, list(ks))
    c = k((0, 0), (0.32, 1), (0.42, 0), (1, 0))  # nép
    p = k((0, 0), (0.32, 0), (0.45, 1), (0.62, 0.8), (1, 0))  # vồ
    s = {'hips': [(XA, 6 * c - 4 * p)], 'chest': [(XA, -4 * c + 6 * p)], 'neck': [(XA, 8 * c - 10 * p)], 'head': [(XA, -12 * p)]}
    for L in LEGINFO:
        if L['front']:
            leg(s, L, swing=-6 * c + 32 * p, lift=25 * c + 20 * p)
        else:
            leg(s, L, swing=10 * c - 18 * p, lift=30 * c)
    tail(s, 6 * math.sin(6 * math.pi * t) * c, 14 * c - 6 * p)
    s['_loc'] = {'root': (0, 0.06 * c - 0.45 * p, -0.08 * H * c + 0.06 * H * p)}
    return s


clip('attack', 1.0, attack)


def hit(t):
    w = math.sin(math.pi * t)
    s = {'chest': [(XA, 8 * w)], 'head': [(XA, 10 * w)], '_loc': {'root': (0, 0.1 * w, 0)}}
    for L in LEGINFO:
        leg(s, L, swing=-4 * w if L['front'] else 4 * w, lift=6 * w)
    tail(s, 0, 10 * w)
    return s


clip('hit_light', 0.35, hit)


def death(t):  # khuỵu, lật nghiêng sang trái nằm yên; chân co, đầu gục, đuôi rũ
    k = lambda *ks: key(t, list(ks))
    c = k((0, 0), (0.35, 1), (1, 1))
    r = k((0, 0), (0.25, 0), (0.7, 1), (1, 1))
    s = {'root': [(YA, -78 * r)], 'neck': [(XA, -14 * c)], 'head': [(XA, -10 * c), (YA, -10 * r)]}
    for L in LEGINFO:
        leg(s, L, swing=8 * c if L['front'] else -8 * c, lift=35 * c)
    tail(s, -12 * r, -10 * c)
    s['_loc'] = {'root': (0, 0, -0.25 * H * c * (1 - r) + 0.2 * H * r)}  # nằm nghiêng: nâng lại để sườn không lún đất
    return s


clip('death', 1.4, death)
log(f'clip {CLIPS}; tốc độ tự nhiên run ≈ {SPEED:.2f} m/s (refSpeed)')
for p in pb:
    p.rotation_quaternion = (1, 0, 0, 0)
    p.location = (0, 0, 0)


# ---------- tờ kiểm (tùy chọn) ----------
def sheet(outdir):
    os.makedirs(outdir, exist_ok=True)
    sc = bpy.context.scene
    eng = [i.identifier for i in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in eng else 'BLENDER_EEVEE_NEXT'
    sc.render.resolution_x, sc.render.resolution_y = 400, 300
    sc.world = bpy.data.worlds.new('w')
    sc.world.color = (0.7, 0.7, 0.7)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sc.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    cd = bpy.data.cameras.new('cam')
    cd.type = 'ORTHO'
    zmax = float(V[:, 2].max())
    cd.ortho_scale = max(2.6, float(np.ptp(V[:, 1])) * 1.25)
    cam = bpy.data.objects.new('cam', cd)
    sc.collection.objects.link(cam)
    sc.camera = cam
    a = math.radians(-60)
    cam.location = (10 * math.sin(a), -10 * math.cos(a) + float(V[:, 1].mean()), zmax * 0.5 + 10 * math.tan(math.radians(20)))
    cam.rotation_euler = (math.radians(70), 0, a)
    shots = []
    for name, fr in (('idle', 0.0), ('run', 0.0), ('run', 0.25), ('run', 0.5), ('attack', 0.32), ('attack', 0.45), ('hit_light', 0.5), ('death', 1.0)):
        act = bpy.data.actions[name]
        ARM.animation_data.action = act
        sc.frame_set(int(round(act.frame_range[1] * fr)))
        f = os.path.join(outdir, f'{ID}_{name}_{int(fr * 100)}.png')
        sc.render.filepath = f
        bpy.ops.render.render(write_still=True)
        shots.append(f)
    ARM.animation_data.action = None
    bpy.data.objects.remove(cam, do_unlink=True)
    bpy.data.objects.remove(sun, do_unlink=True)
    log(f'tờ kiểm → {outdir} ({len(shots)} ảnh)')


if SHEET:
    sheet(SHEET)

os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=False, export_skins=True,
                          export_animations=True, export_animation_mode='ACTIONS', export_extras=True,
                          export_image_format='AUTO', export_jpeg_quality=90, use_selection=False)
log(f'xuất {OUT} {os.path.getsize(OUT) // 1024} KB')
