import { describe, expect, it } from 'vitest';
import { createLocalIdleApi } from './api';
import { demoState } from './demo';
import { diffToasts, fromLegacyTab, oreMeter, shellFlags, tabDots, tabLock } from './shell';

const NOW = 1_700_000_000_000;
const view = (kind: 'new' | 'mid') => createLocalIdleApi(() => NOW, demoState(NOW, kind)).view();
const text = (k: string) => 'toast.' + k;

describe('vỏ HUD idle: cờ và khóa', () => {
  it('save mẫu giữa: đủ Linh Thạch Kinh Mạch, đủ Khoáng luyện, có Ải Chủ thách được', () => {
    const f = shellFlags(view('mid'));
    expect(f).toEqual({ km: true, forge: true, boss: true });
    const d = tabDots(f);
    expect(d.cultivate && d.forge && d.challenge).toBe(true);
    expect(d.trial).toBe(false);
    expect(d.shop).toBe(false);
  });
  it('thanh Khoáng: có Khoáng của cảnh giới, need > 0, ready khớp cờ forge', () => {
    const v = view('mid');
    const m = oreMeter(v);
    expect(m).not.toBeNull();
    expect(m!.need).toBeGreaterThan(0);
    expect(m!.ore).toBe('kt_thanh_mach');
    expect(m!.ready).toBe(shellFlags(v).forge);
  });
  it('không đủ Khoáng thì thanh chưa sẵn sàng và cờ forge tắt', () => {
    const v = { ...view('mid'), ores: {} as Record<string, number> };
    expect(oreMeter(v)?.ready).toBe(false);
    expect(shellFlags(v).forge).toBe(false);
  });
  it('Thiên Thử khóa tới cấp 16; Bảo Các khóa tới khi qua Ải đầu', () => {
    const mid = view('mid');
    expect(tabLock('challenge', mid)).toEqual({ reason: 'level', n: 16 });
    expect(tabLock('challenge', { ...mid, level: 16 })).toBeNull();
    expect(tabLock('shop', mid)).toBeNull();
    expect(tabLock('shop', view('new'))).toEqual({ reason: 'stage1' });
    expect(tabLock('cultivate', view('new'))).toBeNull();
    expect(tabLock('forge', view('new'))).toBeNull();
    expect(tabLock('trial', view('new'))).toBeNull();
  });
});

describe('toast theo biến động cờ', () => {
  const off = { km: false, forge: false, boss: false };
  it('lần đầu: chỉ nhắc MỘT việc, Luyện Bảo ưu tiên cao nhất', () => {
    expect(diffToasts(null, { km: true, forge: true, boss: true }, text).map((x) => x.key)).toEqual(['forge']);
    expect(diffToasts(null, { km: true, forge: false, boss: true }, text).map((x) => x.key)).toEqual(['boss']);
    expect(diffToasts(null, off, text)).toEqual([]);
  });
  it('chỉ phát cờ vừa chuyển tắt → bật', () => {
    expect(diffToasts(off, { ...off, forge: true }, text).map((x) => x.key)).toEqual(['forge']);
    expect(diffToasts({ ...off, forge: true }, { ...off, forge: true, km: true }, text).map((x) => x.key)).toEqual(['km']);
  });
  it('cờ giữ nguyên hoặc tắt thì không toast', () => {
    expect(diffToasts({ km: true, forge: true, boss: true }, { km: true, forge: true, boss: true }, text)).toEqual([]);
    expect(diffToasts({ km: true, forge: true, boss: true }, off, text)).toEqual([]);
  });
  it('nhãn lấy từ hàm text theo khóa', () => {
    expect(diffToasts(null, { ...off, boss: true }, text)[0]?.text).toBe('toast.boss');
  });
});

describe('tab cũ → tab mới', () => {
  it('ánh xạ ?tab= của trang xem', () => {
    expect(fromLegacyTab('upgrade')).toEqual({ tab: 'cultivate', sub: 'up' });
    expect(fromLegacyTab('build')).toEqual({ tab: 'cultivate', sub: 'build' });
    expect(fromLegacyTab('forge')).toEqual({ tab: 'forge' });
    expect(fromLegacyTab('stage')).toEqual({ tab: 'trial', page: 'stage' });
    expect(fromLegacyTab('arena')).toEqual({ tab: 'challenge' });
  });
});
