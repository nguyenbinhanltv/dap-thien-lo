import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { PvpOpponent } from '@dtl/shared';
import { createMockArena } from './arenaMock';
import { OppRow } from './ArenaScreen';

const css = fs.readFileSync(new URL('./arena.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
/** Phần CSS của dòng đối thủ (vòng #C15): từ chú thích "Dòng đối thủ gợi ý" tới chú thích "Bảng vàng". */
const rows = css.slice(css.lastIndexOf('/*', css.indexOf('Dòng đối thủ gợi ý')), css.indexOf('/* "Bảng vàng"')).replace(/\/\*[\s\S]*?\*\//g, '');

const opps = (): PvpOpponent[] => createMockArena(() => 1).view()!.opponents;

describe('dòng đối thủ Luận Đạo (mực trên giấy, vòng #C15)', () => {
  it('chân dung luôn có ấn chữ đầu tên dưới tranh (không vòng rỗng khi tranh chưa tải)', () => {
    const o = opps().find((x) => !x.ghost)!;
    const html = renderToStaticMarkup(<OppRow o={o} disabled={false} onChallenge={() => {}} />);
    const por = html.slice(html.indexOf('class="ld-por"'), html.indexOf('class="ld-opp-b"'));
    expect(por).toContain('class="ld-seal"');
    expect(por).toContain(`>${Array.from(o.name.trim())[0]!.toUpperCase()}<`);
    expect(por.indexOf('ld-seal')).toBeLessThan(por.indexOf('tm-art'));
    expect(html).toContain('ld-go');
    expect(html).not.toContain('ld-opp-note');
  });

  it('Phân Ảnh: dòng phụ không kèm câu dài, ghi chú ngắn một dòng có câu đầy đủ ở title', () => {
    const o = opps().find((x) => x.ghost);
    expect(o).toBeTruthy();
    const html = renderToStaticMarkup(<OppRow o={o!} disabled onChallenge={() => {}} />);
    const meta = html.slice(html.indexOf('ld-opp-meta'), html.indexOf('</small>', html.indexOf('ld-opp-meta')));
    expect(meta).not.toContain('Bóng dựng');
    expect(html).toMatch(/class="ld-opp-note" title="Bóng dựng từ hồ sơ cày, không cho Đạo Bài\.">Không cho Đạo Bài</);
    expect(html).toContain('disabled=""');
  });

  it('CSS: chỉ token --u-tm-*, dòng phụ một dòng, tranh hiện khi đã tải, có luật giảm chuyển động', () => {
    expect(rows.length).toBeGreaterThan(500);
    expect(rows).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    expect(rows).not.toMatch(/--u-tm-bad|--u-tm-dot/);
    for (const v of rows.match(/var\(--[a-z0-9_-]+/g) ?? []) expect(v).toMatch(/^var\(--(u-tm-|u-font-|u-num|tm-mist-ease|tm-img-btn_gold)/);
    expect(rows).toMatch(/\.ld-opp-b > small \{[^}]*white-space: nowrap;[^}]*\}/);
    expect(rows).toMatch(/\.ld-por:has\(\.tm-art__img\) > \.tm-art \{\s*opacity: 1;/);
    expect(rows).toMatch(/:root\[data-reduce-motion='true'\]/);
    expect(rows).toMatch(/@media \(prefers-reduced-motion: reduce\)/);
    expect(rows).toMatch(/\.ld-go:active:not\(:disabled\)\) \{[^}]*translateY\(2px\)/);
    // kit vẽ nút bằng ảnh: không được đè nền / bóng của chính nút (sẽ thành hộp chữ nhật)
    expect(rows).not.toMatch(/\.ld-go(?![^{]*::after)[^{]*\{[^}]*(background|box-shadow):/);
  });
});
