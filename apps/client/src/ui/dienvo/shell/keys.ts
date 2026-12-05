import { useEffect } from 'react';
import { colForKey, type DvShell } from '../../../game/dienvo/modules';
import type { Transport } from '../../../game/dienvo/transport';

/** Đang gõ trong ô nhập (ô tìm Thư viện, số của núm…): mọi phím tắt của vỏ nhường cho ô đó. */
export const typingIn = (el: EventTarget | null): boolean => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

/**
 * Phím của vỏ: F3 thu gọn/mở cả bảng; 1/2/3 thu gọn/mở Thư viện/Thanh tra/Thanh thời gian (Chơi tay: Alt+1/2/3 vì phím số là ô chiêu).
 * Bỏ qua khi đang gõ trong ô nhập.
 */
export function useShellKeys(shell: DvShell, actionMode: boolean): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (typingIn(e.target)) return;
      if (e.key === 'F3') {
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        shell.setShown(!shell.shown);
        return;
      }
      const c = colForKey(e, actionMode);
      if (!c) return;
      e.preventDefault();
      shell.toggleCol(c);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shell, actionMode]);
}

/** Phím thời gian (Space dừng/chạy, `.` bước 1, `,` bước 5): gắn ở cấp vỏ để chạy ở mọi mô-đun/mục. */
export function useTimeKeys(tr: Transport): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.ctrlKey || e.metaKey || e.altKey || typingIn(e.target)) return;
      if (e.key === ' ') tr.toggle();
      else if (e.key === '.') tr.step(1);
      else if (e.key === ',') tr.step(5);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tr]);
}
