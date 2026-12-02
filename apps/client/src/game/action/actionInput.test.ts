import { describe, expect, it } from 'vitest';
import { ACTION_ULT_SLOT } from '@dtl/shared';
import { castSlotOfKey, clampUnit, intentToWorld, keysIntent, mergeIntent } from './actionInput';

const near = (a: number, b: number): void => expect(a).toBeCloseTo(b, 6);

describe('actionInput: phím → ý định màn hình', () => {
  it('WASD / mũi tên; hai phím ngược triệt tiêu; chéo chuẩn hóa về 1', () => {
    expect(keysIntent(new Set(['KeyW']))).toEqual({ x: 0, y: 1 });
    expect(keysIntent(new Set(['ArrowLeft']))).toEqual({ x: -1, y: 0 });
    expect(keysIntent(new Set(['KeyW', 'KeyS']))).toEqual({ x: 0, y: 0 });
    const d = keysIntent(new Set(['KeyW', 'KeyD']));
    near(Math.hypot(d.x, d.y), 1);
    near(d.x, Math.SQRT1_2);
    near(d.y, Math.SQRT1_2);
    expect(keysIntent(new Set())).toEqual({ x: 0, y: 0 });
  });

  it('clampUnit giữ vectơ ngắn, kẹp vectơ dài', () => {
    expect(clampUnit(0.3, 0.4)).toEqual({ x: 0.3, y: 0.4 });
    const c = clampUnit(3, 4);
    near(c.x, 0.6);
    near(c.y, 0.8);
  });
});

describe('actionInput: ý định → hướng thế giới theo camera', () => {
  it('camera mặc định yaw π (nhìn về bắc −z): W = −z, D = +x, S = +z, A = −x', () => {
    const w = intentToWorld({ x: 0, y: 1 }, Math.PI);
    near(w.mx, 0);
    near(w.mz, -1);
    const d = intentToWorld({ x: 1, y: 0 }, Math.PI);
    near(d.mx, 1);
    near(d.mz, 0);
    near(intentToWorld({ x: 0, y: -1 }, Math.PI).mz, 1);
    near(intentToWorld({ x: -1, y: 0 }, Math.PI).mx, -1);
  });

  it('xoay theo yaw camera và giữ độ dài (chéo không nhanh hơn)', () => {
    for (const yaw of [0, 0.7, Math.PI / 2, Math.PI, -2.1]) {
      const up = intentToWorld({ x: 0, y: 1 }, yaw);
      near(up.mx, Math.sin(yaw));
      near(up.mz, Math.cos(yaw));
      const diag = intentToWorld({ x: 1, y: 1 }, yaw);
      near(Math.hypot(diag.mx, diag.mz), 1);
      const r = intentToWorld({ x: 1, y: 0 }, yaw);
      near(r.mx * up.mx + r.mz * up.mz, 0);
    }
  });

  it('cần ảo đang đẩy thắng bàn phím; thả cần thì dùng bàn phím', () => {
    expect(mergeIntent({ x: 0, y: 1 }, { x: 0.5, y: 0 })).toEqual({ x: 0.5, y: 0 });
    expect(mergeIntent({ x: 0, y: 1 }, { x: 0, y: 0 })).toEqual({ x: 0, y: 1 });
    expect(mergeIntent({ x: 0, y: 1 }, null)).toEqual({ x: 0, y: 1 });
    near(mergeIntent({ x: 0, y: 0 }, { x: 2, y: 0 }).x, 1);
  });
});

describe('actionInput: phím chiêu', () => {
  it('1–4 = khe Pháp Lệnh 0..3; 5 / R = tuyệt chiêu; phím khác −1', () => {
    expect(castSlotOfKey('Digit1')).toBe(0);
    expect(castSlotOfKey('Digit4')).toBe(3);
    expect(castSlotOfKey('Numpad2')).toBe(1);
    expect(castSlotOfKey('Digit5')).toBe(ACTION_ULT_SLOT);
    expect(castSlotOfKey('KeyR')).toBe(ACTION_ULT_SLOT);
    expect(castSlotOfKey('Digit6')).toBe(-1);
    expect(castSlotOfKey('Digit0')).toBe(-1);
    expect(castSlotOfKey('KeyW')).toBe(-1);
  });
});
