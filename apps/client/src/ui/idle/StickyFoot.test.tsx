import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FOOT_VAR, StickyFoot, footVar } from './StickyFoot';

const read = (f: string): string => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const shell = read('./shell.css');
/** [file CSS của trang, file JSX của trang, lớp chân trang của nó] */
const PAGES: Array<[string, string, string]> = [
  ['./stage.css', './StageScreen.tsx', 'ss2-act'],
  ['./cultivate.css', './CultivateScreen.tsx', 'cu-km-act'],
  ['./forge.css', './ForgeScreen.tsx', 'forge-act'],
  ['./challenge.css', './ChallengeScreen.tsx', 'ch-tabs'],
];

describe('chân trang dính dùng chung (StickyFoot + .idle-foot)', () => {
  it('gắn lớp `.idle-foot` trước lớp của trang, giữ thẻ ngữ nghĩa và thuộc tính', () => {
    expect(renderToStaticMarkup(<StickyFoot className="ss2-act">x</StickyFoot>)).toBe('<footer class="idle-foot ss2-act">x</footer>');
    expect(renderToStaticMarkup(<StickyFoot as="nav" className="ch-tabs" aria-label="Thiên Thử" />)).toBe('<nav class="idle-foot ch-tabs" aria-label="Thiên Thử"></nav>');
    expect(renderToStaticMarkup(<StickyFoot as="div" />)).toBe('<div class="idle-foot"></div>');
  });

  it('footVar: px nguyên làm tròn lên; chưa đo được thì null (CSS dùng số dự phòng)', () => {
    expect(footVar(58)).toBe('58px');
    expect(footVar(161.4)).toBe('162px');
    expect(footVar(0)).toBeNull();
    expect(footVar(Number.NaN)).toBeNull();
    expect(FOOT_VAR).toBe('--idle-foot-h');
  });

  it('MỘT luật ở shell.css: phủ kín ba mép khung cuộn, mép trên là sương, lề cuộn = chân trang đo được + sương', () => {
    expect(shell).toContain('.idle-page > .idle-body { flex: 1; min-height: 0; overflow: auto; padding: 10px 12px; }'); // lề âm -12px khớp lề ngang này
    expect(shell).toContain(`.idle-page > .idle-body:has(.idle-foot) { --idle-foot-mist: 16px; padding-bottom: 0; scroll-padding-bottom: calc(var(${FOOT_VAR}, 58px) + var(--idle-foot-mist) + 6px); }`);
    expect(shell).toContain('.idle-body :has(+ .idle-foot) { margin-bottom: calc(var(--idle-foot-mist, 16px) - var(--idle-foot-gap, 0px)); }');
    expect(shell).toMatch(/\n\.idle-foot \{ position: sticky; bottom: 0; margin: auto -12px 0; box-sizing: border-box; padding: 6px 12px 8px; background: radial-gradient\([^;]*calc\(100% - 21px\)[^;]*var\(--u-tm-paper\); z-index: var\(--idle-z-sticky\); \}/);
    expect(shell).toMatch(/\n\.idle-foot::before \{[^}]*bottom: 100%; height: var\(--idle-foot-mist, 16px\); background: inherit;[^}]*pointer-events: none; \}/);
    // chân trang không tự giữ chiều cao bằng biến do chính nó đo ra (sẽ không bao giờ co lại được)
    expect(shell.match(/\n\.idle-foot \{[^}]*\}/)![0]).not.toContain('min-height');
    const rules = shell.match(/\n[^\n]*\.idle-foot[^\n]*\{[^}]*\}/g)!;
    expect(rules).toHaveLength(4);
    for (const r of rules) {
      expect(r).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
      for (const m of r.matchAll(/var\((--u-[\w-]+)/g)) expect(m[1]).toMatch(/^--u-tm-/);
    }
  });

  it('bốn trang dùng chung: JSX dựng bằng <StickyFoot>, CSS của trang không còn tự dính / tự tô nền / tự kẻ viền', () => {
    for (const [cssFile, tsxFile, cls] of PAGES) {
      const css = read(cssFile).replace(/\/\*[\s\S]*?\*\//g, '');
      const tsx = read(tsxFile);
      expect(tsx).toMatch(new RegExp(`<StickyFoot[^>]*className="${cls}[ "]`));
      expect(tsx).not.toMatch(new RegExp(`<(?!StickyFoot)\\w+ className="[^"]*\\b${cls}\\b`));
      expect(css).not.toContain('position: sticky');
      const own = css.match(new RegExp(`\\.${cls} \\{[^}]*\\}`))![0];
      expect(own).not.toMatch(/background|border-top|z-index|margin|padding/);
    }
  });
});
