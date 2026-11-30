import { describe, expect, it } from 'vitest';
import { brushGeometry, brushPhase, brushProfile, paperErode, BRUSH_WIDTH } from './brush';
import { validateFxTimeline } from '@dtl/shared';
import { shapeGeometry, shapeKind } from './fxShapes';
import { spriteCell, SPRITE_GROUPS } from './art';

describe('nét cọ Thủy Mặc (brush)', () => {
  it('mặt cắt: đầu nặng lên nhanh, đuôi thon về 0', () => {
    expect(brushProfile(0)).toBe(0);
    expect(brushProfile(0.1)).toBeGreaterThan(0.95);
    expect(brushProfile(0.5)).toBeGreaterThan(0.95);
    expect(brushProfile(0.75)).toBeLessThan(brushProfile(0.5));
    expect(brushProfile(1)).toBeCloseTo(0, 5);
    for (let i = 0; i <= 20; i++) {
      const p = brushProfile(i / 20);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1 + 1e-9);
    }
  });

  it('paperErode: ngưỡng 0 không tan; tăng ngưỡng thì chỗ nhiễu thấp tan trước và rìa có kim tuyến', () => {
    expect(paperErode(0.2, 0)).toEqual({ alive: 1, gold: 0 });
    // Nhiễu thấp dưới ngưỡng: đã tan, không kim tuyến (kim tuyến chỉ ở dải ngay trên ngưỡng).
    const gone = paperErode(0.2, 0.6);
    expect(gone.alive).toBe(0);
    expect(gone.gold).toBe(0);
    // Ngay trên ngưỡng: còn mực và có kim tuyến.
    const edge = paperErode(0.61, 0.6);
    expect(edge.alive).toBe(1);
    expect(edge.gold).toBeGreaterThan(0.5);
    // Xa trên ngưỡng: nguyên vẹn, hết kim tuyến.
    const solid = paperErode(0.9, 0.6);
    expect(solid.alive).toBe(1);
    expect(solid.gold).toBe(0);
    // Ngưỡng tăng thì phần sống chỉ giảm.
    let prev = 2;
    for (let t = 0.05; t <= 1.1; t += 0.05) {
      const a = paperErode(0.5, t).alive;
      expect(a).toBeLessThanOrEqual(prev + 1e-9);
      prev = a;
    }
  });

  it('brushPhase: đầu quét hết trong `sweep`, tan từ `erodeFrom`', () => {
    expect(brushPhase(0, 0.3, 0.5).head).toBe(0);
    expect(brushPhase(0.3, 0.3, 0.5).head).toBeCloseTo(1.06, 5);
    expect(brushPhase(1, 0.3, 0.5).head).toBeCloseTo(1.06, 5);
    expect(brushPhase(0.4, 0.3, 0.5).erode).toBe(0);
    expect(brushPhase(1, 0.3, 0.5).erode).toBeCloseTo(1.1, 5);
    expect(brushPhase(0.5, 0, 0.5).head).toBeGreaterThan(0);
  });

  it('lưới: thẳng dọc +Z dài 1; cung 120° bao ngang ≈ 1; UV trong 0..1, chỉ mục hợp lệ, ít tam giác', () => {
    for (const arc of [0, 120]) {
      const g = brushGeometry(arc);
      const p = g.getAttribute('position');
      const uv = g.getAttribute('uv');
      expect(uv.count).toBe(p.count);
      expect(Math.max(...Array.from(g.index!.array))).toBeLessThan(p.count);
      expect(g.index!.count / 3).toBeLessThanOrEqual(400);
      for (let i = 0; i < p.count; i++) {
        expect(Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))).toBe(true);
        expect(uv.getX(i)).toBeGreaterThanOrEqual(0);
        expect(uv.getX(i)).toBeLessThanOrEqual(1);
        expect(uv.getY(i)).toBeGreaterThanOrEqual(0);
        expect(uv.getY(i)).toBeLessThanOrEqual(1);
        expect(p.getY(i)).toBe(0);
      }
    }
    const g0 = brushGeometry(0);
    g0.computeBoundingBox();
    expect(g0.boundingBox!.max.z - g0.boundingBox!.min.z).toBeCloseTo(1, 5);
    expect(g0.boundingBox!.max.x - g0.boundingBox!.min.x).toBeCloseTo(BRUSH_WIDTH, 5);
    const g1 = brushGeometry(120);
    g1.computeBoundingBox();
    expect(g1.boundingBox!.max.x - g1.boundingBox!.min.x).toBeGreaterThan(0.9);
    expect(g1.boundingBox!.max.x - g1.boundingBox!.min.x).toBeLessThan(1.6);
  });

  it('hình brush/brush_arc dùng kiểu `brush`, dựng một lần (memo)', () => {
    for (const s of ['brush', 'brush_arc'] as const) {
      expect(shapeKind(s)).toBe('brush');
      expect(shapeGeometry(s)).toBe(shapeGeometry(s));
    }
    expect(shapeGeometry('brush')).not.toBe(shapeGeometry('brush_arc'));
  });

  it('atlas `tm`: nét cọ ở ô 0–7, hình Vạn Kiếm ở ô 8–15, tia sét 16–19, cận chiến 20–24, lưới 4×7', () => {
    expect(SPRITE_GROUPS.tm.cols * SPRITE_GROUPS.tm.rows).toBe(28);
    expect(spriteCell('tm_bolt_v')).toEqual({ group: 'tm', idx: 16 });
    expect(spriteCell('tm_bolt_thin')).toEqual({ group: 'tm', idx: 19 });
    expect(spriteCell('tm_arc_v')).toEqual({ group: 'tm', idx: 20 });
    expect(spriteCell('tm_poly')).toEqual({ group: 'tm', idx: 24 });
    for (let i = 1; i <= 8; i++) expect(spriteCell(`tm_brush_${i}`)).toEqual({ group: 'tm', idx: i - 1 });
    expect(spriteCell('tm_sword')).toEqual({ group: 'tm', idx: 8 });
    expect(spriteCell('tm_swish')).toEqual({ group: 'tm', idx: 15 });
  });

  it('timeline: hình brush nhận `sprite` (ô vân cọ); hình khác ngoài sprite/brush thì không', () => {
    const ev = (o: object) => ({ skill: 'skl_kiem_khi_tram', events: [{ type: 'mesh', t: 0, dur: 0.3, at: 'target', tone: 'body', alpha: 1, ...o }] });
    const errs = (o: object) => validateFxTimeline(ev(o) as never, () => true);
    expect(errs({ shape: 'brush_arc', sprite: 'tm_brush_2', rev: true })).toEqual([]);
    expect(errs({ shape: 'brush', sprite: 'khong_co' }).length).toBeGreaterThan(0);
    expect(errs({ shape: 'burst', sprite: 'tm_brush_2' }).length).toBeGreaterThan(0);
  });
});
