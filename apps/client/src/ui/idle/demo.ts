import { newCharState, type GearItem, type IdleCharState, type Quality } from '@dtl/shared';
import { IDLE_DATA } from './model';

/**
 * Save mẫu cho trang xem/ảnh/test. `new` = người mới (đủ Khoáng để rèn món đầu); `mid` = cấp 12 có đồ, Kinh Mạch, đã qua vài Ải;
 * `far` = như `mid` nhưng đã hạ hết Ải Chủ của cảnh giới đầu nên mở HAI cảnh giới (chụp đổi chip cảnh giới ở trang Chọn Ải);
 * `ready` = như `far` nhưng Ải Chủ cuối của cảnh giới đầu còn chờ thách (thẻ "sẵn sàng": vòng kim thở) và túi có đan (chụp hàng chọn đan, vòng #C5).
 */
export type DemoKind = 'new' | 'mid' | 'far' | 'ready';
export const DEMO_KINDS: readonly DemoKind[] = ['new', 'mid', 'far', 'ready'];
export const isDemoKind = (k: string | null): k is DemoKind => !!k && (DEMO_KINDS as readonly string[]).includes(k);

export function demoState(now: number, kind: DemoKind, offlineHours = 0): IdleCharState {
  const s = newCharState('kiem_tu', now);
  const shards = Object.fromEntries(IDLE_DATA.blueprints.filter((b) => b.realm === 0).map((b) => [b.id, b.unlockShards]));
  if (kind === 'new') return { ...s, linhThach: 600, ores: { kt_thanh_mach: 600 }, shards, lastSettleTs: now - offlineHours * 3600 * 1000 };
  const items: Record<string, GearItem> = { ...s.items };
  (['weapon', 'robe', 'bracer', 'boots', 'belt', 'jade'] as const).forEach((slot, i) => {
    items[slot] = { slot, q: ((i % 3) + 1) as Quality, ilvl: 10 + (i % 3), bp: 1 + (i % 2) };
  });
  const rich = Object.fromEntries(IDLE_DATA.blueprints.filter((b) => b.realm === 0).map((b) => [b.id, b.unlockShards + b.levelShards[0]! + 2]));
  const mid: IdleCharState = {
    ...s,
    level: 12,
    tuVi: 2400,
    linhThach: 4200,
    ores: { kt_thanh_mach: 1800, dao_bai: 12 },
    shards: rich,
    items,
    km: { cong: 6, thu: 4, menh: 3 },
    best: { ai_nk_1: 10, ai_nk_2: 10, ai_nk_3: 10 },
    bossDone: ['ac_nk_1', 'ac_nk_2'],
    farm: { stage: 'ai_nk_3', tier: 4, batch: 0 },
    lastSettleTs: now - offlineHours * 3600 * 1000,
  };
  if (kind === 'mid') return mid;
  const first = IDLE_DATA.stages.filter((x) => x.realm === IDLE_DATA.stages[0]!.realm).map((x) => x.id);
  const far: IdleCharState = { ...mid, level: 32, best: Object.fromEntries(first.map((id) => [id, 10])), bossDone: IDLE_DATA.bosses.filter((b) => first.includes(b.stage) && b.tier <= 10).map((b) => b.id) };
  if (kind === 'far') return far;
  // `ready`: bỏ Ải Chủ cuối (đã thắng Tầng cổng nên đủ điều kiện) khỏi danh sách đã hạ; đan đủ ba chỉ số để thấy chip thường / đang chọn
  const last = far.bossDone[far.bossDone.length - 1];
  return { ...far, bossDone: far.bossDone.filter((id) => id !== last), bag: { ...far.bag, dan_manh_luc_1: 4, dan_manh_luc_2: 1, dan_kim_cuong_1: 3, dan_bao_huyet_2: 2 } };
}

/**
 * Linh Bạn mẫu cho trang xem (`?ui=idle&demo=far&comp=1`, vòng #C39): Tuyết Vĩ Hồ cấp 3 đang đi cùng (khóa đổi đã hết), Mộc Giáp Khôi cấp 1,
 * túi có mảnh để nâng Tuyết Vĩ Hồ và mở Thanh Phong Kiếm Đồng; Dạ Đăng Linh chưa có mảnh (thẻ khóa). Không có `comp` thì save cấp ≥ 24
 * chưa có Linh Bạn nào (thẻ "Nhận miễn phí"). Chỉ để xem/chụp; server thật mới quyết định.
 */
export function withDemoCompanion(st: IdleCharState, now: number): IdleCharState {
  return {
    ...st,
    linhThach: Math.max(st.linhThach, 60_000),
    companion: { owned: { lb_tuyet_vi_ho: 3, lb_moc_giap_khoi: 1 }, active: 'lb_tuyet_vi_ho', switchedAt: now - 3_600_000 },
    bag: { ...st.bag, lb_tuyet_vi_ho: 3, lb_thanh_phong_kiem_dong: 1 },
  };
}
