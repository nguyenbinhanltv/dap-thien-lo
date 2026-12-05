import { describe, expect, it } from 'vitest';
import { UndoStack, typingTarget, undoKey } from './undo';

/** Một giá trị + đồng hồ giả: mọi lần sửa đi qua ngăn như Thanh tra (áp rồi ghi). */
function rig(o: { limit?: number; mergeMs?: number } = {}) {
  let now = 0;
  const box = { v: 0 };
  const st = new UndoStack({ ...o, now: () => now });
  const edit = (to: number, key = 'g/k') => {
    const from = box.v;
    box.v = to;
    st.change(key, from, to, (x: number) => (box.v = x));
  };
  return { st, box, edit, tick: (ms: number) => (now += ms) };
}

describe('hoàn tác Diễn Võ (DV2-1b)', () => {
  it('kéo liên tục cùng núm gộp thành một bước; undo về giá trị trước khi kéo, redo về cuối', () => {
    const { st, box, edit, tick } = rig();
    for (let i = 1; i <= 30; i++) {
      edit(i * 0.1);
      tick(16);
    }
    expect(st.depth).toBe(1);
    expect(st.undo()).toBe(true);
    expect(box.v).toBe(0);
    expect(st.redo()).toBe(true);
    expect(box.v).toBeCloseTo(3);
    expect(st.canRedo()).toBe(false);
  });

  it('seal (thả chuột) hoặc ngừng quá mergeMs thì lần sửa sau là bước mới; khóa khác không gộp', () => {
    const { st, box, edit, tick } = rig({ mergeMs: 500 });
    edit(1);
    st.seal();
    edit(2);
    expect(st.depth).toBe(2);
    tick(600);
    edit(3);
    expect(st.depth).toBe(3);
    edit(4, 'g/khac');
    expect(st.depth).toBe(4);
    st.undo();
    st.undo();
    expect(box.v).toBe(2);
  });

  it('kéo đi rồi kéo về đúng chỗ cũ thì không để lại bước rỗng; đặt cùng giá trị không ghi', () => {
    const { st, edit } = rig();
    edit(5);
    edit(0);
    expect(st.depth).toBe(0);
    edit(0);
    expect(st.depth).toBe(0);
  });

  it('sửa mới xóa nhánh làm lại; undo/redo khi rỗng trả false', () => {
    const { st, box, edit } = rig();
    expect(st.undo()).toBe(false);
    expect(st.redo()).toBe(false);
    edit(1);
    st.seal();
    edit(2);
    st.undo();
    expect(st.canRedo()).toBe(true);
    edit(7, 'g/k2');
    expect(st.canRedo()).toBe(false);
    expect(box.v).toBe(7);
  });

  it('giới hạn độ sâu: tràn thì bỏ bước cũ nhất', () => {
    const { st, box, edit } = rig({ limit: 3 });
    for (let i = 1; i <= 5; i++) {
      edit(i);
      st.seal();
    }
    expect(st.depth).toBe(3);
    while (st.undo());
    // còn hoàn tác được tới giá trị trước 3 bước cuối (2), không về 0
    expect(box.v).toBe(2);
  });

  it('lúc phát lại undo/redo, set do bước gây ra không ghi thành bước mới; bước lô (đặt lại nhóm) là một bước', () => {
    const st = new UndoStack();
    const vals = { a: 1, b: 2 };
    // nguồn giả: mỗi lần set lại báo ngăn như Thanh tra
    const set = (k: 'a' | 'b', v: number) => {
      const from = vals[k];
      vals[k] = v;
      st.change(k, from, v, (x: number) => set(k, x));
    };
    set('a', 5);
    expect(st.depth).toBe(1);
    st.undo();
    expect(vals.a).toBe(1);
    expect(st.depth).toBe(0);
    expect(st.redoDepth).toBe(1);
    const before = { ...vals };
    vals.a = 0;
    vals.b = 0;
    st.push({ key: 'reset:g', undo: () => Object.assign(vals, before), redo: () => Object.assign(vals, { a: 0, b: 0 }) });
    st.undo();
    expect(vals).toEqual({ a: 1, b: 2 });
    st.redo();
    expect(vals).toEqual({ a: 0, b: 0 });
  });

  it('vec3 so theo phần tử (gộp rồi về lại đúng chỗ thì bỏ bước)', () => {
    const st = new UndoStack({ now: () => 0 });
    let v: readonly number[] = [0, 1, 0];
    const edit = (to: readonly number[]) => {
      const from = v;
      v = to;
      st.change('g/v', from, to, (x) => (v = x));
    };
    edit([0.5, 1, 0]);
    edit([0, 1, 0]);
    expect(st.depth).toBe(0);
  });

  it('phím: Ctrl/⌘+Z undo, Ctrl+Shift+Z / Ctrl+Y redo, Alt hoặc không Ctrl thì không', () => {
    const k = (key: string, o: Partial<{ ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean; code: string }> = {}) =>
      undoKey({ key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...o });
    expect(k('z', { ctrlKey: true })).toBe('undo');
    expect(k('z', { metaKey: true })).toBe('undo');
    expect(k('Z', { ctrlKey: true, shiftKey: true })).toBe('redo');
    expect(k('y', { ctrlKey: true })).toBe('redo');
    // bố cục bàn phím khác (AZERTY…): đọc `code`
    expect(k('w', { ctrlKey: true, code: 'KeyZ' })).toBe('undo');
    expect(k('z')).toBeNull();
    expect(k('z', { ctrlKey: true, altKey: true })).toBeNull();
    expect(k('x', { ctrlKey: true })).toBeNull();
  });

  it('không phải DOM thì không tính là đang gõ', () => {
    expect(typingTarget(null)).toBe(false);
    expect(typingTarget({} as EventTarget)).toBe(false);
  });
});
