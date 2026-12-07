import { describe, expect, it } from 'vitest';
import {
  ANIM_BODY,
  ANIM_CHEST,
  chestAim,
  KT_LUNGE,
  lungeBody,
  runBody,
  runLean,
  RUN_LEAN_BONES,
} from './ktBody';

// giá trị gốc của núm (`anim.body`, `anim.chest`) theo radian như nơi dùng đọc
const DEG = Math.PI / 180;
const RUN_LEAN = ANIM_BODY.runLean;
const RUN_LEAN_SIDE = ANIM_BODY.side * DEG;
const RUN_LEAN_BACK = ANIM_BODY.back * DEG;
const RUN_LEAN_GAIN = ANIM_BODY.gain;
const CHEST_AIM_MAX = ANIM_CHEST.aimMax * DEG;
const CHEST_LEAN_FULL = ANIM_CHEST.leanFull;

describe('ktBody', () => {
  it('núm giữ đúng giá trị gốc trước sổ núm (hành vi không đổi)', () => {
    expect(RUN_LEAN).toBe(0.2);
    expect(RUN_LEAN_SIDE).toBeCloseTo((8 * Math.PI) / 180, 12);
    expect(RUN_LEAN_BACK).toBeCloseTo((6 * Math.PI) / 180, 12);
    expect(RUN_LEAN_GAIN).toBe(0.77);
    expect(CHEST_AIM_MAX).toBeCloseTo((15 * Math.PI) / 180, 12);
    expect(CHEST_LEAN_FULL).toBe(0.15);
  });

  it('chạy: nghiêng tỉ lệ tốc độ, đứng yên không nghiêng', () => {
    expect(runBody(0)).toEqual({ lean: 0 });
    expect(runBody(1).lean).toBeCloseTo(RUN_LEAN, 9);
    expect(runBody(5).lean).toBe(runBody(1).lean);
    expect(RUN_LEAN_BONES.reduce((s, [, w]) => s + w, 0)).toBeCloseTo(1, 9);
  });
  it('#C72 đổ theo hướng chạy so với ngực: chạy thẳng giữ nguyên, chạy lùi ngả nhẹ ra sau, chạy ngang nghiêng nhẹ về phía chạy', () => {
    const o = { x: 0, z: 0 };
    const base = { x: 0.02, z: 0.47 }; // clip `run` đổ sẵn ~27° (đo đầu − chậu)
    // độ đổ cuối ≈ pose nền + RUN_LEAN_GAIN·lớp code (hệ hông: x về +X, z về trước)
    const fin = (r: { x: number; z: number }) => ({ x: base.x + RUN_LEAN_GAIN * r.x, z: base.z + RUN_LEAN_GAIN * r.z });
    // chạy thẳng: đúng khinh công #C59, không phụ thuộc pose nền
    const near = (r: { x: number; z: number }, x: number, z: number) => {
      expect(r.x).toBeCloseTo(x, 9);
      expect(r.z).toBeCloseTo(z, 9);
    };
    near(runLean(0, 0, base, RUN_LEAN, 1, o), 0, RUN_LEAN);
    near(runLean(0, 0, base, 0, 1, o), 0, 0);
    // chạy lùi (hông quay lưng về hướng chạy, ngực theo hông): cuối cùng ngả RUN_LEAN_BACK về phía chạy = ra sau so với ngực
    const back = fin(runLean(Math.PI, 0, base, 0, 1, o));
    expect(back.z).toBeCloseTo(-RUN_LEAN_BACK, 6);
    expect(back.x).toBeCloseTo(0, 6);
    // chạy ngang so với ngực (hông theo hướng chạy, ngực vặn 90°): chỉ đổ RUN_LEAN_SIDE về phía chạy
    const side = fin(runLean(0, Math.PI / 2, base, RUN_LEAN, 1, o));
    expect(side.z).toBeCloseTo(RUN_LEAN_SIDE, 6);
    expect(side.x).toBeCloseTo(0, 6);
    // không chạy: không đụng (chỉ khinh công truyền vào)
    near(runLean(Math.PI, 0, base, 0, 0, o), 0, 0);
    // liên tục theo góc (không bật ở biên 80°/100° của clip ngược #C69): bước 1° đổi < 2°
    let prev = runLean(0, 0, base, RUN_LEAN, 1, { x: 0, z: 0 });
    for (let d = 1; d <= 180; d++) {
      const r = runLean((d * Math.PI) / 180, 0, base, RUN_LEAN, 1, { x: 0, z: 0 });
      expect(Math.hypot(r.x - prev.x, r.z - prev.z), `${d}°`).toBeLessThan((2 * Math.PI) / 180);
      prev = r;
    }
  });
  it('đòn thường: lao tới tới khung trúng rồi trôi về; đòn sau lao xa hơn', () => {
    const L = KT_LUNGE.phi_kiem_3!;
    expect(lungeBody(-0.2, 0.26, L).fwd).toBeCloseTo(0, 9);
    expect(lungeBody(0.26, 0.26, L).fwd).toBeCloseTo(L, 6);
    expect(lungeBody(0.9, 0.26, L).fwd).toBeCloseTo(0, 6);
    expect(KT_LUNGE.phi_kiem_2!).toBeGreaterThan(KT_LUNGE.phi_kiem!);
    expect(L).toBeGreaterThan(KT_LUNGE.phi_kiem_2!);
  });
});

describe('chestAim (#C75)', () => {
  const o = { lean: 0, clip: 0 };
  it('không vặn, không giữ hướng ngắm: không chỉnh', () => {
    expect(chestAim(0.3, 0.1, 0, 0, o)).toEqual({ lean: 0, clip: 0 });
  });
  it('đang vặn: bù đủ phần độ đổ làm lệch (y0 − y1), không đụng tư thế vai của clip khi không giữ hướng ngắm', () => {
    chestAim(0.9, 0.8, 0.8, 0, o);
    expect(o.lean).toBeCloseTo(0.1, 6);
    expect(o.clip).toBe(0);
    // vặn nhỏ: bù tỉ lệ, về 0 mượt
    expect(chestAim(0.1, 0.0, CHEST_LEAN_FULL / 2, 0, o).lean).toBeCloseTo(0.05, 6);
  });
  it('giữ hướng ngắm: kéo ngực về góc vặn, có trần, theo trọng số; qua ±π không nhảy', () => {
    // clip lệch 0,1 rad: chỉnh hết
    expect(chestAim(0.7, 0.7, 0.8, 1, o).clip).toBeCloseTo(0.1, 6);
    // clip lệch 0,6 rad: chỉ tới trần
    expect(chestAim(0.2, 0.2, 0.8, 1, o).clip).toBeCloseTo(CHEST_AIM_MAX, 6);
    expect(chestAim(-0.2, -0.2, -0.8, 0.5, o).clip).toBeCloseTo(-CHEST_AIM_MAX / 2, 6);
    // đứng ra chiêu (vặn 0): chỉ phần clip
    chestAim(0.1, 0.1, 0, 1, o);
    expect(o.lean + o.clip).toBeCloseTo(-0.1, 6);
    chestAim(Math.PI - 0.05, -Math.PI + 0.05, Math.PI - 0.05, 1, o);
    expect(o.lean).toBeCloseTo(-0.1, 6);
    expect(o.clip).toBeCloseTo(0, 6);
  });
});
