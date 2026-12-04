import { describe, expect, it } from 'vitest';
import { CROWD_SEE_FADE, CROWD_SEE_R, CROWD_SEE_SHADOW, crowdSeeGate, crowdSeeShadowFade, crowdSeeStep } from './crowdMesh';

// camera ở phía +z của người chơi (hướng người chơi → camera = (0, 1))
const CX = 0;
const CZ = 20;

describe('nhìn xuyên bầy (#C68)', () => {
  it('con đứng sát phía camera bị đục hết, con phía sau / bên xa không đổi', () => {
    expect(crowdSeeGate(0, 0.6, CX, CZ, 1)).toBeCloseTo(1, 5);
    expect(crowdSeeGate(0.3, 0.5, CX, CZ, 1)).toBeCloseTo(1, 5);
    // sau lưng người chơi (người chơi vẽ đè lên nó)
    expect(crowdSeeGate(0, -0.8, CX, CZ, 1)).toBe(0);
    // ngoài bán kính
    expect(crowdSeeGate(0, CROWD_SEE_R[1] + 0.05, CX, CZ, 1)).toBe(0);
  });

  it('cổng giảm liên tục theo khoảng cách (không bật tắt giật khi con quái đi qua mép)', () => {
    let prev = crowdSeeGate(0, 0.2, CX, CZ, 1);
    for (let d = 0.25; d <= CROWD_SEE_R[1] + 0.1; d += 0.05) {
      const g = crowdSeeGate(0, d, CX, CZ, 1);
      expect(g).toBeLessThanOrEqual(prev + 1e-9);
      expect(prev - g).toBeLessThan(0.2);
      prev = g;
    }
  });

  it('nửa phía camera xoay theo camera (camera chéo)', () => {
    // camera ở góc (+x, +z): con ở (+0,5, +0,5) phía camera, con ở (−0,5, −0,5) sau lưng
    expect(crowdSeeGate(0.5, 0.5, 14, 14, 1)).toBeCloseTo(1, 5);
    expect(crowdSeeGate(-0.5, -0.5, 14, 14, 1)).toBe(0);
    // camera đổi sang (−x, −z): đảo vai
    expect(crowdSeeGate(0.5, 0.5, -14, -14, 1)).toBe(0);
    expect(crowdSeeGate(-0.5, -0.5, -14, -14, 1)).toBeCloseTo(1, 5);
  });

  it('độ mạnh 0 tắt hẳn; hướng camera không cần chuẩn hóa', () => {
    expect(crowdSeeGate(0, 0.5, CX, CZ, 0)).toBe(0);
    expect(crowdSeeGate(0.5, 0, 3, 0, 1)).toBeCloseTo(crowdSeeGate(0.5, 0, 30, 0, 1), 9);
  });

  it('độ mạnh lên / xuống trong CROWD_SEE_FADE giây', () => {
    let w = 0;
    const dt = 1 / 60;
    let n = 0;
    while (w < 1 && n < 1000) {
      w = crowdSeeStep(w, 1, dt);
      n++;
    }
    expect(n * dt).toBeCloseTo(CROWD_SEE_FADE, 1);
    expect(crowdSeeStep(1, 0, dt)).toBeCloseTo(1 - dt / CROWD_SEE_FADE, 9);
    expect(crowdSeeStep(0.02, 0, 1)).toBe(0);
  });

  it('bóng con bị đục nhạt hẳn nhưng không mất trắng (#C73)', () => {
    expect(CROWD_SEE_SHADOW).toBeGreaterThan(0.6);
    expect(CROWD_SEE_SHADOW).toBeLessThan(1);
    // giữa elip (dưới chân người chơi) nhạt hết mức, ngoài elip / con không qua cổng giữ nguyên
    expect(crowdSeeShadowFade(0, 1)).toBeCloseTo(1 - CROWD_SEE_SHADOW, 6);
    expect(crowdSeeShadowFade(1.2, 1)).toBe(1);
    expect(crowdSeeShadowFade(0, 0)).toBe(1);
    // mép mềm: giảm đều theo q
    expect(crowdSeeShadowFade(0.75, 1)).toBeGreaterThan(crowdSeeShadowFade(0.5, 1));
  });
});
