import { describe, expect, it } from 'vitest';
import { createLocalIdleApi } from './api';
import { demoState } from './demo';
import { IDLE_DATA } from './model';
import { bossCards, bossLcOf, hiddenBosses, readyBosses, rewardParts, sourcesOfOre, sourcesOfShard } from './challenge';

const NOW = 1_700_000_000_000;
const view = (kind: 'new' | 'mid' | 'ready') => createLocalIdleApi(() => NOW, demoState(NOW, kind)).view();

describe('Thiên Thử: thẻ Ải Chủ', () => {
  it('save mẫu `ready` (vòng #C5): có thẻ sẵn sàng, Luyện Đan đã mở và túi có đan để hàng chọn đan hiện', () => {
    const v = view('ready');
    expect(readyBosses(v)).toBeGreaterThan(0);
    expect(v.alch?.unlocked).toBe(true);
    expect(Object.values(v.bag ?? {}).some((n) => n > 0)).toBe(true);
  });
  it('chỉ liệt kê Ải Chủ của Ải đã mở, theo thứ tự Ải rồi Tầng; đếm số bị ẩn', () => {
    const v = view('mid');
    const cards = bossCards(v);
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.every((c) => c.open)).toBe(true);
    const keys = cards.map((c) => c.stage.realm * 1000 + c.stage.order);
    expect(keys).toEqual([...keys].sort((a, b) => a - b));
    expect(cards.length + hiddenBosses(v)).toBe(IDLE_DATA.bosses.length);
    expect(hiddenBosses(v)).toBeGreaterThan(0);
  });
  it('trạng thái: đã hạ → done, đủ Tầng cổng → ready, còn lại chưa; ready không gồm done', () => {
    const v = view('mid');
    const cards = bossCards(v);
    const ready = cards.filter((c) => c.ready);
    expect(ready.length).toBe(readyBosses(v));
    for (const c of cards) {
      expect(c.done).toBe(v.bossDone.includes(c.boss.id));
      if (c.ready) expect(c.done).toBe(false);
      if (c.done) expect(c.ready).toBe(false);
    }
    const first = cards.find((c) => c.stage.id === 'ai_nk_3' && !c.done)!;
    expect(first.ready).toBe(true);
    const noClear = bossCards({ ...v, best: { ...v.best, ai_nk_3: 1 } }).find((c) => c.boss.id === first.boss.id)!;
    expect(noClear.ready).toBe(false);
  });
  it('lực chiến đề xuất chỉ có khi server cấp view.bossLc', () => {
    const v = view('mid');
    const id = bossCards(v)[0]!.boss.id;
    expect(bossLcOf(v, id)).toBeUndefined();
    expect(bossLcOf({ ...v, bossLc: { [id]: 36100 } } as never, id)).toBe(36100);
    expect(bossLcOf({ ...v, bossLc: { [id]: 0 } } as never, id)).toBeUndefined();
    expect(bossCards({ ...v, bossLc: { [id]: 5 } } as never)[0]!.lc).toBe(5);
  });
  it('tóm tắt thưởng lần đầu', () => {
    const r = rewardParts({ tuVi: 5, linhThach: 7, ores: { kt_thanh_mach: [1, 2] }, shards: { a: 0.5, b: 0.1 } });
    expect(r).toEqual({ tuVi: 5, linhThach: 7, ores: ['kt_thanh_mach'], shards: 2 });
    expect(rewardParts({})).toEqual({ tuVi: 0, linhThach: 0, ores: [], shards: 0 });
  });
});

describe('Cách Lấy: nguồn Khoáng và mảnh Đồ Phổ', () => {
  it('Khoáng Thanh Mạch rơi ở các Ải Ngưng Khí; Ải mở xếp trước Ải khóa', () => {
    const v = view('mid');
    const src = sourcesOfOre(v, 'kt_thanh_mach');
    expect(src.length).toBeGreaterThan(0);
    expect(src.every((s) => s.stage.reward.ores && 'kt_thanh_mach' in s.stage.reward.ores)).toBe(true);
    const firstLocked = src.findIndex((s) => !s.open);
    if (firstLocked >= 0) expect(src.slice(firstLocked).every((s) => !s.open)).toBe(true);
    expect(sourcesOfOre(v, 'khong_co')).toEqual([]);
  });
  it('mảnh Đồ Phổ: xác suất > 0, mở trước, xác suất cao trước trong nhóm mở', () => {
    const v = view('mid');
    const bp = IDLE_DATA.stages.flatMap((s) => Object.keys(s.reward.shards ?? {}))[0];
    if (!bp) return;
    const src = sourcesOfShard(v, bp);
    expect(src.length).toBeGreaterThan(0);
    expect(src.every((s) => (s.chance ?? 0) > 0)).toBe(true);
    const open = src.filter((s) => s.open).map((s) => s.chance!);
    expect(open).toEqual([...open].sort((a, b) => b - a));
  });
});
