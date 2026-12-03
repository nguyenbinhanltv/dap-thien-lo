# Boss "người ngồi trong pháp khí" (Đạo Linh: người thiền trong vòng hồn nghi; Phủ Chủ: người trên ngai) từ lưới Tripo KHÔNG xương
# (`prep/bake.glb` của tripo_prep_mon.py) → GLB có xương tối giản + clip thủ tục. Pháp khí (vòng, ngai) là khối CỨNG: không biến dạng,
# chỉ nghiêng/xoay/bồng bềnh cả khối; chỉ thân người có xương riêng (thân + đầu). Không dùng Mannequin: dáng ngồi xếp bằng không hợp clip
# đứng/chạy, tay kết ấn trong lòng.
#
# Dùng:
#   blender -b --factory-startup --python tools/blender/shrine_rig.py -- <bake.glb> <out.glb> <cấu hình.json> [--sheet <thư mục>]
#   hoặc job trong tools/blender/run.mjs (`extra: ['--cfg', 'repo:tools/blender/skins/<tên>_shrine.json']`)
#
# Cấu hình (tools/blender/skins/<tên>_shrine.json), tọa độ Blender của bake.glb (mét, z = 0 đáy, mặt trước -Y, trái +X):
#   id, tex (cạnh texture tối đa)
#   pivot:   [x, y, z]                tâm nghiêng/xoay của pháp khí (xương "prop", con của "root" ở mặt đất)
#   figure:  {min, max, feather}      hộp chứa thân người (đỉnh trong hộp theo người, mép hộp trộn mượt sang pháp khí trong `feather` m)
#   hip:     [x, y, z]                gốc xương "figure" (giữa mông, trên mặt ngồi)
#   neck:    [x, y, z]                gốc xương "head"; đỉnh trên neck thuộc đầu (trộn ±`neckBlend` m)
#   headTop: [x, y, z]
#   spin:    độ xoay qua lại quanh trục đứng của pháp khí ở clip cast (mặc định 12)
#   scale:   hệ số thu cả lưới quanh gốc trước khi dựng (mốc ở trên đo theo cỡ prep; mặc định 1)
# Clip (30 khung/giây, cùng tên bảng clip thú của client + cast): idle, run, attack, cast, hit_light, death. Không ngẫu nhiên.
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
    print(f'[shrine_rig] {m}', flush=True)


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

SC = float(CFG.get('scale', 1.0))  # thu cả lưới quanh gốc (đo mốc ở cỡ prep, xuất ở cỡ game)
if SC != 1.0:
    BODY.data.transform(Matrix.Scale(SC, 4))
V3 = lambda p: Vector([float(x) * SC for x in p])
PIV, HIP, NECK, TOP = V3(CFG['pivot']), V3(CFG['hip']), V3(CFG['neck']), V3(CFG['headTop'])

# ---------- xương: root (mặt đất) → prop (tâm pháp khí) → figure (mông → cổ) → head ----------
arm_data = bpy.data.armatures.new(f'{ID}_rig')
ARM = bpy.data.objects.new(f'{ID}_rig', arm_data)
bpy.context.collection.objects.link(ARM)
bpy.context.view_layer.objects.active = ARM
bpy.ops.object.mode_set(mode='EDIT')
eb = arm_data.edit_bones
root = eb.new('root')
root.head, root.tail = Vector((PIV.x, PIV.y, 0)), Vector((PIV.x, PIV.y, 0.1))
prop = eb.new('prop')
prop.head, prop.tail, prop.parent = PIV, PIV + Vector((0, 0, 0.2)), root
fig = eb.new('figure')
fig.head, fig.tail, fig.parent = HIP, NECK, prop
head = eb.new('head')
head.head, head.tail, head.parent = NECK, TOP, fig
bpy.ops.object.mode_set(mode='OBJECT')

# ---------- trọng số ----------
V = np.array([v.co[:] for v in BODY.data.vertices])
N = len(V)
F = CFG['figure']
lo, hi, fe = np.array(F['min'], float) * SC, np.array(F['max'], float) * SC, float(F.get('feather', 0.02)) * SC
# khoảng cách vào trong hộp (âm = ngoài hộp) theo trục gần mép nhất
inside = np.minimum(V - lo, hi - V).min(1)
wf = np.clip(inside / max(fe, 1e-4), 0, 1)
wf = wf * wf * (3 - 2 * wf)
nb = float(CFG.get('neckBlend', 0.03)) * SC
wh = np.clip((V[:, 2] - (NECK.z - nb)) / (2 * nb), 0, 1)
wh = wh * wh * (3 - 2 * wh)
W = {'prop': 1 - wf, 'figure': wf * (1 - wh), 'head': wf * wh}
for k in W:
    vg = BODY.vertex_groups.new(name=k)
    for i in np.nonzero(W[k] > 1e-3)[0]:
        vg.add([int(i)], float(W[k][i]), 'REPLACE')
md = BODY.modifiers.new('arm', 'ARMATURE')
md.object = ARM
BODY.parent = ARM
bpy.context.view_layer.objects.active = BODY
bpy.ops.object.vertex_group_normalize_all(lock_active=False)
log(f'{len(arm_data.bones)} xương, {N} đỉnh, {len(BODY.data.polygons)} tam giác; đỉnh theo người {int((wf > 0.5).sum())} (đầu {int((wf * wh > 0.5).sum())})')

# ---------- texture ----------
TEX = int(CFG.get('tex', 2048))
for img in bpy.data.images:
    if img.type == 'IMAGE' and img.size[0] and max(img.size) > TEX:
        k = TEX / max(img.size)
        img.scale(int(img.size[0] * k), int(img.size[1] * k))
        log(f'texture {img.name} → {tuple(img.size)}')

# ---------- clip ----------
pb = ARM.pose.bones
REST = {p.name: p.bone.matrix_local.to_3x3() for p in pb}
ZA, XA, YA = Vector((0, 0, 1)), Vector((1, 0, 0)), Vector((0, 1, 0))


def rq(name, axis, deg):
    M = REST[name]
    return M.inverted() @ Matrix.Rotation(math.radians(deg), 3, axis) @ M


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


SPIN = float(CFG.get('spin', 12))
H = PIV.z  # biên độ dịch theo cỡ pháp khí


def idle(t):  # bồng bềnh + nghiêng nhẹ; người thở (gập thân ±1,5°), đầu gật rất nhẹ
    w = 2 * math.pi * t
    return {'prop': [(XA, 1.5 * math.sin(w)), (YA, 1.0 * math.sin(w + 1.3))], 'figure': [(XA, 1.5 * math.sin(w))],
            'head': [(XA, 2.0 * math.sin(w - 0.8))], '_loc': {'root': (0, 0, 0.015 * H * math.sin(w))}}


clip('idle', 3.0, idle, loop=True)


def run(t):  # lướt tới: cả khối chúi trước 7°, nhịp bồng bềnh nhanh hơn
    w = 2 * math.pi * t
    return {'root': [(XA, -7)], 'prop': [(YA, 2.0 * math.sin(w))], 'figure': [(XA, 2.5)],
            '_loc': {'root': (0, 0, 0.02 * H * math.sin(2 * w))}}


clip('run', 1.2, run, loop=True)


def attack(t):  # dồn lực (ngả ra sau, pháp khí nâng lên) → giáng (chạm 0,5 s: chúi tới, lao 0,18·H) → về
    k = lambda *ks: key(t, list(ks))
    a = k((0, 0), (0.38, 1), (0.5, -1), (0.7, -0.7), (1, 0))
    return {'root': [(XA, 8 * max(a, 0) - 12 * max(-a, 0))], 'figure': [(XA, 10 * max(a, 0) - 12 * max(-a, 0))],
            'head': [(XA, 6 * max(a, 0) - 8 * max(-a, 0))],
            '_loc': {'root': (0, 0.06 * H * max(a, 0) - 0.18 * H * max(-a, 0), 0.08 * H * max(a, 0))}}


clip('attack', 1.2, attack)


def cast(t):  # thi pháp (lặp): pháp khí xoay qua lại quanh trục đứng, người nhấc lên nhẹ, ngẩng đầu
    w = 2 * math.pi * t
    return {'prop': [(ZA, SPIN * math.sin(w))], 'figure': [(XA, 3 + 2 * math.sin(2 * w))], 'head': [(XA, 6)],
            '_loc': {'root': (0, 0, 0.04 * H + 0.015 * H * math.sin(2 * w)), 'figure': (0, 0, 0.02 * H)}}


clip('cast', 2.0, cast, loop=True)


def hit(t):
    w = math.sin(math.pi * t)
    return {'root': [(XA, 6 * w)], 'figure': [(XA, 8 * w)], 'head': [(XA, 6 * w)], '_loc': {'root': (0, 0.05 * H * w, 0)}}


clip('hit_light', 0.35, hit)


def death(t):  # người gục tới, đầu rũ; pháp khí nghiêng đổ sang phải và hạ xuống
    k = lambda *ks: key(t, list(ks))
    c = k((0, 0), (0.45, 1), (1, 1))
    d = k((0, 0), (0.3, 0), (1, 1))
    return {'figure': [(XA, -40 * c)], 'head': [(XA, -30 * c)], 'root': [(YA, 24 * d)],
            '_loc': {'root': (0, 0, -0.35 * H * d)}}


clip('death', 1.6, death)
log(f'clip {CLIPS}')
for p in pb:
    p.rotation_quaternion = (1, 0, 0, 0)
    p.location = (0, 0, 0)


# ---------- tờ kiểm (tùy chọn) ----------
def sheet(outdir):
    os.makedirs(outdir, exist_ok=True)
    sc = bpy.context.scene
    eng = [i.identifier for i in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in eng else 'BLENDER_EEVEE_NEXT'
    sc.render.resolution_x, sc.render.resolution_y = 400, 400
    sc.world = bpy.data.worlds.new('w')
    sc.world.color = (0.7, 0.7, 0.7)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sc.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    cd = bpy.data.cameras.new('cam')
    cd.type = 'ORTHO'
    zmax = float(V[:, 2].max())
    cd.ortho_scale = zmax * 1.35
    cam = bpy.data.objects.new('cam', cd)
    sc.collection.objects.link(cam)
    sc.camera = cam
    a = math.radians(-30)
    cam.location = (12 * math.sin(a), -12 * math.cos(a), zmax * 0.5 + 12 * math.tan(math.radians(15)))
    cam.rotation_euler = (math.radians(75), 0, a)
    shots = []
    for name, fr in (('idle', 0.0), ('run', 0.25), ('attack', 0.38), ('attack', 0.5), ('cast', 0.25), ('hit_light', 0.5), ('death', 0.5), ('death', 1.0)):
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
