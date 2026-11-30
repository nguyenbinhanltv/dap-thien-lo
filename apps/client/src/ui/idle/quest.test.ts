import { describe, expect, it } from 'vitest';
import { QUEST_DEFS } from '@dtl/shared';
import { questLabel, questResets } from './quest';

describe('Nhật Khóa UI', () => {
  it('mọi sự kiện nhiệm vụ đều có nhãn i18n (không lộ khóa thô)', () => {
    for (const d of QUEST_DEFS) expect(questLabel(d)).not.toMatch(/^idle\./);
    expect(questLabel({ event: 'farm_win', target: 10 })).toContain('10');
  });
  it('đếm ngược không âm', () => {
    expect(questResets(1000, 5000)).not.toMatch(/-/);
  });
});
