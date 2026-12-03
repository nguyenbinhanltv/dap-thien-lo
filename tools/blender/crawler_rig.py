# Quái bò nhiều chân (nhện rễ, côn trùng không cánh) từ lưới Tripo KHÔNG xương (`prep/bake.glb` của tripo_prep_mon.py) → GLB có xương
# tối giản + 5 clip thủ tục. Dùng khi Tripo Auto Rig không hợp (chân xòe ngang kiểu nhện, nhiều hơn 4 chân).
#
# Dùng:
#   blender -b --factory-startup --python tools/blender/crawler_rig.py -- <bake.glb> <out.glb> <cấu hình.json> [--sheet <thư mục>]
#   hoặc job trong tools/blender/run.mjs (`extra: ['--cfg', 'repo:tools/blender/skins/<tên>_crawler.json']`)
#
# Cấu hình (tools/blender/skins/<tên>_crawler.json), tọa độ Blender của bake.glb (mét, z = 0 mặt đất, mặt trước -Y, trái +X):
#   id, tex (cạnh texture tối đa)
#   body:  {head, tail}            xương thân (gốc "root" ở mặt đất ngay dưới head)
#   core:  {cx, cy, rx, ry, margin} elip (mặt bằng XY) của khối thân: đỉnh trong elip chỉ theo thân, ngoài elip + margin theo chân,
#                                   ở giữa trộn mượt (tránh lồng rễ quanh thân bị chân kéo theo)
#   legs:  [{name, pts: [hông, gối, cổ chân, mũi], pair: "A" | "B"}]  hai nhóm bước so le (dáng ba chân của côn trùng)
#   jaws:  [{name, pts: [gốc, mũi], radius}]  càng/hàm cứng theo xương riêng trong bán kính quanh đoạn
#   gait:  {swing, lift, cycle}    biên độ quạt hông (độ), nhấc chân (độ), chu kỳ clip run (giây)
# Trọng số: mỗi đỉnh ngoài thân lấy 2 xương chân gần nhất theo khoảng cách tới đoạn xương (nghịch đảo lũy thừa 4), chỉ trong chân gần
# nhất theo mặt bằng (một sợi rễ không bị hai chân kéo). Clip (30 khung/giây): idle, run, attack, hit_light, death; góc quanh trục thế
# giới đổi sang trục cục bộ của xương (q = M⁻¹·R·M). Không ngẫu nhiên. Tốc độ tự nhiên của run in ra để đặt refSpeed ở client.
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
    print(f'[crawler_rig] {m}', flush=True)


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
arm_data = bpy.data.armatures.new(f'{ID}_rig')
ARM = bpy.data.objects.new(f'{ID}_rig', arm_data)
bpy.context.collection.objects.link(ARM)
bpy.context.view_layer.objects.active = ARM
bpy.ops.object.mode_set(mode='EDIT')
eb = arm_data.edit_bones
V3 = lambda p: Vector([float(x) for x in p])
bh, bt = V3(CFG['body']['head']), V3(CFG['body']['tail'])
root = eb.new('root')
root.head, root.tail = Vector((bh.x, bh.y, 0)), Vector((bh.x, bh.y, 0.1))
body = eb.new('body')
body.head, body.tail, body.parent = bh, bt, root
SEGS = []  # (tên xương, đầu, đuôi, nhóm: 'leg' | 'jaw', chỉ số chân)
LEGS = CFG.get('legs', [])
for li, L in enumerate(LEGS):
    pts = [V3(p) for p in L['pts']]
    parent = body
    for si, nm in enumerate(('hip', 'knee', 'ankle')):
        b = eb.new(f'{L["name"]}_{si}')
        b.head, b.tail = pts[si], pts[si + 1]
        b.parent = parent
        b.use_connect = si > 0
        parent = b
        SEGS.append((b.name, np.array(pts[si]), np.array(pts[si + 1]), 'leg', li))
for J in CFG.get('jaws', []):
    p0, p1 = V3(J['pts'][0]), V3(J['pts'][1])
    b = eb.new(J['name'])
    b.head, b.tail, b.parent = p0, p1, body
    SEGS.append((b.name, np.array(p0), np.array(p1), 'jaw', J.get('radius', 0.08)))
bpy.ops.object.mode_set(mode='OBJECT')

# ---------- trọng số ----------
V = np.array([v.co[:] for v in BODY.data.vertices])
N = len(V)


def seg_dist(P, a, b):
    ab = b - a
    t = np.clip(((P - a) @ ab) / max(ab @ ab, 1e-9), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * ab), axis=1)


C = CFG['core']
e = np.sqrt(((V[:, 0] - C['cx']) / C['rx']) ** 2 + ((V[:, 1] - C['cy']) / C['ry']) ** 2)
legw = np.clip((e - 1.0) / max(C.get('margin', 0.25), 1e-3), 0, 1)
legw = legw * legw * (3 - 2 * legw)
W = {'body': np.ones(N) * (1 - legw)}
leg_segs = [s for s in SEGS if s[3] == 'leg']
if leg_segs:
    D = np.stack([seg_dist(V, s[1], s[2]) for s in leg_segs], axis=1)  # N × số đoạn
    leg_of = np.array([s[4] for s in leg_segs])
    # chân gần nhất theo khoảng cách tới cả chuỗi của nó
    per_leg = np.stack([D[:, leg_of == li].min(1) for li in range(len(LEGS))], axis=1)
    near = per_leg.argmin(1)
    inv = 1.0 / np.maximum(D, 0.01) ** 4
    inv[leg_of[None, :] != near[:, None]] = 0
    # giữ 2 đoạn lớn nhất
    keep = np.argsort(-inv, axis=1)[:, :2]
    mask = np.zeros_like(inv, dtype=bool)
    np.put_along_axis(mask, keep, True, axis=1)
    inv[~mask] = 0
    inv /= np.maximum(inv.sum(1, keepdims=True), 1e-12)
    for j, s in enumerate(leg_segs):
        W[s[0]] = inv[:, j] * legw
for s in SEGS:
    if s[3] == 'jaw':
        d = seg_dist(V, s[1], s[2])
        w = np.clip(1 - (d - s[4]) / 0.04, 0, 1)
        for k in W:
            W[k] = W[k] * (1 - w)
        W[s[0]] = w
tot = sum(W.values())
for k in W:
    W[k] = W[k] / np.maximum(tot, 1e-9)
    vg = BODY.vertex_groups.new(name=k)
    for i in np.nonzero(W[k] > 1e-3)[0]:
        vg.add([int(i)], float(W[k][i]), 'REPLACE')
md = BODY.modifiers.new('arm', 'ARMATURE')
md.object = ARM
BODY.parent = ARM
bpy.context.view_layer.objects.active = BODY
bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4)
bpy.ops.object.vertex_group_normalize_all(lock_active=False)
log(f'{len(arm_data.bones)} xương, {N} đỉnh, {len(BODY.data.polygons)} tam giác; đỉnh theo chân {int((legw > 0.5).sum())}')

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
LEGINFO = []
for li, L in enumerate(LEGS):
    hip, tip = V3(L['pts'][0]), V3(L['pts'][-1])
    out = Vector((tip.x - hip.x, tip.y - hip.y, 0)).normalized()
    LEGINFO.append({'names': [f'{L["name"]}_{i}' for i in range(3)], 'axis': Vector((0, 0, 1)).cross(out).normalized(),
                    'side': 1.0 if tip.x > 0 else -1.0, 'pair': L.get('pair', 'A'), 'front': tip.y < bh.y - 0.15,
                    'reach': (Vector((tip.x, tip.y, 0)) - Vector((hip.x, hip.y, 0))).length})
JAWS = [J['name'] for J in CFG.get('jaws', [])]
G = CFG.get('gait', {})
SW, LF, CYC = float(G.get('swing', 25)), float(G.get('lift', 30)), float(G.get('cycle', 0.45))


def rq(name, axis, deg):
    M = REST[name]
    return M.inverted() @ Matrix.Rotation(math.radians(deg), 3, axis) @ M


ZA, XA, YA = Vector((0, 0, 1)), Vector((1, 0, 0)), Vector((0, 1, 0))


def leg(spec, L, swing=0.0, lift=0.0, knee=0.0):
    """swing > 0: quạt chân về trước; lift > 0: nhấc mũi chân lên; knee > 0: gập khớp gối/cổ chân (co chân vào)."""
    n = L['names']
    spec.setdefault(n[0], []).extend([(ZA, -L['side'] * swing), (L['axis'], -lift)])
    spec.setdefault(n[1], []).append((L['axis'], knee))
    spec.setdefault(n[2], []).append((L['axis'], knee * 0.8))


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


def gait(spec, t, sw, lf):
    for L in LEGINFO:
        ph = (t + (0.5 if L['pair'] == 'B' else 0.0)) % 1.0
        if ph < 0.5:  # chạm đất: quạt từ trước ra sau
            u = ph / 0.5
            leg(spec, L, swing=sw * (1 - 2 * u))
        else:  # nhấc lên, đưa về trước
            u = (ph - 0.5) / 0.5
            leg(spec, L, swing=sw * (2 * sm(u) - 1), lift=lf * math.sin(math.pi * u), knee=0.4 * lf * math.sin(math.pi * u))


def idle(t):
    s = {}
    b = math.sin(2 * math.pi * t)
    for i, L in enumerate(LEGINFO):
        leg(s, L, knee=3 * b, swing=1.5 * math.sin(2 * math.pi * t + i))
    for j, nm in enumerate(JAWS):
        s.setdefault(nm, []).append((ZA, (1 if j % 2 else -1) * 8 * max(0.0, math.sin(4 * math.pi * t))))
    s['_loc'] = {'root': (0, 0, 0.015 * b)}
    return s


clip('idle', 2.0, idle, loop=True)


def run(t):
    s = {}
    gait(s, t, SW, LF)
    s['body'] = [(XA, 3 * math.sin(4 * math.pi * t))]
    s['_loc'] = {'root': (0, 0, 0.02 * abs(math.sin(2 * math.pi * t)))}
    return s


clip('run', CYC, run, loop=True)
reach = float(np.mean([L['reach'] for L in LEGINFO])) if LEGINFO else 0.5
SPEED = 2 * reach * math.sin(math.radians(SW)) / (CYC * 0.5)


def attack(t):  # dồn ra sau, nhấc chân trước + há càng → lao tới cắn (chạm 0,45 s) → về
    s = {}
    k = lambda *ks: key(t, list(ks))
    rear = k((0, 0), (0.35, 1), (0.45, -0.6), (0.65, -0.4), (1, 0))
    s['body'] = [(XA, -14 * max(rear, 0) + 8 * max(-rear, 0))]
    for L in LEGINFO:
        if L['front']:
            leg(s, L, swing=18 * max(rear, 0) + 10 * max(-rear, 0), lift=35 * max(rear, 0), knee=12 * max(rear, 0))
        else:
            leg(s, L, swing=-6 * max(rear, 0), knee=-6 * max(-rear, 0))
    op = k((0, 0), (0.35, 1), (0.45, -0.3), (0.6, 0), (1, 0))
    for j, nm in enumerate(JAWS):
        s.setdefault(nm, []).append((ZA, (1 if j % 2 else -1) * 25 * op))
    s['_loc'] = {'root': (0, 0.12 * max(rear, 0) - 0.35 * max(-rear, 0), 0.04 * max(rear, 0))}
    return s


clip('attack', 1.0, attack)


def hit(t):
    s = {}
    w = math.sin(math.pi * t)
    s['body'] = [(XA, -10 * w)]
    for L in LEGINFO:
        leg(s, L, knee=8 * w)
    s['_loc'] = {'root': (0, 0.12 * w, 0)}
    return s


clip('hit_light', 0.35, hit)


def death(t):  # chân co quắp, thân sụp, nghiêng sang phải, nằm yên
    s = {}
    k = lambda *ks: key(t, list(ks))
    c = k((0, 0), (0.5, 1), (1, 1))
    twitch = 6 * math.sin(10 * math.pi * t) * (1 - k((0, 0), (0.7, 1)))
    for L in LEGINFO:
        leg(s, L, lift=30 * c + twitch, knee=55 * c)
    s['body'] = [(YA, 18 * k((0, 0), (0.6, 1)))]
    s['_loc'] = {'root': (0, 0, -0.55 * bh.z * k((0, 0), (0.55, 1)))}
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
    cd.ortho_scale = 2.6
    cam = bpy.data.objects.new('cam', cd)
    sc.collection.objects.link(cam)
    sc.camera = cam
    a = math.radians(-35)
    cam.location = (8 * math.sin(a), -8 * math.cos(a), 3.2)
    cam.rotation_euler = (math.radians(68), 0, a)
    shots = []
    for name, fr in (('idle', 0.0), ('run', 0.0), ('run', 0.25), ('run', 0.5), ('attack', 0.35), ('attack', 0.45), ('hit_light', 0.5), ('death', 1.0)):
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
