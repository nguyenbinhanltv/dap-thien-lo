// Nút CHỮ của kit (`BrushButton variant="text"`, vòng #C26): rê/nhấn không được tô vệt mực đậm của nút ảnh (chữ mực chìm mất),
// rê chỉ có ở thiết bị có chuột thật, có tiêu điểm thấy được, nhấn lún, giảm chuyển động tắt nhấc/lún; chỉ token `--u-tm-*`.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const strip = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '');
const tm = strip(readFileSync(join(__dirname, 'tm.css'), 'utf8'));
const img = strip(readFileSync(join(__dirname, 'tm.img.css'), 'utf8'));
const side = strip(readFileSync(join(__dirname, 'side.css'), 'utf8'));
const cult = strip(readFileSync(join(__dirname, '..', '..', 'idle', 'cultivate.css'), 'utf8'));

/** Khối luật (bộ chọn → thân) ở cấp ngoài cùng và trong @media, đủ dùng cho kiểm tra đơn giản. */
const rules = (css: string): { sel: string; body: string; media: string }[] => {
  const out: { sel: string; body: string; media: string }[] = [];
  const walk = (src: string, media: string): void => {
    let i = 0;
    while (i < src.length) {
      const open = src.indexOf('{', i);
      if (open < 0) break;
      const head = src.slice(i, open).trim();
      let depth = 1;
      let j = open + 1;
      while (j < src.length && depth > 0) {
        if (src[j] === '{') depth++;
        else if (src[j] === '}') depth--;
        j++;
      }
      const body = src.slice(open + 1, j - 1);
      if (head.startsWith('@media')) walk(body, head);
      else if (!head.startsWith('@')) out.push({ sel: head, body, media });
      i = j;
    }
  };
  walk(css, '');
  return out;
};

describe('nút chữ của kit (vòng #C26)', () => {
  const text = rules(tm).filter((r) => r.sel.includes('tm-brush-text'));

  it('kit ảnh: rê/nhấn nút chữ không dùng vệt mực đậm; nút chữ đang chọn giữ vệt kim', () => {
    const r = rules(img);
    const off = r.find((x) => x.sel.includes('.tm-brush-text:not(.is-sel)') && /:hover/.test(x.sel) && /:active/.test(x.sel));
    expect(off?.body).toMatch(/background-image:\s*none/);
    const on = r.find((x) => x.sel.includes('.tm-brush-text.is-sel') && /:hover/.test(x.sel));
    expect(on?.body).toMatch(/btn_gold/);
    for (const x of r.filter((y) => y.sel.includes('tm-brush-text'))) expect(x.body).not.toMatch(/btn_ink_(hover|press)/);
  });

  it('rê (nhấc + quầng kim + loang) chỉ nằm trong @media (hover: hover)', () => {
    const hov = text.filter((r) => /:hover/.test(r.sel) && /transform|text-shadow|opacity/.test(r.body) && !r.sel.includes('data-reduce-motion') && !r.media.includes('reduce'));
    expect(hov.length).toBeGreaterThan(0);
    for (const r of hov) expect(r.media, r.sel).toMatch(/hover:\s*hover/);
    expect(hov.some((r) => /translateY\(-1px\)/.test(r.body) && /--u-tm-gold/.test(r.body))).toBe(true);
  });

  it('tiêu điểm bàn phím thấy được (quầng kim + vòng kim của vỏ), nhấn lún', () => {
    const focus = text.find((r) => r.sel.includes(':focus-visible') && /text-shadow:[^;]*--u-tm-gold/.test(r.body));
    expect(focus).toBeTruthy();
    // vòng kim do vỏ `.tm-bw` vẽ (dùng chung mọi nút kit), nút chữ không tự bỏ viền tiêu điểm của vỏ
    expect(rules(tm).find((r) => r.sel === '.tm-bw:has(:focus-visible)')?.body).toMatch(/outline:\s*2px solid var\(--u-tm-gold\)/);
    const press = text.find((r) => r.sel.includes(':active') && /translateY\(1\.5px\) scale\(0\.97\)/.test(r.body));
    expect(press).toBeTruthy();
  });

  it('giảm chuyển động: tắt nhấc/lún (cờ app và hệ điều hành)', () => {
    const rm = text.filter((r) => r.sel.includes('data-reduce-motion') && /transform:\s*none/.test(r.body));
    expect(rm.some((r) => r.media === '')).toBe(true);
    expect(rm.some((r) => r.media.includes('prefers-reduced-motion'))).toBe(true);
  });

  it('vỏ .tm-weighty không nhấc/lún thêm nút chữ (khỏi nhấc 2 lần)', () => {
    for (const r of rules(side).filter((x) => x.sel.includes('.tm-weighty .tm-bw:has(> .tm-brush') && /:(hover|active)/.test(x.sel) && !x.sel.includes('data-reduce-motion') && !x.media.includes('reduce'))) {
      expect(r.sel, r.sel).toContain(':not(.tm-brush-text)');
    }
  });

  it('màu chỉ token --u-tm-*, không mã màu cứng', () => {
    for (const r of text) {
      expect(r.body, r.sel).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
      for (const v of r.body.matchAll(/var\((--[a-z0-9-]+)/g)) expect(v[1], r.sel).toMatch(/^--(u-tm-|tm-edge$)/);
    }
  });
});

describe('cultivate.css: giảm chuyển động áp được cho giả phần tử', () => {
  it('không có ::before/::after nằm trong :is()/:where() (trình duyệt bỏ qua)', () => {
    const bad = rules(cult).filter((r) => /:(is|where)\([^)]*::(before|after)/.test(r.sel));
    expect(bad.map((r) => r.sel)).toEqual([]);
  });
  it('nét cọ của hàng ấn đổi chiêu tắt animation/transition khi giảm chuyển động', () => {
    const rm = rules(cult).filter((r) => r.sel.includes('data-reduce-motion') && r.sel.includes('.cu-pick-seal::after'));
    expect(rm.some((r) => /animation:\s*none/.test(r.body) && r.media === '')).toBe(true);
    expect(rm.some((r) => /transition:\s*none/.test(r.body) && r.media.includes('prefers-reduced-motion'))).toBe(true);
  });
});
