import { describe, expect, it } from 'vitest';
import {
  PVP_C,
  PVP_EPOCH,
  PVP_SEASON_MS,
  PVP_SNAP_VERSION,
  ghostId,
  ghostIndex,
  parsePvpMsg,
  parseSnapshot,
  pvpApply,
  pvpDayOf,
  pvpDefenderDelta,
  pvpDelta,
  pvpEligible,
  pvpMatchReward,
  pvpMatchWinner,
  pvpSeasonEnd,
  pvpSeasonOf,
  pvpSeasonReward,
  pvpSoftReset,
  pvpTier,
  pvpTierIndex,
  snapshotHash,
  type PvpSnapshot,
} from './index';

describe('luận đạo: Đạo Vị', () => {
  it('hạng theo ngưỡng GDD', () => {
    expect([999, 1099, 1100, 1399, 1400, 1699, 1700, 1999, 2000, 3000].map(pvpTierIndex)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
    expect(pvpTier(1500)).toBe('cao');
  });
  it('Elo: ngang nhau ±12, thắng/thua luôn khác 0, ngược dấu', () => {
    expect(pvpDelta(1000, 1000, true)).toBe(12);
    expect(pvpDelta(1000, 1000, false)).toBe(-12);
    expect(pvpDelta(2000, 1000, true)).toBe(1);
    expect(pvpDelta(1000, 2000, false)).toBe(-1);
    expect(pvpDelta(1000, 1000, true, 12)).toBe(6);
    expect(pvpDelta(1000, 1400, true)).toBeGreaterThan(pvpDelta(1000, 1000, true));
  });
  it('phòng thủ nhận nửa, ngược dấu; sàn 0', () => {
    expect(pvpDefenderDelta(12)).toBe(-6);
    expect(pvpDefenderDelta(-11)).toBe(5);
    expect(pvpApply(3, -10)).toEqual({ rating: 0, applied: -3 });
  });
  it('đối thủ hợp lệ trong ±1 hạng; reset mềm; Phân Ảnh id', () => {
    expect(pvpEligible(1050, 1250)).toBe(true);
    expect(pvpEligible(1050, 1450)).toBe(false);
    expect(pvpSoftReset(1400)).toBe(1200);
    expect(pvpSoftReset(800)).toBe(900);
    expect([0, 4].map(ghostId)).toEqual([-1, -5]);
    expect([ghostIndex(-1), ghostIndex(-5), ghostIndex(-6), ghostIndex(0), ghostIndex(7), ghostIndex(-1.5)]).toEqual([0, 4, null, null, null, null]);
  });
  it('hai lượt: thắng 2/2 hoặc tổng HP cao hơn; hòa về phòng thủ', () => {
    expect(pvpMatchWinner([{ atk: 0.1, def: 0, atkWon: true }, { atk: 0.1, def: 0, atkWon: true }])).toBe('attacker');
    expect(pvpMatchWinner([{ atk: 0.9, def: 0, atkWon: true }, { atk: 0, def: 0.3, atkWon: false }])).toBe('attacker');
    expect(pvpMatchWinner([{ atk: 0.2, def: 0, atkWon: true }, { atk: 0, def: 0.5, atkWon: false }])).toBe('defender');
    expect(pvpMatchWinner([{ atk: 0.5, def: 0, atkWon: true }, { atk: 0, def: 0.5, atkWon: false }])).toBe('defender');
    expect(pvpMatchWinner([])).toBe('defender');
  });
});

describe('luận đạo: mùa và thưởng', () => {
  it('mùa 14 ngày từ epoch, ngày UTC', () => {
    expect(pvpSeasonOf(PVP_EPOCH - 1)).toBe(0);
    expect(pvpSeasonOf(PVP_EPOCH)).toBe(0);
    expect(pvpSeasonOf(PVP_EPOCH + PVP_SEASON_MS - 1)).toBe(0);
    expect(pvpSeasonOf(PVP_EPOCH + PVP_SEASON_MS)).toBe(1);
    expect(pvpSeasonEnd(0)).toBe(PVP_EPOCH + PVP_SEASON_MS);
    expect(pvpDayOf(PVP_EPOCH + 86_400_000)).toBe(pvpDayOf(PVP_EPOCH) + 1);
  });
  it('thưởng trận: bot không có Đạo Bài; thắng người ≥ thua', () => {
    expect(pvpMatchReward(true, true, 1000, 1000).daoBai).toBe(0);
    expect(pvpMatchReward(false, false, 1000, 1000).daoBai).toBe(1);
    expect(pvpMatchReward(true, false, 1000, 1000).daoBai).toBe(3);
    expect(pvpMatchReward(true, false, 1200, 1000).daoBai).toBe(4);
  });
  it('thưởng mùa tăng theo hạng, top 3 cộng thêm', () => {
    expect(pvpSeasonReward(1000, 50).daoBai).toBe(20);
    expect(pvpSeasonReward(2100, 50)).toEqual({ daoBai: 160, linhThach: 800, ores: 8 });
    expect(pvpSeasonReward(2100, 3).daoBai).toBe(190);
    expect(pvpSeasonReward(1500, 4).daoBai).toBe(70);
  });
});

describe('luận đạo: snapshot', () => {
  const snap = (): PvpSnapshot => ({
    v: PVP_SNAP_VERSION,
    charId: 7,
    name: 'A',
    path: 'kiem_tu',
    level: 16,
    lc: 100,
    ts: 1,
    build: { id: 'b', stats: { hp: 100, atk: 10 } as never, basic: [], skills: [], tactics: [] },
  });
  it('đọc lại đúng; hash ổn định, đổi khi nội dung đổi', () => {
    const s = snap();
    expect(parseSnapshot(JSON.stringify(s))).toEqual(s);
    expect(snapshotHash(s)).toBe(snapshotHash(snap()));
    expect(snapshotHash({ ...s, level: 17 })).not.toBe(snapshotHash(s));
  });
  it('từ chối version lạ, JSON hỏng, thiếu trường, hp ≤ 0, quá cỡ', () => {
    const s = snap();
    expect(parseSnapshot('{')).toBeNull();
    expect(parseSnapshot(JSON.stringify({ ...s, v: 2 }))).toBeNull();
    expect(parseSnapshot(JSON.stringify({ ...s, name: 5 }))).toBeNull();
    expect(parseSnapshot(JSON.stringify({ ...s, build: { ...s.build, stats: { hp: 0, atk: 1 } } }))).toBeNull();
    expect(parseSnapshot(JSON.stringify({ ...s, build: undefined }))).toBeNull();
    expect(parseSnapshot('x'.repeat(70_000))).toBeNull();
  });
});

describe('luận đạo: giao thức', () => {
  it('nhận tin hợp lệ, bỏ trường thừa', () => {
    expect(parsePvpMsg(PVP_C.STATE, { reqId: 1, extra: 1 })).toEqual({ t: PVP_C.STATE, reqId: 1 });
    expect(parsePvpMsg(PVP_C.LIST, { reqId: 2 })).toEqual({ t: PVP_C.LIST, reqId: 2, refresh: false });
    expect(parsePvpMsg(PVP_C.LIST, { reqId: 2, refresh: true })).toEqual({ t: PVP_C.LIST, reqId: 2, refresh: true });
    expect(parsePvpMsg(PVP_C.ATTACK, { reqId: 3, opp: 42 })).toEqual({ t: PVP_C.ATTACK, reqId: 3, opp: 42 });
    expect(parsePvpMsg(PVP_C.ATTACK, { reqId: 3, opp: -5 })).not.toBeNull();
  });
  it('từ chối sai kiểu/miền', () => {
    const bad: [string, unknown][] = [
      [PVP_C.ATTACK, { reqId: 1 }],
      [PVP_C.ATTACK, { reqId: 1, opp: 0 }],
      [PVP_C.ATTACK, { reqId: 1, opp: -6 }],
      [PVP_C.ATTACK, { reqId: 1, opp: 1.5 }],
      [PVP_C.ATTACK, { reqId: 1, opp: '3' }],
      [PVP_C.ATTACK, { reqId: 1, opp: 2 ** 40 }],
      [PVP_C.ATTACK, { reqId: 1, opp: NaN }],
      [PVP_C.LIST, { reqId: 1, refresh: 'yes' }],
      [PVP_C.STATE, { reqId: -1 }],
      [PVP_C.STATE, { reqId: 2 ** 31 }],
      [PVP_C.STATE, null],
      [PVP_C.STATE, []],
      ['idle.pvp.khac', { reqId: 1 }],
    ];
    for (const [t, p] of bad) expect(parsePvpMsg(t, p), `${t} ${JSON.stringify(p)}`).toBeNull();
  });
});
