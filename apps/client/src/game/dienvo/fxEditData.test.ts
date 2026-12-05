import { describe, expect, it } from 'vitest';
import { FX_TIMELINE } from '@dtl/content';
import { validateFxTimeline, type FxEvent } from '@dtl/shared';
import { coerceField, durKey, eventRows, evDur, fieldsOf, FRAME, fxPath, previewSpan, roleField, snapFrame } from './fxEditData';

const ev = (o: Record<string, unknown>): FxEvent => o as unknown as FxEvent;

describe('dữ liệu bộ chỉnh sự kiện FX (fxEditData.ts)', () => {
  it('trường sửa được: chỉ khóa có sẵn, đúng kiểu; scale mảng = vec3; vai Cỡ/Thời điểm/Thời lượng/Cường độ', () => {
    const m = ev({ type: 'mesh', t: 0.1, shape: 'ring', dur: 0.4, scale: 2, alpha: 0.8, tone: 'rim', billboard: true, anchor: 'self' });
    const keys = fieldsOf(m).map((f) => f.key);
    expect(keys).toEqual(['t', 'dur', 'scale', 'alpha', 'tone', 'billboard']);
    expect(roleField(m, 'size')?.key).toBe('scale');
    expect(roleField(m, 'time')?.key).toBe('t');
    expect(roleField(m, 'dur')?.key).toBe('dur');
    expect(roleField(m, 'intensity')?.key).toBe('alpha');
    const v = fieldsOf(ev({ type: 'mesh', t: 0, dur: 0.3, scale: [1, 2, 3] })).find((f) => f.key === 'scale');
    expect(v?.kind).toBe('vec3');
    // tone sai bảng (màu tự do) không thành trường sửa được
    expect(fieldsOf(ev({ type: 'mesh', t: 0, dur: 0.3, tone: '#ff0000' })).some((f) => f.key === 'tone')).toBe(false);
    // khung chớp/rung: cường độ theo luật validate
    expect(roleField(ev({ type: 'flash', t: 0, amount: 0.2 }), 'intensity')).toMatchObject({ key: 'amount', max: 0.3 });
    expect(roleField(ev({ type: 'shake', t: 0, level: 0.4 }), 'intensity')).toMatchObject({ key: 'level', max: 0.6 });
  });

  it('kẹp theo biên, bước nguyên, 4 chữ số lẻ; sai kiểu = null', () => {
    const [alpha] = fieldsOf(ev({ type: 'mesh', t: 0, dur: 0.3, alpha: 0.5 })).filter((f) => f.key === 'alpha');
    expect(coerceField(alpha!, 1.7)).toBe(1);
    expect(coerceField(alpha!, 0.123456)).toBe(0.1235);
    expect(coerceField(alpha!, 'x')).toBeNull();
    const [ms] = fieldsOf(ev({ type: 'hitstop', t: 0, ms: 60 })).filter((f) => f.key === 'ms');
    expect(coerceField(ms!, 200)).toBe(80);
    expect(coerceField(ms!, 10)).toBe(40);
    const tier = fieldsOf(ev({ type: 'mesh', t: 0, dur: 0.3, tier: 1 })).find((f) => f.key === 'tier')!;
    expect(coerceField(tier, 1.6)).toBe(2);
    const tone = fieldsOf(ev({ type: 'mesh', t: 0, dur: 0.3, tone: 'rim' })).find((f) => f.key === 'tone')!;
    expect(coerceField(tone, 'core')).toBe('core');
    expect(coerceField(tone, 'red')).toBeNull();
  });

  it('thời lượng: giây hoặc ms → giây; sự kiện không có thời lượng thì null', () => {
    expect(durKey(ev({ type: 'mesh', t: 0, dur: 0.4 }))).toMatchObject({ key: 'dur', toSec: 1 });
    expect(durKey(ev({ type: 'hitstop', t: 0, ms: 60 }))).toMatchObject({ key: 'ms', toSec: 0.001, min: 0.04, max: 0.08 });
    expect(durKey(ev({ type: 'flash', t: 0, amount: 0.1 }))).toBeNull();
    expect(evDur({ ms: 60 })).toBeCloseTo(0.06);
    expect(evDur({})).toBe(0.1);
  });

  it('hít khung 1/60 s', () => {
    expect(snapFrame(0.02)).toBeCloseTo(FRAME);
    expect(snapFrame(0.1)).toBeCloseTo(6 * FRAME);
    expect(snapFrame(-0.009)).toBeCloseTo(-FRAME);
  });

  it('hàng track theo chỉ số: neo hit × mỗi mốc trúng, from start, bỏ theo bậc; đoạn xem trước quanh sự kiện', () => {
    const events = [ev({ type: 'mesh', t: 0.1, dur: 0.3 }), ev({ type: 'flash', t: -0.2, from: 'start', amount: 0.1 }), ev({ type: 'mesh', t: 0, dur: 0.2, tier: 2, hit: 1 })];
    const rows = eventRows(events, [0.5, 1.0], 1);
    expect(rows.map((r) => r.idx)).toEqual([1, 0, 2]);
    const r0 = rows.find((r) => r.idx === 0)!;
    expect(r0.segs.map((s) => s.t0)).toEqual([0.6, 1.1]);
    expect(rows.find((r) => r.idx === 1)!.t0).toBe(0);
    const r2 = rows.find((r) => r.idx === 2)!;
    expect(r2.skip).toBe(true);
    expect(r2.segs.map((s) => s.t0)).toEqual([1.0]);
    expect(previewSpan({ t0: 0.8, dur: 0.4 }, 3)).toEqual({ a: 0.4, b: 1.6 });
    expect(previewSpan({ t0: 0.1, dur: 0.1 }, 3).a).toBe(0);
  });

  it('mọi timeline thật: mỗi trường đang có nằm trong biên của bảng (kẹp không đổi giá trị gốc), file = <id>.json', () => {
    let n = 0;
    for (const [id, tl] of FX_TIMELINE) {
      expect(fxPath(id)).toBe(`packages/content/data/fx/${id}.json`);
      for (const e of tl.events) {
        const o = e as unknown as Record<string, unknown>;
        for (const f of fieldsOf(e)) {
          n++;
          const c = coerceField(f, o[f.key]);
          if (f.step === 1 || f.kind === 'bool' || f.kind === 'enum' || f.kind === 'tone') expect(c, `${id} ${e.type}.${f.key}`).toEqual(o[f.key]);
          else if (typeof c === 'number') expect(Math.abs(c - (o[f.key] as number)), `${id} ${e.type}.${f.key}=${String(o[f.key])}`).toBeLessThan(1e-3);
        }
      }
      expect(validateFxTimeline(tl, () => true), id).toEqual([]);
    }
    expect(n).toBeGreaterThan(1000);
  });
});
