# Vật cảnh low-poly lấy từ Polyfork (polyfork.dev, CC BY 4.0): màu nằm ở thuộc tính đỉnh COLOR_0, không texture, nhiều lưới con
# và một clip "đung đưa" của thư viện. Chạy như bước `import.post` của import_tripo.py:
#   1. Bỏ mọi clip/action (sân khấu nướng hình tĩnh, không phát animation vật cảnh).
#   2. Gộp mọi lưới thành MỘT object (một draw call sau khi client nướng ma trận đặt).
#   3. Một vật liệu: Color Attribute → Base Color (để exporter glTF ghi lại COLOR_0), Metallic 0, Roughness 1.
# Tam giác không giảm ở đây: optimize.ts hạ về `budget.faceLimit` của meta.

import bpy

for obj in bpy.data.objects:
    if obj.animation_data:
        obj.animation_data_clear()
for act in list(bpy.data.actions):
    bpy.data.actions.remove(act)

meshes = [o for o in bpy.data.objects if o.type == 'MESH']
if not meshes:
    fail('ext_polyfork: không có lưới')
for o in meshes:
    if not o.data.color_attributes:
        fail(f'ext_polyfork: lưới {o.name} không có màu đỉnh')

bpy.ops.object.select_all(action='DESELECT')
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
if len(meshes) > 1:
    bpy.ops.object.join()
obj = bpy.context.view_layer.objects.active
# Bỏ empty/khung còn sót (các lưới con đã gộp, transform đã áp ở import_tripo).
for o in list(bpy.data.objects):
    if o.type != 'MESH':
        bpy.data.objects.remove(o, do_unlink=True)

attr = obj.data.color_attributes[0].name
mat = bpy.data.materials.new(f'{ASSET_ID}_mat')
mat.use_nodes = True
nt = mat.node_tree
bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
col = nt.nodes.new('ShaderNodeVertexColor')
col.layer_name = attr
nt.links.new(col.outputs['Color'], bsdf.inputs['Base Color'])
bsdf.inputs['Metallic'].default_value = 0.0
bsdf.inputs['Roughness'].default_value = 1.0
obj.data.materials.clear()
obj.data.materials.append(mat)
obj.name = obj.data.name = ASSET_ID

REPORT = {'joined': len(meshes), 'colorAttr': attr}
