import { describe, expect, it } from 'vitest';
import { IDLE_GEAR_SLOTS } from '@dtl/shared';
import { createLocalIdleApi } from './api';
import { demoState } from './demo';
import { codexEntries, defaultSlot, forgeSlots, oddsSegments, slotForge } from './forge';

const NOW = 1_700_000_000_000;
const view = (kind: 'new' | 'mid') => createLocalIdleApi(() => NOW, demoState(NOW, kind)).view();

describe('Luyện Bảo: dữ liệu thuần', () => {
  it('mỗi ô một ngăn; save giữa luyện được ít nhất một ô, có chi phí và tiến mảnh', () => {
    const l = forgeSlots(view('mid'));
    expect(l.map((s) => s.slot)).toEqual([...IDLE_GEAR_SLOTS]);
    const ok = l.filter((s) => !s.why);
    expect(ok.length).toBeGreaterThan(0);
    for (const s of ok) {
      expect(s.cost?.ore).toBeGreaterThan(0);
      expect(s.progress).not.toBeNull();
      expect(s.odds.length).toBeGreaterThan(0);
    }
  });
  it('thiếu Khoáng → lý do ore; thiếu Linh Thạch → linh_thach; ô chưa có Đồ Phổ → locked', () => {
    const mid = view('mid');
    const slot = forgeSlots(mid).find((s) => !s.why)!.slot;
    expect(slotForge({ ...mid, ores: {} }, slot).why).toBe('ore');
    expect(slotForge({ ...mid, linhThach: 0 }, slot).why).toBe('linh_thach');
    expect(slotForge({ ...mid, shards: {} }, slot)).toMatchObject({ bp: null, why: 'locked', cost: null, odds: [] });
  });
  it('ô chọn sẵn: ô luyện được đầu tiên; không có thì ô đầu', () => {
    const mid = view('mid');
    const l = forgeSlots(mid);
    expect(defaultSlot(l)).toBe(l.find((s) => !s.why)!.slot);
    const none = forgeSlots({ ...mid, shards: {}, ores: {} });
    expect(defaultSlot(none)).toBe(IDLE_GEAR_SLOTS[0]);
  });
  it('đoạn phẩm chất: bỏ phẩm < 0,5%, trọng số chuẩn hóa tổng 1', () => {
    const seg = oddsSegments([0.6, 0.3, 0.0999, 0.0001, 0, 0]);
    expect(seg.map((x) => x.q)).toEqual([0, 1, 2]);
    expect(seg.reduce((a, x) => a + x.w, 0)).toBeCloseTo(1, 10);
    expect(oddsSegments([])).toEqual([]);
  });
  it('Đồ Phổ Lục: có mục đã mở với cấp ≥ 1; chưa mở cấp 0; sắp theo ô', () => {
    const e = codexEntries(view('mid'));
    expect(e.length).toBeGreaterThan(0);
    expect(e.some((x) => x.unlocked && x.level >= 1)).toBe(true);
    for (const x of e) expect(x.unlocked).toBe(x.level >= 1);
    const order: readonly string[] = IDLE_GEAR_SLOTS;
    const idx = e.map((x) => order.indexOf(x.bp.slot));
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
  });
});
