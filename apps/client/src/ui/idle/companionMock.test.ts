import { describe, expect, it } from 'vitest';
import { COMPANION_SWITCH_LOCK_MS, companionView, questGold } from '@dtl/shared';
import { createLocalIdleApi } from './api';
import { demoState, withDemoCompanion } from './demo';
import { IDLE_DATA } from './model';

const NOW = 1_700_000_000_000;

/** Linh Bạn ở API cục bộ (vòng #C39): cùng hình `view.companion` và cùng lỗi `comp_*` như server (IdleService → economy.ts `companion`). */
describe('API cục bộ: Linh Bạn', () => {
  it('cấp dưới 24: view.companion có nhưng khóa; lệnh bị từ chối comp_locked', () => {
    const api = createLocalIdleApi(() => NOW, demoState(NOW, 'mid'));
    expect(api.view().companion).toMatchObject({ unlocked: false, unlockLevel: 24 });
    expect(api.compClaim('lb_tuyet_vi_ho')).toEqual({ ok: false, err: 'comp_locked' });
  });

  it('nhận mẫu đầu miễn phí một lần, tự đi cùng; mẫu không free bị từ chối', () => {
    const api = createLocalIdleApi(() => NOW, demoState(NOW, 'far'));
    expect(api.view().companion?.canClaimFirst).toBe(true);
    expect(api.compClaim('lb_da_dang_linh')).toEqual({ ok: false, err: 'comp_bad' });
    expect(api.compClaim('lb_moc_giap_khoi')).toEqual({ ok: true });
    const c = api.view().companion!;
    expect(c.canClaimFirst).toBe(false);
    expect(c.active).toBe('lb_moc_giap_khoi');
    expect(c.models.find((m) => m.id === 'lb_moc_giap_khoi')?.level).toBe(1);
    expect(api.compClaim('lb_tuyet_vi_ho')).toEqual({ ok: false, err: 'comp_have' });
  });

  it('view trùng hàm shared server dùng (companionView)', () => {
    const st = withDemoCompanion(demoState(NOW, 'far'), NOW);
    const api = createLocalIdleApi(() => NOW, st);
    expect(api.view().companion).toEqual(companionView(st, IDLE_DATA, NOW));
  });

  it('nâng trừ mảnh + Linh Thạch theo questGold, mở mẫu bằng 1 mảnh, đổi bạn rồi khóa 10 phút', () => {
    let t = NOW;
    const st = withDemoCompanion(demoState(NOW, 'far'), NOW);
    const api = createLocalIdleApi(() => t, st);
    const before = api.view();
    const fox = before.companion!.models.find((m) => m.id === 'lb_tuyet_vi_ho')!;
    expect(fox.next!.gold).toBe(questGold(IDLE_DATA, before.level, 6));
    expect(api.compUp('lb_tuyet_vi_ho')).toEqual({ ok: true });
    const after = api.view();
    expect(after.companion!.models.find((m) => m.id === 'lb_tuyet_vi_ho')).toMatchObject({ level: 4, shards: 3 - fox.next!.shards });
    expect(after.linhThach).toBe(before.linhThach - fox.next!.gold);
    // mở Thanh Phong Kiếm Đồng bằng 1 mảnh; Dạ Đăng Linh chưa có mảnh
    expect(api.compUp('lb_thanh_phong_kiem_dong')).toEqual({ ok: true });
    expect(api.compUp('lb_da_dang_linh')).toEqual({ ok: false, err: 'comp_shard' });
    // đổi bạn: được (khóa đã hết), đổi tiếp ngay thì comp_lock, qua 10 phút thì được
    expect(api.compSet('lb_moc_giap_khoi')).toEqual({ ok: true });
    expect(api.view().companion!.switchLeftMs).toBe(COMPANION_SWITCH_LOCK_MS);
    expect(api.compSet('lb_tuyet_vi_ho')).toEqual({ ok: false, err: 'comp_lock' });
    t += COMPANION_SWITCH_LOCK_MS;
    expect(api.compSet('lb_tuyet_vi_ho')).toEqual({ ok: true });
    expect(api.compSet('lb_da_dang_linh')).toEqual({ ok: false, err: 'comp_none' });
  });
});
