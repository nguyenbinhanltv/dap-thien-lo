// Số đo hiển thị ở góc phòng tập Diễn Võ Trường (chỉ đọc từ engine, không đổi gì).
import type { Game } from '../engine';
import { isWebGPU } from '../engine/common';

export interface Meters {
  fps: number;
  cpuMs: number;
  drawCalls: number;
  triangles: number;
  textures: number;
  backend: 'WebGPU' | 'WebGL2';
}

/** Ngân sách desktop (CLAUDE.md): dưới 300 draw call, 2 triệu tam giác, CPU dưới 8 ms/khung. */
export const DV_BUDGET = { drawCalls: 300, triangles: 2_000_000, cpuMs: 8 } as const;

export type Tone = 'ok' | 'near' | 'over';

/** Màu cảnh báo: ≥ 85% ngân sách = gần ngưỡng, ≥ 100% = vượt. */
export function budgetTone(v: number, limit: number): Tone {
  return v >= limit ? 'over' : v >= limit * 0.85 ? 'near' : 'ok';
}

/** Lựa chọn hiển thị ĐANG chạy (để đánh dấu nút): renderer thật (WebGPU có thể đã tự lùi WebGL2), chất lượng VFX đang dùng (cờ URL hoặc Thiết Lập), model. */
export interface DvDisplay {
  renderer: 'webgpu' | 'webgl2';
  fxq: 'low' | 'medium' | 'high';
  chr: 'lowpoly' | 'hi';
}

export function activeDisplay(backend: Meters['backend'], fxq: string, chrHi: boolean): DvDisplay {
  return {
    renderer: backend === 'WebGPU' ? 'webgpu' : 'webgl2',
    fxq: fxq === 'low' || fxq === 'medium' ? fxq : 'high',
    chr: chrHi ? 'hi' : 'lowpoly',
  };
}

export function sampleMeters(eng: Game, fps: number): Meters {
  return {
    fps,
    cpuMs: eng.cpuAvg,
    drawCalls: eng.lastRender.drawCalls,
    triangles: eng.lastRender.triangles,
    textures: eng.renderer.info.memory.textures,
    backend: isWebGPU(eng.renderer) ? 'WebGPU' : 'WebGL2',
  };
}
