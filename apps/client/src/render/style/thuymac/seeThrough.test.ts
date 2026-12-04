import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { tmBossReadable } from './bossRead';
import { TM_HURT_PATCHED, tmHurtInk } from './hurt';
import {
  TM_SEE_CORE,
  TM_SEE_ELITE_R,
  TM_SEE_FADE,
  TM_SEE_NEAR,
  TM_SEE_PATCHED,
  TM_SEE_R,
  TM_SEE_THR,
  TM_SEE_WIND,
  TM_SEE_WIND_EASE,
  tmSeeCut,
  tmSeeThrough,
  tmSeeThroughLevel,
  tmSeeThroughSet,
  tmSeeThroughRadius,
  tmSeeThroughStep,
  tmSeeWindMul,
  tmSeeWindStep,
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

  it('Ải Chủ gồng đòn (#C41): vòng co còn TM_SEE_WIND × trong TM_SEE_WIND_EASE giây, êm hai đầu, giãn lại cùng nhịp', () => {
    expect(tmSeeWindMul(0)).toBe(1);
    expect(tmSeeWindMul(1)).toBeCloseTo(TM_SEE_WIND);
    let u = 0;
    let t = 0;
    let prev = 1;
    while (u < 1) {
      u = tmSeeWindStep(u, true, 1 / 120);
      t += 1 / 120;
      const m = tmSeeWindMul(u);
      expect(m).toBeLessThanOrEqual(prev + 1e-12);
      prev = m;
    }
    expect(t).toBeCloseTo(TM_SEE_WIND_EASE, 2);
    // nửa đầu đi chậm (smoothstep): sau 1/6 thời gian co chưa tới 15% quãng
    expect(1 - tmSeeWindMul(1 / 6)).toBeLessThan(0.15 * (1 - TM_SEE_WIND));
    expect(tmSeeWindStep(1, false, TM_SEE_WIND_EASE)).toBe(0);
    tmSeeThroughSet(0, 0, 0, 1, 0.6);
    expect(tmSeeThroughRadius()).toBeCloseTo(0.6);
    tmSeeThroughSet(0, 0, 0, 0);
    expect(tmSeeThroughRadius()).toBe(1);
  });

  it('kênh tinh anh Biển Quái (#C73): vòng nhỏ hơn Ải Chủ, uniform độc lập, material đã gắn giữ kênh đầu', () => {
    expect(TM_SEE_ELITE_R).toBeLessThan(TM_SEE_R);
    // vẫn ôm vừa dáng người chơi ở camera 26 m (thân cao ~1 m trên màn hình quanh điểm giữa thân)
    expect(TM_SEE_ELITE_R).toBeGreaterThanOrEqual(0.7);
    const e = tmSeeThrough(new THREE.MeshStandardNodeMaterial(), 1.6, 'elite');
    expect(e.userData[TM_SEE_PATCHED]).toBe(true);
    expect(e.userData.tmSeeCh).toBe('elite');
    const wrapped = e.outputNode;
    tmSeeThrough(e, 1.6, 'boss');
    expect(e.outputNode).toBe(wrapped);
    expect(e.userData.tmSeeCh).toBe('elite');
    tmSeeThroughSet(1, 2, 3, 0.7, 0.6, 'elite');
    expect(tmSeeThroughLevel('elite')).toBeCloseTo(0.7);
    expect(tmSeeThroughRadius('elite')).toBeCloseTo(0.6);
    expect(tmSeeThroughLevel()).toBe(0);
    expect(tmSeeThroughRadius()).toBe(1);
    tmSeeThroughSet(0, 0, 0, 0, 1, 'elite');
    expect(tmSeeThroughLevel('elite')).toBe(0);
  });
});
