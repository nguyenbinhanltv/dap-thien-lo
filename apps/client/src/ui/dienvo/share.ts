// Chia sẻ (Đ2, DV2-0c): chép URL mở lại đúng bảng + chế độ sân đang chạy (`fieldUrl` trong game/dienvo/field.ts): Soi ghi `sel`/`owner`,
// Phát lại ghi kịch bản (`shareUrl` của scene.ts), Chơi tay/Biển Quái ghi kịch bản + `play=action|horde`.
import type { DienVoCtx } from '../../game/dienvo/mount';
import { fieldUrl } from '../../game/dienvo/field';
import { shareUrl } from '../../game/dienvo/scene';

/** URL chia sẻ của trạng thái hiện tại (thiếu `field` = bảng cũ: chỉ kịch bản). */
export function shareHref(href: string, ctx: Pick<DienVoCtx, 'scene'> & Partial<Pick<DienVoCtx, 'field' | 'viewer'>>): string {
  if (!ctx.field) return shareUrl(href, ctx.scene.s);
  return fieldUrl(href, ctx.field.mode, ctx.scene.s, ctx.viewer?.sel ?? null);
}

/** Chép URL đang chọn trên bảng; trình duyệt chặn clipboard thì `ok: false` kèm URL để hiện cho tự chép. */
export async function copyShare(ctx: Pick<DienVoCtx, 'scene'> & Partial<Pick<DienVoCtx, 'field' | 'viewer'>>): Promise<{ ok: boolean; url: string }> {
  const url = shareHref(location.href, ctx);
  try {
    await navigator.clipboard.writeText(url);
    return { ok: true, url };
  } catch {
    return { ok: false, url };
  }
}
