import { describe, expect, it } from 'vitest';
import { newCharState } from './economy';
import { PVP_EPOCH } from './pvp/season';
import { QUEST_DAY_MS, QUEST_DEFS, newQuestState, questChestNeed, questClaim, questCurrent, questDayOf, questEvent, questPick, questView, questWeekOf } from './quest';

const DATA = {
  stages: [{ id: 'ai_nk_1', realm: 0, order: 1, tiers: 20, rewardGrowth: 1.05, reward: { linhThach: 3 } }],
} as never;
const T0 = PVP_EPOCH + 3 * QUEST_DAY_MS + 1000;

describe('Nhật Khóa / Tuần Khóa', () => {
  it('chọn xác định, đủ 3 nhiệm vụ khác nhau, tôn trọng cấp tối thiểu', () => {
    const a = questPick('daily', 3, 7, 1);
    expect(a.map((q) => q.id)).toEqual(questPick('daily', 3, 7, 1).map((q) => q.id));
    expect(new Set(a.map((q) => q.id)).size).toBe(3);
    expect(a.every((q) => q.minLevel <= 1)).toBe(true);
    for (const kind of ['daily', 'weekly'] as const) for (let lv = 1; lv <= 47; lv++) expect(questPick(kind, 5, 1, lv)).toHaveLength(3);
    expect(QUEST_DEFS.every((q) => q.target > 0)).toBe(true);
  });

  it('tiến độ chỉ tăng bằng sự kiện, chặn ở mục tiêu, sang ngày thì reset ngày nhưng giữ tuần', () => {
    const st = newCharState('kiem_tu', T0);
    st.level = 20;
    const picked = questPick('daily', questDayOf(T0), 1, 20);
    const def = picked[0]!;
    expect(questEvent(st, 1, T0, def.event, 1000)).toBe(true);
    expect(questView(DATA, st, 1, T0).daily.quests.find((r) => r.id === def.id)?.progress).toBe(def.target);
    expect(questEvent(st, 1, T0, 'farm_win', 0)).toBe(false);
    const nextDay = T0 + QUEST_DAY_MS;
    const v = questView(DATA, st, 1, nextDay);
    expect(v.daily.quests.every((r) => r.progress === 0)).toBe(true);
    expect(questWeekOf(nextDay)).toBe(questWeekOf(T0));
  });

  it('rương: cần đủ điểm, nhận một lần, trả Tín Vật/Linh Thạch; đồng hồ lùi không mở lại', () => {
    const st = newCharState('kiem_tu', T0);
    st.level = 20;
    expect(questClaim(st, DATA, 1, T0, 'daily', 1)).toBe('q_unmet');
    expect(questClaim(st, DATA, 1, T0, 'daily', 9)).toBe('q_bad');
    for (const d of questPick('daily', questDayOf(T0), 1, 20)) questEvent(st, 1, T0, d.event, 1000);
    expect(questChestNeed('daily', 3)).toBe(60);
    expect(questClaim(st, DATA, 1, T0, 'daily', 1)).toBe('ok');
    expect(questClaim(st, DATA, 1, T0, 'daily', 1)).toBe('q_claimed');
    expect(questClaim(st, DATA, 1, T0, 'daily', 2)).toBe('ok');
    expect(questClaim(st, DATA, 1, T0, 'daily', 3)).toBe('ok');
    expect(st.bag?.tin_vat).toBe(4);
    expect(st.tickets).toBe(1);
    expect(st.linhThach).toBeGreaterThan(0);
    // lùi đồng hồ về ngày trước: kỳ không bị mở lại (rương vẫn đã nhận)
    expect(questClaim(st, DATA, 1, T0 - QUEST_DAY_MS, 'daily', 1)).toBe('q_claimed');
    expect(questCurrent(st, T0 - QUEST_DAY_MS).dc).toEqual([1, 2, 3]);
    expect(newQuestState(T0).day).toBe(questDayOf(T0));
  });
});
