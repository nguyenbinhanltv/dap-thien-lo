import { describe, expect, it } from 'vitest';
import { IDLE_GM_CMDS } from '@dtl/shared';
import { GM_CMDS, GM_CMD_NAMES, gmValidate } from './gm';

describe('lệnh GM phòng tập', () => {
  it('khớp đúng danh sách lệnh của giao thức', () => {
    expect([...GM_CMD_NAMES].sort()).toEqual([...IDLE_GM_CMDS].sort());
  });
  it('kiểm tham số: khoảng n và id bắt buộc', () => {
    const lv = GM_CMDS.find((c) => c.cmd === 'level')!;
    expect(gmValidate(lv, 30, '')).toBeNull();
    expect(gmValidate(lv, 48, '')).toBe('n_range');
    expect(gmValidate(lv, 0, '')).toBe('n_range');
    expect(gmValidate(lv, 1.5, '')).toBe('n_range');
    const ore = GM_CMDS.find((c) => c.cmd === 'ore')!;
    expect(gmValidate(ore, 10, '')).toBe('id_required');
    expect(gmValidate(ore, 10, 'kt_thanh_mach')).toBeNull();
  });
});
