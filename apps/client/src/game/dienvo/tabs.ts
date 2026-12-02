import { t } from '@dtl/content';

// Thẻ của bảng Diễn Võ Trường (Đ2): Trận · Chơi tay · Chiêu/VFX · Thời gian/Camera · HUD · Màn UI (Đ3 thêm Chơi tay, Màn UI).
// Nhớ thẻ cuối trong localStorage (lỗi bộ nhớ thì về thẻ đầu).

export const DV_TABS = ['scene', 'play', 'fx', 'time', 'hud', 'ui'] as const;
export type DvTab = (typeof DV_TABS)[number];

/** Tên thẻ (khóa literal để quét khóa i18n tĩnh). */
export const tabLabel = (k: DvTab): string =>
  k === 'scene' ? t('dienvo.tab.scene') : k === 'play' ? t('dienvo.tab.play') : k === 'fx' ? t('dienvo.tab.fx') : k === 'time' ? t('dienvo.tab.time') : k === 'hud' ? t('dienvo.tab.hud') : t('dienvo.tab.ui');

export const TAB_KEY = 'dtl.dienvo.tab';

type Store = Pick<Storage, 'getItem' | 'setItem'>;
const local = (): Store | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export function loadTab(store: Store | null = local()): DvTab {
  try {
    const v = store?.getItem(TAB_KEY);
    return (DV_TABS as readonly string[]).includes(v ?? '') ? (v as DvTab) : DV_TABS[0];
  } catch {
    return DV_TABS[0];
  }
}

export function saveTab(t: DvTab, store: Store | null = local()): void {
  try {
    store?.setItem(TAB_KEY, t);
  } catch {
    /* chế độ riêng tư / chặn bộ nhớ: chỉ mất phần nhớ thẻ */
  }
}

/** Thẻ đang mở (bảng và palette Ctrl/⌘+K cùng đổi). */
export class DvTabs {
  cur: DvTab;
  private readonly subs = new Set<() => void>();
  constructor(private readonly store: Store | null = local()) {
    this.cur = loadTab(store);
  }
  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }
  set(t: DvTab): void {
    if (t === this.cur) return;
    this.cur = t;
    saveTab(t, this.store);
    for (const f of this.subs) f();
  }
}
