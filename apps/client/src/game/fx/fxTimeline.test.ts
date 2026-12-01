import { describe, expect, it } from 'vitest';
import { FX_TIMELINE, SKILL, VARIANTS } from '@dtl/content';
import { fxCamFade, fxDrawCount, fxEventsFor, fxParticleCount, skillTiming, validateFxTimeline } from '@dtl/shared';
import { cancelDropsCast, scheduleEvents, variantFor } from './fxTimeline';

describe('FxRunner.scheduleEvents', () => {
  const evs = fxEventsFor(FX_TIMELINE.get('skl_kiem_khi_tram')!, -1);

  it('neo vào hitAt: sự kiện t=0 rơi đúng mốc trúng, t âm đứng trước', () => {
    const tm = skillTiming(SKILL.get('skl_kiem_khi_tram')!, undefined);
    const s = scheduleEvents(evs, tm.hitAt, 2);
    const burst = s.find((x) => x.ev.type === 'mesh' && x.ev.shape === 'burst')!;
    expect(burst.at).toBeCloseTo(tm.hitAt[0]! + burst.ev.t, 6);
    // Lưỡi liềm bắt đầu trước hitAt.
    const cres = s.find((x) => x.ev.type === 'mesh' && (x.ev.shape === 'brush_arc' || x.ev.shape === 'sh_arc'))!;
    expect(cres.at).toBeLessThan(tm.hitAt[0]!);
    // Đã sắp theo thời gian.
    for (let i = 1; i < s.length; i++) expect(s[i]!.at).toBeGreaterThanOrEqual(s[i - 1]!.at);
  });

  it('bậc chất lượng: Thấp bỏ hạt phụ, decal, hình đất; Cao đủ', () => {
    const hit = [0.28];
    const low = scheduleEvents(evs, hit, 0);
    const high = scheduleEvents(evs, hit, 2);
    expect(low.length).toBeLessThan(high.length);
    expect(low.some((x) => x.ev.type === 'decal')).toBe(false);
    expect(low.some((x) => x.ev.type === 'mesh' && (x.ev.shape === 'brush_arc' || x.ev.shape === 'sh_arc'))).toBe(true);
    expect(low.some((x) => x.ev.type === 'hitstop')).toBe(true);
  });

  it('chuỗi liên hoàn Phi Kiếm: mỗi đòn có timeline riêng, đòn cuối nhiều hơn', () => {
    const tl = FX_TIMELINE.get('skl_phi_kiem')!;
    const n = (c: number) => scheduleEvents(fxEventsFor(tl, c), [0.26], 2).length;
    expect(n(2)).toBeGreaterThan(n(0));
  });
});

describe('V2: biến thức, mốc trúng, kích hoạt theo S.FX', () => {
  it('biến thức thêm sự kiện riêng', () => {
    const tl = FX_TIMELINE.get('skl_hoanh_kiem_pha_mach')!;
    const base = fxEventsFor(tl, -1).length;
    expect(fxEventsFor(tl, -1, 'long').length).toBeGreaterThan(base);
    expect(fxEventsFor(tl, -1, 'khong_co').length).toBe(base);
  });

  it('Kiếm Vũ Tam Điệp: sự kiện gắn `hit` chỉ phát ở mốc trúng của nó', () => {
    const tl = FX_TIMELINE.get('skl_kiem_vu_tam_diep')!;
    const hits = [0.2, 0.5, 0.8];
    const s = scheduleEvents(fxEventsFor(tl, -1), hits, 2);
    // Họa Pháp Lô 2: mỗi nhát là một sprite chém `kiem_*` gắn `hit` (nhát cuối là ba cung to + ấn + chớp).
    const slashes = s.filter(
      (x) =>
        x.ev.type === 'mesh' &&
        x.ev.shape === 'sprite' &&
        ['kiem_slash', 'kiem_arcs3'].includes(String(x.ev.sprite)) &&
        x.ev.hit !== undefined,
    );
    expect(slashes).toHaveLength(3);
    expect(slashes.map((x) => x.hit).sort()).toEqual([0, 1, 2]);
    // Ấn và chớp nhấn chỉ ở nhát cuối.
    expect(
      s.filter((x) => x.ev.type === 'mesh' && ['kiem_seal', 'kiem_flash'].includes(String(x.ev.sprite))).every((x) => x.hit === 2),
    ).toBe(true);
    // Khựng nhẹ ở nhát 1–2, nặng ở nhát cuối.
    const stops = s.filter((x) => x.ev.type === 'hitstop').map((x) => [x.hit, (x.ev as { ms: number }).ms]);
    expect(stops).toEqual(
      expect.arrayContaining([
        [0, 40],
        [1, 40],
        [2, 70],
      ]),
    );
  });

  it('chiêu lướt kích hoạt theo S.FX, neo tại 0', () => {
    for (const id of ['skl_kiem_anh_bo', 'skl_nghich_kiem_chuyen_phong']) {
      const tl = FX_TIMELINE.get(id)!;
      expect(tl.trigger).toBe('fx');
      expect(tl.fxKind).toBeTruthy();
      const s = scheduleEvents(fxEventsFor(tl, -1), [0], 2);
      expect(s.length).toBeGreaterThan(0);
      expect(s.every((x) => x.at >= -1e-9)).toBe(true);
    }
  });

  it('mỗi chiêu Kiếm tu có timeline và không trùng hình mẫu (khác nhau rõ)', () => {
    const ids = [
      'skl_phi_kiem',
      'skl_kiem_khi_tram',
      'skl_linh_khi_ho_the',
      'skl_thien_kiem_vu',
      'skl_hoi_nguyen_thuat',
      'skl_loi_dinh_nhat_kiem',
      'skl_kiem_anh_bo',
      'skl_phi_kiem_truy_hon',
      'skl_van_kiem_quy_tong',
      'skl_hoanh_kiem_pha_mach',
      'skl_kiem_vu_tam_diep',
      'skl_kiem_dan_ban_menh',
      'skl_nghich_kiem_chuyen_phong',
      'skl_phan_anh_kiem_anh',
      'skl_thuan_di_tram',
      'skl_thien_kiem_hoa_hinh',
    ];
    const sig = ids.map((id) => {
      expect(FX_TIMELINE.has(id), id).toBe(true);
      return JSON.stringify(fxEventsFor(FX_TIMELINE.get(id)!, -1).map((e) => [e.type, (e as { shape?: string }).shape, e.t]));
    });
    expect(new Set(sig).size).toBe(ids.length);
  });
});

describe('biến thức theo chiêu', () => {
  const vars = { a: { fx: 'long' }, b: { fx: 'twin' } };
  it('của mình: lấy theo lựa chọn cục bộ của chiêu, không phụ thuộc S.FX của chiêu trước', () => {
    // Vừa đánh thường (S.FX không có biến thức, hoặc `twin` của chiêu khác), rồi ra Hoành Kiếm đã chọn biến thức a.
    expect(variantFor({ mine: true, skillId: 'skl_hoanh_kiem_pha_mach', chosen: 'a', variants: vars, lastFx: 'twin' })).toBe('long');
    expect(
      variantFor({ mine: true, skillId: 'skl_hoanh_kiem_pha_mach', chosen: undefined, variants: vars, lastFx: 'twin' }),
    ).toBeUndefined();
  });
  it('của người khác: dùng biến thức S.FX cùng loại hiệu ứng', () => {
    expect(variantFor({ mine: false, skillId: 'x', lastFx: 'long' })).toBe('long');
    expect(variantFor({ mine: false, skillId: 'x' })).toBeUndefined();
  });
});



describe('V4 phần 2: cảnh lớn theo S.FX', () => {
  it('đột phá/độ kiếp có bốn timeline theo cảnh giới (`when`), mặc định là Trúc Cơ', () => {
    for (const kind of ['ascend', 'tribstart']) {
      const all = [...FX_TIMELINE.values()].filter((t) => t.fxKind === kind);
      expect(all.map((t) => t.when ?? 'truc_co').sort()).toEqual(['hoa_than', 'ket_dan', 'nguyen_anh', 'truc_co']);
      expect(new Set(all.map((t) => t.palette)).size).toBe(4);
    }
  });
  it('chớp (burst) < 120 ms và không có chớp toàn cảnh > 0,3 ở mọi cảnh lớn', () => {
    for (const tl of FX_TIMELINE.values()) {
      if (!tl.skill.startsWith('fx_')) continue;
      for (const e of tl.events) {
        if (e.type === 'mesh' && e.shape === 'burst') expect(e.dur, tl.skill).toBeLessThanOrEqual(0.12);
        if (e.type === 'flash') expect(e.amount, tl.skill).toBeLessThanOrEqual(0.3);
      }
    }
  });
});

describe('hủy động tác', () => {
  it('hủy trước mốc trúng thì bỏ đòn; sau mốc trúng thì giữ phần đuôi', () => {
    expect(cancelDropsCast(0.1, 0.28)).toBe(true);
    expect(cancelDropsCast(0.279, 0.28)).toBe(false);
    expect(cancelDropsCast(0.46, 0.28)).toBe(false);
  });
});

describe('dữ liệu timeline chiêu mẫu', () => {
  for (const tl of FX_TIMELINE.values()) {
    it(`${tl.skill}: hợp lệ, hitstop 40–80 ms, không phát vượt lõi chớp 120 ms`, () => {
      expect(validateFxTimeline(tl, (id) => SKILL.has(id.replace(/__(pilot|sh|aaa|vkqt_gemini|vkqt_ink)$/, '')) || id.startsWith('fx_'))).toEqual([]);
      const all = [...tl.events, ...Object.values(tl.combo ?? {}).flat()];
      for (const e of all) if (e.type === 'mesh' && e.shape === 'burst') expect(e.dur).toBeLessThanOrEqual(0.12);
    });
  }

});

describe('Kiếm Khí Trảm VS-1 (chiêu mẫu phong cách mới)', () => {
  const tl = FX_TIMELINE.get('skl_kiem_khi_tram')!;
  it('hợp lệ và trong ngân sách: ≤ 12 draw mỗi mốc, ≤ 25 cả chiêu, hạt ≤ 1.500', () => {
    expect(validateFxTimeline(tl, (id) => SKILL.has(id))).toEqual([]);
    expect(fxDrawCount(fxEventsFor(tl, -1))).toBeLessThanOrEqual(12);
    expect(fxParticleCount(tl.events)).toBeLessThanOrEqual(1500);
  });
  it('dùng hình thư viện, flipbook, âm đặt mốc và khựng/rung/fov (không còn gai spike phẳng)', () => {
    const ev = fxEventsFor(tl, -1);
    const shapes = new Set(ev.flatMap((e) => (e.type === 'mesh' ? [e.shape] : [])));
    // Thủy Mặc (30/11): nhát cung bằng nét cọ `brush_arc` + loang mực `smoke` thay vết chém toon + flipbook.
    expect(shapes.has('brush_arc') || shapes.has('sh_arc')).toBe(true);
    expect(shapes.has('sprite') || [...shapes].some((x) => String(x).startsWith('sh_'))).toBe(true);
    expect(shapes.has('spike')).toBe(false);
    const types = new Set(ev.map((e) => e.type));
    for (const t of ['soundAt', 'hitstop', 'shake', 'camera']) expect(types.has(t as 'soundAt'), t).toBe(true);
    // Nhịp: có âm trước đòn (báo trước), trúng, và âm đúng mốc trúng.
    const snd = ev.filter((e) => e.type === 'soundAt').map((e) => e.t);
    expect(Math.min(...snd)).toBeLessThan(0);
    expect(snd.some((t) => t === 0)).toBe(true);
  });
});

describe('VS-1: chiêu làm lại giữ biến thức (tín hiệu thị giác của lựa chọn)', () => {
  // Thêm id vào đây khi một chiêu được làm lại theo ngôn ngữ VS-1; chiêu cũ chưa làm lại chưa bị ép.
  const REDONE = [
    'skl_phi_kiem_truy_hon',
    'skl_hoanh_kiem_pha_mach',
    'skl_thien_kiem_vu',
    'skl_van_kiem_quy_tong',
    'skl_thien_kiem_hoa_hinh',
    'skl_thiet_quyen_chan_dia',
    'skl_tran_son_an',
    'skl_kim_cuong_bat_hoai',
    'skl_kim_chung_tran',
    'skl_son_nhac_hoa_than',
    'skl_thien_kim_phap_tuong',
    'skl_thiet_bich_xung',
    'skl_dich_son_xung',
    'skl_anh_thiet_than',
    'skl_thuan_di_ho_the',
    'skl_dan_hoa_phong_tran',
    'skl_hoi_xuan_quyet',
    'skl_hoi_thien_dan_lo',
    'skl_moc_linh_tran',
    'skl_ngung_dan_ho_the',
    'skl_thien_dan_phap_gioi',
    'skl_luu_huong_bo',
    'skl_duoc_vu',
    'skl_anh_duoc_hoa_than',
    'skl_thuan_di_cuu_vien',
  ];
  it('mọi biến thức trong methods.json của chiêu đã làm lại có sự kiện riêng trong timeline', () => {
    for (const id of REDONE) {
      const tl = FX_TIMELINE.get(id)!;
      for (const v of Object.values(VARIANTS[id] ?? {})) {
        const fx = (v as { fx?: string }).fx;
        if (fx) expect(Object.keys(tl.variants ?? {}), `${id}:${fx}`).toContain(fx);
      }
    }
  });
});

describe('camFade: khối cao quanh người tự ẩn khi nằm giữa camera và người ra chiêu', () => {
  it('phía camera ẩn hẳn, hai bên và phía sau hiện đủ, sát người không mờ', () => {
    // Camera ở +Z so với người ra chiêu.
    expect(fxCamFade(0, 9, 0, 5)).toBe(0);
    expect(fxCamFade(0, 9, 2, 5)).toBe(0);
    expect(fxCamFade(0, 9, 5, 0)).toBe(1);
    expect(fxCamFade(0, 9, 0, -5)).toBe(1);
    expect(fxCamFade(0, 9, 0, 0.3)).toBe(1);
    const mid = fxCamFade(0, 9, 4.4, 2.6);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });
});


// Đan sư (Họa Pháp Lô 2): các bài kiểm hình cũ (viên đan + sen lửa, đỏ son) đã thay bằng `danFx.test.ts` (sprite vẽ tay `dan_*`).
