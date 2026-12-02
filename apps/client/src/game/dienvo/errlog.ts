// Gom lỗi console/trang cho "Kiểm toàn bộ" (Đ4), chỉ ở phòng tập dev (gắn từ mount.ts sau cổng DEV). Không chặn lỗi: vẫn chuyển cho console gốc.
const MAX = 200;
let buf: string[] = [];
let undo: (() => void) | null = null;

/** Bắt đầu gom (gọi một lần khi gắn bảng); trả hàm gỡ. */
export function installErrLog(): () => void {
  if (undo) return undo;
  const con = globalThis.console;
  const orig = con.error.bind(con);
  const push = (s: string): void => {
    if (buf.length < MAX) buf.push(s.slice(0, 300));
  };
  con.error = (...args: unknown[]): void => {
    push(args.map((a) => (a instanceof Error ? a.message : String(a))).join(' '));
    orig(...args);
  };
  const onErr = (e: ErrorEvent): void => push(`pageerror: ${e.message}`);
  const onRej = (e: PromiseRejectionEvent): void => push(`unhandledrejection: ${e.reason instanceof Error ? e.reason.message : String(e.reason)}`);
  window.addEventListener('error', onErr);
  window.addEventListener('unhandledrejection', onRej);
  undo = () => {
    con.error = orig;
    window.removeEventListener('error', onErr);
    window.removeEventListener('unhandledrejection', onRej);
    undo = null;
    buf = [];
  };
  return undo;
}

/** Lấy rồi xóa các lỗi đã gom. */
export function takeErrors(): string[] {
  const out = buf;
  buf = [];
  return out;
}
