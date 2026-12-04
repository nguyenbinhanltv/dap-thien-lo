import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { tmBossReadable } from './bossRead';
import { TM_HURT_PATCHED, tmHurtInk } from './hurt';
import {
  TM_SEE_CORE,
  TM_SEE_FADE,
  TM_SEE_NEAR,
  TM_SEE_PATCHED,
  TM_SEE_THR,
  tmSeeCut,
  tmSeeThrough,
  tmSeeThroughLevel,
  tmSeeThroughSet,
  tmSeeThroughStep,
} from './seeThrough';

describe('seeThrough: nhìn xuyên Ải Chủ che người chơi', () => {
  it('mức ăn: lõi vòng + thân đủ xa trước người chơi = ăn hết; ngoài vòng / sau / sát người chơi = không đổi', () => {
    expect(tmSeeCut(0, 3, 1)).toBe(1);
    expect(tmSeeCut(TM_SEE_CORE, TM_SEE_NEAR[1], 1)).toBe(1);
    // Lõi ăn hết dù nhiễu lớn nhất (ngưỡng cao nhất < 1).
    expect(TM_SEE_THR[0] + TM_SEE_THR[1]).toBeLessThan(1);
    expect(tmSeeCut(1, 3, 1)).toBe(0);
    expect(tmSeeCut(1.5, 3, 1)).toBe(0);
    // Thân sau người chơi hoặc áp sát (dưới TM_SEE_NEAR[0]) không bị ăn: boss đang cắn vẫn hiện.
    expect(tmSeeCut(0, -2, 1)).toBe(0);
    expect(tmSeeCut(0, TM_SEE_NEAR[0], 1)).toBe(0);
    // Độ mạnh 0 (ngoài chơi tay / không có Ải Chủ) = không đổi gì.
    expect(tmSeeCut(0, 3, 0)).toBe(0);
    // Mép mềm: giảm dần ra ngoài.
    let prev = 2;
    for (let q = 0; q <= 1.2; q += 0.05) {
      const c = tmSeeCut(q, 3, 1);
      expect(c).toBeLessThanOrEqual(prev + 1e-9);
      prev = c;
    }
  });

  it('độ mạnh hiện / tắt mượt trong TM_SEE_FADE giây, không vượt đích', () => {
    let w = 0;
    w = tmSeeThroughStep(w, 1, TM_SEE_FADE / 2);
    expect(w).toBeCloseTo(0.5);
    w = tmSeeThroughStep(w, 1, TM_SEE_FADE);
    expect(w).toBe(1);
    w = tmSeeThroughStep(w, 0, TM_SEE_FADE / 4);
    expect(w).toBeCloseTo(0.75);
    w = tmSeeThroughStep(w, 0, 10);
    expect(w).toBe(0);
  });

  it('gắn vào material boss một lần (bọc outputNode), bỏ qua material trong suốt; uniform ghi không cấp phát', () => {
    const m = tmHurtInk(tmBossReadable(new THREE.MeshStandardNodeMaterial()), 2);
    expect(m.userData[TM_HURT_PATCHED]).toBe(true);
    const out = m.outputNode;
    tmSeeThrough(m, 2);
    expect(m.userData[TM_SEE_PATCHED]).toBe(true);
    expect(m.outputNode).not.toBe(out);
    const wrapped = m.outputNode;
    tmSeeThrough(m, 2);
    expect(m.outputNode).toBe(wrapped);

    const g = new THREE.MeshStandardNodeMaterial({ transparent: true });
    tmSeeThrough(g);
    expect(g.outputNode).toBeNull();
    expect(g.userData[TM_SEE_PATCHED]).toBeUndefined();

    tmSeeThroughSet(1, 2, 3, 0.4);
    expect(tmSeeThroughLevel()).toBeCloseTo(0.4);
    tmSeeThroughSet(0, 0, 0, 0);
    expect(tmSeeThroughLevel()).toBe(0);
  });
});
