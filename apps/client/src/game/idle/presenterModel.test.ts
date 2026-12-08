import { describe, expect, it, vi } from 'vitest';

// stagePresenter kéo theo mô-đun đọc localStorage lúc nạp (âm thanh, cài đặt): môi trường node không có, cấp kho nhớ tạm trước mọi import
vi.hoisted(() => {
  if (typeof globalThis.localStorage !== 'undefined') return;
  const m = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    get length() {
      return m.size;
    },
  };
});

import { StagePresenter } from './stagePresenter';

// Lâm Thồn chỉ là model (08/12): khóa model của mình/đối thủ theo thứ tự liveModel (hub, trận chơi tay) → match.model → myModel.
type Ctx = {
  meIdx: number;
  match: { model?: string; pvp?: { oppModel?: string; oppGender?: string } };
  liveModel: (() => string | undefined) | null;
  myModel: (() => string | undefined) | null;
  eng: { me(): { g?: string } | undefined };
  modelOf(idx: number): string | undefined;
};
const P = StagePresenter.prototype as unknown as { modelOf(this: Ctx, i: number): string | undefined; gOf(this: Ctx, i: number): string };
const ctx = (o: Partial<Ctx>): Ctx => {
  const c = { meIdx: 0, match: {}, liveModel: null, myModel: null, eng: { me: () => ({ g: 'm' }) }, ...o } as Ctx;
  c.modelOf = (i) => P.modelOf.call(c, i);
  return c;
};

describe('StagePresenter model Lâm Thồn', () => {
  it('trận mang model lam_thon → khóa lt; không có thì theo hub (myModel), mặc định giới của mình', () => {
    expect(P.gOf.call(ctx({ match: { model: 'lam_thon' } }), 0)).toBe('lt');
    expect(P.gOf.call(ctx({ myModel: () => 'lam_thon' }), 0)).toBe('lt');
    expect(P.gOf.call(ctx({}), 0)).toBe('m');
    expect(P.gOf.call(ctx({ eng: { me: () => ({ g: 'f' }) } }), 0)).toBe('f');
  });
  it('liveModel (trận chơi tay của hub) thắng model lúc mở trận: đổi hình giữa trận đổi ngay, cả hai chiều', () => {
    expect(P.gOf.call(ctx({ match: { model: 'kiem_tu' }, liveModel: () => 'lam_thon' }), 0)).toBe('lt');
    expect(P.gOf.call(ctx({ match: { model: 'lam_thon' }, liveModel: () => 'kiem_tu' }), 0)).toBe('m');
    // chưa có view hub: về model của trận
    expect(P.gOf.call(ctx({ match: { model: 'lam_thon' }, liveModel: () => undefined }), 0)).toBe('lt');
  });
  it('đối thủ Luận Đạo theo snapshot, không theo model của mình', () => {
    const c = ctx({ match: { model: 'lam_thon', pvp: { oppModel: 'kiem_tu', oppGender: 'f' } }, liveModel: () => 'lam_thon' });
    expect(P.gOf.call(c, 1)).toBe('f');
    expect(P.gOf.call(ctx({ match: { pvp: { oppModel: 'lam_thon' } } }), 1)).toBe('lt');
  });
});
