import { describe, expect, it } from 'vitest';
import { STAGE_HALF, dv2Zone } from '@dtl/shared';
import { STAGE_RIDGES } from '../../render/style/thuymac/envPaper';
import { DIRECTOR_DEFAULT, type DirectorOpts } from './director';

/** Khung cũ nhất (0,6 rad, FOV 32°, 25 m; cờ `?idlecam=top` đã gỡ): chỉ còn làm mốc so sánh cho phông `stage`. */
const DIRECTOR_TOP: DirectorOpts = { yaw: Math.PI, pitch: 0.6, fov: 32, baseDist: 25, minDist: 17, maxDist: 34 };

/** Độ cao (m, trên mặt sân) của tia mép trên khung tại điểm cách mép bắc sân `out` mét, khi camera nhìn vào tâm sàn đấu từ khoảng cách `dist`. */
function topRayHeight(o: DirectorOpts, dist: number, out: number): number {
  const camH = Math.sin(o.pitch) * dist + 1.2;
  const back = Math.cos(o.pitch) * dist;
  const arena = dv2Zone('arena');
  // +z là nam: camera đứng phía nam tâm sàn đấu; mép bắc sân ở z = tâm sân − STAGE_HALF (sàn đấu lệch 6 m về bắc so với tâm sân).
  const toNorthEdge = back + STAGE_HALF - 6;
  expect(arena.r).toBe(10);
  return camH - (toNorthEdge + out) * Math.tan(o.pitch - (o.fov * Math.PI) / 360);
}

describe('khung camera sân khấu idle và phông núi `stage`', () => {
  it('chân trời không vào khung: tia mép trên vẫn chúc xuống (không lộ mép trên của trời giấy)', () => {
    for (const o of [DIRECTOR_DEFAULT, DIRECTOR_TOP]) expect(o.pitch).toBeGreaterThan((o.fov * Math.PI) / 360 + 0.02);
  });

  it('khung mới giữ cỡ nhân vật trên màn như khung cũ (khoảng cách × tan nửa FOV lệch < 6%)', () => {
    const size = (o: DirectorOpts, d: number) => 1 / (d * Math.tan((o.fov * Math.PI) / 360));
    for (const k of ['baseDist', 'minDist', 'maxDist'] as const) {
      const r = size(DIRECTOR_DEFAULT, DIRECTOR_DEFAULT[k]) / size(DIRECTOR_TOP, DIRECTOR_TOP[k]);
      expect(Math.abs(r - 1), k).toBeLessThan(0.06);
    }
  });

  it('ở khoảng cách gốc, cả ba lớp núi lộ sống núi dưới mép trên khung; khung cũ thì không lớp nào lộ', () => {
    STAGE_RIDGES.forEach((L, i) => {
      // sống núi điển hình của ảnh vẽ tay nằm ở ~40% chiều cao ảnh
      const crest = 0.4 * L.h - L.sink;
      expect(crest, `lớp ${i} phải nhô khỏi mặt đất`).toBeGreaterThan(0.5);
      expect(topRayHeight(DIRECTOR_DEFAULT, DIRECTOR_DEFAULT.baseDist, L.out), `lớp ${i}`).toBeGreaterThan(crest + 0.5);
      expect(topRayHeight(DIRECTOR_TOP, DIRECTOR_TOP.baseDist, L.out), `lớp ${i} (khung cũ)`).toBeLessThan(0);
    });
  });

  it('camera vào sát nhất vẫn thấy chân lớp gần và lớp giữa', () => {
    for (const i of [1, 2]) expect(topRayHeight(DIRECTOR_DEFAULT, DIRECTOR_DEFAULT.minDist, STAGE_RIDGES[i]!.out), `lớp ${i}`).toBeGreaterThan(1.5);
  });

  it('lớp xếp xa → gần, lớp xa thấp hơn lớp gần (viễn cận), tấm đủ rộng cho bề ngang khung 16:9 cộng 10 m pan', () => {
    const tanH = Math.tan((DIRECTOR_DEFAULT.fov * Math.PI) / 360);
    for (let i = 1; i < STAGE_RIDGES.length; i++) {
      expect(STAGE_RIDGES[i]!.out).toBeLessThan(STAGE_RIDGES[i - 1]!.out);
      expect(STAGE_RIDGES[i]!.h).toBeGreaterThan(STAGE_RIDGES[i - 1]!.h);
    }
    for (const L of STAGE_RIDGES) {
      const d = Math.cos(DIRECTOR_DEFAULT.pitch) * DIRECTOR_DEFAULT.maxDist + STAGE_HALF - 6 + L.out;
      const halfView = d * tanH * (16 / 9) + 10;
      expect((L.h * (4096 / 768) * L.rep) / 2, `out ${L.out}`).toBeGreaterThan(halfView);
    }
  });
});
