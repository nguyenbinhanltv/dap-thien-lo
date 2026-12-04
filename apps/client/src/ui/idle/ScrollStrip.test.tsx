import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STRIP_MIST, stripEdges, stripTarget } from './ScrollStrip';

const read = (f: string): string => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const bare = (f: string): string => read(f).replace(/\/\*[\s\S]*?\*\//g, '');
/** Khối `@media (max-width: 700px) { … }` có chứa `needle` (màn hẹp; màn rộng không được đổi). */
const narrow = (css: string, needle: string): string => {
  const blocks = css.split('@media (max-width: 700px) {').slice(1).map((b) => b.slice(0, b.indexOf('\n}')));
  const hit = blocks.find((b) => b.includes(needle));
  if (!hit) throw new Error('không thấy khối màn hẹp chứa ' + needle);
  return hit;
};

describe('dải cuộn ngang một dòng (.idle-strip + useScrollStrip)', () => {
  it('stripEdges: mép nào còn mục khuất thì mép ấy mới có sương; dải không tràn thì không mép nào', () => {
    expect(stripEdges(0, 344, 344)).toEqual({ l: false, r: false });
    expect(stripEdges(0, 344, 344.6)).toEqual({ l: false, r: false }); // lệch dưới 1 px do làm tròn
    expect(stripEdges(0, 344, 771)).toEqual({ l: false, r: true });
    expect(stripEdges(120, 344, 771)).toEqual({ l: true, r: true });
    expect(stripEdges(427, 344, 771)).toEqual({ l: true, r: false });
  });

  it('stripTarget: mục đang chọn nằm trọn trong tầm nhìn, cách mép đúng một dải sương; đã trọn thì không cuộn', () => {
    expect(STRIP_MIST).toBe(28);
    // dải không tràn / mục đã nằm trọn
    expect(stripTarget(100, 80, 0, 344, 344)).toBeNull();
    expect(stripTarget(100, 80, 0, 344, 771)).toBeNull();
    // mục khuất bên phải: cuộn vừa đủ để mép phải của nó cách mép sương 28 px
    expect(stripTarget(300, 100, 0, 344, 771)).toBe(300 + 100 + 28 - 344);
    // mục khuất bên trái: cuộn về để mép trái cách mép sương 28 px
    expect(stripTarget(200, 90, 400, 344, 771)).toBe(172);
    // mục đầu / cuối: cuộn hẳn về đầu / cuối (kẹp trong [0, max])
    expect(stripTarget(4, 90, 200, 344, 771)).toBe(0);
    expect(stripTarget(680, 87, 0, 344, 771)).toBe(771 - 344);
    // mục rộng hơn khung: ưu tiên mép trái
    expect(stripTarget(100, 400, 0, 344, 771)).toBe(72);
    // chế độ căn giữa (`center = true`, băng chuyền Luyện Bảo): đưa tâm mục vào giữa khung, kẹp trong [0, max]
    expect(stripTarget(300, 100, 0, 300, 700, STRIP_MIST, true)).toBe(200);
    expect(stripTarget(10, 100, 200, 300, 700, STRIP_MIST, true)).toBe(0);
    expect(stripTarget(600, 100, 0, 300, 700, STRIP_MIST, true)).toBe(400);
    expect(stripTarget(300, 100, 200, 300, 700, STRIP_MIST, true)).toBeNull();
  });

  it('shell.css: CHỈ ở màn hẹp hàng nút mới thành một dòng cuộn ngang, mép sương theo `data-more-*`, màu chỉ token --u-tm-*', () => {
    const shell = bare('./shell.css');
    expect(shell.split('@media (max-width: 700px) {')[0]).not.toContain('.idle-strip'); // ngoài khối màn hẹp không có luật nào
    expect(shell.match(/\.idle-strip/g)).toHaveLength(5);
    const css = narrow(shell, '.idle-strip');
    const own = css.match(/\.idle-body \.idle-strip \{[^}]*\}/)![0];
    for (const p of ['flex-wrap: nowrap;', 'overflow-x: auto;', 'scrollbar-width: none;', `--idle-strip-mist: ${STRIP_MIST}px;`, 'padding: 4px; margin: -4px;']) expect(own).toContain(p);
    expect(own).toContain('mask: linear-gradient(to right, transparent, var(--u-tm-ink) var(--idle-strip-l, 0px), var(--u-tm-ink) calc(100% - var(--idle-strip-r, 0px)), transparent);');
    expect(css).toContain('.idle-body .idle-strip[data-more-l] { --idle-strip-l: var(--idle-strip-mist); }');
    expect(css).toContain('.idle-body .idle-strip[data-more-r] { --idle-strip-r: var(--idle-strip-mist); }');
    expect(css).toContain('.idle-body .idle-strip > * { flex: none; }');
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    for (const m of css.matchAll(/var\((--u-[\w-]+)/g)) expect(m[1]).toMatch(/^--u-tm-/);
  });

  it('hai hàng dùng dải: thanh tab con Thiên Thử (bên trong chân trang dính) và hàng chip cảnh giới của Chọn Ải, mục đang chọn làm khóa', () => {
    const chal = read('./ChallengeScreen.tsx');
    expect(chal).toContain('useScrollStrip(strip, tab);');
    expect(chal).toMatch(/<StickyFoot as="nav" className="ch-tabs"[^>]*>\s*<div ref=\{strip\} className="ch-strip idle-strip">/);
    const stage = read('./StageScreen.tsx');
    expect(stage).toContain('useScrollStrip(chipRow, String(realm));');
    expect(stage).toContain('<div ref={chipRow} className="ss2-chips idle-strip tm-weighty" role="tablist"');
    // màn rộng: hàng tab con vẫn canh giữa + xuống dòng như trước; màn hẹp canh giữa bằng lề tự động (tràn thì sát mép trái, không khuất đầu)
    const css = bare('./challenge.css');
    expect(css).toContain('.ch-strip { display: flex; justify-content: center; align-items: center; gap: 2px; flex-wrap: wrap; }');
    const n = narrow(css, '.ch-strip');
    expect(n).toContain('.ch-strip > :first-child { margin-left: auto; }');
    expect(n).toContain('.ch-strip > :last-child { margin-right: auto; }');
  });

  it('chân trang Luyện Bảo ở màn hẹp là MỘT dòng: nút khóa thành biểu tượng nhưng chữ vẫn nằm trong nút, vùng chạm ≥ 40 px, màn rộng không đổi', () => {
    const tsx = read('./ForgeScreen.tsx');
    // tên nút + tên tài nguyên vẫn đi qua khóa i18n / thuật ngữ sẵn có, không thêm khóa mới
    expect(tsx).toContain('<span className="forge-soon-t">{term(name)}</span>');
    expect(tsx).toMatch(/\['luyen', 'autoForge'\],\s*\['bag', 'autoKeep'\]/);
    expect(tsx).toContain('<span className="forge-cost-u">{oreName(cur.bp.ore)}</span>');
    expect(tsx).toContain(`<span className="forge-cost-u">{I('hdr.stone')}</span>`);
    const css = bare('./forge.css');
    const wide = css.split('@media (max-width: 700px) {')[0]!;
    expect(wide).toContain('.forge-soon-i { display: none; }'); // biểu tượng thay chữ chỉ hiện ở màn hẹp (biểu tượng giá thành ấn giá ở mọi bề rộng từ #C23)
    expect(wide).toContain('.forge-act { display: flex; flex-direction: column; justify-content: center; gap: 8px; }');
    const n = narrow(css, '.forge-act');
    expect(n).toContain('.forge-act { flex-direction: row; flex-wrap: wrap;');
    expect(n).toContain('.forge-act .forge-auto .tm-bw .tm-brush { min-width: 40px;');
    // ẩn khỏi mắt nhưng KHÔNG `display: none` / `visibility: hidden` (trình đọc màn hình vẫn đọc tên nút + tên tài nguyên)
    const hid = n.match(/\.forge-soon-t, \.forge-cost-u \{[^}]*\}/)![0];
    expect(hid).toContain('clip-path: inset(50%)');
    expect(hid).not.toMatch(/display: none|visibility/);
    expect(n).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    for (const m of n.matchAll(/var\((--u-[\w-]+)/g)) expect(m[1]).toMatch(/^--u-tm-/);
  });

  it('ruột Luyện Bảo ở màn hẹp (vòng #21): Lực chiến gom lên thanh tiêu đề trang, băng chuyền dùng .idle-strip căn giữa ô chọn thay nút ‹ ›, màn rộng không đổi', () => {
    const app = read('./IdleApp.tsx');
    expect(app).toContain("shown === 'forge'");
    expect(app).toContain('className="idle-page-lc"');
    const shell = bare('./shell.css');
    expect(shell).toContain('.idle-page-lc { display: none; }');
    expect(narrow(shell, '.idle-page-lc')).toContain('.idle-page-lc { display: block;');
    const forge = read('./ForgeScreen.tsx');
    expect(forge).toContain('useScrollStrip(beltRef, curSlot, true);');
    expect(forge).toContain('className="forge-belt-row idle-strip tm-weighty"');
    const css = bare('./forge.css');
    const wide = css.split('@media (max-width: 700px) {')[0]!;
    expect(wide).toContain('.forge-bar { display: flex; flex-direction: column;');
    expect(wide).toContain('.forge-belt-txt { display: contents; }');
    const n = narrow(css, '.forge-bar');
    for (const r of ['.forge-lc { display: none; }', '.forge-arrow { display: none; }', '.forge-bar { flex-direction: row;', 'min-height: 44px;']) expect(n).toContain(r);
  });
});
