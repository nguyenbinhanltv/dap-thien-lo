import { describe, expect, it } from 'vitest';
import { IDLE_C, parseIdleMsg } from '../idle/protocol';
import { ACTION_BONUS, ACTION_GRACE_MS, ACTION_MAX_CYCLES, actionFarmReward, checkActionClaim, type ActionRunRef } from './reward';

const run: ActionRunRef = { mode: 'farm', total: 30, elites: 2, minDurMs: 12_500, maxSec: 180, startedAt: 1_000_000 };
const claim = { won: true, kills: 30, elites: 2, bossKilled: false, durMs: 20_000 };

describe('action: giao thức chơi tay', () => {
  it('action.start: farm|boss, Ải/Tầng, đan chỉ cho boss, cờ low', () => {
    expect(parseIdleMsg(IDLE_C.ACTION_START, { reqId: 1, mode: 'farm', stage: 'ai_nk_1', tier: 1 })).toEqual({ t: IDLE_C.ACTION_START, reqId: 1, mode: 'farm', stage: 'ai_nk_1', tier: 1 });
    expect(parseIdleMsg(IDLE_C.ACTION_START, { reqId: 1, mode: 'boss', stage: 'ai_nk_1', tier: 10, pills: ['dan_a'], low: true })).toEqual({
      t: IDLE_C.ACTION_START,
      reqId: 1,
      mode: 'boss',
      stage: 'ai_nk_1',
      tier: 10,
      pills: ['dan_a'],
      low: true,
    });
    for (const p of [
      { reqId: 1, mode: 'pvp', stage: 'ai_nk_1', tier: 1 },
      { reqId: 1, mode: 'farm', stage: '../x', tier: 1 },
      { reqId: 1, mode: 'farm', stage: 'ai_nk_1', tier: 0 },
      { reqId: 1, mode: 'farm', stage: 'ai_nk_1', tier: 1, pills: ['dan_a'] },
      { reqId: 1, mode: 'farm', stage: 'ai_nk_1', tier: 1, low: 'yes' },
    ])
      expect(parseIdleMsg(IDLE_C.ACTION_START, p), JSON.stringify(p)).toBeNull();
  });

  it('action.finish: token hex 32, số nguyên trong miền, cờ boolean', () => {
    const ok = { reqId: 2, token: 'a'.repeat(32), won: true, kills: 5, elites: 0, bossKilled: false, durMs: 9000 };
    expect(parseIdleMsg(IDLE_C.ACTION_FINISH, { ...ok, reward: { linhThach: 1e9 } })).toEqual({ t: IDLE_C.ACTION_FINISH, ...ok });
    for (const bad of [{ token: 'A'.repeat(32) }, { token: 'a'.repeat(31) }, { token: { $ne: 1 } }, { kills: -1 }, { kills: 1.5 }, { kills: 1e9 }, { durMs: -5 }, { won: 1 }, { bossKilled: 'no' }, { elites: undefined }])
      expect(parseIdleMsg(IDLE_C.ACTION_FINISH, { ...ok, ...bad }), JSON.stringify(bad)).toBeNull();
  });
});

describe('action: kiểm kết quả client báo', () => {
  const now = run.startedAt + 30_000;
  it('hợp lệ', () => {
    expect(checkActionClaim(run, claim, now)).toBeNull();
    expect(checkActionClaim(run, { ...claim, won: false, kills: 10, elites: 1 }, now)).toBeNull();
  });
  it('số vô lý → bad_msg', () => {
    expect(checkActionClaim(run, { ...claim, kills: 31 }, now)).toBe('bad_msg');
    expect(checkActionClaim(run, { ...claim, elites: 3 }, now)).toBe('bad_msg');
    expect(checkActionClaim(run, { ...claim, won: true, kills: 29 }, now)).toBe('bad_msg');
    expect(checkActionClaim(run, { ...claim, bossKilled: true }, now)).toBe('bad_msg');
    expect(checkActionClaim({ ...run, mode: 'boss', total: 1, elites: 0 }, { ...claim, kills: 1, elites: 0, bossKilled: false }, now)).toBe('bad_msg');
    expect(checkActionClaim(run, { ...claim, durMs: 181_001 + 1000 }, now + 600_000)).toBe('bad_msg');
  });
  it('quá nhanh / đồng hồ chưa trôi đủ → run_fast; quá hạn → run_token', () => {
    expect(checkActionClaim(run, { ...claim, durMs: 12_499 }, now)).toBe('run_fast');
    expect(checkActionClaim(run, { ...claim, durMs: 40_000 }, run.startedAt + 35_000)).toBe('run_fast');
    expect(checkActionClaim(run, claim, run.startedAt + 180_000 + ACTION_GRACE_MS + 1)).toBe('run_token');
  });
  it('thưởng cày theo tỉ lệ giết, nhân ACTION_BONUS', () => {
    expect(actionFarmReward(15, 30)).toEqual({ times: 0.5, scaleMul: ACTION_BONUS });
    expect(actionFarmReward(40, 30).times).toBe(1);
    expect(actionFarmReward(0, 0).times).toBe(0);
    // Trần thời gian thực: trận xong sau nửa chu kỳ cày idle chỉ nhận nửa thưởng.
    expect(actionFarmReward(30, 30, 10_000, 20_000).times).toBe(0.5);
    // Trận dài hơn một chu kỳ (bầy quái) được trả theo thời gian, trần ACTION_MAX_CYCLES; giết một nửa thì nửa phần đó.
    expect(actionFarmReward(30, 30, 30_000, 20_000).times).toBe(1.5);
    expect(actionFarmReward(30, 30, 100_000, 20_000).times).toBe(ACTION_MAX_CYCLES);
    expect(actionFarmReward(15, 30, 60_000, 20_000).times).toBe(ACTION_MAX_CYCLES / 2);
  });
});
