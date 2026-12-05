import { describe, expect, it } from 'vitest';
import { dashRing, fmtSkew, strikeRows, type StrikeResult } from './monStrike';

const base: StrikeResult = {
  kind: 'basic',
  cls: 'boss',
  hit: 0.3,
  dmg: 0.3,
  tele: null,
  teleSec: null,
  teleR: null,
  clip: { move: 'strike', clip: 'Sword_Attack', impact: 0.6, rate: 1.2, wait: 0, from: 0.24, land: 0.3 },
  zone: { at: 'self', r: 4.249, arc: Math.PI * 2 },
  skewHit: 0,
  skewTele: null,
};

describe('dashRing: viền nét đứt của vùng sát thương', () => {
  it('vòng tròn: các dải nằm trên vành bán kính r (± nửa bề rộng), số đỉnh chia hết 18 (2 tam giác × 3 đỉnh × 3 số)', () => {
    const r = 3;
    const w = 0.1;
    const a = dashRing(r, Math.PI * 2, w);
    expect(a.length % 18).toBe(0);
    for (let i = 0; i < a.length; i += 3) {
      expect(a[i + 1]).toBe(0);
      const d = Math.hypot(a[i]!, a[i + 2]!);
      expect(d).toBeGreaterThan(r - w);
      expect(d).toBeLessThan(r + w);
    }
  });

  it('quạt: thêm hai cạnh nét đứt từ tâm, mọi điểm trong góc mở', () => {
    const arc = Math.PI / 2;
    const a = dashRing(2, arc, 0.08);
    let near = 0;
    for (let i = 0; i < a.length; i += 3) {
      const x = a[i]!;
      const z = a[i + 2]!;
      if (Math.hypot(x, z) < 1) near++;
      // hướng chính diện +z: |góc| ≤ nửa góc mở (+ một chút cho bề rộng nét)
      if (Math.hypot(x, z) > 0.2) expect(Math.abs(Math.atan2(x, z))).toBeLessThanOrEqual(arc / 2 + 0.1);
    }
    expect(near).toBeGreaterThan(0);
  });
});

describe('strikeRows: hàng Thanh thời gian của một lần đánh', () => {
  it('đòn thường: clip (mốc trúng), mô phỏng (mốc sát thương), dải lệch; không có hàng vạch báo', () => {
    const { dur, rows } = strikeRows({ ...base, hit: 0.35, skewHit: 50 }, () => 1.44);
    expect(rows.map((r) => r.key)).toEqual(['atk:clip', 'atk:sim', 'atk:skew']);
    const clip = rows[0]!;
    expect(clip.t0).toBe(0);
    expect(clip.dur).toBeCloseTo((1.44 - 0.24) / 1.2, 6);
    expect(clip.marks!.map((m) => [m.kind, m.t])).toEqual([['hit', 0.35]]);
    expect(rows[1]!.marks!.map((m) => [m.kind, m.t])).toEqual([['dmg', 0.3]]);
    const sk = rows[2]!;
    expect(sk.tone).toBe('skew');
    expect(sk.t0).toBeCloseTo(0.3, 6);
    expect(sk.dur).toBeCloseTo(0.05, 6);
    expect(dur).toBeGreaterThanOrEqual(clip.t0 + clip.dur);
  });

  it('đặc chiêu: hàng vạch báo màu cảnh báo, mốc tele = lúc kín đo được (chưa đo thì theo cue)', () => {
    const r: StrikeResult = { ...base, kind: 'special', dmg: 0.8, hit: 0.8, tele: 0.81, teleSec: 0.8, teleR: 4.725, skewHit: 0, skewTele: 10 };
    const rows = strikeRows(r, () => 2).rows;
    const tele = rows.find((x) => x.key === 'atk:tele')!;
    expect(tele.tone).toBe('warn');
    expect(tele.marks![0]).toMatchObject({ kind: 'tele', t: 0.81 });
    expect(strikeRows({ ...r, tele: null }, () => 2).rows.find((x) => x.key === 'atk:tele')!.marks![0]!.t).toBe(0.8);
  });

  it('đang chạy (chưa sát thương) / clip không có mốc: hàng mô phỏng kéo theo playhead, không dải lệch', () => {
    const rows = strikeRows({ ...base, dmg: -1, hit: null, skewHit: null }, () => 1, 0.2).rows;
    expect(rows.map((r) => r.key)).toEqual(['atk:clip', 'atk:sim']);
    expect(rows[1]!.dur).toBeCloseTo(0.2, 6);
    expect(rows[1]!.marks).toEqual([]);
    expect(rows[0]!.marks).toEqual([]);
    // không có clip (model khối): chỉ hàng mô phỏng
    expect(strikeRows({ ...base, clip: null, hit: null }, () => 0).rows.map((r) => r.key)).toEqual(['atk:sim']);
  });

  it('fmtSkew: có dấu, ± khi khớp', () => {
    expect(fmtSkew(0)).toBe('±0 ms');
    expect(fmtSkew(170)).toBe('+170 ms');
    expect(fmtSkew(-30)).toBe('−30 ms');
  });
});
