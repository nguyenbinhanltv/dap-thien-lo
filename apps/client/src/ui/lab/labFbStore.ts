import { useSyncExternalStore } from 'react';
import { t } from '@dtl/content';
import { gmRun } from '../../game/debug/gmRpc';
import { pushLog } from '../store';

/**
 * Phản hồi lệnh GM dùng chung cho bảng F3 và cửa sổ Lệnh GM: một nơi ghi "Đang gửi / OK / LỖI", khóa bấm lặp theo từng lệnh.
 * Chỉ là lớp hiển thị ở client: lệnh vẫn đi qua kênh `C.GM` và server kiểm quyền + tham số.
 */
export interface LabFb {
  /** Số thứ tự tăng dần để biết phản hồi mới. */
  n: number;
  cmd: string;
  phase: 'busy' | 'ok' | 'fail';
  /** Mọi dòng server trả (OK) hoặc mã lỗi + lời giải thích (LỖI). */
  lines: string[];
  at: number;
}

let cur: LabFb | null = null;
let seq = 0;
const busy = new Set<string>();
const subs = new Set<() => void>();
let ver = 0;
const emit = () => {
  ver++;
  for (const f of subs) f();
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

/** Phản hồi gần nhất (hoặc null). */
export const useLabFb = (): LabFb | null =>
  useSyncExternalStore(subscribe, () => {
    void ver;
    return cur;
  });

/** Lệnh `cmd` đang chờ server trả lời? Dùng để khóa nút bấm lặp. */
export const useLabBusy = (cmd?: string): boolean =>
  useSyncExternalStore(subscribe, () => {
    void ver;
    return cmd === undefined ? busy.size > 0 : busy.has(cmd);
  });

/** Đang có lệnh `cmd` chờ trả lời (đọc tức thời, không React). */
export const labIsBusy = (cmd: string): boolean => busy.has(cmd);

/** Xóa phản hồi (nút đóng ở dải phản hồi). */
export function labFbClear(): void {
  if (cur && cur.phase !== 'busy') {
    cur = null;
    emit();
  }
}

/**
 * Chạy một lệnh GM (không có `/gm`). Cùng lệnh đang chờ thì bỏ qua lần bấm thứ hai.
 * Trả `true` nếu server báo OK. Dòng kết quả vẫn in ra nhật ký như trước.
 */
export async function labGm(cmd: string): Promise<boolean> {
  if (busy.has(cmd)) return false;
  busy.add(cmd);
  cur = { n: ++seq, cmd, phase: 'busy', lines: [], at: Date.now() };
  emit();
  let fb: LabFb;
  try {
    let m = await gmRun(cmd.split(/\s+/));
    // Server giãn lệnh theo nhịp tick: lệnh tới sát nhau có thể bị trả 'rate' dù khoảng giãn phía client đã đủ. Lệnh chưa chạy nên thử lại an toàn.
    for (let i = 0; i < 3 && !m.ok && m.e === 'rate'; i++) {
      await new Promise((x) => window.setTimeout(x, 120));
      m = await gmRun(cmd.split(/\s+/));
    }
    for (const l of m.m) pushLog(l, 'chat');
    fb = m.ok
      ? { n: ++seq, cmd, phase: 'ok', lines: m.m, at: Date.now() }
      : { n: ++seq, cmd, phase: 'fail', lines: [`${m.e ?? 'fail'}${m.m[0] ? ': ' + m.m[0] : ''}`, ...m.m.slice(1)], at: Date.now() };
  } catch (e) {
    fb = {
      n: ++seq,
      cmd,
      phase: 'fail',
      lines: [e instanceof Error && e.message === 'timeout' ? t('ui.gm.lab.gm.timeout') : t('ui.gm.lab.gm.nogame')],
      at: Date.now(),
    };
    pushLog(`/gm ${cmd}: ${fb.lines[0]}`, 'chat');
  }
  busy.delete(cmd);
  cur = fb;
  emit();
  return fb.phase === 'ok';
}
