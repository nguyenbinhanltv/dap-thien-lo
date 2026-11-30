import { describe, expect, it } from 'vitest';
import { STAGE_PROPS, STAGE_ZONES } from '@dtl/shared';
import { stageDress } from './sandboxRoom';

describe('stageDress: phần phòng được dựng hình theo chế độ', () => {
  it('Sandbox (phòng tập): đủ mọi khu, mọi đạo cụ, có dấu điểm đứng', () => {
    const d = stageDress(true);
    expect(d.zones).toEqual(STAGE_ZONES);
    expect(d.props).toEqual(STAGE_PROPS);
    expect(d.marks).toBe(true);
    expect(d.structs.some((s) => s.id.startsWith('dam_'))).toBe(true);
  });

  it('sân khấu trận (game idle): chỉ còn sàn đấu, bục Ải Chủ, bục Luận Đạo; không dấu phòng tập', () => {
    const d = stageDress(false);
    expect(d.zones.map((z) => z.id).sort()).toEqual(['arena', 'boss', 'stage']);
    expect(d.marks).toBe(false);
    expect(d.props.some((p) => p.id === 'sbx_prop_tru_do_v01' || p.id === 'sbx_prop_coc_tap_v01')).toBe(false);
    expect(d.structs.some((s) => s.id.startsWith('dam_'))).toBe(false);
  });

  it('sân khấu trận giữ vật cảnh (bục Ải Chủ, cổng, đèn đá, tùng, đá); không còn tường bao (dải xa là sương và núi mực của phông)', () => {
    const d = stageDress(false);
    const ids = new Set(d.props.map((p) => p.id));
    for (const id of ['sbx_prop_buc_boss_v01', 'sbx_prop_cong_v01', 'sbx_prop_den_da_v01', 'sbx_prop_tung_v01', 'sbx_prop_da_cum_v01']) expect(ids.has(id), id).toBe(true);
    expect(d.structs.filter((s) => s.id.startsWith('tuong')).length).toBe(0);
    expect(stageDress(true).structs.filter((s) => s.id.startsWith('tuong')).length).toBe(4);
  });
});
