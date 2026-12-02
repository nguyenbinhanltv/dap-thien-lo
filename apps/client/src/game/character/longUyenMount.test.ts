import { describe, expect, it } from 'vitest';
import { LONG_UYEN_LEN, createLongUyen } from '../../render/weapons/longUyen/sword';
import { SWORD_BASE_LEN } from './swordProc';
import { bladeLocal, bladeScale } from './swordModel';
import * as THREE from 'three/webgpu';

describe('Long Uyên gắn như kiếm thường', () => {
  it('độ dài chuẩn trùng SWORD_BASE_LEN, gắn với k = 1 (không phóng thêm)', () => {
    expect(LONG_UYEN_LEN).toBe(SWORD_BASE_LEN);
    const lu = createLongUyen(1);
    const info = lu.info;
    const old = { minS: -info.grip, maxS: info.len - info.grip };
    expect(bladeScale(info, old)).toBeCloseTo(1, 6);
    // tâm chuôi về gốc khung chuôi: điểm (0, grip, 0) của model rơi vào gốc khung
    const m = bladeLocal(new THREE.Matrix4(), info, old);
    const p = new THREE.Vector3(0, info.grip, 0).applyMatrix4(m);
    expect(p.length()).toBeLessThan(1e-6);
  });
});
