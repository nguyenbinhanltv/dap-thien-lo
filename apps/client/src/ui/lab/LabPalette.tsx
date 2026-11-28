import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { KeyboardEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { t } from '@dtl/content';
import { Button } from '../u2/win';
import { useUI } from '../store';
import { CmdRow } from './GmLab';
import { LabFeedback } from './LabFeedback';
import { labGm } from './labFbStore';
import { palEntries, palFavLoad, palFavSave, palHistLoad, palHistPush, palSearch, type PalEntry, type PalHist } from './palette';
import './labpal.css';

/**
 * Palette lệnh (Ctrl/⌘+K) của phòng thử: ô tìm theo tên Việt, từ không dấu hoặc mã lệnh; ↑/↓ chọn, Enter mở biểu mẫu (lệnh không tham số chạy ngay),
 * Esc đóng và trả focus về chỗ cũ. Yêu thích (★) và lịch sử nhớ ở localStorage; chọn từ lịch sử mở lại biểu mẫu với tham số cũ để xác nhận trước khi chạy.
 * Mọi phím trong palette bị chặn không cho lọt sang game. Chỉ là lớp giao diện: lệnh vẫn đi qua kênh `C.GM`, server kiểm quyền và tham số.
 */
const win = { open: false };
const subs = new Set<() => void>();
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};
const useOpen = () => useSyncExternalStore(subscribe, () => win.open);
let host: HTMLDivElement | null = null;
let back: HTMLElement | null = null;

/** Mở/đóng palette. Mở thì nhớ phần tử đang focus để trả lại khi đóng. */
export function labPalette(open: boolean): void {
  if (open === win.open) return;
  if (open) {
    back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (!host) {
      host = document.createElement('div');
      document.body.appendChild(host);
      createRoot(host).render(<Palette />);
    }
  } else {
    const b = back;
    back = null;
    window.setTimeout(() => {
      if (b?.isConnected) b.focus();
    }, 0);
  }
  win.open = open;
  for (const f of subs) f();
}

let hotkey = false;
/** Gắn Ctrl/⌘+K một lần (pha bắt, trước khi game nhận phím). Chỉ tài khoản thử (cờ `dev`) mới mở được. */
export function installLabPalette(): void {
  if (hotkey) return;
  hotkey = true;
  window.addEventListener(
    'keydown',
    (e) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k' && useUI.getState().dev) {
        e.preventDefault();
        e.stopPropagation();
        labPalette(!win.open);
      }
    },
    true,
  );
}

function Palette() {
  const open = useOpen();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const [form, setForm] = useState<{ e: PalEntry; init?: PalHist['v'] } | null>(null);
  const [fav, setFav] = useState(palFavLoad);
  const [hist, setHist] = useState(palHistLoad);
  const input = useRef<HTMLInputElement>(null);
  const entries = useMemo(() => palEntries(), []);
  const rows = useMemo(() => palSearch(q, entries, fav, hist), [q, entries, fav, hist]);
  useEffect(() => {
    if (open) {
      setQ('');
      setSel(0);
      setForm(null);
      setHist(palHistLoad());
      window.setTimeout(() => input.current?.focus(), 0);
    }
  }, [open]);
  useEffect(() => setSel(0), [q]);
  // Lưới an toàn: khi focus rơi ra ngoài palette (bấm vào khoảng trống, nút biến mất...) phím vẫn không tới game; Esc vẫn đóng được.
  useEffect(() => {
    if (!open) return;
    const guard = (e: globalThis.KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest?.('.lab-pal') || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) return;
      e.stopPropagation();
      if (e.key === 'Escape') labPalette(false);
    };
    window.addEventListener('keydown', guard, true);
    window.addEventListener('keyup', guard, true);
    return () => {
      window.removeEventListener('keydown', guard, true);
      window.removeEventListener('keyup', guard, true);
    };
  }, [open]);
  if (!open) return null;
  const histOf = (k: string) => hist.find((h) => h.key === k);
  const toggleFav = (k: string) => {
    const n = new Set(fav);
    if (!n.delete(k)) n.add(k);
    setFav(n);
    palFavSave(n);
  };
  const choose = (e: PalEntry) => {
    if (e.quick) {
      void labGm(e.quick);
      setHist(palHistPush({ key: e.key, v: {} }));
      return;
    }
    setForm({ e, init: histOf(e.key)?.v });
  };
  const onKey = (ev: KeyboardEvent) => {
    // Không phím nào trong palette tới game (di chuyển, chọn mục tiêu, bảng F3...).
    ev.stopPropagation();
    if (ev.key === 'Escape') {
      ev.preventDefault();
      if (form) {
        setForm(null);
        window.setTimeout(() => input.current?.focus(), 0);
      } else labPalette(false);
      return;
    }
    if (form) return;
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      if (rows.length) setSel((s) => (s + (ev.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length);
    } else if (ev.key === 'Enter') {
      ev.preventDefault();
      const e = rows[sel];
      if (e) choose(e);
    }
  };
  return (
    <div className="lab-pal-scrim" onMouseDown={() => labPalette(false)}>
      <div
        className="lab-pal"
        role="dialog"
        aria-label={t('ui.lab.pal.title')}
        data-form={form ? '1' : undefined}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={onKey}
        onKeyUp={(e) => e.stopPropagation()}
      >
        <div className="lab-pal-head">
          <span className="debug-badge">{t('ui.debug.badge')}</span>
          <input
            ref={input}
            className="lab-pal-q"
            role="combobox"
            aria-expanded
            aria-controls="lab-pal-list"
            aria-label={t('ui.lab.pal.title')}
            placeholder={t('ui.lab.pal.ph')}
            value={q}
            readOnly={!!form}
            onChange={(e) => setQ(e.target.value)}
          />
          <kbd>Esc</kbd>
        </div>
        {form ? (
          <div className="lab-pal-form">
            <div className="lab-pal-crumb">
              <Button size="s" onClick={() => setForm(null)}>
                {t('ui.lab.pal.back')}
              </Button>
              <span>{form.e.groupLabel}</span>
            </div>
            {form.e.cmd && <CmdRow c={form.e.cmd} init={form.init} onRun={(v) => setHist(palHistPush({ key: form.e.key, v }))} />}
            {form.e.help && <div className="debug-note">{form.e.help}</div>}
          </div>
        ) : (
          <ul id="lab-pal-list" className="lab-pal-list" role="listbox">
            {!q.trim() && rows.length > 0 && <li className="lab-pal-sec">{t('ui.lab.pal.fav_recent')}</li>}
            {rows.length === 0 && <li className="lab-pal-empty">{t(q.trim() ? 'ui.lab.pal.empty' : 'ui.lab.pal.none')}</li>}
            {rows.map((e, i) => (
              <li key={e.key} role="option" aria-selected={i === sel} data-sel={i === sel ? '1' : undefined} data-key={e.key} onMouseMove={() => setSel(i)}>
                <button type="button" className="lab-pal-item" onClick={() => choose(e)}>
                  <b>{e.label}</b>
                  <code>/gm {e.quick ?? e.name}</code>
                  <span>{e.groupLabel}</span>
                  {histOf(e.key) && <i>{t('ui.lab.pal.recent')}</i>}
                </button>
                <button
                  type="button"
                  className="lab-pal-star"
                  aria-pressed={fav.has(e.key)}
                  aria-label={t(fav.has(e.key) ? 'ui.lab.pal.fav_del' : 'ui.lab.pal.fav_add')}
                  onClick={() => toggleFav(e.key)}
                >
                  {fav.has(e.key) ? '★' : '☆'}
                </button>
              </li>
            ))}
          </ul>
        )}
        <LabFeedback />
        <div className="lab-pal-foot">{t('ui.lab.pal.hint')}</div>
      </div>
    </div>
  );
}
