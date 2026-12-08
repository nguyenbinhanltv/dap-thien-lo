import { describe, expect, it } from 'vitest';
import { METHODS, PATHS, pathOf } from './index';

// Từ 08/12 chỉ còn một hướng: Kiếm tu (Lâm Thồn là model, `IDLE_MODELS`; xem docs/handbook/idle-design.md). Dữ liệu hướng tu phải giữ đúng bảng cũ của Kiếm tu.
const KIEM_TU = {
  gm: 'kiem',
  art: 'kiem',
  dao: 'kiem',
  tint: 'cff3ff',
  palette: { core: '0a3f5e', body: '2cc7dc', rim: 'f2fdff', accent: 'ffe58a', shadow: '08202e' },
  hit: { sfx: 'crit', gain: 0.18, rate: 1.2, strongOnly: true },
} as const;

describe('hướng tu còn lại (Kiếm tu)', () => {
  it('đúng một hướng, mỗi công pháp thuộc đúng một hướng, thứ tự hướng khớp thứ tự công pháp', () => {
    expect(PATHS.map((p) => p.id)).toEqual(['kiem_tu']);
    expect(PATHS.flatMap((p) => p.methods)).toEqual(METHODS.map((m) => m.id));
  });
  it('Kiếm tu: bí danh GM, tranh đạo, hào quang, màu, tiếng đòn đúng giá trị cũ', () => {
    const p = pathOf('lac_kiem_quyet')!;
    expect({ gm: p.gm, art: p.art, dao: p.dao, tint: p.tint, palette: p.palette, hit: p.hit }).toEqual(KIEM_TU);
  });
  it('khóa lạ và công pháp đã gỡ không ra hướng nào', () => {
    for (const k of [undefined, '', 'bat_dong_kim_than', 'thanh_moc_dan_kinh', 'ho_phap', 'dansu', 'la_hoan_toan', 'tuyet_thuc_quyet']) {
      expect(pathOf(k), String(k)).toBeUndefined();
    }
  });
});
