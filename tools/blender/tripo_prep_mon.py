# Quái hình người từ Tripo (GLB không xương) → `prep/bake.glb` chuẩn cho chr_v3.py: xoay mặt nhìn -Y (trái nhân vật +X), cao `height` m,
# chân z = 0, hông ở x = y = 0; vá lỗi texture của Tripo theo vùng (ví dụ mặt giả sau gáy do multiview, "lỗi Janus").
#
# Dùng:
#   blender -b --factory-startup --python tools/blender/tripo_prep_mon.py -- <raw.glb> <bake.glb> <cấu hình.json> [--preview <thư mục>]
#
# Cấu hình (tools/blender/skins/<tên>.json):
#   yaw      độ xoay quanh Z áp lên lưới GỐC (Blender) để mặt nhìn -Y
#   height   chiều cao sau chuẩn hóa (m)
#   patches  [{note, zMin, zFull, yMin, yFull, normal, zMax?, xAbsMax?}] vùng (tọa độ SAU chuẩn hóa) tô lại bằng màu da trung bình của chính vùng đó (bỏ điểm tối),
#            trọng số mềm: 0 ở zMin/yMin → 1 ở zFull/yFull; normal: true thì normal map vùng đó về phẳng; smooth: số lượt làm mượt
#            Laplace lưới trong vùng (xóa hốc mắt/khối điêu khắc thừa); tone: "dark" thì tô bằng màu tối của vùng (tóc) thay cho màu da.
#   mirrorBelow  {note, zMax, yCenter} (tùy chọn) lật Y mọi đỉnh dưới zMax quanh yCenter khi Tripo dựng chân ngược hướng mặt; đặt zMax
#            trong vùng váy giáp che để vết cắt không lộ.
# GLB Tripo nén meshopt phải giải nén trước (gltf-transform copy) vì Blender không đọc EXT_meshopt_compression.
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Matrix

argv = sys.argv[sys.argv.index('--') + 1:]
IN, OUT, CFG = argv[0], argv[1], json.load(open(argv[2], encoding='utf-8'))
PREVIEW = argv[argv.index('--preview') + 1] if '--preview' in argv else None


def log(m):
    print(f'[tripo_prep_mon] {m}', flush=True)


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=IN)
ms = [o for o in bpy.data.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in ms:
    o.select_set(True)
bpy.context.view_layer.objects.active = ms[0]
if len(ms) > 1:
    bpy.ops.object.join()
B = bpy.context.view_layer.objects.active
for o in list(bpy.data.objects):
    if o is not B:
        bpy.data.objects.remove(o, do_unlink=True)
B.parent = None
B.data.transform(B.matrix_world)
B.matrix_world = Matrix.Identity(4)
B.data.transform(Matrix.Rotation(math.radians(CFG.get('yaw', 0)), 4, 'Z'))
V = np.array([v.co[:] for v in B.data.vertices])
H = float(CFG.get('height', 1.7))
k = H / (V[:, 2].max() - V[:, 2].min())
B.data.transform(Matrix.Scale(k, 4))
V *= k
zmin = V[:, 2].min()
band = V[(V[:, 2] - zmin > 0.45 * H) & (V[:, 2] - zmin < 0.55 * H)]
cx, cy = (band[:, 0].min() + band[:, 0].max()) / 2, (band[:, 1].min() + band[:, 1].max()) / 2
B.data.transform(Matrix.Translation((-cx, -cy, -zmin)))
V = np.array([v.co[:] for v in B.data.vertices])
log(f'yaw {CFG.get("yaw", 0)}°, k {k:.4f}, bbox {V.min(0).round(3).tolist()} → {V.max(0).round(3).tolist()}, '
    f'tam giác {sum(len(p.vertices) - 2 for p in B.data.polygons)}')


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def tex_of(kind):
    """Ảnh nối vào Base Color / Normal Map của vật liệu đầu tiên."""
    mat = B.data.materials[0]
    for n in mat.node_tree.nodes:
        if kind == 'color' and n.type == 'BSDF_PRINCIPLED' and n.inputs['Base Color'].links:
            s = n.inputs['Base Color'].links[0].from_node
            return s.image if s.type == 'TEX_IMAGE' else None
        if kind == 'normal' and n.type == 'NORMAL_MAP' and n.inputs['Color'].links:
            s = n.inputs['Color'].links[0].from_node
            return s.image if s.type == 'TEX_IMAGE' else None
    return None


def raster_weights(img_size, wvert):
    """Trọng số theo pixel UV: nội suy trọng số đỉnh trên từng tam giác có trọng số > 0 (lấy max khi chồng)."""
    W, Hh = img_size
    out = np.zeros((Hh, W), np.float32)
    uvl = B.data.uv_layers.active.data
    B.data.calc_loop_triangles()
    for t in B.data.loop_triangles:
        ws = wvert[list(t.vertices)]
        if ws.max() <= 0:
            continue
        uv = np.array([uvl[li].uv[:] for li in t.loops]) * [W, Hh]
        x0, y0 = np.floor(uv.min(0)).astype(int)
        x1, y1 = np.ceil(uv.max(0)).astype(int)
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, W - 1), min(y1, Hh - 1)
        if x1 < x0 or y1 < y0:
            continue
        gx, gy = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        (ax, ay), (bx, by), (qx, qy) = uv
        den = (by - qy) * (ax - qx) + (qx - bx) * (ay - qy)
        if abs(den) < 1e-9:
            continue
        l1 = ((by - qy) * (gx - qx) + (qx - bx) * (gy - qy)) / den
        l2 = ((qy - ay) * (gx - qx) + (ax - qx) * (gy - qy)) / den
        l3 = 1 - l1 - l2
        m = (l1 >= -0.02) & (l2 >= -0.02) & (l3 >= -0.02)
        val = l1 * ws[0] + l2 * ws[1] + l3 * ws[2]
        sub = out[y0:y1 + 1, x0:x1 + 1]
        np.maximum(sub, np.where(m, val, 0), out=sub)
    return out


mb = CFG.get('mirrorBelow')
if mb:  # Tripo đôi khi dựng chân ngược (mũi giày, ốp gối nhìn ra sau): lật Y phần dưới zMax quanh yCenter, đảo pháp tuyến phần đó
    lo = V[:, 2] < mb['zMax']
    co = V.copy()
    co[lo, 1] = 2 * mb.get('yCenter', 0.0) - co[lo, 1]
    B.data.vertices.foreach_set('co', co.ravel())
    flip = [pl.index for pl in B.data.polygons if all(lo[i] for i in pl.vertices)]
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(B.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.reverse_faces(bm, faces=[bm.faces[i] for i in flip], flip_multires=False)
    bm.to_mesh(B.data)
    bm.free()
    B.data.update()
    V = np.array([v.co[:] for v in B.data.vertices])
    log(f'lật chân "{mb.get("note", "")}": {int(lo.sum())} đỉnh, {len(flip)} mặt dưới z {mb["zMax"]}')

def region_w(p, P):
    """Trọng số vùng vá: mềm theo zMin→zFull và yMin→yFull; cắt cứng tùy chọn zMax và |x| ≤ xAbsMax (chừa vật cạnh đầu, ví dụ khung gương)."""
    w = smooth(p['zMin'], p['zFull'], P[:, 2]) * smooth(p['yMin'], p['yFull'], P[:, 1])
    if 'zMax' in p:
        w = w * (P[:, 2] <= p['zMax'])
    if 'xAbsMax' in p:
        w = w * (np.abs(P[:, 0]) <= p['xAbsMax'])
    return w


for p in CFG.get('patches', []):
    wv = region_w(p, V)
    log(f'vá "{p.get("note", "")}": {int((wv > 0).sum())} đỉnh')
    if p.get('smooth'):  # làm mờ khối điêu khắc thừa (hốc mắt giả): làm mượt Laplace có trọng số, giữ biên vùng
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(B.data)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)  # hàn đường nối UV để làm mượt không rách lưới
        bm.verts.ensure_lookup_table()
        c0 = np.array([v.co[:] for v in bm.verts])
        wb = region_w(p, c0)
        for _ in range(int(p['smooth'])):
            co = np.array([v.co[:] for v in bm.verts])
            for v in bm.verts:
                w = wb[v.index]
                if w <= 0 or not v.link_edges:
                    continue
                avg = np.mean([co[e.other_vert(v).index] for e in v.link_edges], axis=0)
                v.co = co[v.index] * (1 - 0.5 * w) + avg * (0.5 * w)
        bm.to_mesh(B.data)
        bm.free()
        B.data.update()
        V = np.array([v.co[:] for v in B.data.vertices])
        wv = region_w(p, V)
    img = tex_of('color')
    w, h = img.size
    px = np.array(img.pixels[:], np.float32).reshape(h, w, 4)
    wt = raster_weights((w, h), wv)
    sel = px[wt > 0.9][:, :3]
    lum = sel @ [0.299, 0.587, 0.114]
    if p.get('tone') == 'dark':  # mặt giả sau gáy nằm trên tóc tối: tô bằng màu 30 % điểm tối nhất của vùng (tóc), không phải màu sáng của mặt nạ giả
        skin = sel[lum <= np.percentile(lum, 30)].mean(0)
    else:
        skin = sel[lum > np.median(lum) * 0.85].mean(0)  # màu da trung bình, bỏ hốc mắt/bóng tối
    plum = px[:, :, :3] @ [0.299, 0.587, 0.114]
    fac = np.clip(plum / max(float(skin @ [0.299, 0.587, 0.114]), 1e-4), 0.94, 1.06)[..., None]  # giữ chút sần của da
    px[:, :, :3] = px[:, :, :3] * (1 - wt[..., None]) + (skin * fac) * wt[..., None]
    img.pixels[:] = px.ravel()
    img.pack()
    log(f'  màu da {np.round(skin, 3).tolist()}, {int((wt > 0).sum())} px')
    if p.get('normal'):
        nimg = tex_of('normal')
        if nimg:
            nw, nh = nimg.size
            npx = np.array(nimg.pixels[:], np.float32).reshape(nh, nw, 4)
            nwt = raster_weights((nw, nh), wv)[..., None]
            npx[:, :, :3] = npx[:, :, :3] * (1 - nwt) + np.array([0.5, 0.5, 1.0]) * nwt
            nimg.pixels[:] = npx.ravel()
            nimg.pack()

B.name = B.data.name = CFG.get('id', 'mon')
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, use_selection=False, export_image_format='AUTO')
log(f'xuất {OUT} {os.path.getsize(OUT) // 1024} KB')

if PREVIEW:
    os.makedirs(PREVIEW, exist_ok=True)
    sc = bpy.context.scene
    eng = [i.identifier for i in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    sc.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in eng else 'BLENDER_EEVEE_NEXT'
    sc.render.resolution_x, sc.render.resolution_y = 600, 600
    sc.world = bpy.data.worlds.new('w')
    sc.world.color = (0.85, 0.85, 0.85)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sc.collection.objects.link(sun)
    cd = bpy.data.cameras.new('cam')
    cd.type = 'ORTHO'
    cd.ortho_scale = H * 1.15
    cam = bpy.data.objects.new('cam', cd)
    sc.collection.objects.link(cam)
    sc.camera = cam
    for yaw in (0, 90, 180, 270):  # 0: camera ở -Y (mặt trước); 90: ở +X; 180: sau lưng; 270: ở -X
        a = math.radians(yaw)
        cam.location = (10 * math.sin(a), -10 * math.cos(a), H / 2)
        cam.rotation_euler = (math.radians(90), 0, a)
        sun.rotation_euler = (math.radians(50), 0, a + math.radians(25))
        sc.render.filepath = os.path.join(PREVIEW, f'bake_{yaw:03d}.png')
        bpy.ops.render.render(write_still=True)
