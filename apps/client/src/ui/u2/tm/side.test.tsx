import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BrushToggle, CLAIM_MS, ClaimGlint, JADE_GO, JADE_SOFT, JadeToggle, PulseText, SEAT_MS, TOG_BLOOM_DELAY_MS, TOG_MS, claimGhost, claimSink, jadeSlide, jadeTint, pickRim, seatDelta, seatSlide, togFlood, togInk, togSettle, togSink, togWash } from './side';
import { TOP_GLINT_MS } from './topbar';
import { INK_IN_MS, INK_OUT_MS } from './veil';

const css = fs.readFileSync(new URL('./side.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const src = fs.readFileSync(new URL('./side.tsx', import.meta.url), 'utf8');
const foot = fs.readFileSync(new URL('./foot.tsx', import.meta.url), 'utf8');
const keys = (f: Keyframe[]): string[] => [...new Set(f.flatMap((k) => Object.keys(k)))].filter((p) => p !== 'offset' && p !== 'easing').sort();

describe('cụm nút đáp lại: trượt dồn chỗ', () => {
  it('cùng nhịp + đường cong với toast dồn chỗ (foot.tsx); khung trượt từ chỗ cũ về 0', () => {
    expect(SEAT_MS).toBe(INK_IN_MS);
    expect(foot).toContain('INK_IN_MS, MIST_EASE);');
    expect(src).toContain('seatSlide(dy), SEAT_MS, MIST_EASE');
    expect(seatSlide(46)).toEqual([{ transform: 'translateY(46.0px)' }, { transform: 'translateY(0px)' }]);
    expect(keys(seatSlide(-40))).toEqual(['transform']);
  });

  it('seatDelta: dưới 1 px thì thôi; đang trượt dở thì đi tiếp từ chỗ đang đứng', () => {
    expect(seatDelta(649, 603)).toBe(46);
    expect(seatDelta(603, 649)).toBe(-46);
    expect(seatDelta(603, 603.4, 12)).toBe(0);
    expect(seatDelta(603, 649, 20)).toBe(-26); // đang trượt lên dở (còn lệch +20) thì quay đầu từ đó
  });

  it('theo cây DOM của khối neo, không hẹn giờ; panel nổi đứng ngoài; đổi cỡ cửa sổ không trượt; sau cửa giảm chuyển động', () => {
    expect(src).toContain('new MutationObserver(check)');
    expect(src).toContain('!c.matches(skip)');
    expect(src).toContain("window.addEventListener('resize', onResize)");
    expect(src).toContain('inkMotionOff() ? []');
    expect(src).not.toMatch(/setTimeout|setInterval|requestAnimationFrame|useState|useEffect\(/);
  });
});

describe('cụm nút đáp lại: nút cọ bật/tắt', () => {
  it('lớp trạng thái cũ rút hết và tan hẳn; chỉ mask-size + opacity; một nhịp đóa mực', () => {
    const w = togWash();
    expect(keys(w)).toEqual(['maskSize', 'opacity']);
    expect(w[0]?.maskSize).toBe('calc(100% + 14px) 100%');
    expect(css).toContain('--tm-tog-soft: 14px');
    expect(w.at(-1)).toEqual({ opacity: 0, maskSize: 'calc(0% + 0px) 100%' });
    expect(TOG_MS).toBe(INK_IN_MS);
    expect(TOG_BLOOM_DELAY_MS).toBeGreaterThan(0);
    expect(TOG_BLOOM_DELAY_MS).toBeLessThan(TOG_MS);
  });

  it('chữ đảo sắc quanh giữa đường rồi về nguyên; nút nhún / chìm đều về chỗ, lúc tắt không mờ đi', () => {
    const i = togInk();
    expect(keys(i)).toEqual(['filter']);
    expect(i[0]?.filter).toBe('grayscale(1) invert(1)');
    expect(i.at(-1)?.filter).toBe('grayscale(0) invert(0)');
    expect(Number(i[1]?.offset)).toBeGreaterThan(0.2);
    expect(Number(i[2]?.offset)).toBeLessThan(0.5); // vệt loang đi nhanh ở đầu đường: qua giữa nút trước nửa thời lượng
    expect(Number(i[2]?.offset)).toBeGreaterThan(Number(i[1]?.offset));
    for (const f of [togSettle(), togSink()]) {
      expect(keys(f)).toEqual(['transform']);
      expect(f[0]?.transform).toBe('translateY(0px) scale(1)');
      expect(f.at(-1)?.transform).toBe('translateY(0px) scale(1)');
    }
  });

  it('SSR: aria-pressed, hình như BrushButton selected, lớp trang trí ẩn; lớp loang mang hình trạng thái CŨ', () => {
    const on = renderToStaticMarkup(<BrushToggle on data-testid="x">A</BrushToggle>);
    expect(on).toContain('<span class="tm-bw tm-bw-s tm-tog"><i class="tm-ore-bloom" aria-hidden="true"></i>');
    expect(on).toContain('<button type="button" data-testid="x" class="tm tm-brush tm-brush-ink is-sel" aria-pressed="true">');
    expect(on).toContain('<i class="tm-tog-wash" data-was="off" aria-hidden="true"></i><span class="tm-brush-t">A</span>');
    const off = renderToStaticMarkup(<BrushToggle on={false}>A</BrushToggle>);
    expect(off).toContain('class="tm tm-brush tm-brush-ink" aria-pressed="false"');
    expect(off).toContain('data-was="on"');
  });

  it('dùng lại cơ chế có sẵn: quầng kim của thanh Khoáng, cú chìm của hàng trên, play/busy; không keyframes riêng, không màu Chấm Báo', () => {
    expect(src).toContain("import { ORE_BLOOM_MS, masked, oreBloom } from './foot'");
    expect(src).toContain("import { INK_EASE, MIST_EASE, TOP_GLINT_MS, TOP_ROLL_MS, busy, play, topBump, topGlint, useValuePulse } from './topbar'");
    expect(css).not.toContain('@keyframes');
    expect(css).not.toContain('--u-tm-dot');
  });
});

describe('trang Chọn Ải cùng ngôn ngữ (vòng #17)', () => {
  it('công tắc hạt ngọc: hạt trượt đúng quãng, quá tay rồi yên; sắc ngọc đổi giữa đường; kim loang / rút cùng nhịp BrushToggle', () => {
    expect(css).toContain(`--tm-jsw-go: ${JADE_GO}px`);
    expect(css).toContain(`--tm-jsw-soft: ${JADE_SOFT}px`);
    const on = jadeSlide(true);
    const off = jadeSlide(false);
    expect(keys(on)).toEqual(['transform']);
    expect(on[0]?.transform).toBe('translateX(0.0px) scale(1, 1)');
    expect(on[2]?.transform).toBe('translateX(35.5px) scale(1, 1)');
    expect(on.at(-1)?.transform).toBe('translateX(34.0px) scale(1, 1)');
    expect(off[0]?.transform).toBe(on.at(-1)?.transform);
    expect(off[2]?.transform).toBe('translateX(-1.5px) scale(1, 1)');
    expect(off.at(-1)?.transform).toBe(on[0]?.transform);
    expect(jadeTint(true).map((k) => k.opacity)).toEqual([0, 0, 1, 1]);
    expect(jadeTint(false).map((k) => k.opacity)).toEqual([1, 1, 0, 0]);
    const f = togFlood(JADE_SOFT);
    expect(keys(f)).toEqual(['maskSize', 'opacity']);
    expect(f[0]?.maskSize).toBe('calc(0% + 0px) 100%');
    expect(f.at(-1)).toEqual({ opacity: 1, maskSize: 'calc(100% + 8px) 100%' }); // = mask-size tĩnh của `.tm-jsw-wash`
    expect(css).toContain('mask-size: calc(100% + var(--tm-jsw-soft)) 100%');
    expect(togWash(JADE_SOFT)[0]?.maskSize).toBe(f.at(-1)?.maskSize);
    expect(src).toContain('play(bead.current, jadeSlide(checked), TOG_MS, INK_EASE)');
    expect(src).toContain('masked(checked ? togFlood(JADE_SOFT) : togWash(JADE_SOFT)), TOG_MS');
    expect(src.match(/togBody\(/g)?.length).toBe(2); // BrushToggle và JadeToggle dùng chung một cú nhún / chìm + quầng kim
  });

  it('SSR công tắc: vẫn là checkbox role=switch, data-on theo checked, lớp trang trí aria-hidden', () => {
    const on = renderToStaticMarkup(<JadeToggle checked onChange={() => {}} aria-label="x" />);
    expect(on).toContain('<span class="tm-jsw" data-on="true"><i class="tm-ore-bloom" aria-hidden="true"></i><input type="checkbox" role="switch" aria-label="x" class="tm-switch" checked=""/>');
    expect(on).toContain('<i class="tm-jsw-wash" aria-hidden="true"></i><i class="tm-jsw-bead" aria-hidden="true"><b></b></i>');
    expect(renderToStaticMarkup(<JadeToggle checked={false} onChange={() => {}} />)).toContain('<span class="tm-jsw">');
  });

  it('thẻ vừa chọn: vành kim lóe rồi lắng về đúng vành tĩnh của CSS', () => {
    const r = pickRim();
    expect(keys(r)).toEqual(['filter']);
    expect(css).toContain(`.tm-weighty .tm-bw-card:has(> .tm-card.is-sel:not(.is-lock)) { filter: ${String(r.at(-1)?.filter)}; }`);
    expect(String(r[1]?.filter)).toContain('9px');
    expect(src).toContain("card.classList.contains('is-lock') ? null : play(shell, pickRim()");
    expect(css).toContain('.tm-weighty .tm-bw-card:has(> button.tm-card:active) { transform: translateY(1.5px) scale(0.975); }');
  });

  it('nhận thưởng: vệt lá vàng quét gần trọn rồi mới chìm vào sương; bóng tan hẳn, nút thật về chỗ và về độ mờ của CSS', () => {
    expect(CLAIM_MS).toBe(TOP_GLINT_MS + INK_OUT_MS * 2);
    const g = claimGhost();
    const b = claimSink();
    expect(keys(g)).toEqual(['filter', 'opacity', 'transform']);
    expect(g[0]?.opacity).toBe(1);
    expect(g.at(-1)).toEqual({ opacity: 0, transform: 'translateY(8px) scale(0.99)', filter: 'blur(4px)' }); // = tm-mist-sink
    expect(Number(g[1]?.offset) * CLAIM_MS).toBeGreaterThan(TOP_GLINT_MS * 0.7);
    expect(Number(g[1]?.offset) * CLAIM_MS).toBeLessThan(TOP_GLINT_MS);
    expect(b[1]?.offset).toBe(g[1]?.offset);
    expect(b.at(-1)).toEqual({ transform: 'translateY(0px) scale(1)', filter: 'blur(0px)' });
    expect(src).toContain('play(glint.current, topGlint(), TOP_GLINT_MS, INK_EASE)');
    expect(src).toContain('if (!claimed || inkMotionOff()) return;');
    const html = renderToStaticMarkup(<ClaimGlint claimed={false}><b>T5</b></ClaimGlint>);
    expect(html).toBe('<span class="tm-claim"><i class="tm-claim-ghost" aria-hidden="true"><i class="tm-cur-glint"><i></i></i></i><b>T5</b></span>');
    expect(css).toMatch(/\.tm-claim-ghost \{[^}]*opacity: 0;[^}]*pointer-events: none/);
  });
});

describe('phần còn lại của trang Chọn Ải (vòng #18)', () => {
  const stage = fs.readFileSync(new URL('../../idle/StageScreen.tsx', import.meta.url), 'utf8');
  const stageCss = fs.readFileSync(new URL('../../idle/stage.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const veil = fs.readFileSync(new URL('./veil.css', import.meta.url), 'utf8');

  it('PulseText: dùng lại useValuePulse (không cơ chế mới); SSR giữ nguyên chữ + thuộc tính, thẻ b / span', () => {
    expect(src).toContain('const ref = useValuePulse<HTMLElement>(value);');
    expect(renderToStaticMarkup(<PulseText value={4} data-testid="idle-tier">Tầng 4 / 20</PulseText>)).toBe('<b data-testid="idle-tier" class="tm-pulse">Tầng 4 / 20</b>');
    expect(renderToStaticMarkup(<PulseText as="span" value={8.7} className="x">8,7</PulseText>)).toBe('<span class="tm-pulse x">8,7</span>');
    expect(css).toContain('.tm-pulse { display: inline-block; }');
  });

  it('trang Chọn Ải: số Tầng + số thưởng nảy theo giá trị, dựng lại theo Ải (không nảy nhầm khi đổi Ải); chip chỉ nhún', () => {
    expect(stage).toContain('<PulseText key={stage.id} value={tier} data-testid="idle-tier">');
    expect(stage.match(/<PulseText as="span"/g)).toHaveLength(3);
    expect(stage.match(/key=\{stage\.id \+ ':/g)?.length).toBeGreaterThanOrEqual(4); // 2 số thưởng + Khoáng + Mốc Thưởng
    expect(stage).toContain('useSelectPulse<HTMLDivElement>(String(realm), false)');
    expect(src).toContain("!rim || card.classList.contains('is-lock') ? null");
  });

  it('đổi cảnh giới: đường thẻ nổi lên từ sương của Vân Mực, lần lượt 40 ms; trang vừa mở thì không; có trong luật giảm chuyển động', () => {
    expect(stage).toContain("className={swaps > 0 ? 'ss2-node tm-mist-rise' : 'ss2-node'} style={{ '--ss2-i': i } as CSSProperties}");
    expect(stage).toContain('if (r === realm) return;');
    expect(stageCss).toContain('.ss2-node.tm-mist-rise { animation-delay: calc(var(--ss2-i, 0) * 40ms); }');
    expect(veil).toMatch(/\.tm-mist-rise \{ animation: tm-mist-rise \d+ms var\(--tm-mist-ease\) backwards; \}/); // `backwards`: thẻ ẩn trong lúc chờ lượt
    expect(veil).toMatch(/data-reduce-motion='true'\] :is\([^)]*\.tm-mist-rise/);
  });

  it('hạt ngọc thanh trượt: viền kim khi kéo (mọi thiết bị), rê chuột chỉ ở thiết bị có chuột; mỗi bộ chọn vendor một luật; có luật giảm chuyển động', () => {
    for (const thumb of ['::-webkit-slider-thumb', '::-moz-range-thumb']) {
      expect(css).toMatch(new RegExp(`\\.tm-range:active${thumb} \\{[^}]*transform: scale\\(1\\.1\\);[^}]*0 0 0 4px var\\(--u-tm-gold\\)`));
      expect(css).toContain(`:root[data-reduce-motion='true'] .tm-range${thumb},`);
    }
    expect(css).not.toMatch(/-webkit-slider-thumb[^{]*,[^{]*-moz-range-thumb/); // gộp chung thì trình duyệt bỏ cả luật
    const hover = css.indexOf('.tm-range:hover');
    expect(css.lastIndexOf('@media (hover: hover) and (pointer: fine)', hover)).toBeGreaterThan(css.lastIndexOf('\n}\n', hover));
    expect(css.indexOf('.tm-range:active')).toBeGreaterThan(hover); // đang kéo thắng rê chuột
  });

  it('chân trang dính: phủ kín ba mép khung cuộn, mép trên là sương, lề cuộn chừa đủ chân trang + sương', () => {
    expect(stageCss).toContain('.idle-page > .idle-body:has(> .ss2) { padding-bottom: 0; scroll-padding-bottom: calc(var(--ss2-foot) + var(--ss2-mist) + 6px); }');
    expect(stageCss).toMatch(/\.ss2-act \{[^}]*position: sticky; bottom: 0; margin: auto -12px 0;[^}]*min-height: var\(--ss2-foot, 58px\)/);
    expect(stageCss).toMatch(/\.ss2-act::before \{[^}]*bottom: 100%; height: var\(--ss2-mist, 16px\);[^}]*pointer-events: none/);
    expect(fs.readFileSync(new URL('../../idle/shell.css', import.meta.url), 'utf8')).toContain('.idle-page > .idle-body { flex: 1; min-height: 0; overflow: auto; padding: 10px 12px; }'); // lề âm -12px khớp lề ngang này
    const body = stageCss.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(body).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    for (const m of body.matchAll(/var\((--u-[\w-]+)/g)) expect(m[1]).toMatch(/^--u-tm-/);
  });
});

describe('cụm nút đáp lại: luật chung', () => {
  it('chỉ transform/opacity/filter/mask; màu chỉ token --u-tm-*; rê chuột chỉ ở thiết bị có chuột; có luật giảm chuyển động; không đổi bố cục', () => {
    for (const m of css.matchAll(/transition: ([^;]+);/g)) for (const part of m[1]!.split(',')) expect(['transform', 'opacity', 'filter', 'none']).toContain(part.trim().split(' ')[0]);
    const body = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(body).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
    for (const m of body.matchAll(/var\((--u-[\w-]+)/g)) expect(m[1]).toMatch(/^--u-tm-/);
    expect(body.indexOf('@media (hover: hover) and (pointer: fine)')).toBeLessThan(body.indexOf(':hover'));
    expect(css).toContain("[data-reduce-motion='true'] .tm-weighty");
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(css).toMatch(/\.tm-tog-wash \{[^}]*pointer-events: none/);
    expect(body).not.toMatch(/\b(margin|padding|height|width|min-width|gap|font)[\w-]*:/);
    for (const m of src.matchAll(/\{ (?:offset: [\d.]+, )?([a-zA-Z]+): [`'\d]/g)) expect(['transform', 'opacity', 'filter', 'maskSize', 'offset']).toContain(m[1]);
  });
});
