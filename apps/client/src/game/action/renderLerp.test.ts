import { describe, expect, it } from 'vitest';
import { ACTION_DT, type ActionInput } from '@dtl/shared';
import { actionPlan, refBuild } from '@dtl/content/idle-build';
import { LiveSource } from './liveSource';
import { lerpPose, slewYaw, SNAP_DIST, TURN_CAP, wrapAngle, type RenderPose } from './renderLerp';

const pose = (): RenderPose => ({ x: 0, z: 0, yaw: 0, speed: 0, snap: false });

describe('renderLerp: nội suy vị trí giữa hai bước', () => {
  it('lerp theo alpha (kẹp 0..1), tốc độ = quãng bước / dt', () => {
    const o = pose();
    lerpPose(o, 0, 0, 0.2, 0, 1, 0.25, ACTION_DT);
    expect(o.x).toBeCloseTo(0.05, 9);
    expect(o.snap).toBe(false);
    expect(o.speed).toBeCloseTo(0.2 / ACTION_DT, 6);
    lerpPose(o, 0, 0, 0.2, 0, 1, 1.7, ACTION_DT);
    expect(o.x).toBeCloseTo(0.2, 9);
    lerpPose(o, 0, 0, 0.2, 0, 1, -1, ACTION_DT);
    expect(o.x).toBe(0);
  });

  it('bước dịch chuyển ≥ SNAP_DIST (lướt) thì nhảy thẳng tới vị trí mới, không trượt qua quãng đó', () => {
    const o = pose();
    lerpPose(o, 0, 0, 0, SNAP_DIST + 0.01, 0, 0.1, ACTION_DT);
    expect(o.snap).toBe(true);
    expect(o.z).toBeCloseTo(SNAP_DIST + 0.01, 9);
    expect(o.speed).toBe(0);
    lerpPose(o, 0, 0, 0, SNAP_DIST - 0.01, 0, 0.1, ACTION_DT);
    expect(o.snap).toBe(false);
  });
});

describe('renderLerp: hướng mặt xoay có trần', () => {
  it('quay đầu 180° không lật trong một khung; xong trong ~0,12–0,2 s ở 60 và 144 Hz', () => {
    for (const hz of [60, 144]) {
      const dt = 1 / hz;
      let y = 0;
      let maxStep = 0;
      let t = 0;
      while (Math.abs(wrapAngle(Math.PI - y)) > 0.02 && t < 1) {
        const n = slewYaw(y, Math.PI, dt);
        maxStep = Math.max(maxStep, Math.abs(wrapAngle(n - y)));
        y = n;
        t += dt;
      }
      expect(maxStep).toBeLessThanOrEqual(TURN_CAP * dt + 1e-9);
      expect(t).toBeGreaterThan(0.1);
      expect(t).toBeLessThan(0.2);
    }
  });

  it('góc nhỏ (45° đường chéo) tan trong vài khung, không vượt đích, đi đường ngắn qua ±π', () => {
    let y = 0;
    for (let i = 0; i < 12; i++) y = slewYaw(y, Math.PI / 4, 1 / 60);
    expect(y).toBeCloseTo(Math.PI / 4, 3);
    expect(y).toBeLessThanOrEqual(Math.PI / 4 + 1e-9);
    // 170° → −170°: xoay 20° qua π, không quay ngược 340°
    const a = slewYaw((170 * Math.PI) / 180, (-170 * Math.PI) / 180, 1 / 60);
    expect(Math.abs(a)).toBeGreaterThan((170 * Math.PI) / 180);
  });

  it('lần đầu (NaN) nhận thẳng đích; dt 0 giữ nguyên', () => {
    expect(slewYaw(Number.NaN, 1.2, 1 / 60)).toBe(1.2);
    expect(slewYaw(0.3, 1.2, 0)).toBe(0.3);
  });
});

describe('LiveSource.renderPose: chạy thẳng không giật theo 30 Hz', () => {
  const plan = () => actionPlan(refBuild('kiem_tu', 8, { q: 2, plus: 0, bpLevel: 1 }), { mode: 'farm', stage: 'ai_nk_1', tier: 1, seed: 7 })!;
  const run: ActionInput = { mx: 1, mz: 0, cast: -1, auto: false };

  for (const hz of [60, 144]) {
    it(`${hz} Hz: vị trí vẽ đổi MỌI khung, không lùi, trễ mô phỏng ≤ 1 bước; tốc độ hằng`, () => {
      const src = new LiveSource(plan(), () => run);
      const o = pose();
      let lastX = Number.NaN;
      let zero = 0;
      let frames = 0;
      const speeds: number[] = [];
      for (let i = 0; i < hz * 0.5; i++) {
        src.advance(1 / hz);
        // nửa giây đầu có thể còn tăng tốc / va chạm: chỉ đo khi mô phỏng đã chạy đều
        if (src.steps < 4) continue;
        expect(src.renderPose(0, o)).toBe(true);
        const sm = src.sim.ents[0]!;
        if (Number.isFinite(lastX)) {
          const dx = o.x - lastX;
          expect(dx).toBeGreaterThanOrEqual(-1e-9);
          if (Math.abs(dx) < 1e-6) zero++;
          frames++;
        }
        expect(sm.x - o.x).toBeLessThanOrEqual(o.speed * ACTION_DT + 1e-6);
        speeds.push(o.speed);
        lastX = o.x;
      }
      expect(frames).toBeGreaterThan(10);
      expect(zero / frames).toBeLessThan(0.05);
      const moving = speeds.filter((s) => s > 0);
      expect(Math.max(...moving) - Math.min(...moving)).toBeLessThan(0.5);
    });
  }
});
