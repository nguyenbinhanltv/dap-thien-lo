import { useEffect, useState } from 'react';
import { t } from '@dtl/content';

/** Kho ghi chú: localStorage (bọc try/catch; bị chặn thì chỉ mất phần nhớ). */
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const local = (): Store | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export const NOTE_PREFIX = 'dtl.dienvo.note.';
/** Giới hạn độ dài một ghi chú (localStorage nhỏ, dùng chung cả phòng tập). */
export const NOTE_MAX = 4000;

export function loadNote(key: string, store: Store | null = local()): string {
  try {
    return store?.getItem(NOTE_PREFIX + key) ?? '';
  } catch {
    return '';
  }
}

export function saveNote(key: string, text: string, store: Store | null = local()): void {
  try {
    const v = text.slice(0, NOTE_MAX);
    if (v.trim()) store?.setItem(NOTE_PREFIX + key, v);
    else store?.removeItem(NOTE_PREFIX + key);
  } catch {
    /* chế độ riêng tư / chặn bộ nhớ */
  }
}

/** Mục Ghi chú của Thanh tra: một ô chữ cho mỗi đối tượng (khóa `selKey`, chưa chọn gì thì theo mô-đun), lưu khi gõ. */
export function NotesPanel({ noteKey }: { noteKey: string }) {
  const [text, setText] = useState(() => loadNote(noteKey));
  useEffect(() => setText(loadNote(noteKey)), [noteKey]);
  return (
    <textarea
      className="dv-note"
      rows={4}
      maxLength={NOTE_MAX}
      value={text}
      placeholder={t('dienvo.inspect.note_ph')}
      aria-label={t('dienvo.inspect.notes')}
      onChange={(e) => {
        const v = e.currentTarget.value;
        setText(v);
        saveNote(noteKey, v);
      }}
      data-testid="dienvo-note"
      data-key={noteKey}
    />
  );
}
