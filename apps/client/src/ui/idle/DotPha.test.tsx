import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { playerBaseStats } from '@dtl/shared';
import { DotPha, dotPhaGains } from './DotPha';
import { DOTPHA_MS, DOTPHA_OUT_MS } from './dotphaLogic';

const read = (f: string) => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const css = read('./dotpha.css').replace(/\/\*[\s\S]*?\*\//g, '');

describe('Đột Phá: tên cảnh giới, ấn mực, căn cơ tăng, nút đóng ấn (vòng #C34)', () => {
  it('căn cơ tăng = hiệu chỉ số gốc giữa hai cấp (chỉ đọc công thức shared)', () => {
    const g = dotPhaGains(15, 16);
    const a = playerBaseStats(15);
    const b = playerBaseStats(16);
    expect(g.map((x) => x.key)).toEqual(['hp', 'mp', 'atk', 'def']);
    expect(g[0]!.n).toBe(b.hp - a.hp);
    expect(dotPhaGains(12, 20)[2]!.n).toBe(playerBaseStats(20).atk - playerBaseStats(12).atk);
    expect(dotPhaGains(16, 16)).toEqual([]);
  });

  it('tên cảnh giới là dòng chính, ấn mực "Đột Phá", bốn dòng căn cơ nổi nối đuôi rồi tới nút', () => {
    const html = renderToStaticMarkup(<DotPha level={16} onDone={() => {}} />);
    expect(html).toMatch(/<h2 class="dp-realm">Trúc Cơ/);
    expect(html).toMatch(/class="dp-seal"[^>]*>Đột Phá</);
    expect(html.match(/--dp-i:\d/g)).toHaveLength(5);
    expect(html).toMatch(/class="dp-act tm-weighty" style="--dp-i:4"/);
    expect(html).toContain('data-testid="idle-dotpha-ok"');
    expect(html).toContain('Củng Cố');
  });

  it('nhịp ra: ấn đóng 150 ms rồi tan 300 ms; tự ra sau khi nút đã nổi', () => {
    expect(css).toMatch(/\.dp\.is-leaving \{ animation: dp-out 300ms [^;]* 150ms forwards/);
    expect(css).toMatch(/\.dp\.is-leaving \.dp-act::before \{ animation: dp-ring 150ms/);
    expect(DOTPHA_OUT_MS).toBeGreaterThanOrEqual(450);
    expect(DOTPHA_MS).toBeGreaterThan(3000);
    expect(css).not.toMatch(/--u-(?!tm-|font-|num)[a-z]/);
  });

  it('giảm chuyển động: tắt mọi nhịp theo cờ app lẫn hệ điều hành, giả phần tử ngoài :is(); rê trong @media (hover: hover)', () => {
    const [app, os] = css.split('@media (prefers-reduced-motion: reduce)');
    for (const part of [app!, os!]) {
      expect(part).toMatch(/:is\(\.dp, \.dp-pool, \.dp-rise, \.dp-burst, \.dp-kicker, \.dp-realm, \.dp-seal, \.dp-gains li, \.dp-act, \.dp-act \.tm-bw\) \{ animation: none/);
      expect(part).toMatch(/\) \.dp-realm::after \{ animation: none; \}/);
      expect(part).toMatch(/\) \.dp-act::before \{ animation: none/);
    }
    expect(css).not.toMatch(/:is\([^)]*::/);
    expect(css).toMatch(/@media \(hover: hover\) \{\n {2}\.dp-act:has\(\.tm-brush:hover/);
  });
});
