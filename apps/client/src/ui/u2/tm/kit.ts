import { assetUrl } from '../../../base/assetBase';
import manifest from './kit.json';

/**
 * Ảnh thật của kit `tm` (UI Kit Thủy Mặc, tranh Codex đã tách nền; xem `tools/uikit/*` và docs/handbook/idle-ui.md).
 * `kit.json` (commit) liệt kê mảnh → đường dẫn `assets/ui/tm/<tên>.<băm>.webp` (NHỊ PHÂN trên R2, sổ khóa `assets/asset-lock.json`).
 * `installTmKit` đặt biến CSS `--tm-img-<tên>: url(...)` lên `:root`, nạp trước nhóm `preload`, rồi mới thêm lớp `tm-kit` vào `<html>`:
 * `tm.img.css` chỉ có hiệu lực dưới `.tm-kit`, nên ảnh chưa tải/lỗi thì kit vẫn dùng bản CSS thuần cũ (không có khung trống).
 */
export interface KitSprite {
  file: string;
  w: number;
  h: number;
}
export interface KitManifest {
  preload: string[];
  sprites: Record<string, KitSprite>;
}
export const KIT: KitManifest = manifest as KitManifest;

/** URL của một mảnh (undefined nếu tên không có trong manifest). */
export const kitUrl = (name: string): string | undefined => {
  const s = KIT.sprites[name];
  return s ? assetUrl(s.file) : undefined;
};

/** Các cặp biến CSS cho mọi mảnh: `--tm-img-<tên>` → `url("...")`. Thuần để dễ test. */
export function kitVars(m: KitManifest = KIT, url: (rel: string) => string = assetUrl): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, s] of Object.entries(m.sprites)) out[`--tm-img-${name}`] = `url("${url(s.file)}")`;
  return out;
}

const PRELOAD_TIMEOUT_MS = 4000;
let installed: Promise<void> | null = null;

/** Nạp kit một lần. Trả khi đã quyết định bật/không bật `tm-kit` (ảnh lỗi → không bật). */
export function installTmKit(root: HTMLElement | undefined = typeof document === 'undefined' ? undefined : document.documentElement): Promise<void> {
  if (!root) return Promise.resolve();
  if (installed) return installed;
  for (const [k, v] of Object.entries(kitVars())) root.style.setProperty(k, v);
  const load = (name: string): Promise<boolean> =>
    new Promise((res) => {
      const u = kitUrl(name);
      if (!u) return res(false);
      const img = new Image();
      img.onload = () => res(true);
      img.onerror = () => res(false);
      img.src = u;
    });
  const all = Promise.all(KIT.preload.map(load));
  const timeout = new Promise<boolean[]>((res) => setTimeout(() => res([]), PRELOAD_TIMEOUT_MS));
  installed = Promise.race([all, timeout]).then((ok) => {
    if (ok.length > 0 && ok.every(Boolean)) root.classList.add('tm-kit');
  });
  return installed;
}

/**
 * Mảnh tranh của một icon sprite (`TmIcon`): `stat_*` là chính nó, còn lại `ico_<tên>` (nền giấy) + `ico_<tên>_w` (chữ giấy trên đĩa mực).
 * Thuần để dễ test.
 */
export function iconSprites(icon: string, m: KitManifest = KIT): string[] {
  return [icon, `ico_${icon}`, `ico_${icon}_w`].filter((n) => n in m.sprites);
}

/*
 * Dự phòng icon (vòng #C16): nhóm preload chỉ chứa khung/nút, nên `tm-kit` vẫn bật dù tranh icon (`ico_close_w`, `ico_seal`…) chưa tải
 * (CDN lỗi, sổ khóa chưa kéo) và khi đó nút tròn mực chỉ còn một đĩa đen trống. Lần đầu một icon được vẽ, thử nạp các mảnh của nó một lần;
 * hỏng mảnh nào thì icon đó quay về nét SVG (`TmIcon` theo dõi qua `subscribeIconMiss`).
 */
const iconMiss = new Set<string>();
const iconProbe = new Set<string>();
const iconListeners = new Set<() => void>();

/** Icon `name` có mảnh tranh không tải được (đã thử). */
export const iconMissing = (name: string): boolean => iconMiss.has(name);

/** Theo dõi icon hỏng tranh; lần đầu gặp `name` thì thử nạp mảnh của nó (chỉ trong trình duyệt). */
export function subscribeIconMiss(name: string, fn: () => void): () => void {
  iconListeners.add(fn);
  if (!iconProbe.has(name) && typeof Image !== 'undefined' && typeof document !== 'undefined') {
    iconProbe.add(name);
    for (const s of iconSprites(name)) {
      const u = kitUrl(s);
      if (!u) continue;
      const img = new Image();
      img.onerror = () => {
        if (iconMiss.has(name)) return;
        iconMiss.add(name);
        for (const l of [...iconListeners]) l();
      };
      img.src = u;
    }
  }
  return () => {
    iconListeners.delete(fn);
  };
}
