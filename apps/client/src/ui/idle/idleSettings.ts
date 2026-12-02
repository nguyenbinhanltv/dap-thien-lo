/**
 * Cài đặt riêng của UI idle (U5, đề xuất UI/UX 30/11): giới hạn FPS, Tiết kiệm pin (Power Saver), bật/tắt từng loại Chấm Báo.
 * Lưu localStorage (`dtl.idle.*`); âm lượng và chất lượng đồ họa dùng kho sẵn có của game (`game/audio`, `useUI.quality`), không nhân đôi.
 * Phần tiêu thụ `fpsCap`/`powerSaver` ở sân khấu (game/idle) là việc của worker camera/sân khấu: đọc `getIdleSettings()` + `powerSaverActive()`.
 */
import { IDLE_CAM_MODES, clampZoom, type IdleCamMode } from '../../game/idle/director';
import { DEFAULT_LONG_UYEN_STYLE, isLongUyenStyle, type LongUyenStyleKey } from '../../render/weapons/longUyen/styles';
export type FpsCap = 0 | 60 | 30;
export type PowerSaver = 'off' | 'on' | 'auto';
export interface DotPrefs {
  km: boolean;
  forge: boolean;
  boss: boolean;
}
export interface IdleSettings {
  /** 0 = theo màn hình. */
  fpsCap: FpsCap;
  powerSaver: PowerSaver;
  dots: DotPrefs;
  /** Cut-in tuyệt chiêu (đầy đủ lần đầu mỗi trận và ở Ải Chủ, gọn sau đó); tắt = không hiện. */
  cutin: boolean;
  /** Góc camera sân khấu: `overview` (Toàn cảnh, cố định, mặc định) hoặc `director` (Đạo diễn: follow, zoom đòn, cận cảnh). */
  camMode: IdleCamMode;
  /** Zoom camera sân khấu (hệ số khoảng cách, 1 = khung mặc định; kẹp theo `ZOOM` của director): lăn chuột, phím − / =, chụm hai ngón; phím 0 về 1. */
  camZoom: number;
  /** Phong cách kiếm Long Uyên của Kiếm tu (mỹ phẩm, chỉ máy này): `thuymac` mặc định; `khackim`/`uminh` có đỏ (ngoại lệ được duyệt, tự chọn). */
  swordStyle: LongUyenStyleKey;
  /** Chế độ chơi tay (`?play=action`): nút "Tự động" ở thanh kỹ năng, bật = chiêu tự tung khi hồi xong (mặc định bật). */
  actionAuto: boolean;
}

export const DEFAULT_SETTINGS: IdleSettings = { fpsCap: 0, powerSaver: 'auto', dots: { km: true, forge: true, boss: true }, cutin: true, camMode: 'overview', camZoom: 1, swordStyle: DEFAULT_LONG_UYEN_STYLE, actionAuto: true };
export const FPS_CAPS: readonly FpsCap[] = [0, 60, 30];
export const POWER_SAVERS: readonly PowerSaver[] = ['off', 'auto', 'on'];
const KEY = 'dtl.idle.settings';

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Đọc cài đặt; dữ liệu hỏng/thiếu rơi về mặc định từng trường (không ném lỗi). */
export function parseSettings(raw: string | null): IdleSettings {
  let o: Partial<Record<keyof IdleSettings, unknown>> = {};
  try {
    const j: unknown = raw ? JSON.parse(raw) : {};
    if (j && typeof j === 'object') o = j as typeof o;
  } catch {
    /* mặc định */
  }
  const d = (o.dots && typeof o.dots === 'object' ? o.dots : {}) as Partial<Record<keyof DotPrefs, unknown>>;
  const b = (x: unknown, def: boolean): boolean => (typeof x === 'boolean' ? x : def);
  return {
    fpsCap: (FPS_CAPS as readonly unknown[]).includes(o.fpsCap) ? (o.fpsCap as FpsCap) : DEFAULT_SETTINGS.fpsCap,
    powerSaver: (POWER_SAVERS as readonly unknown[]).includes(o.powerSaver) ? (o.powerSaver as PowerSaver) : DEFAULT_SETTINGS.powerSaver,
    dots: { km: b(d.km, true), forge: b(d.forge, true), boss: b(d.boss, true) },
    cutin: b(o.cutin, true),
    camMode: (IDLE_CAM_MODES as readonly unknown[]).includes(o.camMode) ? (o.camMode as IdleCamMode) : DEFAULT_SETTINGS.camMode,
    camZoom: typeof o.camZoom === 'number' ? clampZoom(o.camZoom) : DEFAULT_SETTINGS.camZoom,
    swordStyle: isLongUyenStyle(o.swordStyle) ? o.swordStyle : DEFAULT_SETTINGS.swordStyle,
    actionAuto: b(o.actionAuto, true),
  };
}

export interface SettingsStore {
  get(): IdleSettings;
  set(patch: Partial<Omit<IdleSettings, 'dots'>> & { dots?: Partial<DotPrefs> }): void;
  subscribe(fn: () => void): () => void;
}

/** Kho cài đặt (bộ nhớ + `storage` tùy chọn); `get()` trả cùng một tham chiếu tới khi có thay đổi (hợp `useSyncExternalStore`). */
export function createSettingsStore(storage?: Store): SettingsStore {
  let cur = parseSettings(storage?.getItem(KEY) ?? null);
  const subs = new Set<() => void>();
  return {
    get: () => cur,
    set(patch) {
      cur = parseSettings(JSON.stringify({ ...cur, ...patch, dots: { ...cur.dots, ...(patch.dots ?? {}) } }));
      try {
        storage?.setItem(KEY, JSON.stringify(cur));
      } catch {
        /* đầy bộ nhớ/chế độ riêng tư: vẫn dùng bản trong bộ nhớ */
      }
      subs.forEach((f) => f());
    },
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

const globalStore = createSettingsStore(typeof localStorage === 'undefined' ? undefined : localStorage);
export const getIdleSettings = globalStore.get;
export const setIdleSettings = globalStore.set;
export const subscribeIdleSettings = globalStore.subscribe;

/** Tiết kiệm pin có hiệu lực không: `on` luôn; `auto` khi tab ẩn hoặc pin yếu; `off` không bao giờ. */
export function powerSaverActive(s: Pick<IdleSettings, 'powerSaver'>, ctx: { hidden: boolean; batteryLow: boolean }): boolean {
  return s.powerSaver === 'on' || (s.powerSaver === 'auto' && (ctx.hidden || ctx.batteryLow));
}

/** FPS trần hiệu dụng: Power Saver ép 30; ngược lại theo `fpsCap` (0 = theo màn hình). */
export function effectiveFpsCap(s: IdleSettings, saver: boolean): FpsCap {
  return saver ? 30 : s.fpsCap;
}

/** Lọc cờ Chấm Báo theo cài đặt (cờ bị tắt không hiện chấm và không toast). */
export function filterDots<T extends DotPrefs>(flags: T, prefs: DotPrefs): T {
  return { ...flags, km: flags.km && prefs.km, forge: flags.forge && prefs.forge, boss: flags.boss && prefs.boss };
}
