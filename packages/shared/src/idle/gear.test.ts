import { describe, expect, it } from 'vitest';
import { AM_HU_LEVEL, DUONG_THUC_LEVEL, HOA_THAN_LEVEL, KET_DAN_LEVEL, TRUC_CO_LEVEL } from '../formulas';
import { IDLE_GEAR_SLOTS, gearIconId } from './gear';

describe('gearIconId', () => {
  it('suy Đồ Phổ theo đại cảnh giới của ilvl', () => {
    expect(gearIconId('weapon', 1)).toBe('dp_weapon_r0');
    expect(gearIconId('weapon', TRUC_CO_LEVEL - 1)).toBe('dp_weapon_r0');
    expect(gearIconId('robe', TRUC_CO_LEVEL)).toBe('dp_robe_r1');
    expect(gearIconId('ring', KET_DAN_LEVEL)).toBe('dp_ring_r2');
    expect(gearIconId('head', HOA_THAN_LEVEL)).toBe('dp_head_r4');
    expect(gearIconId('jade', AM_HU_LEVEL)).toBe('dp_jade_r7');
    expect(gearIconId('boots', DUONG_THUC_LEVEL)).toBe('dp_boots_r8');
  });

  it('kẹp ilvl lạ về r0..r8', () => {
    expect(gearIconId('belt', 0)).toBe('dp_belt_r0');
    expect(gearIconId('belt', -5)).toBe('dp_belt_r0');
    expect(gearIconId('belt', Number.NaN)).toBe('dp_belt_r0');
    expect(gearIconId('belt', 999)).toBe('dp_belt_r8');
  });

  it('đủ 72 ID khác nhau cho 8 ô × 9 cảnh giới', () => {
    const levels = [1, TRUC_CO_LEVEL, KET_DAN_LEVEL, 24, HOA_THAN_LEVEL, 32, 36, AM_HU_LEVEL, DUONG_THUC_LEVEL];
    const ids = new Set(IDLE_GEAR_SLOTS.flatMap((s) => levels.map((l) => gearIconId(s, l))));
    expect(ids.size).toBe(72);
  });
});
