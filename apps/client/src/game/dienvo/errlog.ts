// Gom lỗi console/trang cho "Kiểm toàn bộ" (Đ4), chỉ ở phòng tập dev (gắn từ mount.ts sau cổng DEV). Không chặn lỗi: vẫn chuyển cho console gốc.
const MAX = 200;
let buf: string[] = [];
/** Nhật ký riêng cho duyệt quái (DV2-4a): đọc theo mốc, không bị `takeErrors` xóa. */
let seen = 0;
let tail: string[] = [];
let undo: (() => void) | null = null;

/** Bắt đầu gom (gọi một lần khi gắn bảng); trả hàm gỡ. */
export function installErrLog(): () => void {
  if (undo) return undo;
  const con = globalThis.console;
  const orig = con.error.bind(con);
  const push = (s: string): void => {
    const line = s.slice(0, 300);
    if (buf.length < MAX) buf.push(line);
    seen++;
    tail.push(line);
    if (tail.length > MAX) tail = tail.slice(-MAX);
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
    seen = 0;
    tail = [];
  };
  return undo;
}

/** Lấy rồi xóa các lỗi đã gom. */
export function takeErrors(): string[] {
  const out = buf;
  buf = [];
  return out;
}

/** Mốc hiện tại của nhật ký (số lỗi đã gặp từ khi gắn); dùng với `errSince`. Không xóa gì. */
export function errMark(): number {
  return seen;
}

/** Các lỗi gặp sau mốc `n` (tối đa 200 dòng gần nhất), không xóa bộ gom của Kiểm toàn bộ. */
export function errSince(n: number): string[] {
  const k = Math.max(0, seen - n);
  return k ? tail.slice(-Math.min(k, tail.length)) : [];
}
