// Chia sẻ kịch bản (Đ2): chép URL mở lại đúng bảng + trận đầu của phòng tập (`shareUrl` trong game/dienvo/scene.ts).
import type { DienVoCtx } from '../../game/dienvo/mount';
import { shareUrl } from '../../game/dienvo/scene';

/** Chép URL kịch bản đang chọn trên bảng; trình duyệt chặn clipboard thì `ok: false` kèm URL để hiện cho tự chép. */
export async function copyShare(ctx: Pick<DienVoCtx, 'scene'>): Promise<{ ok: boolean; url: string }> {
  const url = shareUrl(location.href, ctx.scene.s);
  try {
    await navigator.clipboard.writeText(url);
    return { ok: true, url };
  } catch {
    return { ok: false, url };
  }
}
