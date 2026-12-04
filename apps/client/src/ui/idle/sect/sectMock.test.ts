import { describe, expect, it } from 'vitest';
import { SECT_MIN_LEVEL, sectBossOfWeek, sectTargetMilli, sectWeekEnd, sectWeekOf } from '@dtl/shared';
import { createLocalIdleApi } from '../api';
import { demoState } from '../demo';
import { createMockSect, sectMockKind } from './sectMock';

const NOW = 1_700_000_000_000;
const far = () => createLocalIdleApi(() => NOW, demoState(NOW, 'far'));

/** Tông Môn Ải Chủ giả (vòng #C40): cùng hình `SectView` / bảng / trận như server (`apps/server/src/idle/sect.ts`), cùng hàm shared, cùng mã lỗi. */
describe('API cục bộ: Tông Môn giả', () => {
  it('đọc cờ sect=1|run|claim|spent, cờ lạ thì không gắn', () => {
    expect(sectMockKind('1')).toBe('run');
    expect(sectMockKind('claim')).toBe('claim');
    expect(sectMockKind('spent')).toBe('spent');
    expect(sectMockKind(null)).toBeNull();
    expect(sectMockKind('x')).toBeNull();
  });

  it('view dùng boss tuần, hạn tuần, mục tiêu nhóm của shared; cấp dưới 16 thì gate khóa', () => {
    const v = createMockSect(far(), () => NOW).view()!;
    const week = sectWeekOf(NOW);
    expect(v).toMatchObject({ week, boss: sectBossOfWeek(week), weekEndsAt: sectWeekEnd(week), target: sectTargetMilli(v.nActive), gate: { ok: true, minLevel: SECT_MIN_LEVEL } });
    expect(v.total).toBeLessThan(v.target);
    const low = createMockSect(createLocalIdleApi(() => NOW, demoState(NOW, 'mid')), () => NOW).view()!;
    expect(low.gate.ok).toBe(false);
  });

  it('đánh trừ lượt, cộng Công Trạng vào máu chung; hết lượt thì attempts; Nhật Ải Chủ một lần/ngày', async () => {
    const s = createMockSect(far(), () => NOW);
    const v0 = s.view()!;
    const r = await s.hit();
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.battle.kind).toBe('sect');
    expect(r.battle.score).toBe(Math.floor(r.battle.f * 1000));
    const v1 = s.view()!;
    expect(v1.attemptsLeft).toBe(v0.attemptsLeft - 1);
    expect(v1.myScore).toBe(v0.myScore + r.battle.score);
    expect(v1.total).toBe(v0.total + r.battle.score);
    await s.hit();
    expect(await s.hit()).toEqual({ ok: false, err: 'attempts' });
    expect((await s.dayHit()).ok).toBe(true);
    expect(s.view()!.dayDone).toBe(true);
    expect(await s.dayHit()).toEqual({ ok: false, err: 'done' });
  });

  it('đan không có trong túi bị từ chối no_pill; cấp thấp bị gate', async () => {
    expect(await createMockSect(far(), () => NOW).hit(['dan_manh_luc_1'])).toEqual({ ok: false, err: 'no_pill' });
    expect(await createMockSect(createLocalIdleApi(() => NOW, demoState(NOW, 'mid')), () => NOW).hit()).toEqual({ ok: false, err: 'gate' });
  });

  it('claim: nhận thưởng hạ boss + tuần trước một lần, lần hai là nothing', async () => {
    const s = createMockSect(far(), () => NOW, 'claim');
    expect(s.view()).toMatchObject({ killReady: true, weekClaim: { rank: 2 } });
    expect(await s.claim('kill')).toEqual({ ok: true });
    expect(await s.claim('week')).toEqual({ ok: true });
    expect(s.view()).toMatchObject({ killReady: false, killClaimed: true, weekClaim: null });
    expect(await s.claim('kill')).toEqual({ ok: false, err: 'nothing' });
    expect(await s.claim('week')).toEqual({ ok: false, err: 'nothing' });
    expect(await createMockSect(far(), () => NOW).claim('kill')).toEqual({ ok: false, err: 'nothing' });
  });

  it('bảng Công Trạng xếp điểm giảm dần, có dòng của mình khớp hạng trong view', async () => {
    const s = createMockSect(far(), () => NOW);
    await s.loadBoard();
    const rows = s.board();
    expect(rows.map((r) => r.rank)).toEqual(rows.map((_, i) => i + 1));
    expect(rows.every((r, i) => i === 0 || rows[i - 1]!.score >= r.score)).toBe(true);
    expect(rows.find((r) => r.mine)?.rank).toBe(s.view()!.myRank);
  });
});
