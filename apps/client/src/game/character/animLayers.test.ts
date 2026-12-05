import { afterEach, describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { ANIM_LAYER_IDS, ANIM_LAYERS, emptyLayerRead, putLayer } from './animLayers';
import { OverlapSecondary, type OverlapDef } from './overlap';

// Cổng lớp xử lý sau mixer (DV2-2b). Ngoài phòng tập `tunables()` trả object thường (mọi lớp `true`); test ghi thẳng vào object đó rồi trả lại.
const L = ANIM_LAYERS as Record<string, boolean>;
afterEach(() => {
  for (const id of ANIM_LAYER_IDS) L[id] = true;
});

const DEF: OverlapDef[] = [{ bone: 'B', k: 110, c: 13, gain: 0.95, accel: 0.012, max: 0.75, drag: 0.03 }];

function rig() {
  const root = new THREE.Group();
  const parent = new THREE.Object3D();
  const bone = new THREE.Object3D();
  bone.name = 'B';
  parent.add(bone);
  root.add(parent);
  return { root, parent, bone };
}

/** Quay cha vài khung để lò xo có độ trễ; trả lò xo. */
function swing(o: OverlapSecondary, root: THREE.Object3D, parent: THREE.Object3D, bone: THREE.Object3D, n = 6, write = true): void {
  const pos = new THREE.Vector3();
  root.updateMatrixWorld(true);
  o.apply(1 / 60, pos, write);
  for (let i = 1; i <= n; i++) {
    parent.rotation.y = 0.05 * i;
    bone.quaternion.identity(); // "mixer" ghi lại pose gốc mỗi khung
    root.updateMatrixWorld(true);
    o.apply(1 / 60, pos, write);
  }
}

describe('cổng lớp xử lý sau mixer (animLayers, DV2-2b)', () => {
  it('mọi lớp bật mặc định, đúng thứ tự áp', () => {
    expect(ANIM_LAYER_IDS).toEqual(['ground', 'footPin', 'hipDrop', 'twist', 'spring', 'body', 'lean', 'chest']);
    for (const id of ANIM_LAYER_IDS) expect(ANIM_LAYERS[id]).toBe(true);
  });

  it('putLayer kẹp trọng số, lớp tắt ghi 0', () => {
    const r = emptyLayerRead();
    putLayer(r, 'lean', 1.7, 12);
    expect(r.lean).toEqual({ w: 1, v: 12 });
    putLayer(r, 'chest', Number.NaN, 3);
    expect(r.chest.w).toBe(0);
    L.lean = false;
    putLayer(r, 'lean', 0.5, 12);
    expect(r.lean).toEqual({ w: 0, v: 0 });
  });

  it('lò xo: write = false giữ xương đúng pose gốc nhưng vẫn chạy; bật lại ở khung dt = 0 hiện ngay độ trễ đang có', () => {
    const a = rig();
    const b = rig();
    const on = new OverlapSecondary(a.root, DEF);
    const off = new OverlapSecondary(b.root, DEF);
    swing(on, a.root, a.parent, a.bone);
    swing(off, b.root, b.parent, b.bone, 6, false);
    // tắt: xương không lệch, độ trễ bên trong vẫn như bản bật
    expect(b.bone.quaternion.angleTo(new THREE.Quaternion())).toBeLessThan(1e-9);
    expect(off.peak()).toBeCloseTo(on.peak(), 9);
    expect(a.bone.quaternion.angleTo(new THREE.Quaternion())).toBeGreaterThan(0.01);
    // bật lại lúc Dừng (dt = 0): ghi đúng như bản đã bật suốt
    expect(off.apply(0, new THREE.Vector3(), true)).toBe(true);
    expect(b.bone.quaternion.angleTo(a.bone.quaternion)).toBeLessThan(1e-6);
    // tắt lại lúc Dừng: về pose gốc; gọi lần nữa không đổi gì
    expect(off.apply(0, new THREE.Vector3(), false)).toBe(true);
    expect(b.bone.quaternion.angleTo(new THREE.Quaternion())).toBeLessThan(1e-9);
    expect(off.apply(0, new THREE.Vector3(), false)).toBe(false);
  });

  it('lò xo: khung dt = 0 không đổi gì khi mixer không ghi lại xương (khựng đòn như trước)', () => {
    const a = rig();
    const o = new OverlapSecondary(a.root, DEF);
    swing(o, a.root, a.parent, a.bone);
    const q = a.bone.quaternion.clone();
    expect(o.apply(0, new THREE.Vector3())).toBe(false);
    expect(a.bone.quaternion.equals(q)).toBe(true);
  });
});
