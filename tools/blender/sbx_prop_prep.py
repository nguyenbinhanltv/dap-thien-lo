# Chuẩn bị GLB Tripo của vật Sandbox v2 (`sbx_prop_*_v01`) trước khi vào pipeline nhập (import_tripo.py).
#
# Tripo dựng từ tờ concept NHIỀU góc nhìn nên một file chứa 2–3 bản của cùng một vật (góc 3/4, cạnh, sau), xếp dọc một trục,
# kích thước chuẩn hóa về 1 m. Script này:
#   1. Giữ MỘT cụm (theo trục `axis`, các ngưỡng cắt `cuts`, chọn `pick`); xóa mặt ngoài cụm.
#   2. Xoay quanh trục đứng `yaw` độ để mặt trước nhìn về +Z glTF (-Y Blender).
#   3. Cắt texture màu về vùng UV của cụm (mọi UV dồn lại → mật độ texel cao hơn), bỏ normal/ORM (chuẩn albedo hai tông,
#      hand-painted-standard.md mục 3), một vật liệu, một texture.
#   4. Co giãn: `fit` = [rộng X, sâu (Z glTF), cao Y] (mét) hoặc `height` (đều theo chiều cao); gốc ở đáy, tâm XZ về 0.
#   Xuất GLB (đã co giãn đúng mét) cho `import_tripo.py` (size.longest = cạnh dài nhất, yaw 0).
#
# Chạy qua tools/blender/sbx_props_prep.mjs (đọc tools/blender/sbx_props.json):
#   blender -b --factory-startup --python tools/blender/sbx_prop_prep.py -- <vào.glb> <ra.glb> '<json spec>' [--report]
import json
import math
import sys

import bpy
import bmesh
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = argv[0], argv[1]
SPEC = json.loads(argv[2])

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
if len(meshes) != 1:
    raise SystemExit(f'[sbx_prop_prep] cần đúng 1 mesh, có {len(meshes)}')
ob = meshes[0]
bpy.context.view_layer.objects.active = ob
for o in bpy.context.scene.objects:
    o.select_set(o == ob)
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
me = ob.data

# --- 1. giữ một cụm ---
axis = {'x': 0, 'y': 1, 'z': 2}[SPEC.get('axis', 'x')]
cuts = sorted(SPEC.get('cuts', []))
pick = SPEC.get('pick', 0)
bounds = [-1e9] + cuts + [1e9]
lo, hi = bounds[pick], bounds[pick + 1]
if SPEC.get('reverse'):
    # đếm cụm từ phía lớn (hữu ích khi trục Blender ngược thứ tự trong concept)
    lo, hi = bounds[len(bounds) - 2 - pick], bounds[len(bounds) - 1 - pick]
bm = bmesh.new()
bm.from_mesh(me)
doomed = [f for f in bm.faces if not (lo <= f.calc_center_median()[axis] < hi)]
bmesh.ops.delete(bm, geom=doomed, context='FACES')
loose = [v for v in bm.verts if not v.link_faces]
bmesh.ops.delete(bm, geom=loose, context='VERTS')
bm.to_mesh(me)
bm.free()

# --- 2. xoay quanh trục đứng ---
yaw = SPEC.get('yaw', 0)
if yaw:
    ob.rotation_mode = 'XYZ'  # glTF nhập về quaternion
    ob.rotation_euler = (0, 0, math.radians(yaw))
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)


def bbox():
    pts = np.array([v.co[:] for v in me.vertices])
    return pts.min(axis=0), pts.max(axis=0)


# --- 3. texture ---
mat = me.materials[0]
tex = next((n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.outputs['Color'].links and
            any(l.to_socket.name == 'Base Color' for l in n.outputs['Color'].links)), None)
img = tex.image
uv = me.uv_layers.active.data
used = set(l.vertex_index for p in me.polygons for l in [me.loops[i] for i in p.loop_indices])
loops_uv = np.array([uv[i].uv[:] for i in range(len(uv))])
umin, vmin = loops_uv.min(axis=0)
umax, vmax = loops_uv.max(axis=0)
pad = 0.01
umin, vmin = max(0.0, umin - pad), max(0.0, vmin - pad)
umax, vmax = min(1.0, umax + pad), min(1.0, vmax + pad)
W, H = img.size
px0, px1 = int(math.floor(umin * W)), int(math.ceil(umax * W))
py0, py1 = int(math.floor(vmin * H)), int(math.ceil(vmax * H))
# Kích thước cắt là bội số 8 (nén KTX2 cần bội số 4 và pipeline có thể hạ một nửa): nới về phía lớn rồi lùi gốc nếu chạm mép.
def snap8(lo, hi, full):
    n = min(full, (hi - lo + 7) // 8 * 8)
    lo = min(lo, full - n)
    return lo, lo + n

px0, px1 = snap8(px0, px1, W)
py0, py1 = snap8(py0, py1, H)
cw, ch = px1 - px0, py1 - py0
arr = np.array(img.pixels[:], dtype=np.float32).reshape(H, W, 4)  # hàng 0 = đáy ảnh (v = 0)
crop = arr[py0:py1, px0:px1, :]
cropped = bpy.data.images.new(SPEC['name'] + '_color', cw, ch, alpha=False)
cropped.pixels = crop.ravel().tolist()
cropped.pack()
cropped.colorspace_settings.name = 'sRGB'
for i in range(len(uv)):
    u, v = uv[i].uv
    uv[i].uv = ((u * W - px0) / cw, (v * H - py0) / ch)

mat2 = bpy.data.materials.new(SPEC['name'] + '_mat')
mat2.use_nodes = True
nt = mat2.node_tree
nt.nodes.clear()
out = nt.nodes.new('ShaderNodeOutputMaterial')
bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
bsdf.inputs['Roughness'].default_value = 1.0
bsdf.inputs['Metallic'].default_value = 0.0
t2 = nt.nodes.new('ShaderNodeTexImage')
t2.image = cropped
nt.links.new(t2.outputs['Color'], bsdf.inputs['Base Color'])
nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
me.materials.clear()
me.materials.append(mat2)

# --- 4. co giãn + đặt đáy ---
mn, mx = bbox()
size = mx - mn  # Blender: x = rộng, y = sâu (đảo dấu glTF Z), z = cao
raw = {'w': size[0], 'd': size[1], 'h': size[2]}
fit = SPEC.get('fit')  # [w, d, h]
if fit:
    sc = Vector((fit[0] / size[0], fit[1] / size[1], fit[2] / size[2]))
else:
    k = SPEC['height'] / size[2]
    sc = Vector((k, k, k))
ob.scale = sc
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
mn, mx = bbox()
ob.location = (-(mn[0] + mx[0]) / 2, -(mn[1] + mx[1]) / 2, -mn[2])
bpy.ops.object.transform_apply(location=True, rotation=False, scale=False)
ob.name = SPEC['name']
me.name = SPEC['name']

tris = sum(len(p.vertices) - 2 for p in me.polygons)
mn, mx = bbox()
print('SBXPREP ' + json.dumps({
    'name': SPEC['name'],
    'tris': tris,
    'raw_ratio_w_d_h': [round(raw['w'] / raw['h'], 3), round(raw['d'] / raw['h'], 3)],
    'stretch_xyz': [round(sc[0], 3), round(sc[1], 3), round(sc[2], 3)],
    'size': [round(mx[i] - mn[i], 3) for i in range(3)],
    'tex': [cw, ch],
}))
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_image_format='AUTO')
