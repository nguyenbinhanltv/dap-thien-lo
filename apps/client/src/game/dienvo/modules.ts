import { t } from '@dtl/content';

// Trạng thái vỏ "Xưởng" của Diễn Võ Trường (DV2-0a): mô-đun đang chọn (thanh trên cùng), các mục đang mở của Thanh tra
// (mô-đun Trận = các thẻ cũ Đ2/Đ3), cột nào đang hiện (Thư viện · Thanh tra · Thanh thời gian) và bảng có đang mở (F3).
// Nhớ ở localStorage (bọc try/catch; hỏng thì về mặc định). Logic thuần, không React; UI ở ui/dienvo/shell.

/** Mô-đun của thanh trên cùng. */
export const DV_MODULES = ['battle', 'skill', 'char', 'monster', 'item', 'check'] as const;
export type DvModule = (typeof DV_MODULES)[number];
/** Mô-đun có Thanh tra riêng: Trận (các mục cũ), Vật phẩm (DV2-5a: điều khiển xem thẻ món đồ), Kiểm (DV2-6a: Kiểm hàng loạt); còn lại chỉ phần chung (DV2-1b). */
export const READY_MODULES: readonly DvModule[] = ['battle', 'item', 'check'];
export const moduleReady = (m: DvModule): boolean => READY_MODULES.includes(m);
/** Mô-đun đã có cây ở Thư viện (DV2-0b; Kiểm: DV2-6). */
export const LIB_MODULES: readonly DvModule[] = ['battle', 'skill', 'char', 'monster', 'item'];
export const libReady = (m: DvModule): boolean => LIB_MODULES.includes(m);
/** Thanh mô-đun gắn dấu "sắp có" khi cả Thư viện lẫn Thanh tra đều chưa có nội dung. */
export const moduleSoon = (m: DvModule): boolean => !moduleReady(m) && !libReady(m);

/** Tên mô-đun (khóa literal để quét khóa i18n tĩnh). */
export const moduleLabel = (k: DvModule): string =>
  k === 'battle' ? t('dienvo.mod.battle') : k === 'skill' ? t('dienvo.mod.skill') : k === 'char' ? t('dienvo.mod.char') : k === 'monster' ? t('dienvo.mod.monster') : k === 'item' ? t('dienvo.mod.item') : t('dienvo.mod.check');

/** Mục gập của Thanh tra ở mô-đun Trận (= thẻ cũ): Trận · Chơi tay · Chiêu/VFX · Thời gian/Camera · HUD · Màn UI · Camera game · Nhật ký trận (DV2-6b). */
export const DV_SECTIONS = ['scene', 'play', 'fx', 'time', 'hud', 'ui', 'cam', 'log'] as const;
export type DvSection = (typeof DV_SECTIONS)[number];

export const sectionLabel = (k: DvSection): string =>
  k === 'scene' ? t('dienvo.sec.scene') : k === 'play' ? t('dienvo.sec.play') : k === 'fx' ? t('dienvo.sec.fx') : k === 'time' ? t('dienvo.sec.time') : k === 'hud' ? t('dienvo.sec.hud') : k === 'cam' ? t('dienvo.sec.cam') : k === 'log' ? t('dienvo.sec.log') : t('dienvo.sec.ui');

/** Cột thu gọn được: Thư viện (phím 1), Thanh tra (2), Thanh thời gian (3). */
export const DV_COLS = ['lib', 'insp', 'dock'] as const;
export type DvCol = (typeof DV_COLS)[number];

export interface DvLayout {
  mod: DvModule;
  /** Mục đang mở của Thanh tra (theo thứ tự DV_SECTIONS). */
  open: DvSection[];
  cols: Record<DvCol, boolean>;
}

export const SHELL_KEY = 'dtl.dienvo.shell';
/** Khóa cũ (Đ2: thẻ cuối) — đọc một lần để mở đúng mục khi chưa có SHELL_KEY. */
export const LEGACY_TAB_KEY = 'dtl.dienvo.tab';

export const defaultLayout = (): DvLayout => ({ mod: 'battle', open: ['scene'], cols: { lib: true, insp: true, dock: true } });

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const local = (): Store | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

const isMod = (v: unknown): v is DvModule => (DV_MODULES as readonly unknown[]).includes(v);
const isSec = (v: unknown): v is DvSection => (DV_SECTIONS as readonly unknown[]).includes(v);
const sorted = (s: Iterable<DvSection>): DvSection[] => {
  const set = new Set(s);
  return DV_SECTIONS.filter((k) => set.has(k));
};

export function loadLayout(store: Store | null = local()): DvLayout {
  const d = defaultLayout();
  try {
    const raw = store?.getItem(SHELL_KEY);
    if (!raw) {
      const old = store?.getItem(LEGACY_TAB_KEY);
      return isSec(old) ? { ...d, open: [old] } : d;
    }
    const v = JSON.parse(raw) as Partial<{ mod: unknown; open: unknown; cols: Record<string, unknown> }> | null;
    if (!v || typeof v !== 'object') return d;
    const cols = { ...d.cols };
    for (const c of DV_COLS) if (typeof v.cols?.[c] === 'boolean') cols[c] = v.cols[c] as boolean;
    return {
      mod: isMod(v.mod) ? v.mod : d.mod,
      open: Array.isArray(v.open) ? sorted(v.open.filter(isSec)) : d.open,
      cols,
    };
  } catch {
    return d;
  }
}

export function saveLayout(l: DvLayout, store: Store | null = local()): void {
  try {
    store?.setItem(SHELL_KEY, JSON.stringify(l));
  } catch {
    /* chế độ riêng tư / chặn bộ nhớ: chỉ mất phần nhớ bố cục */
  }
}

/** Phím thu gọn cột: 1/2/3 (đấu trường Chơi tay: phím số là ô chiêu nên cần Alt+1/2/3; Alt+số chạy ở mọi đấu trường). */
export function colForKey(e: { key: string; code?: string; altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }, actionMode: boolean): DvCol | null {
  if (e.ctrlKey || e.metaKey || e.shiftKey) return null;
  if (actionMode && !e.altKey) return null;
  // Alt+số trên vài bố cục bàn phím đổi `key`: đọc thêm `code`
  const d = /^Digit([123])$/.exec(e.code ?? '')?.[1] ?? (/^[123]$/.test(e.key) ? e.key : '');
  return d === '1' ? 'lib' : d === '2' ? 'insp' : d === '3' ? 'dock' : null;
}

/** Trạng thái vỏ: thanh mô-đun, Thanh tra, palette Ctrl/⌘+K và "Kiểm toàn bộ" cùng đổi. */
export class DvShell {
  mod: DvModule;
  open: DvSection[];
  cols: Record<DvCol, boolean>;
  /** Bảng đang mở (F3); không nhớ (màn hẹp ≤ 700 px mặc định thu gọn). */
  shown: boolean;
  /** Mục vừa được mở từ palette/Kiểm toàn bộ (Thanh tra cuộn tới), null nếu không. */
  focus: DvSection | null = null;
  private readonly subs = new Set<() => void>();
  constructor(
    private readonly store: Store | null = local(),
    shown = typeof window === 'undefined' || window.innerWidth > 700,
  ) {
    const l = loadLayout(store);
    this.mod = l.mod;
    this.open = l.open;
    this.cols = l.cols;
    this.shown = shown;
  }
  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }
  private emit(): void {
    saveLayout({ mod: this.mod, open: this.open, cols: this.cols }, this.store);
    for (const f of this.subs) f();
  }
  setMod(m: DvModule): void {
    if (m === this.mod) return;
    this.mod = m;
    this.emit();
  }
  isOpen(s: DvSection): boolean {
    return this.open.includes(s);
  }
  /** Gập/mở một mục (bấm tiêu đề mục). */
  toggleSec(s: DvSection): void {
    this.open = this.isOpen(s) ? this.open.filter((k) => k !== s) : sorted([...this.open, s]);
    this.focus = null;
    this.emit();
  }
  /** Mở hẳn một mục (palette, Kiểm toàn bộ): về mô-đun Trận, hiện bảng + Thanh tra, mở mục và đánh dấu để cuộn tới. */
  openSec(s: DvSection): void {
    this.mod = 'battle';
    this.shown = true;
    this.cols = { ...this.cols, insp: true };
    if (!this.isOpen(s)) this.open = sorted([...this.open, s]);
    this.focus = s;
    this.emit();
  }
  toggleCol(c: DvCol): void {
    this.cols = { ...this.cols, [c]: !this.cols[c] };
    this.emit();
  }
  setShown(v: boolean): void {
    if (v === this.shown) return;
    this.shown = v;
    this.emit();
  }
}
