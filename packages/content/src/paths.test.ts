import { describe, expect, it } from 'vitest';
import { methodOfVoice, poseIdsFor, voiceOf } from '@dtl/shared';
import { METHODS, PATHS, pathOf } from './index';

// Từ 01/12 chỉ còn hai hướng: Kiếm tu và Lâm Thồn (xem docs/handbook/idle-design.md). Dữ liệu hướng tu phải giữ đúng bảng cũ của Kiếm tu.
const KIEM_TU = {
  voice: 'kt',
  gm: 'kiem',
  art: 'kiem',
  dao: 'kiem',
  tint: 'cff3ff',
  palette: { core: '0a3f5e', body: '2cc7dc', rim: 'f2fdff', accent: 'ffe58a', shadow: '08202e' },
  hit: { sfx: 'crit', gain: 0.18, rate: 1.2, strongOnly: true },
} as const;

describe('hướng tu còn lại (Kiếm tu + Lâm Thồn)', () => {
  it('đúng hai hướng, mỗi công pháp thuộc đúng một hướng, thứ tự hướng khớp thứ tự công pháp', () => {
    expect(PATHS.map((p) => p.id)).toEqual(['kiem_tu', 'tuyet_thuc']);
    expect(PATHS.flatMap((p) => p.methods)).toEqual(METHODS.map((m) => m.id));
  });
  it('Kiếm tu: giọng động tác, bí danh GM, tranh đạo, hào quang, màu, tiếng đòn đúng giá trị cũ', () => {
    const p = pathOf('lac_kiem_quyet')!;
    expect({ voice: p.voice, gm: p.gm, art: p.art, dao: p.dao, tint: p.tint, palette: p.palette, hit: p.hit }).toEqual(KIEM_TU);
    expect(voiceOf('lac_kiem_quyet')).toBe('kt');
    expect(methodOfVoice('kt')).toBe('lac_kiem_quyet');
  });
  it('khóa lạ và công pháp đã gỡ không ra hướng nào (rơi về giọng/đạo Kiếm tu)', () => {
    for (const k of [undefined, '', 'bat_dong_kim_than', 'thanh_moc_dan_kinh', 'ho_phap', 'dansu', 'la_hoan_toan']) {
      expect(pathOf(k), String(k)).toBeUndefined();
      expect(voiceOf(k)).toBe('kt');
    }
  });
  it('danh sách pose sinh đủ: một giọng', () => {
    expect(poseIdsFor('phi_kiem', 3)).toEqual(['phi_kiem', 'phi_kiem_2', 'phi_kiem_3']);
  });
});
