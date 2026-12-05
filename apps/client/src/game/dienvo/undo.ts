// Ngăn hoàn tác của Diễn Võ Trường (DV2-1b): mọi lần sửa núm ở Thanh tra đi qua đây. Logic thuần (không React, không DOM ngoài
// bộ lọc phím), test ở undo.test.ts. Các lần sửa liên tục cùng một khóa (kéo thanh trượt, kéo nhãn, giữ phím mũi tên) gộp thành
// MỘT bước cho tới khi `seal()` (thả chuột, Enter, rời ô) hoặc ngừng quá `mergeMs`. Ctrl+Z hoàn tác, Ctrl+Shift+Z / Ctrl+Y làm lại.

/** Một bước hoàn tác. `key` = khóa gộp (vd. `anim.footPin/plant`); bước lô (đặt lại cả nhóm) dùng khóa riêng không gộp. */
export interface UndoStep {
  key: string;
  undo(): void;
  redo(): void;
}

interface Change<V> extends UndoStep {
  from: V;
  to: V;
  apply(v: V): void;
  t: number;
  sealed: boolean;
}

const same = (a: unknown, b: unknown): boolean => {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => x === b[i]);
  return Object.is(a, b);
};

export interface UndoOpts {
  /** Số bước tối đa giữ lại (bỏ bước cũ nhất khi tràn). */
  limit?: number;
  /** Sửa cùng khóa trong khoảng này (ms) kể từ lần sửa trước thì gộp, nếu bước chưa niêm. */
  mergeMs?: number;
  now?: () => number;
}

export const UNDO_LIMIT = 200;
export const UNDO_MERGE_MS = 800;

export class UndoStack {
  private done: (UndoStep & Partial<Change<unknown>>)[] = [];
  private undone: UndoStep[] = [];
  private readonly subs = new Set<() => void>();
  readonly limit: number;
  readonly mergeMs: number;
  private readonly now: () => number;
  /** Đang chạy undo/redo: lần `set` do bước gây ra không được ghi thành bước mới. */
  private replaying = false;

  constructor(o: UndoOpts = {}) {
    this.limit = Math.max(1, o.limit ?? UNDO_LIMIT);
    this.mergeMs = o.mergeMs ?? UNDO_MERGE_MS;
    this.now = o.now ?? (() => performance.now());
  }

  get depth(): number {
    return this.done.length;
  }
  get redoDepth(): number {
    return this.undone.length;
  }
  canUndo(): boolean {
    return this.done.length > 0;
  }
  canRedo(): boolean {
    return this.undone.length > 0;
  }
  /** Đang phát lại một bước (caller bỏ qua ghi bước). */
  get busy(): boolean {
    return this.replaying;
  }

  on(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }
  private emit(): void {
    for (const f of this.subs) f();
  }

  private pushStep(s: UndoStep & Partial<Change<unknown>>): void {
    this.done.push(s);
    if (this.done.length > this.limit) this.done.splice(0, this.done.length - this.limit);
    this.undone.length = 0;
  }

  /**
   * Ghi một lần đổi giá trị `from → to` (đã áp rồi; `apply` dùng để hoàn tác/làm lại). Cùng `key` với bước trên đỉnh, bước đó chưa niêm và
   * chưa quá `mergeMs` thì gộp (giữ `from` gốc, cập nhật `to`); gộp xong mà `to` trở về `from` thì bỏ hẳn bước.
   */
  change<V>(key: string, from: V, to: V, apply: (v: V) => void): void {
    if (this.replaying) return;
    const now = this.now();
    const top = this.done[this.done.length - 1] as (UndoStep & Partial<Change<V>>) | undefined;
    if (top?.apply && top.key === key && !top.sealed && now - (top.t ?? 0) <= this.mergeMs) {
      top.to = to;
      top.t = now;
      if (same(top.from, to)) this.done.pop();
      this.undone.length = 0;
      this.emit();
      return;
    }
    if (same(from, to)) return;
    const c: Change<V> = {
      key,
      from,
      to,
      apply,
      t: now,
      sealed: false,
      undo: () => c.apply(c.from),
      redo: () => c.apply(c.to),
    };
    this.pushStep(c as unknown as Change<unknown>);
    this.emit();
  }

  /** Ghi một bước tùy ý (vd. đặt lại cả nhóm), không gộp. Bước đã được làm rồi. */
  push(step: UndoStep): void {
    if (this.replaying) return;
    this.seal();
    this.pushStep(step);
    this.emit();
  }

  /** Kết thúc cử chỉ (thả chuột, Enter, rời ô): bước trên đỉnh không gộp thêm nữa. */
  seal(): void {
    const top = this.done[this.done.length - 1];
    if (top && top.apply) top.sealed = true;
  }

  private run(s: UndoStep, which: 'undo' | 'redo'): void {
    this.replaying = true;
    try {
      s[which]();
    } finally {
      this.replaying = false;
    }
  }

  undo(): boolean {
    const s = this.done.pop();
    if (!s) return false;
    if (s.apply) s.sealed = true;
    this.run(s, 'undo');
    this.undone.push(s);
    this.emit();
    return true;
  }

  redo(): boolean {
    const s = this.undone.pop();
    if (!s) return false;
    this.run(s, 'redo');
    this.done.push(s);
    this.emit();
    return true;
  }

  clear(): void {
    this.done = [];
    this.undone = [];
    this.emit();
  }
}

/** Ngăn dùng chung của phòng tập (Thanh tra, Kiểm toàn bộ, `__dienvo.undo`). */
export const dvUndo = new UndoStack();

/** Đang gõ trong ô nhập chữ/số/ô ghi chú: Ctrl+Z để ô đó tự hoàn tác. Thanh trượt, công tắc, nút thì không tính là "gõ". */
export function typingTarget(el: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
  if (el.tagName !== 'INPUT') return false;
  const type = (el as HTMLInputElement).type;
  return !['range', 'checkbox', 'radio', 'button', 'submit', 'color'].includes(type);
}

/** Phím hoàn tác: Ctrl/⌘+Z → undo; Ctrl/⌘+Shift+Z hoặc Ctrl/⌘+Y → redo; khác → null. Không tính khi có Alt. */
export function undoKey(e: { key: string; code?: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }): 'undo' | 'redo' | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null;
  const k = e.code === 'KeyZ' ? 'z' : e.code === 'KeyY' ? 'y' : e.key.toLowerCase();
  if (k === 'z') return e.shiftKey ? 'redo' : 'undo';
  if (k === 'y' && !e.shiftKey) return 'redo';
  return null;
}
