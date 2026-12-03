import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { TM_BOSS_INK_AMT, TM_BOSS_PATCHED } from './bossRead';
import { THUYMAC } from './env';
import { hasTmHurt } from './hurt';
import {
  TM_BLOCK_ALBEDO_MAX,
  TM_BLOCK_EDGE_INK,
  TM_BLOCK_EDGE_JITTER,
  TM_BLOCK_POOL_INK,
  TM_BLOCK_STROKE_GAP,
  TM_BLOCK_STROKE_INK,
  TM_BLOCK_STROKE_LIGHT,
  TM_BLOCK_STROKE_DARK,
  TM_BLOCK_WASH,
  tmBlockBossMaterial,
  tmBlockWashBounds,
} from './blockInk';

describe('blockInk: boss model khối quét mực ở Thủy Mặc', () => {
  it('lớp quét mực giữ màu thân: không đen đặc, không sáng hơn giấy', () => {
    const [lo, hi] = tmBlockWashBounds();
    // Sợi đậm nhất trên vùng mực đọng sát chân vẫn còn hơn 1/3 màu thân; chỗ sáng nhất không quá ×1,7 và bị chặn dưới màu giấy.
    expect(lo).toBeGreaterThan(0.33);
    expect(hi).toBeLessThan(1.7);
    expect(TM_BLOCK_WASH[0]).toBeLessThan(TM_BLOCK_WASH[1]);
    expect(TM_BLOCK_STROKE_DARK).toBeLessThan(1);
    expect(TM_BLOCK_STROKE_LIGHT).toBeGreaterThan(1);
    const paper = new THREE.Color(THUYMAC.paper);
    expect(TM_BLOCK_ALBEDO_MAX).toBeLessThan(Math.min(paper.r, paper.g, paper.b));
    expect(TM_BLOCK_POOL_INK).toBeLessThanOrEqual(0.25);
    for (const k of [TM_BLOCK_STROKE_INK, TM_BLOCK_STROKE_GAP]) {
      expect(k).toBeGreaterThan(0);
      expect(k).toBeLessThanOrEqual(1);
    }
    // Nhiễu mép không đủ để mặt nhìn thẳng (fresnel ~0) dính nét mực mép (ngưỡng 0,82).
    expect(TM_BLOCK_EDGE_JITTER).toBeLessThan(0.3);
    // Mặt phẳng dính mực cả mặt nên nét mực mép của model khối nhẹ hơn boss có skin.
    expect(TM_BLOCK_EDGE_INK).toBeLessThan(TM_BOSS_INK_AMT);
  });

  it('một material dùng chung: màu đỉnh qua colorNode, có lớp đọc hình + mực trúng đòn', () => {
    const m = tmBlockBossMaterial();
    expect(tmBlockBossMaterial()).toBe(m);
    expect(m.colorNode).toBeTruthy();
    // Màu đỉnh đọc tay trong `colorNode` (bật `vertexColors` sẽ nhân màu đỉnh thêm lần nữa).
    expect(m.vertexColors).toBe(false);
    expect(m.userData[TM_BOSS_PATCHED]).toBe(true);
    expect(hasTmHurt(m)).toBe(true);
    expect(m.outputNode).toBeTruthy();
    expect(m.transparent).toBe(false);
  });
});
