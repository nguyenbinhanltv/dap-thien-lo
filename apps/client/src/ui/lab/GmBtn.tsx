import type { ReactNode } from 'react';
import { Button } from '../u2/win';
import { labGm, useLabBusy } from './labFbStore';

/**
 * Nút chạy một lệnh GM cố định: khóa và báo `aria-busy` trong lúc chờ server trả lời (chặn bấm lặp cùng lệnh).
 * Kết quả hiện ở dải phản hồi ghim đáy (`LabFeedback`). Chữ nút giữ nguyên để người dùng không thấy nút nhảy.
 */
export function GmBtn({ cmd, variant, disabled, children }: { cmd: string; variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; disabled?: boolean; children: ReactNode }) {
  const busy = useLabBusy(cmd);
  return (
    <Button size="s" variant={variant} disabled={disabled || busy} aria-busy={busy || undefined} title={'/gm ' + cmd} onClick={() => void labGm(cmd)}>
      {children}
    </Button>
  );
}
