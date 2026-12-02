import { describe, expect, it } from 'vitest';
import { FX_TIMELINE } from '@dtl/content';
import { FX_PALETTE } from '../../render/vfx/palette';
import { isRedOrange } from '@dtl/shared';
import { HitFx, MON_STRIKE_TM_SCALE, type HitPoint } from './hitFx';
import { FLAGS } from '../../base/flags';
import type { FxRunner } from './fxTimeline';

const pt: HitPoint = { id: 'p1', x: 0, y: 0, z: 0, chest: 1.15 };

function setup(live = 0) {
  const calls: { skill: string; palette: string }[] = [];
  const runner = { startAt: (tl: { skill: string }, o: { palette: string }) => calls.push({ skill: tl.skill, palette: o.palette }) };
  const fx = new HitFx(runner as unknown as FxRunner, { camera: () => ({ position: { x: 0, z: 5 } }), live: () => live });
  return { fx, calls };
}

describe('HitFx hồi linh lực (HPL2 A)', () => {
  it('mana phát fx_mana với bảng lam, khác hồi máu và khói đan', () => {
    const t = setup();
    t.fx.mana(pt, true);
    t.fx.potion({ ...pt, id: 'p2' }, true);
    t.fx.heal({ ...pt, id: 'p3' }, true, true);
    expect(t.calls).toEqual([
      { skill: 'fx_mana', palette: 'hit_mana' },
      { skill: 'fx_potion', palette: 'hit_heal' },
      { skill: 'fx_heal', palette: 'hit_heal' },
    ]);
    expect(FX_PALETTE.hit_mana).toBeTruthy();
    expect(FX_PALETTE.hit_mana!.body).not.toBe(FX_PALETTE.hit_heal!.body);
  });

  it('giãn cách theo người nhận; đông người thì bỏ phần của người khác', () => {
    const t = setup();
    t.fx.mana(pt, true);
    t.fx.mana(pt, true);
    expect(t.calls.length).toBe(1);
    const crowd = setup(999);
    crowd.fx.mana(pt, false);
    expect(crowd.calls.length).toBe(0);
    crowd.fx.mana(pt, true);
    expect(crowd.calls.length).toBe(1);
  });

  it('fx_mana không dùng tông đỏ/cam và không dùng sen của hồi máu', () => {
    const tl = FX_TIMELINE.get('fx_mana')!;
    expect(tl.palette).toBe('hit_mana');
    const sprites = tl.events.flatMap((e) => ('sprite' in e && e.sprite ? [e.sprite] : []));
    expect(sprites).toContain('chung_eddy');
    expect(sprites).toContain('chung_drops');
    expect(sprites).not.toContain('chung_lotus');
  });
});

describe('HitFx mảnh vụn theo chất liệu (HPL2 B)', () => {
  it('mỗi chất liệu một timeline + bảng màu riêng, không tông đỏ/cam', () => {
    const t = setup();
    for (const [i, m] of (['flesh', 'stone', 'metal'] as const).entries()) t.fx.debris({ ...pt, id: 'm' + i }, { x: 1, z: 1 }, m, true);
    expect(t.calls).toEqual([
      { skill: 'fx_debris_flesh', palette: 'deb_flesh' },
      { skill: 'fx_debris_stone', palette: 'deb_stone' },
      { skill: 'fx_debris_metal', palette: 'deb_metal' },
    ]);
    for (const k of ['deb_flesh', 'deb_stone', 'deb_metal']) {
      const pal = FX_PALETTE[k]!;
      for (const c of [pal.core, pal.body, pal.rim, pal.accent]) {
        const r = (c >> 16) & 255;
        const g = (c >> 8) & 255;
        const b = c & 255;
        // Đỏ/cam = kênh đỏ trội hẳn hai kênh kia.
        expect(r - Math.max(g, b) > 40 && g < r * 0.8).toBe(false);
      }
    }
  });

  it('chỉ phát cho đòn dính tới mình và giãn cách theo quái', () => {
    const t = setup();
    t.fx.debris(pt, null, 'stone', false);
    expect(t.calls.length).toBe(0);
    t.fx.debris(pt, null, 'stone', true);
    t.fx.debris(pt, null, 'stone', true);
    expect(t.calls.length).toBe(1);
  });

  it('đông hiệu ứng (≥ 20 lưới sống): bỏ mảnh vụn kể cả của mình', () => {
    const t = setup(20);
    t.fx.debris(pt, null, 'metal', true);
    expect(t.calls.length).toBe(0);
    t.fx.debris(pt, null, 'metal', true, true);
    expect(t.calls.length).toBe(1);
  });

  it('ngân sách: mỗi timeline mảnh vụn tối đa 2 sprite (thân + điểm nhấn 70 ms), đều ở tier 1', () => {
    for (const m of ['flesh', 'stone', 'metal']) {
      const sp = FX_TIMELINE.get('fx_debris_' + m)!.events.filter((e) => 'sprite' in e && e.sprite);
      expect(sp.length).toBeLessThanOrEqual(2);
      for (const e of sp) expect((e as { tier?: number }).tier).toBe(1);
    }
  });
});

describe('hitScaleOf (cỡ hiệu ứng trúng đòn theo thân nạn nhân)', () => {
  it('thân người giữ cỡ gốc; quái nhỏ co lại, boss to phóng lên, đều có chặn', async () => {
    const { hitScaleOf, HIT_SCALE_MAX, HIT_SCALE_MIN } = await import('./hitFx');
    expect(hitScaleOf(1.7)).toBeCloseTo(1, 6);
    expect(hitScaleOf(1.0)).toBeCloseTo(1 / 1.7, 6);
    expect(hitScaleOf(1.0)).toBeLessThan(0.8);
    expect(hitScaleOf(0.2)).toBe(HIT_SCALE_MIN);
    expect(hitScaleOf(9)).toBe(HIT_SCALE_MAX);
    expect(hitScaleOf(NaN)).toBe(1);
  });
});

describe('HitFx: chiêu/đòn thường có bộ VFX Kiếm tu v4 không phát lớp va chạm cũ', () => {
  it('kiemSkill: không vết va, không chí mạng, không mảnh vụn', () => {
    const t = setup();
    t.fx.kiemSkill = true;
    t.fx.hit(pt, { x: 1, z: 1 }, 'lac_kiem_quyet', true, true);
    t.fx.debris(pt, { x: 1, z: 1 }, 'flesh', true);
    expect(t.calls).toEqual([]);
    t.fx.kiemSkill = false;
    t.fx.hit({ ...pt, id: 'p2' }, { x: 1, z: 1 }, 'lac_kiem_quyet', false, true);
    expect(t.calls.length).toBe(1);
  });
  it('đòn thường Kiếm tu (fx_basic_kiem_tu__kiem): chỉ vết v4, bỏ chí mạng + mảnh vụn cũ', () => {
    expect(FX_TIMELINE.has('fx_basic_kiem_tu__kiem')).toBe(true);
    const was = FLAGS.thuymac;
    (FLAGS as { thuymac: boolean }).thuymac = true; // đường Thủy Mặc (mặc định game); môi trường test không có URL
    try {
      const t = setup();
      t.fx.basicPath = 'kiem_tu';
      t.fx.hit(pt, { x: 1, z: 1 }, 'lac_kiem_quyet', true, true);
      t.fx.debris(pt, { x: 1, z: 1 }, 'flesh', true);
      expect(t.calls.map((c) => c.skill)).toEqual(['fx_basic_kiem_tu__kiem']);
    } finally {
      (FLAGS as { thuymac: boolean }).thuymac = was;
    }
  });
  it('đòn thường Lâm Thồn (fx_basic_tuyet_thuc): chỉ vết riêng, không chồng chí mạng chung (tím theo bảng công pháp)', () => {
    const was = FLAGS.thuymac;
    (FLAGS as { thuymac: boolean }).thuymac = true;
    try {
      const t = setup();
      t.fx.basicPath = 'tuyet_thuc';
      t.fx.hit(pt, { x: 1, z: 1 }, 'tuyet_thuc_quyet', true, true);
      t.fx.debris(pt, { x: 1, z: 1 }, 'flesh', true);
      expect(t.calls.map((c) => c.skill)).toEqual(['fx_basic_tuyet_thuc']);
    } finally {
      (FLAGS as { thuymac: boolean }).thuymac = was;
    }
  });
});

describe('HitFx: quái cào/cắn trúng người', () => {
  function strike(thuymac: boolean, elem: string) {
    const was = FLAGS.thuymac;
    (FLAGS as { thuymac: boolean }).thuymac = thuymac;
    try {
      const calls: { skill: string; palette: string; mul: number }[] = [];
      const runner = {
        startAt: (tl: { skill: string }, o: { palette: string; mul: number }) => calls.push({ skill: tl.skill, palette: o.palette, mul: o.mul }),
      };
      const fx = new HitFx(runner as unknown as FxRunner, { camera: () => ({ position: { x: 0, z: 5 } }), live: () => 0 });
      fx.monStrike(pt, { x: 1, z: 1 }, elem, true, true);
      fx.monStrike({ ...pt, id: 'p2' }, { x: 1, z: 1 }, elem, false, true);
      return calls;
    } finally {
      (FLAGS as { thuymac: boolean }).thuymac = was;
    }
  }
  it('Thủy Mặc: mực + kim tuyến (`muc_dich`) mọi hệ, nhỏ lại để không phủ kín nhân vật; không tông đỏ/cam', () => {
    for (const elem of ['moc', 'thuy', 'hoa', 'kim', 'tho']) {
      const calls = strike(true, elem);
      expect(calls.map((c) => c.skill)).toEqual(['fx_hit_bite', 'fx_hit_mon']);
      for (const c of calls) {
        expect(c.palette).toBe('muc_dich');
        expect(c.mul).toBeCloseTo(MON_STRIKE_TM_SCALE);
      }
    }
    // boss/tinh anh giữ cỡ gốc (đòn nặng phải đọc ra nặng), vẫn mực + kim tuyến
    const was = FLAGS.thuymac;
    (FLAGS as { thuymac: boolean }).thuymac = true;
    try {
      const big: { palette: string; mul: number }[] = [];
      const fx = new HitFx({ startAt: (_: unknown, o: { palette: string; mul: number }) => big.push(o) } as unknown as FxRunner, {
        camera: () => ({ position: { x: 0, z: 5 } }),
        live: () => 0,
      });
      fx.monStrike(pt, { x: 1, z: 1 }, 'hoa', false, true, false, true);
      expect(big.map((c) => [c.palette, c.mul])).toEqual([['muc_dich', 1]]);
    } finally {
      (FLAGS as { thuymac: boolean }).thuymac = was;
    }
    const p = FX_PALETTE.muc_dich!;
    for (const t of ['core', 'body', 'rim', 'accent', 'shadow'] as const) expect(isRedOrange(p[t].toString(16).padStart(6, '0')), t).toBe(false);
  });
  it('style gốc: giữ bảng theo hệ của quái và cỡ gốc', () => {
    const calls = strike(false, 'moc');
    expect(calls.map((c) => c.palette)).toEqual(['mon_moc', 'mon_moc']);
    for (const c of calls) expect(c.mul).toBe(1);
    expect(strike(false, 'hoa')[0]!.palette).toBe('mon_hoa_am');
  });
});
