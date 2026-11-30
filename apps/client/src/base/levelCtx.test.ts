import { LEVELS, LEVEL_ASSETS } from '@dtl/content';
import { terrainOf } from '@dtl/shared';
import { afterAll, describe, expect, it } from 'vitest';
import { biomeAt, groundAt, heightAt, knownLevel, levelAssets, levelId, levelTerrain, setActiveLevel } from './levelCtx';
import { TEST_LEVEL } from './testLevel';

describe('levelCtx (E1-D)', () => {
  afterAll(() => setActiveLevel('dien_vo_v2'));

  it('mặc định là Đài Thí Luyện (dien_vo), hàm bọc trả đúng địa hình của level', () => {
    setActiveLevel('dien_vo_v2');
    expect(levelId()).toBe('dien_vo_v2');
    expect(levelTerrain()).toBe(terrainOf('dien_vo_v2'));
    for (const [x, z] of [
      [2048, 2088],
      [100, 100],
    ])
      expect(heightAt(x!, z!)).toBe(terrainOf('dien_vo_v2').heightAt(x!, z!));
  });

  it('mọi level có LevelDef đều khai báo assets; level alias dùng chung địa hình', () => {
    for (const id of Object.keys(LEVELS)) expect(LEVEL_ASSETS[id], id).toBeDefined();
    setActiveLevel('dien_vo_v2');
    expect(levelTerrain().heightAt).toBe(terrainOf('dien_vo_v2').heightAt);
  });

  it('level thử: đổi hai chiều, địa hình khác rồi trả lại đúng như cũ', () => {
    expect(knownLevel(TEST_LEVEL)).toBe(true);
    setActiveLevel('dien_vo_v2');
    const before = heightAt(2300, 2300);
    setActiveLevel(TEST_LEVEL);
    expect(levelId()).toBe(TEST_LEVEL);
    expect(heightAt(2048, 2048)).toBeCloseTo(150, 0); // đảo chính của level thử
    expect(heightAt(2300, 2300)).not.toBe(before);
    expect(groundAt(100, 100)).toBeLessThan(0);
    expect(biomeAt(100, 100)).toBe('wild');
    setActiveLevel('dien_vo_v2');
    expect(heightAt(2300, 2300)).toBe(before);
  });

  it('level lạ không có assets thì báo lỗi rõ', () => {
    expect(() => levelAssets('khong_co')).toThrow(/assets\.json/);
    expect(knownLevel('khong_co')).toBe(false);
  });
});
