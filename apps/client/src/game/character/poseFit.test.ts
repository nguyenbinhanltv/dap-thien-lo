import { describe, expect, it } from 'vitest';
import { POSE } from '@dtl/content';
import { fitPoseToHit } from './poseLib';

describe('fitPoseToHit (S1)', () => {
  it('nén phần trước khung trúng về hit0, giữ nguyên phần sau, hold vẫn đủ khung', () => {
    const d = POSE.get('kt_atk1')!;
    const f = fitPoseToHit(d, 0.26);
    expect(f.hit![0]).toBeCloseTo(0.26, 6);
    const hit = f.keys.find((k) => Math.abs(k.t - 0.26) < 1e-6);
    expect(hit).toBeTruthy();
    // phần sau giữ độ dài thật
    expect(f.duration - 0.26).toBeCloseTo(d.duration - d.hit![0], 6);
    // khựng (key linear 0.16→0.29 gốc) nén còn >= 3 khung ở 30 fps
    const a = f.keys.find((k) => k.ease === 'linear')!;
    const b = f.keys[f.keys.indexOf(a) - 1]!;
    expect((a.t - b.t) * 30).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < f.keys.length; i++) expect(f.keys[i]!.t).toBeGreaterThan(f.keys[i - 1]!.t);
  });
  it('pose không có hit hoặc đã đúng mốc thì giữ nguyên', () => {
    expect(fitPoseToHit(POSE.get('kt_idle')!, 0.3)).toBe(POSE.get('kt_idle'));
    expect(fitPoseToHit(POSE.get('kt_atk1')!, 0.34)).toBe(POSE.get('kt_atk1'));
  });
});
