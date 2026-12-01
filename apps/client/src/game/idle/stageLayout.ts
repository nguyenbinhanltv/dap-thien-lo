// Bố trí sân khấu trận idle trên Đài Thí Luyện (?room=v2). Hàm thuần: chỉ toạ độ, không dựng hình.
// Nguồn toạ độ: `props.sandbox.ts` (STAGE_ALLY_SLOTS, STAGE_WAVE_ARC, STAGE_PVP_SLOTS, khu boss/arena).
import type { ArenaBounds, FloorRect } from './director';
import { STAGE_CENTER, STAGE_HALF, STAGE_ALLY_SLOTS, STAGE_PVP_SLOTS, STAGE_WAVE_ARC, sandboxSpawnAt, dv2Zone } from '@dtl/shared';

export interface Pt {
  x: number;
  z: number;
}

export type StageKind = 'arena' | 'boss' | 'pvp';

/** Chỗ phe ta đứng: một nhân vật đứng ô thứ hai (lệch trái tâm); hạng ô dùng cho đồng hành sau này. */
export function allyHome(kind: StageKind, slot: number): Pt {
  if (kind === 'pvp') return { ...STAGE_PVP_SLOTS[0]! };
  if (kind === 'boss') {
    const b = dv2Zone('boss');
    return { x: b.x + (slot - 1) * 3, z: b.z + (b.r ?? 7) - 0.3 };
  }
  return { ...STAGE_ALLY_SLOTS[(1 + slot) % STAGE_ALLY_SLOTS.length]! };
}

/** Chỗ địch đứng cuối cùng (sau khi vào sân): `i`-th trong `n` của đợt; hàng trước tiến gần phe ta, hàng sau giữ ở cung. */
export function enemyHome(kind: StageKind, i: number, n: number, boss: boolean, front: boolean): Pt {
  if (kind === 'pvp') return { ...STAGE_PVP_SLOTS[1]! };
  const base = sandboxSpawnAt(i, n, boss);
  if (boss || !front) return base;
  const ally = allyHome(kind, 0);
  return { x: base.x + (ally.x - base.x) * 0.38, z: base.z + (ally.z - base.z) * 0.38 };
}

/** Điểm quái bước ra từ ngoài rìa sân: lùi theo hướng từ phe ta qua chỗ đứng thêm `back` mét. */
export function enemyEntry(home: Pt, kind: StageKind, back = 9): Pt {
  const ally = allyHome(kind, 0);
  const dx = home.x - ally.x;
  const dz = home.z - ally.z;
  const d = Math.hypot(dx, dz) || 1;
  return { x: home.x + (dx / d) * back, z: home.z + (dz / d) * back };
}

/** Hướng (yaw, quy ước Three: 0 = +z, tăng ngược chiều kim đồng hồ nhìn từ trên) nhìn từ `a` tới `b`. */
export function yawTo(a: Pt, b: Pt): number {
  return Math.atan2(b.x - a.x, b.z - a.z);
}

/** Lối quái tiến vào mà camera toàn cảnh phải thấy (m, tính từ chỗ đứng cuối; xa hơn thì quái mới bắt đầu bước ra từ ngoài rìa khung). */
const OVERVIEW_ENTRY_BACK = 6;

/**
 * Vùng chiến đấu CỐ ĐỊNH của từng loại đấu trường cho camera toàn cảnh (`fitOverview`), từ dữ liệu bố trí (chỗ phe ta, cung quái, lối quái tiến vào, khu Ải Chủ,
 * bục Luận Đạo), không phụ thuộc vị trí quái từng khung. Chỉ gồm vùng chiến đấu, không gồm sàn trống/bệ lân cận, để nhân vật to nhất có thể.
 */
export function overviewBounds(kind: StageKind): ArenaBounds {
  if (kind === 'pvp') {
    return { pts: STAGE_PVP_SLOTS.flatMap((s) => [{ x: s.x - 3, z: s.z - 3 }, { x: s.x + 3, z: s.z + 3 }]), h: 3, pad: 1 };
  }
  if (kind === 'boss') {
    const z = dv2Zone('boss');
    const r = (z.r ?? 7) + 0.5;
    const pts = Array.from({ length: 16 }, (_, i) => ({ x: z.x + Math.cos((i / 16) * Math.PI * 2) * r, z: z.z + Math.sin((i / 16) * Math.PI * 2) * r }));
    return { pts, h: 5, pad: 0.6 };
  }
  const pts: Pt[] = [...STAGE_ALLY_SLOTS];
  for (const a of STAGE_WAVE_ARC) {
    pts.push(a, enemyEntry(a, kind, OVERVIEW_ENTRY_BACK));
  }
  return { pts, h: 3, pad: 1 };
}

/** Vùng an toàn của màn hình: dải HUD trên (đo từ `.hh` nếu có, tối thiểu 10%, tối đa 30%) và dải dưới (Thanh Mạch Thạch + tab: 17%, khổ dọc 22%). */
export function safeAreaFor(w: number, h: number, hudBottomPx?: number): { top: number; bottom: number } {
  const measured = hudBottomPx && h > 0 ? hudBottomPx / h : 0;
  return { top: Math.min(0.3, Math.max(0.1, measured)), bottom: w < h ? 0.22 : 0.17 };
}

/** Mặt sàn Đài Thí Luyện (56 × 56 m): ngoài đây là giấy/viền, không muốn lộ ở camera toàn cảnh. */
export const STAGE_FLOOR: FloorRect = { x0: STAGE_CENTER.x - STAGE_HALF, x1: STAGE_CENTER.x + STAGE_HALF, z0: STAGE_CENTER.z - STAGE_HALF, z1: STAGE_CENTER.z + STAGE_HALF };
