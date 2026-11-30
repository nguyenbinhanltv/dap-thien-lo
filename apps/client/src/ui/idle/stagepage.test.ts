import { describe, expect, it } from 'vitest';
import { createLocalIdleApi } from './api';
import { demoState } from './demo';
import { IDLE_STAGES } from './model';
import { AUTO_PUSH, MILESTONE_TIERS, autoPushStep, claimableCount, defaultRealm, homeBoss, milestoneRows, pushCeiling, realmChips, stageNodes } from './stagepage';

const NOW = 1_700_000_000_000;
const view = (kind: 'new' | 'mid') => createLocalIdleApi(() => NOW, demoState(NOW, kind)).view();

describe('Chọn Ải: chip và nút', () => {
  it('chip cảnh giới: cảnh giới đầu mở, cảnh giới cuối khóa với save giữa', () => {
    const c = realmChips(view('mid'));
    expect(c.length).toBeGreaterThan(1);
    expect(c[0]!.open).toBe(true);
    expect(c[c.length - 1]!.open).toBe(false);
    expect(c.flatMap((x) => x.stages.map((s) => s.id)).sort()).toEqual(IDLE_STAGES.map((s) => s.id).sort());
  });
  it('nút Ải: thứ tự theo order, đánh dấu Ải đang cày, Ải khóa có needs', () => {
    const v = view('mid');
    const nodes = stageNodes(v, 0);
    expect(nodes.map((n) => n.stage.order)).toEqual([...nodes.map((n) => n.stage.order)].sort((a, b) => a - b));
    expect(nodes.find((n) => n.current)?.stage.id).toBe(v.farm?.stage);
    const locked = nodes.find((n) => !n.open);
    expect(locked?.needs).toBeTruthy();
  });
  it('cảnh giới mở sẵn: cảnh giới của Ải đang cày', () => {
    const v = view('mid');
    expect(defaultRealm(v)).toBe(IDLE_STAGES.find((s) => s.id === v.farm?.stage)!.realm);
    expect(defaultRealm({ ...v, farm: null })).toBeGreaterThanOrEqual(0);
  });
});

describe('Mốc Thưởng và Ải Chủ', () => {
  it('mốc theo Tầng đã thắng; mốc Chủ theo bossDone; đếm mốc nhận được', () => {
    const v = view('mid');
    const stage = IDLE_STAGES.find((s) => s.id === 'ai_nk_1')!;
    const rows = milestoneRows(v, stage, []);
    expect(rows.filter((r) => !r.boss).map((r) => r.tier)).toEqual(MILESTONE_TIERS.filter((t) => t <= stage.tiers));
    expect(rows.find((r) => r.tier === 5)?.reached).toBe(true);
    expect(rows.find((r) => r.tier === 15)?.reached).toBe(false);
    expect(claimableCount(rows)).toBeGreaterThan(0);
    const claimed = milestoneRows(v, stage, [5, 10]);
    expect(claimed.find((r) => r.tier === 5)?.claimed).toBe(true);
    expect(claimableCount(claimed)).toBeLessThan(claimableCount(rows));
  });
  it('Ải Chủ kế tiếp: save giữa ở ai_nk_3 thách được; chưa thắng Tầng cổng thì chưa sẵn sàng', () => {
    const v = view('mid');
    const h = homeBoss(v, 'ai_nk_3');
    expect(h).not.toBeNull();
    expect(h!.ready).toBe(true);
    expect(homeBoss({ ...v, best: { ...v.best, ai_nk_3: 3 } }, 'ai_nk_3')!.ready).toBe(false);
    expect(homeBoss(v, undefined)).toBeNull();
  });
});

describe('Tự Đẩy Tầng (đặc tả cho server)', () => {
  const s0 = { tier: 4, win: 0, lose: 0 };
  it('thắng liên tiếp 3 → lên 1 Tầng, reset chuỗi', () => {
    let s = s0;
    for (let i = 0; i < AUTO_PUSH.up - 1; i++) s = autoPushStep(s, true, 10);
    expect(s.tier).toBe(4);
    s = autoPushStep(s, true, 10);
    expect(s).toEqual({ tier: 5, win: 0, lose: 0 });
  });
  it('không vượt trần', () => {
    const s = autoPushStep({ tier: 10, win: 2, lose: 0 }, true, 10);
    expect(s.tier).toBe(10);
  });
  it('thua liên tiếp 2 → lùi 1 Tầng, không dưới 1; một trận thắng chen vào thì reset chuỗi thua', () => {
    let s = autoPushStep({ tier: 4, win: 0, lose: 0 }, false, 10);
    expect(s.tier).toBe(4);
    s = autoPushStep(s, false, 10);
    expect(s.tier).toBe(3);
    expect(autoPushStep({ tier: 1, win: 0, lose: 1 }, false, 10).tier).toBe(1);
    expect(autoPushStep({ tier: 4, win: 0, lose: 1 }, true, 10).lose).toBe(0);
  });
  it('trần cày: thắng tới đâu + 1, chặn ở cổng Ải Chủ chưa hạ', () => {
    const v = view('mid');
    const st = IDLE_STAGES.find((s) => s.id === 'ai_nk_3')!;
    expect(pushCeiling({ ...v, best: { ...v.best, ai_nk_3: 4 }, bossDone: [] }, st)).toBe(5);
    expect(pushCeiling({ ...v, best: { ...v.best, ai_nk_3: 10 }, bossDone: [] }, st)).toBeLessThanOrEqual(10);
  });
});
