import { describe, expect, it } from 'vitest';
import { MON_FX, MON_FX_TIMELINES } from '@dtl/content';
import { fxDrawCount, fxParticleCount, fxEventsFor, isRedOrange } from '@dtl/shared';
import { FLAGS } from '../../base/flags';
import { FX_PALETTE, MON_DEATH_FX, monPaletteKey } from '../../render/vfx/palette';
import { DEATH_TM_FOOT, hazardMul, monScale } from './monFx';

describe('FX quái (V5)', () => {
  it('đủ timeline cho mọi loại sự kiện quái và trong ngân sách', () => {
    for (const k of [
      'mon_cast',
      'mon_warn',
      'mon_boom_circle',
      'mon_boom_line',
      'mon_boom_cone',
      'mon_warn_line',
      'mon_warn_cone',
      'mon_bolt_muzzle',
      'mon_bolt_impact',
      'mon_death',
      'mon_death_tm',
      'mon_face',
      'mon_face_warn',
    ]) {
      const tl = MON_FX.get(k);
      expect(tl, k).toBeTruthy();
      const ev = fxEventsFor(tl!, -1);
      expect(fxDrawCount(ev), k).toBeLessThanOrEqual(12);
      expect(fxParticleCount(ev), k).toBeLessThanOrEqual(1500);
      const boss = fxEventsFor(tl!, -1, 'boss');
      expect(fxDrawCount(boss), k + ' boss').toBeLessThanOrEqual(12);
      expect(fxParticleCount(boss), k + ' boss').toBeLessThanOrEqual(1500);
    }
    expect(MON_FX_TIMELINES.length).toBe(MON_FX.size);
  });
  it('mọi hệ ngũ hành có bảng màu nguy hiểm riêng, accent đỏ', () => {
    for (const e of ['kim', 'moc', 'thuy', 'hoa', 'tho']) expect(FX_PALETTE[monPaletteKey(e)]).toBe(FX_PALETTE['mon_' + e]);
    for (const e of ['kim', 'moc', 'thuy', 'hoa', 'tho']) expect(FX_PALETTE[monPaletteKey(e, true)]!.accent).toBe(0xff1f3d);
    expect(monPaletteKey(undefined)).toBe('mon_neutral');
    expect(monPaletteKey(undefined, true)).toBe('mon_boss_neutral');
    expect(monPaletteKey('khong_co')).toBe('mon_neutral');
  });
  it('quái gục ở Thủy Mặc tan thành mực + kim tuyến: không đỏ/cam, lớp đất khớp gốc đặt ở `MonFx.death`, không decal (vết loang đã có `inkSplat`)', () => {
    if (FLAGS.thuymac) expect(MON_DEATH_FX).toBe('mon_death_tm');
    const p = FX_PALETTE.tan_muc!;
    for (const t of ['core', 'body', 'rim', 'accent', 'shadow'] as const) expect(isRedOrange(p[t].toString(16).padStart(6, '0')), t).toBe(false);
    const tl = MON_FX.get('mon_death_tm')!;
    const all = [...fxEventsFor(tl, -1), ...fxEventsFor(tl, -1, 'boss')];
    expect(all.some((e) => e.type === 'decal')).toBe(false);
    const flat = all.filter((e) => e.type === 'mesh' && e.billboard === false);
    expect(flat.length).toBeGreaterThan(0);
    for (const e of flat) expect(Math.abs((e as { offset: number[] }).offset[1]! + DEATH_TM_FOOT)).toBeLessThanOrEqual(0.03);
  });
  it('hệ số cỡ có kẹp', () => {
    expect(hazardMul(100, 4)).toBe(4);
    expect(hazardMul(0.1, 4)).toBe(0.5);
    expect(monScale(0.1)).toBe(0.7);
    expect(monScale(20)).toBe(3);
  });
});
