import { describe, expect, it, vi } from 'vitest';
import { DvFieldCtl, fieldFromQuery, fieldUrl, onReplayStage, selFromQuery } from './field';
import { DEFAULT_SCENARIO, type Scenario } from './scene';

const H = 'http://localhost:5361/?dienvo=1&mute=1&renderer=webgl2';

describe('chế độ sân theo URL', () => {
  it('`?dienvo=1` trơn vào Soi; tham số cảnh cũ vẫn mở Phát lại', () => {
    expect(fieldFromQuery('?dienvo=1&mute=1&auto=a&style=thuymac')).toBe('soi');
    expect(fieldFromQuery('?lab=dienvo&auto=a')).toBe('soi');
    for (const q of ['?dienvo=1&level=20', '?dienvo=1&arena=boss&lab=boss', '?dienvo=1&lab=kiem_tram', '?idle=mock&lab=boss&stage=ai_nk_1&tier=1', '?dienvo=1&crowd=300', '?dienvo=1&path=tuyet_thuc'])
      expect(fieldFromQuery(q)).toBe('replay');
  });
  it('Chơi tay / Biển Quái / GM / field / sel', () => {
    expect(fieldFromQuery('?dienvo=1&arena=action&play=action')).toBe('action');
    expect(fieldFromQuery('?dienvo=1&arena=action&play=horde')).toBe('horde');
    expect(fieldFromQuery('?dienvo=gm')).toBe('replay');
    expect(fieldFromQuery('?dienvo=1&level=20&field=soi')).toBe('soi');
    expect(fieldFromQuery('?dienvo=1&field=replay')).toBe('replay');
    expect(fieldFromQuery('?dienvo=1&sel=skill:kiem_tram')).toBe('soi');
  });
  it('`sel=<loại>:<id>` + owner; sai định dạng/loại lạ = null', () => {
    expect(selFromQuery('?sel=skill:kiem_tram&owner=kiem_tu')).toEqual({ kind: 'skill', id: 'kiem_tram', owner: 'kiem_tu' });
    expect(selFromQuery('?sel=boss:ai_nk_1:1')).toEqual({ kind: 'boss', id: 'ai_nk_1:1' });
    for (const q of ['', '?sel=skill', '?sel=skill:', '?sel=:x', '?sel=scene:dummy', '?sel=lol:x']) expect(selFromQuery(q)).toBeNull();
  });
});

describe('URL của từng chế độ (link chia sẻ, đổi chế độ khác sân khấu)', () => {
  const s: Scenario = { ...DEFAULT_SCENARIO, arena: 'boss', stage: 'ai_nk_2', tier: 3 };
  it('Soi: bỏ tham số cảnh, ghi sel/owner, giữ renderer; mở lại đúng lựa chọn', () => {
    const u = fieldUrl(`${H}&arena=boss&lab=boss&level=20&play=action`, 'soi', s, { kind: 'skill', id: 'kiem_tram', owner: 'kiem_tu' });
    const q = new URL(u).search;
    expect(q).not.toMatch(/arena=|lab=|level=|play=/);
    expect(q).toContain('renderer=webgl2');
    expect(fieldFromQuery(q)).toBe('soi');
    expect(selFromQuery(q)).toEqual({ kind: 'skill', id: 'kiem_tram', owner: 'kiem_tu' });
    // không có lựa chọn: field=soi
    expect(fieldFromQuery(new URL(fieldUrl(H, 'soi', s, null)).search)).toBe('soi');
  });
  it('Phát lại: kịch bản (Chơi tay → Hình nộm), không còn sel', () => {
    const q = new URL(fieldUrl(`${H}&sel=char:kiem_tu`, 'replay', s, null)).search;
    expect(q).toContain('arena=boss');
    expect(q).not.toContain('sel=');
    expect(fieldFromQuery(q)).toBe('replay');
    expect(new URL(fieldUrl(H, 'replay', { ...s, arena: 'action' }, null)).searchParams.get('arena')).toBe('dummy');
  });
  it('Chơi tay / Biển Quái', () => {
    expect(fieldFromQuery(new URL(fieldUrl(H, 'action', s, null)).search)).toBe('action');
    expect(fieldFromQuery(new URL(fieldUrl(H, 'horde', s, null)).search)).toBe('horde');
  });
});

describe('DvFieldCtl', () => {
  it('Soi ↔ Phát lại đổi tại chỗ; sang Biển Quái thì tải trang; markReplay không dựng lại', () => {
    const swap = vi.fn();
    const navigate = vi.fn();
    vi.stubGlobal('location', { href: H });
    const c = new DvFieldCtl('soi', { swap, scenario: () => DEFAULT_SCENARIO, navigate });
    const seen: string[] = [];
    c.onChange(() => seen.push(c.mode));
    c.set('replay');
    expect(swap).toHaveBeenLastCalledWith('replay', true);
    c.set('soi');
    expect(swap).toHaveBeenLastCalledWith('soi', true);
    c.markReplay();
    expect(swap).toHaveBeenLastCalledWith('replay', false);
    c.markReplay(); // đã ở Phát lại: không làm gì
    expect(swap).toHaveBeenCalledTimes(3);
    expect(seen).toEqual(['replay', 'soi', 'replay']);
    c.set('horde');
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(fieldFromQuery(new URL(navigate.mock.calls[0]![0] as string).search)).toBe('horde');
    expect(c.mode).toBe('replay');
    expect(onReplayStage('action')).toBe(false);
    vi.unstubAllGlobals();
  });
});
