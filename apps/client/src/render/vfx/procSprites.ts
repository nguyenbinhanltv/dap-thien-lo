import { abs, atan, clamp, cos, exp, float, floor, fract, length, select, sin, smoothstep, vec4 } from 'three/tsl';
import { type N } from './common';
import { FLAGS } from '../../base/flags';

/**
 * Ô sprite thủ tục (sprite → code). Mỗi ô là một hàm TSL giải tích (không phụ thuộc độ phân giải) nhận `uv` 0..1 của quad
 * và trả (độ sáng, độ sáng, độ sáng, alpha) — cùng quy ước với một ô vẽ tay, nên `spriteNodesFor(group, tile)` giữ nguyên
 * bảng màu theo phong cách, độ tan, seed và mọi tham số của timeline JSON.
 *
 * `PROC_TILES` là bảng ánh xạ TÊN Ô ở art.ts → ô thủ tục, chỉ chứa ô ĐÃ qua cổng chất lượng; `?procfx=0` trả về sprite (so A/B). Ô chỉ được thêm khi
 * qua cổng chất lượng (ảnh đặt cạnh sprite, cổng VFX từng chiêu, --fxperf; ghi kết quả ở docs/handbook/dien-vo-truong.md, mục sprite → code).
 * Ô đang chấm đặt ở `PROC_TRIAL` (chỉ bật bằng `?procfx=trial`). Các ô đã thử mà KHÔNG đạt (lưới lục giác, vũng mực, vệt đao, vòng chuông,
 * tia và lưỡi liềm trăng) đã gỡ khỏi mã; lý do và số đo ở sổ tay, mã cũ ở lịch sử git (PR #925, #928 và PR gỡ này).
 */
export type ProcTile = (q: N) => N;

const gray = (l: N, a: N): N => vec4(l, l, l, a);
const mix01 = (a: N, b: N, t: N): N => a.add(b.sub(a).mul(t));
const step01 = (x: N): N => smoothstep(0, 0.02, x);

/**
 * Sao chớp (`kiem_flash`, `dao_flash`): lõi sáng + gai thon theo hướng. `axis`/`diag` = độ dài gai 4 hướng trục / 4 hướng chéo (0..1 tính từ tâm,
 * 0 = không có), `thick` = bề rộng gốc gai, `halo` = độ sáng quầng mềm quanh lõi.
 */
const starTile =
  (axis: number, diag: number, thick: number, halo: number): ProcTile =>
  (q) => {
    const p = q.sub(0.5).mul(2);
    const r = length(p).add(1e-4);
    const ang = atan(p.y, p.x);
    // Khoảng cách vuông góc tới gai gần nhất (gai mỗi π/4; chẵn = trục, lẻ = chéo).
    const sector = floor(ang.mul(4 / Math.PI).add(0.5));
    const da = ang.sub(sector.mul(Math.PI / 4));
    const perp = r.mul(sin(abs(da)));
    const isAxis = select(fract(sector.mul(0.5)).lessThan(0.25), float(1), float(0));
    const len = mix01(float(diag), float(axis), isAxis);
    const along = r.mul(cos(da));
    const taper = clamp(float(1).sub(along.div(len)), 0, 1);
    const w = float(thick).mul(taper).add(0.004);
    const spike = smoothstep(w, w.mul(0.15), perp).mul(taper).mul(step01(along));
    const core = exp(r.mul(-9)).mul(1.2).add(exp(r.mul(-3)).mul(halo));
    const lum = clamp(spike.mul(0.95).add(core), 0, 1);
    return gray(lum, clamp(spike.add(core), 0, 1));
  };

/** Tên ô ở art.ts → ô thủ tục (chỉ ô đã đạt; `?procfx=0` bỏ qua bảng này). */
export const PROC_TILES = {
  kiem_flash: starTile(0.95, 0.3, 0.07, 0.12),
  dao_flash: starTile(0.95, 0.62, 0.035, 0.07),
} as const;
/** Ô ĐANG CHẤM (chưa qua cổng): chỉ bật bằng `?procfx=trial`, để bản làm việc dùng chung không đổi hình khi chưa đạt. Đạt thì chuyển lên `PROC_TILES`. */
export const PROC_TRIAL = {} as const satisfies Record<string, ProcTile>;
/** Mọi ô có vật liệu `proc_<tên>` (đã đạt + đang chấm). */
export const PROC_ALL = { ...PROC_TILES, ...PROC_TRIAL } as const;
export type ProcTileName = keyof typeof PROC_ALL;
export type ProcKind = `proc_${ProcTileName}`;
export const procKind = (name: ProcTileName): ProcKind => `proc_${name}`;
const own = (o: object, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k);
/** Loại vật liệu cần nạp trước theo cờ hiện tại. */
export const PROC_KINDS: readonly ProcKind[] = (Object.keys(PROC_ALL) as ProcTileName[])
  .filter((n) => (own(PROC_TILES, n) ? FLAGS.procFx : FLAGS.procTrial))
  .map(procKind);
/** Tra theo tên sprite bất kỳ (chuỗi tự do từ JSON fx); null = dùng sprite vẽ tay. */
export const procTileOf = (sprite: string | undefined): ProcTileName | null => {
  if (!sprite) return null;
  if (own(PROC_TILES, sprite)) return FLAGS.procFx ? (sprite as ProcTileName) : null;
  return FLAGS.procTrial && own(PROC_TRIAL, sprite) ? (sprite as ProcTileName) : null;
};
