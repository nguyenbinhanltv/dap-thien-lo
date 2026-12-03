import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { hexToHsv, isWarningHue } from './monsterInk';
import { THUYMAC } from './env';
import { TM_HURT_PATCHED, tmHurtInk } from './hurt';
import {
  TM_BOSS_LIFT_MAX,
  TM_BOSS_LIFT_TO,
  TM_BOSS_MARK_FADE,
  TM_BOSS_MARK_HOVER_FADE,
  TM_BOSS_MARK_KEY,
  TM_BOSS_PATCHED,
  tmBossGroundMark,
  tmBossLiftGain,
  tmBossMarkLevel,
  tmBossReadable,
} from './bossRead';

describe('bossRead: boss đọc rõ hình ở Thủy Mặc', () => {
  it('nâng vùng tối: hệ số ≥ 1, trần TM_BOSS_LIFT_MAX, vùng sáng không đổi, giữ thứ tự sáng tối', () => {
    let prev = 0;
    for (let i = 0; i <= 200; i++) {
      const l = i / 200;
      const g = tmBossLiftGain(l);
      expect(g).toBeGreaterThanOrEqual(1);
      expect(g).toBeLessThanOrEqual(TM_BOSS_LIFT_MAX + 1e-9);
      if (l >= TM_BOSS_LIFT_TO) expect(g).toBe(1);
      // Độ sáng sau nâng không giảm theo độ sáng gốc (nếp vải không đảo sáng tối).
      const out = l * g;
      expect(out + 1e-9).toBeGreaterThanOrEqual(prev);
      prev = out;
    }
    // Vùng tối thật sự được nâng rõ.
    expect(tmBossLiftGain(0.05)).toBeGreaterThan(1.5);
  });

  it('màu viền/bóng tiếp xúc chỉ là mực + giấy (không đỏ/cam)', () => {
    for (const hex of [THUYMAC.ink, THUYMAC.paper]) {
      const c = hexToHsv(hex);
      expect(isWarningHue(c.h, c.s), hex).toBe(false);
    }
  });

  it('gắn một lần vào outputNode, lớp trúng đòn bọc tiếp (không ghi đè)', () => {
    const m = new THREE.MeshStandardNodeMaterial();
    tmBossReadable(m);
    const read = m.outputNode;
    expect(read).toBeTruthy();
    expect(m.userData[TM_BOSS_PATCHED]).toBe(true);
    tmBossReadable(m);
    expect(m.outputNode).toBe(read);
    tmHurtInk(m, 2);
    expect(m.userData[TM_HURT_PATCHED]).toBe(true);
    expect(m.outputNode).not.toBe(read);
  });

  it('bóng tiếp xúc: dùng chung hình học + material, phẳng, không đổ bóng; tan khi gục', () => {
    const a = tmBossGroundMark(1.5);
    const b = tmBossGroundMark(3);
    expect(a.geometry).toBe(b.geometry);
    expect(a.material).toBe(b.material);
    expect(a.scale.x).toBe(1.5);
    expect(a.castShadow).toBe(false);
    expect(a.renderOrder).toBeLessThan(-3); // dưới mọi lớp VFX trong suốt (vạch báo 0, decal −1, vết mực −2/−3)
    expect((a.material as THREE.Material).depthWrite).toBe(false);
    expect(a.userData[TM_BOSS_MARK_KEY]).toBe(1);
    a.geometry.computeBoundingBox();
    expect(a.geometry.boundingBox!.max.y - a.geometry.boundingBox!.min.y).toBeLessThan(1e-6);
    expect(tmBossMarkLevel(-1)).toBe(1);
    expect(tmBossMarkLevel(0)).toBe(1);
    expect(tmBossMarkLevel(TM_BOSS_MARK_FADE / 2)).toBeCloseTo(0.5);
    expect(tmBossMarkLevel(TM_BOSS_MARK_FADE * 2)).toBe(0);
    // Boss bay cao: bóng nhạt dần theo độ cao, không mất hẳn.
    expect(tmBossMarkLevel(-1, 0.3)).toBe(1);
    expect(tmBossMarkLevel(-1, 2.5)).toBeLessThan(1);
    expect(tmBossMarkLevel(-1, 2.5)).toBeGreaterThan(tmBossMarkLevel(-1, 5));
    expect(tmBossMarkLevel(-1, 5)).toBeCloseTo(1 - TM_BOSS_MARK_HOVER_FADE);
  });
});
