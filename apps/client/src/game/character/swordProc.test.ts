import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { SWORD_BASE_LEN, proceduralSword, swordStyleOf } from './swordProc';

describe('kiếm thủ tục', () => {
  it('kiểu theo id: bậc theo bảng, hậu tố _cuoi = dạng cuối, id lạ = bậc 1', () => {
    expect(swordStyleOf('prop_kiem_thiet')).toEqual({ rank: 0, final: false });
    expect(swordStyleOf('prop_kiem_tinh_khuyet_cuoi')).toEqual({ rank: 4, final: true });
    expect(swordStyleOf('khong_co')).toEqual({ rank: 1, final: false });
    expect(swordStyleOf(undefined)).toEqual({ rank: 1, final: false });
  });

  it('một mesh một vật liệu dùng chung; bậc cao dài hơn bậc thấp; số đo hợp lệ', () => {
    const lo = proceduralSword('prop_kiem_thiet');
    const hi = proceduralSword('prop_kiem_tinh_khuyet');
    expect(proceduralSword('prop_kiem_thiet')).toBe(lo);
    expect(hi.mesh.material).toBe(lo.mesh.material);
    expect(hi.info.len).toBeGreaterThan(lo.info.len);
    expect(lo.info.len).toBeGreaterThan(SWORD_BASE_LEN * 0.9);
    expect(hi.info.len).toBeLessThan(SWORD_BASE_LEN * 1.1);
    expect(lo.info.bladeStart).toBeGreaterThan(lo.info.grip);
    expect(lo.info.len).toBeGreaterThan(lo.info.bladeStart);
  });

  it('mũi +Y: hình học nằm trong [-0,12; len] theo Y, lưỡi hẹp theo Z; vỏ cùng hệ, ngắn hơn một chút so với mũi + đầu vỏ', () => {
    const k = proceduralSword('prop_kiem_han_quang');
    const box = new THREE.Box3().setFromBufferAttribute(k.mesh.geometry.getAttribute('position') as THREE.BufferAttribute);
    expect(box.max.y).toBeCloseTo(k.info.len, 3);
    expect(box.min.y).toBeGreaterThan(-0.15);
    expect(box.max.z - box.min.z).toBeLessThan(0.06);
    const sb = new THREE.Box3().setFromBufferAttribute(k.scabbard!.geometry.getAttribute('position') as THREE.BufferAttribute);
    expect(sb.max.y).toBeGreaterThan(k.info.len);
    expect(sb.max.y).toBeLessThan(k.info.len + 0.05);
    expect(k.mesh.geometry.getAttribute('color').count).toBe(k.mesh.geometry.getAttribute('position').count);
  });

  it('dạng cuối dùng màu sáng hơn ở thân lưỡi (khác hình học bậc thường)', () => {
    const a = proceduralSword('prop_kiem_liet_mach').mesh.geometry.getAttribute('color').array as Float32Array;
    const b = proceduralSword('prop_kiem_liet_mach_cuoi').mesh.geometry.getAttribute('color').array as Float32Array;
    expect(a.length).toBe(b.length);
    expect(a).not.toEqual(b);
  });

  it('vật liệu là Standard tắt đèn, không phải Basic (Basic ném "reading r" ở updateColor trên pass MRT, WebGL2 đen khung)', () => {
    const t = proceduralSword('prop_kiem_thiet');
    for (const m of [t.mesh.material, t.scabbard.material]) {
      expect(m).toBeInstanceOf(THREE.MeshStandardNodeMaterial);
      expect(m).not.toBeInstanceOf(THREE.MeshBasicNodeMaterial);
      expect((m as THREE.MeshStandardNodeMaterial).lights).toBe(false);
      expect((m as THREE.MeshStandardNodeMaterial).vertexColors).toBe(true);
    }
  });
});
