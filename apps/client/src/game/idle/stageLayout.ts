// Bố trí sân khấu trận idle trên Đài Thí Luyện (?room=v2). Hàm thuần: chỉ toạ độ, không dựng hình.
// Nguồn toạ độ: `props.sandbox.ts` (STAGE_ALLY_SLOTS, STAGE_WAVE_ARC, STAGE_PVP_SLOTS, khu boss/arena).
import type { ArenaBounds } from './director';
import { STAGE_ALLY_SLOTS, STAGE_PVP_SLOTS, sandboxSpawnAt, dv2Zone } from '@dtl/shared';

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

/**
 * Vùng chiến đấu CỐ ĐỊNH của từng loại đấu trường cho camera toàn cảnh (`fitOverview`): lấy từ dữ liệu khu (sàn đấu/khu Ải Chủ/bục Luận Đạo),
 * không phụ thuộc vị trí quái từng khung. `h` = độ cao thân + nhãn cần lọt khung (Ải Chủ cao hơn).
 */
export function overviewBounds(kind: StageKind): ArenaBounds {
  if (kind === 'pvp') {
    const z = dv2Zone('stage');
    return { x: z.x, z: z.z, r: (z.r ?? 4) + 1, h: 3 };
  }
  if (kind === 'boss') {
    const z = dv2Zone('boss');
    return { x: z.x, z: z.z, r: (z.r ?? 7) + 0.5, h: 5 };
  }
  const z = dv2Zone('arena');
  return { x: z.x, z: z.z, r: z.r ?? 10, h: 3 };
}

/** Vùng an toàn của màn hình: dải HUD trên (đo từ `.hh` nếu có, tối thiểu 10%, tối đa 30%) và dải dưới (Thanh Mạch Thạch + tab: 17%, khổ dọc 22%). */
export function safeAreaFor(w: number, h: number, hudBottomPx?: number): { top: number; bottom: number } {
  const measured = hudBottomPx && h > 0 ? hudBottomPx / h : 0;
  return { top: Math.min(0.3, Math.max(0.1, measured)), bottom: w < h ? 0.22 : 0.17 };
}
