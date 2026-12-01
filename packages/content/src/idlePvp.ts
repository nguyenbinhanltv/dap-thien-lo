// Hệ số cân bằng riêng cho Luận Đạo (PvP). Lực chiến đo ở bù nhìn không thấy hồi/khiên/hồi sinh/phản sát thương nên đối đầu ngang lực chiến lệch;
// `pvpBuild` nhân HP và ATK của build theo hệ số (hướng tu, cấp, độ mạnh trang bị). Chỉ áp ở PvP, không đụng nhịp cày.
// Bảng số do `pnpm idle:pvp --fit` khớp (ma trận hướng×hướng ngang lực chiến, từng mốc cấp × từng mốc trang bị): dán kết quả vào `PVP_PATH_SCALE`.
import type { IdleBuild } from '@dtl/shared';
import { refBuild, type RefGear } from './idleBuild';
import { lcOf } from './idleMeasure';

export const PVP_ANCHOR_LEVELS = [16, 20, 28, 35, 43, 47] as const;
/** Ba mốc trang bị làm trục khớp: yếu (Phàm), vừa (Huyền +3), mạnh (Thiên +5). Build nằm giữa các mốc được nội suy theo lực chiến. */
export const PVP_GEARS: readonly RefGear[] = [
  { q: 0, plus: 0 },
  { q: 2, plus: 3 },
  { q: 4, plus: 5 },
];

/** `PVP_PATH_SCALE[hướng][mốc cấp][mốc trang bị]`; hướng chưa khai = 1. */
export const PVP_PATH_SCALE: Record<string, number[][]> = {
  kiem_tu: [[1.14, 1.12, 1.13], [1.15, 1.15, 1.14], [1.16, 1.13, 1.13], [1.13, 1.14, 1.13], [1.15, 1.14, 1.14], [1.15, 1.14, 1.12]],

  // Hướng đặc biệt (Tuyệt Thức Kiếm Tu): khớp riêng bằng `pnpm idle:pvp --fit-special` (Kiếm tu giữ nguyên); mốc cấp < 30 bằng mốc 35 (chưa mở).
  tuyet_thuc: [[1.23, 1.23, 1.21], [1.23, 1.23, 1.21], [1.23, 1.23, 1.21], [1.23, 1.23, 1.21], [1.22, 1.23, 1.21], [1.23, 1.21, 1.2]],
};

const anchorLc = new Map<string, number[]>();
/** Lực chiến của hướng tu ở `level` với ba bộ trang bị mốc (nhớ lại). */
function gearAnchors(path: string, level: number): number[] {
  const key = `${path}@${level}`;
  let v = anchorLc.get(key);
  if (!v) {
    v = PVP_GEARS.map((g) => lcOf(refBuild(path, level, g)).lc);
    anchorLc.set(key, v);
  }
  return v;
}

/** Vị trí 0..2 của lực chiến `lc` trên ba mốc trang bị của (hướng, cấp), nội suy tuyến tính, kẹp hai đầu. */
export function gearPosition(path: string, level: number, lc: number): number {
  const a = gearAnchors(path, level);
  if (lc <= (a[0] as number)) return 0;
  if (lc >= (a[2] as number)) return 2;
  return lc <= (a[1] as number) ? (lc - (a[0] as number)) / ((a[1] as number) - (a[0] as number)) : 1 + (lc - (a[1] as number)) / ((a[2] as number) - (a[1] as number));
}

const lerp = (x: number, y: number, t: number): number => x + (y - x) * t;

/** Hệ số PvP của (hướng, cấp) ở vị trí trang bị `gear` (0..2): nội suy hai chiều. */
export function pvpScaleAt(path: string | undefined, level: number, gear: number): number {
  const t = PVP_PATH_SCALE[path ?? ''];
  const A = PVP_ANCHOR_LEVELS;
  if (!t || t.length !== A.length) return 1;
  const row = (i: number): number => {
    const r = t[i] as number[];
    const g = Math.min(2, Math.max(0, gear));
    return g <= 1 ? lerp(r[0] as number, r[1] as number, g) : lerp(r[1] as number, r[2] as number, g - 1);
  };
  if (level <= A[0]) return row(0);
  for (let i = 1; i < A.length; i++) {
    if (level <= (A[i] as number)) return lerp(row(i - 1), row(i), (level - (A[i - 1] as number)) / ((A[i] as number) - (A[i - 1] as number)));
  }
  return row(A.length - 1);
}

/** Build đưa vào trận Luận Đạo. `lc` (nếu đã biết, chưa nhân hệ số) tránh đo lại. */
export function pvpBuild(b: IdleBuild, lc?: number): IdleBuild {
  const path = b.path;
  if (!path || !PVP_PATH_SCALE[path]) return b;
  const level = b.stats.level;
  const s = pvpScaleAt(path, level, gearPosition(path, level, lc ?? lcOf(b).lc));
  return s === 1 ? b : { ...b, stats: { ...b.stats, hp: Math.round(b.stats.hp * s), atk: Math.round(b.stats.atk * s) } };
}
