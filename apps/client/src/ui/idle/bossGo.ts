import type { IdleErr } from '@dtl/shared';
import { actionBoss } from '../../game/action/actionStore';
import type { IdleApi } from './api';

/**
 * Nút vào Ải Chủ: chế độ chơi tay (vòng `ActionLoop` đã đăng ký) → mở trận Ải Chủ chơi tay (`action.start {mode:'boss'}`);
 * không thì Ải Chủ phát lại như cũ (`IdleApi.boss`). Màn chỉ cần biết đúng/sai + mã lỗi.
 */
export async function bossGo(api: IdleApi, stage: string, tier: number, pills?: string[]): Promise<{ ok: true } | { ok: false; err: IdleErr }> {
  const h = actionBoss.handler;
  if (h) return h(stage, tier, pills);
  const r = await Promise.resolve(api.boss(stage, tier, pills));
  return r.ok ? { ok: true } : r;
}
