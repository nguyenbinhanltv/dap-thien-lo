import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { moduleLabel, type DvModule } from '../../../game/dienvo/modules';
import { findItem, moduleOfKind, selKey } from '../../../game/dienvo/library';
import { dvSelection, type DvSel } from '../../../game/dienvo/selection';
import { typingTarget, undoKey, type UndoStack } from '../../../game/dienvo/undo';
import { KnobPanel } from './KnobPanel';
import { NotesPanel } from './NotesPanel';
import { ProbePanel } from './ProbePanel';
import { PresetPanel } from './PresetPanel';
import { LivePanel } from './LivePanel';
import { knobHub } from './source';
import { DvIco, type DvIcoName } from '../shell/Deco';
import './inspect.css';

// Phần chung của Thanh tra ở mọi mô-đun (DV2-1b): tiêu đề đối tượng đang chọn + hoàn tác, (DV2-1c) dòng "Lưu vào JSON" khi đối tượng
// đến từ JSON, rồi các mục gập Núm · Bộ chỉnh A/B (DV2-1c) · Số đo · Ghi chú.

export const BLOCKS = ['knobs', 'ab', 'probe', 'notes'] as const;
export type InspBlock = (typeof BLOCKS)[number];
const BLOCK_KEY = 'dtl.dienvo.insp.blocks';
const DEFAULT_OPEN: InspBlock[] = ['knobs', 'probe'];

const loadOpen = (): InspBlock[] => {
  try {
    const v = JSON.parse(localStorage.getItem(BLOCK_KEY) ?? 'null') as unknown;
    return Array.isArray(v) ? BLOCKS.filter((b) => v.includes(b)) : DEFAULT_OPEN;
  } catch {
    return DEFAULT_OPEN;
  }
};
const saveOpen = (v: InspBlock[]): void => {
  try {
    localStorage.setItem(BLOCK_KEY, JSON.stringify(v));
  } catch {
    /* chặn bộ nhớ: chỉ mất phần nhớ */
  }
};

/** Mục chung đang mở (nhớ ở localStorage); Kiểm toàn bộ mở mục Núm bằng `openBlock`. */
let openNow: InspBlock[] | null = null;
const blockSubs = new Set<() => void>();
const getOpen = (): InspBlock[] => (openNow ??= loadOpen());
const setOpenNow = (v: InspBlock[]): void => {
  openNow = v;
  saveOpen(v);
  for (const f of blockSubs) f();
};
const onBlocks = (f: () => void): (() => void) => {
  blockSubs.add(f);
  return () => void blockSubs.delete(f);
};
export function openBlock(b: InspBlock): void {
  const o = getOpen();
  if (!o.includes(b)) setOpenNow(BLOCKS.filter((x) => x === b || o.includes(x)));
}

const BLOCK_ICO: Record<InspBlock, DvIcoName> = { knobs: 'knob', ab: 'copy', probe: 'probe', notes: 'note' };
const blockLabel = (b: InspBlock): string =>
  b === 'knobs' ? t('dienvo.inspect.knobs') : b === 'ab' ? t('dienvo.inspect.ab') : b === 'probe' ? t('dienvo.inspect.probe') : t('dienvo.inspect.notes');

function Block({ b, open, toggle, children }: { b: InspBlock; open: boolean; toggle(): void; children: ReactNode }) {
  return (
    <section className="dv-sec dv-ib" data-open={open}>
      <button type="button" className="dv-sec-h" aria-expanded={open} aria-controls={`dv-ib-${b}`} onClick={toggle} data-testid={`dienvo-ib-${b}`}>
        <span className="dv-sec-ico" aria-hidden="true">
          <DvIco name={BLOCK_ICO[b]} size={16} />
        </span>
        <span className="dv-sec-l">{blockLabel(b)}</span>
        <span className="dv-sec-chev" aria-hidden="true">
          <DvIco name={open ? 'up' : 'down'} size={14} />
        </span>
      </button>
      {open && (
        <div id={`dv-ib-${b}`} role="region" aria-label={blockLabel(b)} className="dv-panel" data-testid={`dienvo-ib-panel-${b}`}>
          {children}
        </div>
      )}
    </section>
  );
}

/** Đối tượng đang chọn (`dvSelection`), vẽ lại khi đổi. */
export function useSelection(): DvSel | null {
  return useSyncExternalStore(dvSelection.on, dvSelection.get);
}

function useUndoState(undo: UndoStack): { u: number; r: number } {
  const [s, setS] = useState(() => ({ u: undo.depth, r: undo.redoDepth }));
  useEffect(() => undo.on(() => setS({ u: undo.depth, r: undo.redoDepth })), [undo]);
  return s;
}

/** Tiêu đề Thanh tra: loại + tên đối tượng đang chọn, id; bên phải nút Hoàn tác/Làm lại (kèm số bước). */
export function SelTitle({ ctx }: { ctx: DienVoCtx }) {
  const sel = useSelection();
  const { u, r } = useUndoState(ctx.undo);
  const it = sel ? findItem(ctx.lib, sel.kind, sel.id, sel.owner) : null;
  return (
    <div className="dv-ist" data-testid="dienvo-insp-sel">
      <div className="dv-ist-t">
        {sel ? (
          <>
            <small>{moduleLabel(moduleOfKind(sel.kind))}</small>
            <b data-testid="dienvo-insp-sel-name">{it?.label ?? sel.id}</b>
            <code>{selKey(sel)}</code>
          </>
        ) : (
          <span className="dv-ist-none">{t('dienvo.inspect.no_sel')}</span>
        )}
      </div>
      <span className="dv-ist-undo">
        <button type="button" disabled={!u} title={t('dienvo.inspect.undo_hint')} onClick={() => ctx.undo.undo()} data-testid="dienvo-undo" data-n={u}>
          ↶ {u}
        </button>
        <button type="button" disabled={!r} title={t('dienvo.inspect.redo_hint')} onClick={() => ctx.undo.redo()} data-testid="dienvo-redo" data-n={r}>
          ↷ {r}
        </button>
      </span>
    </div>
  );
}

/** Mục chung: Núm (nguồn núm của mô-đun) · Bộ chỉnh A/B (`ctx.presets`) · Số đo (`ctx.probe`) · Ghi chú (theo đối tượng đang chọn). */
export function InspectBlocks({ ctx, mod }: { ctx: DienVoCtx; mod: DvModule }) {
  const open = useSyncExternalStore(onBlocks, getOpen);
  const src = useSyncExternalStore(knobHub.on, knobHub.get);
  const sel = useSelection();
  const toggle = (b: InspBlock): void => {
    setOpenNow(open.includes(b) ? open.filter((x) => x !== b) : BLOCKS.filter((x) => x === b || open.includes(x)));
  };
  return (
    <div className="dv-secs dv-ibs" role="group" aria-label={t('dienvo.inspect.blocks')}>
      <LivePanel live={ctx.liveJson} sel={sel} />
      {/* Vật phẩm (DV2-5a) không có núm hình: điều khiển của thẻ món đồ là trạng thái xem, nằm ở trên */}
      {mod !== 'item' && (
        <Block b="knobs" open={open.includes('knobs')} toggle={() => toggle('knobs')}>
          <KnobPanel mod={mod} src={src} undo={ctx.undo} />
        </Block>
      )}
      <Block b="ab" open={open.includes('ab')} toggle={() => toggle('ab')}>
        <PresetPanel ctx={ctx} onCompared={() => openBlock('probe')} />
      </Block>
      <Block b="probe" open={open.includes('probe')} toggle={() => toggle('probe')}>
        <ProbePanel probe={ctx.probe} />
      </Block>
      <Block b="notes" open={open.includes('notes')} toggle={() => toggle('notes')}>
        <NotesPanel noteKey={sel ? selKey(sel) : `mod:${mod}`} />
      </Block>
    </div>
  );
}

/** Ctrl/⌘+Z hoàn tác, Ctrl/⌘+Shift+Z hoặc Ctrl/⌘+Y làm lại (gắn ở cấp vỏ); nhường cho ô đang gõ; ngăn rỗng thì để trình duyệt xử lý. */
export function useUndoKeys(undo: UndoStack): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const k = undoKey(e);
      if (!k || typingTarget(e.target)) return;
      if (k === 'undo' ? !undo.canUndo() : !undo.canRedo()) return;
      e.preventDefault();
      undo.seal();
      if (k === 'undo') undo.undo();
      else undo.redo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo]);
}
