import { useState, type CSSProperties, type ReactNode } from 'react';
import { useArtUrl } from '../Art';

/**
 * Tranh màn hình Thủy Mặc (art.json, nạp lười, không vào tải đầu): băng-rôn đầu trang, thẻ Ải, minh họa trạng thái trống.
 * Thiếu manifest/ảnh thì không vẽ gì (giao diện thuần CSS như cũ). Chỉ hiển thị.
 */

/** Trang (và tab con của Thiên Thử) → băng-rôn `banner/ban_*`. */
const BANNER: Record<string, string> = {
  cultivate: 'ban_tu_luyen',
  challenge: 'ban_thien_thu',
  boss: 'ban_thien_thu',
  ore: 'ban_thien_thu',
  tower: 'ban_thap',
  arena: 'ban_luan_dao',
  sect: 'ban_tong_mon',
  forge: 'ban_luyen_bao',
  stage: 'ban_thi_luyen',
  shop: 'ban_bao_cac',
};
export const bannerId = (page: string, chTab?: string): string | undefined => BANNER[page === 'challenge' && chTab ? chTab : page];

/** Biến CSS `--<name>: url(...)` khi ảnh có (để CSS xếp lớp nền), hoặc undefined. */
export function useArtVar(group: string, id: string | undefined, name: string): CSSProperties | undefined {
  const url = useArtUrl(group, id);
  return url ? ({ [name]: `url("${url}")` } as CSSProperties) : undefined;
}

export type EmptyKind = 'gear' | 'quest' | 'locked' | 'pvp' | 'bag';

/** Trạng thái trống: minh họa nét cọ trên dòng chú thích `idle-note` (chữ do bên gọi đưa, đã qua i18n). */
export function EmptyArt({ kind, children, className }: { kind: EmptyKind; children: ReactNode; className?: string }) {
  const url = useArtUrl('empty', 'empty_' + kind);
  // ảnh không tải được (CDN lỗi / tệp thiếu): bỏ hẳn thẻ ảnh thay vì để biểu tượng ảnh vỡ (vòng #C39)
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <div className={'idle-empty' + (className ? ' ' + className : '')} data-empty={kind}>
      {url && broken !== url && <img className="idle-empty-art" src={url} alt="" aria-hidden="true" draggable={false} decoding="async" width={480} height={320} onError={() => setBroken(url)} />}
      <p className="idle-note">{children}</p>
    </div>
  );
}
