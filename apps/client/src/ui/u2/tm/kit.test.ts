import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { KIT, iconMissing, iconSprites, kitVars, subscribeIconMiss } from './kit';

const ROOT = join(__dirname, '..', '..', '..', '..', '..', '..');
const lock = JSON.parse(readFileSync(join(ROOT, 'assets', 'asset-lock.json'), 'utf8')) as { files: Record<string, { sha256: string; bytes: number }> };
const css = readFileSync(join(__dirname, 'tm.img.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Ngân sách tải UI Kit ảnh thật (WebP, lazy theo CSS; preload chạy trước khi bật `tm-kit`). */
const BUDGET_TOTAL = 450 * 1024;
const BUDGET_PRELOAD = 200 * 1024;

describe('kit tm ảnh thật: manifest ↔ sổ khóa ↔ CSS', () => {
  it('mọi mảnh trong manifest có trong sổ khóa R2 (tên băm, kích thước khớp)', () => {
    for (const [name, s] of Object.entries(KIT.sprites)) {
      const e = lock.files[s.file];
      expect(e, `${name}: ${s.file} không có trong assets/asset-lock.json (chạy assets:push --only assets/ui/tm)`).toBeTruthy();
      expect(s.file).toMatch(new RegExp(`^assets/ui/tm/${name}\\.[0-9a-f]{10}\\.webp$`));
      expect(s.w).toBeGreaterThan(0);
      expect(s.h).toBeGreaterThan(0);
    }
  });
  it('nhóm preload chỉ chứa mảnh có thật', () => {
    for (const n of KIT.preload) expect(KIT.sprites[n], n).toBeTruthy();
    expect(new Set(KIT.preload).size).toBe(KIT.preload.length);
  });
  it('mọi --tm-img-<tên> mà CSS dùng đều có trong manifest, và mọi mảnh đều có dùng (không đóng gói thừa)', () => {
    const used = new Set([...css.matchAll(/--tm-img-([a-z0-9_]+)/g)].map((m) => m[1]!));
    for (const n of used) expect(KIT.sprites[n], `CSS dùng --tm-img-${n} nhưng manifest không có`).toBeTruthy();
    const unused = Object.keys(KIT.sprites).filter((n) => !used.has(n));
    expect(unused, `mảnh đóng gói mà CSS không dùng: ${unused.join(', ')}`).toEqual([]);
  });
  it('ngân sách tải: tổng và nhóm preload (theo kích thước trong sổ khóa)', () => {
    const size = (n: string): number => lock.files[KIT.sprites[n]!.file]!.bytes;
    const total = Object.keys(KIT.sprites).reduce((a, n) => a + size(n), 0);
    const pre = KIT.preload.reduce((a, n) => a + size(n), 0);
    expect(total).toBeLessThanOrEqual(BUDGET_TOTAL);
    expect(pre).toBeLessThanOrEqual(BUDGET_PRELOAD);
  });
  it('kitVars dựng biến CSS đúng tên và url bằng hàm assetUrl truyền vào', () => {
    const v = kitVars(KIT, (rel) => 'https://cdn.test/' + rel);
    expect(Object.keys(v).length).toBe(Object.keys(KIT.sprites).length);
    expect(v['--tm-img-btn_ink']).toBe(`url("https://cdn.test/${KIT.sprites['btn_ink']!.file}")`);
  });
  it('iconSprites: icon chữ giấy có hai mảnh, icon chỉ số một mảnh, icon thuần SVG không mảnh nào', () => {
    expect(iconSprites('close')).toEqual(['ico_close', 'ico_close_w']);
    expect(iconSprites('stat_hp')).toEqual(['stat_hp']);
    expect(iconSprites('up')).toEqual([]);
  });
  it('dự phòng icon (#C16): mảnh tranh hỏng → icon báo hỏng một lần, người theo dõi được gọi; thử nạp chỉ một lần', () => {
    const imgs: { onerror: (() => void) | null; src: string }[] = [];
    vi.stubGlobal('Image', class { onerror: (() => void) | null = null; src = ''; constructor() { imgs.push(this); } });
    vi.stubGlobal('document', {});
    try {
      const fn = vi.fn();
      const off = subscribeIconMiss('seal', fn);
      expect(imgs).toHaveLength(2);
      expect(iconMissing('seal')).toBe(false);
      imgs[1]!.onerror!();
      imgs[0]!.onerror!();
      expect(iconMissing('seal')).toBe(true);
      expect(fn).toHaveBeenCalledTimes(1);
      off();
      subscribeIconMiss('seal', () => {})();
      expect(imgs).toHaveLength(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
