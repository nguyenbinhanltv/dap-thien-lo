import { describe, expect, it } from 'vitest';
import { ACTION_DT, ActionSim, autopilot } from '@dtl/shared';
import { CAP_RETRY_MS, LIVE_RETRY_MS, SETTLE_MARGIN_MS, claimDurMs, retryDelayMs, settleWaitMs, transientErr } from './actionClaim';
import { createLocalIdleApi } from '../../ui/idle/api';

describe('vòng chơi tay: thời lượng báo server', () => {
  it('báo thời gian thật nếu lâu hơn mô phỏng (giữ banner tới đủ giờ), không vượt trần trận', () => {
    expect(claimDurMs(6000, 12_400.7, 180_000)).toBe(12_400);
    expect(claimDurMs(20_000, 19_000, 180_000)).toBe(20_000);
    expect(claimDurMs(20_000, 500_000, 180_000)).toBe(180_000);
  });
  it('chờ tới minDurMs + biên kể từ lúc mở', () => {
    expect(settleWaitMs(12_000, 5_000)).toBe(7_000 + SETTLE_MARGIN_MS);
    expect(settleWaitMs(12_000, 20_000)).toBe(0);
  });
  it('lỗi tạm thời thử lại; run_cap nghỉ lâu hơn run_live', () => {
    expect(transientErr('internal')).toBe(true);
    expect(transientErr('run_token')).toBe(false);
    expect(retryDelayMs('run_cap')).toBe(CAP_RETRY_MS);
    expect(retryDelayMs('run_live')).toBe(LIVE_RETRY_MS);
  });
});

describe('API cục bộ: action.start/finish (mock, cùng hàm thưởng shared)', () => {
  it('mở trận cày, đánh tự lái tới hết, báo kết quả → có thưởng; token dùng một lần', () => {
    const api = createLocalIdleApi(() => 1_000_000);
    const before = api.view().linhThach;
    const o = api.actionStart({ mode: 'farm', stage: 'ai_nk_1', tier: 1 });
    expect(o.ok).toBe(true);
    if (!o.ok) return;
    expect(o.token).toMatch(/^[0-9a-f]{32}$/);
    expect(o.minDurMs).toBeGreaterThan(8000);
    const sim = new ActionSim(o.plan);
    for (let i = 0; i < 30 * 600 && !sim.ended; i++) sim.step(ACTION_DT, autopilot(sim));
    const s = sim.summary;
    const f = api.actionFinish({ token: o.token, won: s.won, kills: s.kills, elites: s.elites, bossKilled: s.bossKilled, durMs: Math.max(s.durMs, o.minDurMs) });
    expect(f.ok).toBe(true);
    if (f.ok && s.kills > 0) {
      expect(f.reward).not.toBeNull();
      expect(api.view().linhThach).toBeGreaterThan(before);
    }
    expect(api.view().farm).toEqual({ stage: 'ai_nk_1', tier: 1 });
    const again = api.actionFinish({ token: o.token, won: false, kills: 0, elites: 0, bossKilled: false, durMs: o.minDurMs });
    expect(again).toEqual({ ok: false, err: 'run_token' });
  });
  it('từ chối báo gian (giết quá kế hoạch) và Ải Chủ chưa đủ Tầng', () => {
    const api = createLocalIdleApi(() => 1_000_000);
    const o = api.actionStart({ mode: 'farm', stage: 'ai_nk_1', tier: 1 });
    if (!o.ok) throw new Error(o.err);
    expect(api.actionFinish({ token: o.token, won: true, kills: 99_999, elites: 0, bossKilled: false, durMs: o.minDurMs })).toEqual({ ok: false, err: 'bad_msg' });
    expect(api.actionStart({ mode: 'boss', stage: 'ai_nk_1', tier: 10 })).toEqual({ ok: false, err: 'tier' });
  });
});
