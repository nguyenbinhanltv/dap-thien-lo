import { describe, expect, it, vi } from 'vitest';
import { kmCap, kmCost } from '@dtl/shared';
import { createLocalIdleApi } from './api';
import { demoState } from './demo';
import { STAT_GROUPS, buyKm, groupStats, kmGreedy, kmPlan, kmPreview, kmRows } from './cultivate';
import { statRows } from './UpgradeScreen';

const NOW = 1_700_000_000_000;
const mk = (kind: 'new' | 'mid') => createLocalIdleApi(() => NOW, demoState(NOW, kind));

describe('Kinh Mạch: kế hoạch nâng', () => {
  it('×1 nâng đúng một cấp nếu đủ tiền; tổng chi phí = kmCost của cấp đó', () => {
    const p = kmPlan(6, 10, 1e9, 1);
    expect(p).toEqual({ n: 1, cost: kmCost(6) });
  });
  it('×10 bị chặn bởi trần; Tối Đa dừng khi hết tiền', () => {
    expect(kmPlan(6, 10, 1e12, 10).n).toBe(4);
    const exact = kmCost(6) + kmCost(7);
    expect(kmPlan(6, 10, exact, 'max')).toEqual({ n: 2, cost: exact });
    expect(kmPlan(6, 10, exact - 1, 'max').n).toBe(1);
    expect(kmPlan(6, 10, kmCost(6) - 1, 'max')).toEqual({ n: 0, cost: 0 });
    expect(kmPlan(10, 10, 1e12, 'max').n).toBe(0);
  });
  it('hàng Kinh Mạch từ save giữa: 3 tuyến, có tuyến nâng được, cap theo cảnh giới', () => {
    const v = mk('mid').view();
    const rows = kmRows(v, 'max');
    expect(rows.map((r) => r.line)).toEqual(['cong', 'thu', 'menh']);
    expect(rows[0]!.cap).toBe(kmCap(v));
    expect(rows.some((r) => r.plan.n > 0)).toBe(true);
  });
  it('xem trước: chỉ số tăng và lực chiến không giảm; n=0 thì không có xem trước', () => {
    const v = mk('mid').view();
    const pv = kmPreview(v, 'cong', 1)!;
    expect(pv.stat).toBe('atk');
    expect(pv.after).toBeGreaterThan(pv.before);
    expect(pv.dLc).toBeGreaterThanOrEqual(0);
    expect(kmPreview(v, 'cong', 0)).toBeNull();
  });
});

describe('Kinh Mạch: nâng nhiều cấp', () => {
  it('buyKm gửi MỘT lệnh api.km(line, n) và báo số cấp thật', async () => {
    const api = mk('mid');
    const before = api.view().km.cong;
    const r = await buyKm(api, 'cong', 2);
    expect(r).toEqual({ done: 2, err: null });
    expect(api.view().km.cong).toBe(before + 2);
  });
  it('lỗi thì done = 0 và trả mã lỗi; server báo ít cấp hơn thì done theo server; n <= 0 không gọi', async () => {
    const failing = { km: vi.fn().mockResolvedValue({ ok: false, err: 'linh_thach' }) };
    expect(await buyKm(failing as never, 'cong', 5)).toEqual({ done: 0, err: 'linh_thach' });
    expect(failing.km).toHaveBeenCalledTimes(1);
    expect(failing.km).toHaveBeenCalledWith('cong', 5);
    const partial = { km: vi.fn().mockResolvedValue({ ok: true, levels: 3 }) };
    expect(await buyKm(partial as never, 'cong', 5)).toEqual({ done: 3, err: null });
    const none = { km: vi.fn() };
    expect(await buyKm(none as never, 'cong', 0)).toEqual({ done: 0, err: null });
    expect(none.km).not.toHaveBeenCalled();
  });
});

describe('chỉ số theo nhóm', () => {
  it('không mất dòng nào và mỗi dòng chỉ ở một nhóm', () => {
    const rows = statRows(mk('mid').view());
    const g = groupStats(rows);
    expect(g.map((x) => x.id)).toEqual(STAT_GROUPS.map((x) => x.id));
    expect(g.flatMap((x) => x.rows.map(([k]) => k)).sort()).toEqual(rows.map(([k]) => k).sort());
  });
  it('khóa lạ rơi vào nhóm Phụ', () => {
    const g = groupStats([['atk', '1'], ['la', '2']]);
    expect(g.find((x) => x.id === 'misc')!.rows).toEqual([['la', '2']]);
  });
});

describe('Nâng Tối Đa gộp ba tuyến', () => {
  it('không tiêu quá số tiền, không vượt trần, tổng khớp từng tuyến', () => {
    const v = mk('mid').view();
    const g = kmGreedy(v);
    expect(g.cost).toBeLessThanOrEqual(v.linhThach);
    expect(g.total).toBe(g.counts.cong + g.counts.thu + g.counts.menh);
    for (const k of ['cong', 'thu', 'menh'] as const) expect(v.km[k] + g.counts[k]).toBeLessThanOrEqual(kmCap(v));
    expect(g.total).toBeGreaterThan(0);
  });
  it('không đủ tiền cấp rẻ nhất thì không nâng gì; có vô hạn tiền thì lên trần cả ba', () => {
    const v = mk('mid').view();
    expect(kmGreedy({ ...v, linhThach: 0 }).total).toBe(0);
    const rich = kmGreedy({ ...v, linhThach: 1e15 });
    for (const k of ['cong', 'thu', 'menh'] as const) expect(v.km[k] + rich.counts[k]).toBe(kmCap(v));
  });
  it('nâng theo kế hoạch rồi lấy lại view: Linh Thạch giảm đúng chi phí', async () => {
    const api = mk('mid');
    const v = api.view();
    const g = kmGreedy(v);
    for (const k of ['cong', 'thu', 'menh'] as const) await buyKm(api, k, g.counts[k]);
    expect(api.view().linhThach).toBe(v.linhThach - g.cost);
  });
});
