import fs from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GLOSSARY } from '@dtl/content';
import { I } from './common';
import { sealGlyph, TmArt, type ItemKind } from './TmArt';

const KINDS: ItemKind[] = ['pill', 'herb', 'ore', 'token'];

describe('ấn mực dự phòng của tranh vật phẩm (vòng #C64)', () => {
  it('chữ ấn theo loại lấy từ i18n, khớp thuật ngữ glossary (Đan · Dược Liệu · Khoáng Thạch · Tín Vật)', () => {
    const terms = (GLOSSARY.idle as unknown as { terms: Record<string, string> }).terms;
    expect(I('art.seal.token')).toBe('Tín');
    expect(terms.reward).toContain(I('art.seal.token'));
    expect(terms.herb).toContain(I('art.seal.herb'));
    expect(terms.ore).toContain(I('art.seal.ore'));
    expect(terms.alchemyFurnace).toContain(I('art.seal.pill'));
    for (const k of KINDS) expect(I('art.seal.' + k)).not.toMatch(/^idle\./);
  });
  it('ô nhỏ (< 30 px) + tiếng dài: chỉ chữ đầu; tiếng ngắn giữ cả tiếng', () => {
    expect(sealGlyph('ore', 20)).toBe('K');
    expect(sealGlyph('ore', 48)).toBe('Khoáng');
    expect(sealGlyph('token', 20)).toBe('Tín');
    expect(sealGlyph('pill', 30)).toBe('Đan');
  });
  it('TmArt có `kind` + `id`: dự phòng là ấn chữ (không icon mực); ô trống / không `kind` giữ icon', () => {
    const seal = renderToStaticMarkup(<TmArt id="tin_vat" kind="token" size={22} fallback="seal" />);
    expect(seal).toContain('tm-art-seal');
    expect(seal).toContain('data-kind="token"');
    expect(seal).toContain('>Tín<');
    const empty = renderToStaticMarkup(<TmArt id={undefined} kind="pill" size={40} fallback="elixir" />);
    expect(empty).not.toContain('tm-art-seal');
    const plain = renderToStaticMarkup(<TmArt id="realm_truc_co" size={44} fallback="tu" />);
    expect(plain).not.toContain('tm-art-seal');
  });
  it('kiểu ấn chỉ dùng token Thủy Mặc (không bảng phẩm chất, không màu cứng)', () => {
    const css = fs.readFileSync(join(__dirname, 'idle.css'), 'utf8');
    const block = css.slice(css.indexOf('.tm-art-seal {'), css.indexOf('/* màu phẩm chất chỉ trên tên khí cụ'));
    expect(block.length).toBeGreaterThan(100);
    expect(block).not.toMatch(/--u-q\d|#[0-9a-f]{3,8}\b|rgba?\(/i);
    for (const v of block.match(/var\(--[a-z0-9-]+/g) ?? []) expect(v).toMatch(/^var\(--u-(tm-|font-thuphap)/);
  });
});
