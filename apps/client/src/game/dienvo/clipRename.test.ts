import { describe, expect, it } from 'vitest';
import CLIP_INFO from '../character/tripoV4Clips.json';
import { CLIP_RENAME_0812, CLIP_RENAME_MARK, migrateClipNames, renameClipKey } from './clipRename';

/** Kho giả đủ `key`/`length` để duyệt ghi chú. */
function mem(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
}

describe('đổi tên clip 08/12: chuyển phần nhớ của Diễn Võ', () => {
  it('mọi tên mới có thật trong thư viện; tên cũ không còn', () => {
    const all = new Set(Object.values((CLIP_INFO as { clips: Record<string, Record<string, unknown>> }).clips).flatMap((m) => Object.keys(m)));
    for (const [from, to] of Object.entries(CLIP_RENAME_0812)) {
      expect(all.has(to), to).toBe(true);
      expect(all.has(from), from).toBe(false);
    }
  });
  it('khóa clip: chỉ chủ mục nhân vật v4, tên có trong bảng', () => {
    expect(renameClipKey('lib:clip:kiem_tu:idle_combat', 'lib:')).toBe('lib:clip:kiem_tu:base_guard');
    expect(renameClipKey('clip:kiem_tu_nu:kt_win')).toBe('clip:kiem_tu_nu:cue_win');
    expect(renameClipKey('clip:mon_soi_xam:attack')).toBeNull();
    expect(renameClipKey('clip:kiem_tu:kt_idle')).toBeNull();
    expect(renameClipKey('lib:skill:kiem_tu:attack', 'lib:')).toBeNull();
  });
  it('lựa chọn, ★/gần đây, ghi chú chuyển một lần; ghi chú tên mới đã có thì giữ', () => {
    const s = mem({
      'dtl.dienvo.sel': JSON.stringify({ kind: 'clip', id: 'attack_2', owner: 'kiem_tu' }),
      'dtl.dienvo.fav': JSON.stringify(['lib:clip:kiem_tu:walk', 'lib:monster:mon_soi_xam', 'lib:clip:kiem_tu_nu:kt_idle_combat']),
      'dtl.dienvo.hist': JSON.stringify(['lib:clip:tuyet_thuc:idle_combat', 'lib:clip:tuyet_thuc:kt_idle_combat']),
      'dtl.dienvo.note.clip:kiem_tu:dodge': 'lướt hơi chậm',
      'dtl.dienvo.note.clip:kiem_tu:hit_light': 'cũ',
      'dtl.dienvo.note.clip:kiem_tu:react_hit': 'mới',
      'dtl.dienvo.note.clip:mon_soi_xam:attack': 'quái',
    });
    expect(migrateClipNames(s)).toBe(7);
    expect(JSON.parse(s.getItem('dtl.dienvo.sel')!)).toEqual({ kind: 'clip', id: 'atk_old_2', owner: 'kiem_tu' });
    expect(JSON.parse(s.getItem('dtl.dienvo.fav')!)).toEqual(['lib:clip:kiem_tu:base_walk', 'lib:monster:mon_soi_xam', 'lib:clip:kiem_tu_nu:base_guard']);
    expect(JSON.parse(s.getItem('dtl.dienvo.hist')!)).toEqual(['lib:clip:tuyet_thuc:base_guard']);
    expect(s.getItem('dtl.dienvo.note.clip:kiem_tu:move_dodge')).toBe('lướt hơi chậm');
    expect(s.getItem('dtl.dienvo.note.clip:kiem_tu:dodge')).toBeNull();
    expect(s.getItem('dtl.dienvo.note.clip:kiem_tu:hit_light')).toBeNull();
    expect(s.getItem('dtl.dienvo.note.clip:kiem_tu:react_hit')).toBe('mới');
    expect(s.getItem('dtl.dienvo.note.clip:mon_soi_xam:attack')).toBe('quái');
    expect(s.getItem(CLIP_RENAME_MARK)).toBe('0812');
    s.setItem('dtl.dienvo.fav', JSON.stringify(['lib:clip:kiem_tu:walk']));
    expect(migrateClipNames(s)).toBe(0); // chỉ một lần
    expect(migrateClipNames(null)).toBe(0);
  });
});
