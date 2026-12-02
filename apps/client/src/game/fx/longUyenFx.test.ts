import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { SKILL } from '@dtl/content';
import { CRESCENT_CAP, GROUND_CAP, longUyenCast } from '../../render/vfx/longUyenCast';
import { LONG_UYEN_FX, longUyenFx, longUyenReplaces, luHitTime, type LuSword } from './longUyenFx';

function fakeSword(style: LuSword['style'] = 'thuymac') {
  const log: number[] = [];
  return { sword: { style, setCharge: (v: number) => log.push(v) } satisfies LuSword, log };
}
const ctx = (sword: LuSword, hitIn: number) => ({ sword, from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 0, z: 5 }, hitIn, rate: 1, mine: true });

describe('VFX Long Uyên', () => {
  it('bảng chiêu: mọi id là chiêu thật, có mốc trúng; chỉ thay timeline khi người ra chiêu cầm Long Uyên', () => {
    for (const id of Object.keys(LONG_UYEN_FX)) {
      expect(SKILL.get(id), id).toBeDefined();
      expect(luHitTime(id)).toBeGreaterThan(0.2);
    }
    const { sword } = fakeSword();
    // chưa phát VFX Long Uyên cho thanh này (sân khấu bỏ qua) → timeline cũ vẫn vẽ
    expect(longUyenReplaces('skl_kiem_khi_tram', { longUyen: sword })).toBe(false);
    longUyenFx(new THREE.Group()).play('cast', ctx(sword, 0.4));
    expect(longUyenReplaces('skl_kiem_khi_tram', { longUyen: sword })).toBe(true);
    expect(longUyenReplaces('skl_kiem_khi_tram', { longUyen: null })).toBe(false);
    expect(longUyenReplaces('skl_van_kiem_quy_tong', { longUyen: sword })).toBe(false);
    longUyenFx().clear();
  });

  it('tung chiêu: kiếm tụ lực tới đỉnh lúc phát rồi về 0, trận đồ + 3 lưỡi sống rồi tự dọn', () => {
    const fx = longUyenFx(new THREE.Group());
    const { sword, log } = fakeSword('uminh');
    fx.play('cast', ctx(sword, 0.5));
    expect(longUyenCast().live).toEqual({ arrays: 1, crescents: 3 });
    for (let i = 0; i < 100; i++) fx.update(1 / 30);
    expect(Math.max(...log)).toBeGreaterThan(0.9);
    expect(log.at(-1)).toBe(0);
    expect(fx.active).toBe(0);
    expect(longUyenCast().live).toEqual({ arrays: 0, crescents: 0 });
  });

  it('đòn thường: một lưỡi, không trận đồ; chồng nhiều chiêu không vượt sức chứa; clear dọn sạch', () => {
    const fx = longUyenFx(new THREE.Group());
    const { sword } = fakeSword();
    fx.play('basic', { ...ctx(sword, 0.26), combo: 1 });
    expect(longUyenCast().live).toEqual({ arrays: 0, crescents: 1 });
    for (let i = 0; i < 10; i++) fx.play('ult', ctx(sword, 0.8));
    expect(longUyenCast().live.arrays).toBeLessThanOrEqual(GROUND_CAP);
    expect(longUyenCast().live.crescents).toBeLessThanOrEqual(CRESCENT_CAP);
    fx.clear();
    expect(fx.active).toBe(0);
    expect(longUyenCast().live).toEqual({ arrays: 0, crescents: 0 });
  });
});
