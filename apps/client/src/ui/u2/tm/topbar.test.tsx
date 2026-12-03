import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CurrencyPill, RealmChip, TOP_BLOOM_MS, TOP_BLOOM_REALM_MS, TOP_GLINT_MS, TOP_ROLL_MS, topBloom, topBump, topChange, topGlint } from './topbar';
import { INK_IN_MS } from './veil';

const css = fs.readFileSync(new URL('./topbar.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const src = fs.readFileSync(new URL('./topbar.tsx', import.meta.url), 'utf8');
const keys = (f: Keyframe[]): string[] => [...new Set(f.flatMap((k) => Object.keys(k)))].filter((p) => p !== 'offset').sort();
const scales = (f: Keyframe[]): number[] => f.map((k) => Number(/scale\(([\d.]+)\)/.exec(String(k.transform))?.[1]));

describe('hàng trên cùng đáp lại', () => {
  it('hướng đổi: tăng = nhận, giảm = tiêu, không đổi / không hữu hạn = không chạy', () => {
    expect(topChange(10, 12)).toBe('gain');
    expect(topChange(12, 10)).toBe('spend');
    expect(topChange(5, 5)).toBeNull();
    expect(topChange(Number.NaN, 5)).toBeNull();
    expect(topChange(5, Number.POSITIVE_INFINITY)).toBeNull();
  });

  it('con số: nhận thì lún lấy đà → nhấc lên → đáp quá tay rồi yên; tiêu thì chìm + nhạt; đầu và cuối luôn về nguyên trạng', () => {
    const gain = topBump('gain');
    const spend = topBump('spend');
    expect(keys(gain)).toEqual(['filter', 'transform']);
    expect(keys(spend)).toEqual(['opacity', 'transform']);
    for (const f of [gain, spend]) {
      expect(f[0]?.transform).toBe('translateY(0px) scale(1)');
      expect(f.at(-1)?.transform).toBe('translateY(0px) scale(1)');
      expect(f.map((k) => k.offset ?? null).filter((o) => o !== null)).toEqual([...f.map((k) => k.offset ?? null).filter((o) => o !== null)].sort());
    }
    const s = scales(gain);
    expect(s[1]).toBeLessThan(1); // lấy đà
    expect(Math.max(...s)).toBeGreaterThan(1.08);
    expect(Math.max(...s)).toBeLessThanOrEqual(1.15); // không phình tới mức đè nhãn bên cạnh
    expect(s.at(-2)).toBeLessThan(1); // đáp quá tay
    expect(gain[0]?.filter).toBe(gain.at(-1)?.filter);
    expect(Math.max(...scales(spend))).toBe(1);
    expect(spend.at(-1)?.opacity).toBe(1);
  });

  it('vệt lá vàng: vào từ ngoài mép trái, ra khỏi mép phải, đầu cuối tắt hẳn; cùng nhịp đóa mực', () => {
    const g = topGlint();
    expect(keys(g)).toEqual(['opacity', 'transform']);
    expect([g[0]?.opacity, g.at(-1)?.opacity]).toEqual([0, 0]);
    const x = g.map((k) => Number(/translateX\((-?[\d.]+)%\)/.exec(String(k.transform))?.[1]));
    expect(x[0]).toBeLessThanOrEqual(-100);
    expect(x.at(-1)).toBeGreaterThan(100 / 0.46); // dải rộng 46% thân: phải đi quá 217% mới ra hẳn
    expect(x).toEqual([...x].sort((a, b) => a - b));
    expect(TOP_GLINT_MS).toBe(INK_IN_MS * 2);
    expect(TOP_ROLL_MS).toBeLessThanOrEqual(TOP_GLINT_MS);
  });

  it('vành mực của huy hiệu cấp: loang ra rồi tan hẳn; sang cảnh giới mới loang rộng và lâu hơn', () => {
    const lv = topBloom(false);
    const realm = topBloom(true);
    for (const f of [lv, realm]) {
      expect(keys(f)).toEqual(['filter', 'opacity', 'transform']);
      expect([f[0]?.opacity, f.at(-1)?.opacity]).toEqual([0, 0]);
    }
    expect(scales(realm).at(-1)).toBeGreaterThan(scales(lv).at(-1) ?? 0);
    expect(TOP_BLOOM_REALM_MS).toBeGreaterThan(TOP_BLOOM_MS);
  });

  it('SSR: số đích cho trình đọc, lớp trang trí ẩn; viên tiền tĩnh (không amount) giữ dạng cũ', () => {
    const live = renderToStaticMarkup(<CurrencyPill icon="stone" label="Linh Thạch" value="x" amount={4200} format={(n) => `${n} đ`} onPlus={() => undefined} plusLabel="Cách lấy" />);
    expect(live).toContain('<b class="tm-cur-v" aria-label="4200 đ"><span aria-hidden="true">4200 đ</span></b>');
    expect(live).toContain('<i class="tm-cur-glint" aria-hidden="true"><i></i></i>');
    expect(live).toContain('aria-label="Cách lấy"');
    const still = renderToStaticMarkup(<CurrencyPill icon="dao" label="Đạo Bài" value="12" plusLabel="+" />);
    expect(still).toContain('<b class="tm-cur-v">12</b>');
    expect(still).not.toContain('tm-cur-glint');
    expect(still).not.toContain('tm-cur-p');
    const chip = renderToStaticMarkup(<RealmChip level={12} realm={0} />);
    expect(chip).toContain('class="tm tm-ring tm-chip"');
    expect(chip).toContain('<i class="tm-chip-bloom" aria-hidden="true"></i><b>12</b>');
    expect(chip).toContain('width:44px');
  });

  it('chỉ transform/opacity/filter; màu chỉ token --u-tm-*; rê chuột chỉ ở thiết bị có chuột; có luật giảm chuyển động; không vẽ lại React theo khung', () => {
    expect(css).not.toContain('@keyframes');
    for (const m of css.matchAll(/transition: ([^;]+);/g)) for (const part of m[1]!.split(',')) expect(['transform', 'opacity', 'filter', 'none']).toContain(part.trim().split(' ')[0]);
    const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(body).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    for (const m of body.matchAll(/var\((--u-[\w-]+)/g)) expect(m[1]).toMatch(/^--u-tm-/);
    expect(body.indexOf('@media (hover: hover) and (pointer: fine)')).toBeLessThan(body.indexOf(':hover'));
    expect(body.slice(0, body.indexOf('@media (hover: hover)'))).toContain('.tm-cur-p:active');
    expect(css).toContain("[data-reduce-motion='true'] :is(.tm-inkbtn, .tm-cur-p):active");
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(css).toMatch(/\.tm-cur-glint \{[^}]*pointer-events: none/);
    expect(css).toMatch(/\.tm-chip-bloom \{[^}]*pointer-events: none/);
    // không đổi bố cục: không khai báo cỡ/lề cho phần tử thật (chỉ lớp trang trí position: absolute)
    expect(body).not.toMatch(/\b(margin|padding|height|min-width|gap|font)[\w-]*:/);
    // Web Animations: chỉ các thuộc tính rẻ, luôn sau cửa giảm chuyển động; không hẹn giờ, không state theo khung
    for (const m of src.matchAll(/\{ (?:offset: [\d.]+, )?([a-z]+): [`'\d]/g)) expect(['transform', 'opacity', 'filter']).toContain(m[1]);
    expect(src).toContain('inkMotionOff()');
    expect(src).not.toMatch(/setTimeout|setInterval|useState|useReducer/);
  });
});
