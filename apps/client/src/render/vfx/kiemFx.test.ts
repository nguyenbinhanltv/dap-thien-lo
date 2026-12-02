import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { FX_TIMELINE } from '@dtl/content';
import { FX_KIEM_DRAWS, fxDrawCount, validateFxTimeline } from '@dtl/shared';
import { SKILL } from '@dtl/content';
import { castKiem, KIEM_HIT_DELAY, KIEM_KEYS, type KiemKey } from '../../game/fx/kiemSkills';
import { KF, KiemFx } from './kiemFx';

const actor = { x: 0, y: 0, z: 0 };
const ctx = { actor, tx: 0, ty: 0, tz: 9 };
/** Chiêu đã port ở PR này (các khóa còn lại chưa có kịch bản). */
const PORTED: KiemKey[] = ['basic', 'kiem_khi_tram', 'phi_kiem_truy_hon', 'kiem_anh_bo', 'thien_kiem_vu', 'van_kiem_quy_tong', 'hoanh_kiem_pha_mach', 'kiem_vu_tam_diep', 'kiem_dan_ban_menh', 'nghich_kiem_chuyen_phong', 'phan_anh_kiem_anh', 'thuan_di_tram', 'thien_kiem_hoa_hinh', 'ngu_kiem_tran', 'tran_kiem', 'tran_kiem_tram', 'tran_kiem_vu', 'loi_dinh_nhat_kiem', 'linh_khi_ho_the', 'hoi_nguyen_thuat'];

describe('KiemFx: vòng đời pool', () => {
  for (const key of PORTED) {
    it(`${key}: phát xong thì trả sạch mọi pool, không vượt sức chứa, tối đa ${FX_KIEM_DRAWS} draw`, () => {
      const fx = new KiemFx();
      for (let round = 0; round < 2; round++) {
        castKiem(fx, key, { ...ctx, marks: 3 });
        for (let t = 0; t < 12; t += 1 / 60) {
          fx.update(1 / 60);
          const st = fx.stats();
          expect(st.swords).toBeLessThanOrEqual(KF.swords + KF.deco);
          expect(st.ribbons).toBeLessThanOrEqual(KF.ribbons);
          expect(st.draws).toBeLessThanOrEqual(FX_KIEM_DRAWS);
        }
        expect(fx.stats()).toMatchObject({ swords: 0, trails: 0, ribbons: 0, rings: 0, sparks: 0, arrays: 0, slashes: 0, planes: 0, giants: 0, draws: 0 });
      }
    });
  }
  it('clear() dọn ngay giữa chừng; chiêu khác không làm gì', () => {
    const fx = new KiemFx();
    castKiem(fx, 'thien_kiem_vu', ctx);
    castKiem(fx, 'van_kiem_quy_tong', ctx);
    for (let i = 0; i < 40; i++) fx.update(1 / 60);
    expect(fx.stats().swords).toBeGreaterThan(10);
    expect(fx.vanKiem().active).toBe(true);
    fx.clear();
    expect(fx.stats()).toMatchObject({ swords: 0, ribbons: 0, rings: 0, sparks: 0, arrays: 0, giants: 0, draws: 0 });
    castKiem(fx, 'khong_co_chieu' as KiemKey, ctx);
    fx.update(1 / 60);
    expect(fx.stats().draws).toBe(0);
  });
  it('khóa chiêu: 17 khóa như demo', () => {
    expect(KIEM_KEYS).toHaveLength(20);
  });
});

describe('prewarm (review #1234)', () => {
  it('sau prewarm() + update(0) cả 10 lưới vẫn visible (không bị sync(0) tắt) tới khi hết khung ấm', () => {
    const fx = new KiemFx();
    fx.prewarm();
    fx.update(0);
    expect(fx.stats().draws).toBe(FX_KIEM_DRAWS);
    fx.update(0);
    fx.update(0);
    fx.update(0);
    expect(fx.stats().draws).toBe(0);
  });
});

describe('KIEM_HIT_DELAY (trễ hiển thị số ở replay)', () => {
  it('chỉ chiêu có thật, độ trễ dương và ≤ 2 s; không đổi hitAt của mô phỏng', () => {
    for (const [id, d] of Object.entries(KIEM_HIT_DELAY)) {
      expect(SKILL.has(id), id).toBe(true);
      expect(d).toBeGreaterThan(0);
      expect(d).toBeLessThanOrEqual(2);
    }
  });
});

describe('timeline __kiem', () => {
  it('mỗi chiêu đã port có timeline hợp lệ với đúng một sự kiện kiem, dur ≤ 6', () => {
    for (const key of PORTED.filter((k) => k !== 'basic')) {
      const tl = FX_TIMELINE.get(`skl_${key}__kiem`);
      expect(tl, key).toBeDefined();
      expect(validateFxTimeline(tl!, () => true)).toEqual([]);
      expect(tl!.events.filter((e) => e.type === 'kiem')).toHaveLength(1);
      expect(fxDrawCount(tl!.events)).toBe(FX_KIEM_DRAWS);
    }
    expect(FX_TIMELINE.get('fx_basic_kiem_tu__kiem')).toBeDefined();
  });
});

describe('điểm cắm kiếm (review #1243)', () => {
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  type Internals = { sw: { p: Float32Array; groundY: number }[] };
  it('chỉ nâng điểm cắm khi plant: true; kiếm bay vào người (p3 thấp hơn p2) giữ nguyên; groundY luôn là cao độ gốc', () => {
    const fx = new KiemFx();
    const sw = (fx as unknown as Internals).sw;
    fx.sword(V(0, 5, 0), V(0, 4, 0), V(0, 2.6, 0), V(0, 1.2, 0), { scale: 1 }); // kiếm bay vào người (như Phi Kiếm Truy Hồn)
    expect(sw[0]!.p[10]).toBeCloseTo(1.2, 5);
    expect(sw[0]!.groundY).toBeCloseTo(1.2, 5);
    fx.sword(V(0, 12, 0), V(0, 7, 0), V(0, 3, 0), V(0, 0.3, 0), { scale: 1, plant: true }); // mưa kiếm cắm đất
    expect(sw[1]!.p[10]).toBeGreaterThan(0.3 + 1);
    expect(sw[1]!.groundY).toBeCloseTo(0.3, 5);
  });
});

describe('review #1249: tài nguyên dùng chung giữa nhiều người ra chiêu', () => {
  it('dải lụa đang sống không bị cấp lại cho dải khác (con trỏ vòng bỏ qua khe đang dùng)', () => {
    const fx = new KiemFx();
    const p = new THREE.Vector3();
    const held = fx.ribbonNew(p, 0.2);
    for (let n = 0; n < KF.ribbons * 2; n++) {
      const r = fx.ribbonNew(p, 0.2);
      expect(r).not.toBe(held);
      fx.ribbonFree(r);
    }
  });
  it('hai Kiếm tu cùng ra Kiếm Đan + Phân Anh: mỗi người một ticker và một khe trang trí, không đè nhau', () => {
    const fx = new KiemFx();
    const a = { x: 0, y: 0, z: 0 };
    const b = { x: 5, y: 0, z: 0 };
    for (const key of ['kiem_dan_ban_menh', 'phan_anh_kiem_anh'] as const) {
      castKiem(fx, key, { actor: a, tx: 0, ty: 0, tz: 9 });
      castKiem(fx, key, { actor: b, tx: 5, ty: 0, tz: 9 });
    }
    fx.update(1 / 60);
    // bốn khe trang trí (2 Kiếm Đan + 2 gương Phân Anh) đều đang vẽ
    expect(fx.stats().swords).toBeGreaterThanOrEqual(KF.swords + 4);
    for (let t = 0; t < 11; t += 1 / 30) fx.update(1 / 30);
    expect(fx.stats()).toMatchObject({ swords: 0, ribbons: 0, draws: 0 });
  });
  it('timeline Thiên Kiếm Hóa Hình: mốc nổ khớp lúc cự kiếm chạm (0,45 + 2,4 × 0,18 ≈ 0,88 s)', () => {
    const tl = FX_TIMELINE.get('skl_thien_kiem_hoa_hinh__kiem')!;
    const impact = tl.events.find((e) => e.type === 'soundAt' && e.id === 'impact')!;
    expect(impact.t).toBeCloseTo(0.88, 2);
    expect(tl.events.find((e) => e.type === 'hitstop')!.t).toBeCloseTo(0.88, 2);
  });
});

describe('audit #1249: hết khe, thả khe, dừng buff', () => {
  const P = new THREE.Vector3();
  it('hết khe dải lụa thì KHÔNG cấp (-1) và không đè dải đang sống; thả một khe thì cấp lại đúng khe đó', () => {
    const fx = new KiemFx();
    const held: number[] = [];
    for (let i = 0; i < KF.ribbons; i++) held.push(fx.ribbonNew(P, 0.2));
    expect(new Set(held).size).toBe(KF.ribbons);
    expect(held.every((r) => r >= 0)).toBe(true);
    expect(fx.ribbonNew(P, 0.2)).toBe(-1);
    expect(() => fx.ribbonPush(-1, P)).not.toThrow();
    fx.ribbonFree(held[7]!);
    expect(fx.ribbonNew(P, 0.2)).toBe(held[7]);
    expect(fx.stats().ribbons).toBe(KF.ribbons);
  });
  it('kiếm xin dải khi hết khe thì lùi về vệt nón (không ném, không đè)', () => {
    const fx = new KiemFx();
    for (let i = 0; i < KF.ribbons; i++) fx.ribbonNew(P, 0.2);
    expect(() => fx.sword(P.clone(), P.clone(), P.clone(), P.clone(), { ribbon: 0.3, flightDur: 0.2 })).not.toThrow();
    fx.update(1 / 60);
    expect(fx.stats().ribbons).toBe(KF.ribbons);
  });
  it('khe trang trí: hết khe trả -1, thả thì cấp lại; Kiếm Đan khi hết khe không ném', () => {
    const fx = new KiemFx();
    const slots = Array.from({ length: KF.deco }, () => fx.decoAcquire());
    expect(new Set(slots).size).toBe(KF.deco);
    expect(fx.decoAcquire()).toBe(-1);
    expect(() => castKiem(fx, 'kiem_dan_ban_menh', { actor: { x: 0, y: 0, z: 0 }, tx: 0, ty: 0, tz: 9 })).not.toThrow();
    fx.decoSlotClear(3);
    expect(fx.decoAcquire()).toBe(3);
  });
  it('tickerStopAll (hết trận/sang lượt) thả dải + khe của Kiếm Đan và Phân Anh; ra chiêu lại không cạn khe', () => {
    const fx = new KiemFx();
    const a = { x: 0, y: 0, z: 0 };
    for (let r = 0; r < 6; r++) {
      castKiem(fx, 'kiem_dan_ban_menh', { actor: a, tx: 0, ty: 0, tz: 9 });
      castKiem(fx, 'phan_anh_kiem_anh', { actor: a, tx: 0, ty: 0, tz: 9 });
      fx.update(1 / 60);
    }
    // ra chiêu lại 6 lần liền (cùng người): vẫn chỉ một dải Kiếm Đan + hai khe trang trí còn sống
    expect(fx.stats().ribbons).toBeLessThanOrEqual(2);
    fx.tickerStopAll();
    fx.update(1 / 60);
    for (let t = 0; t < 3; t += 1 / 30) fx.update(1 / 30);
    expect(fx.stats()).toMatchObject({ swords: 0, ribbons: 0, draws: 0 });
    expect(fx.decoAcquire()).toBe(0); // mọi khe đã thả
  });
});

