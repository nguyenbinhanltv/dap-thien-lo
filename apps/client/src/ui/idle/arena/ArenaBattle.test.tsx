import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createMockArena } from './arenaMock';
import { ArenaBattle } from './ArenaScreen';

const css = fs.readFileSync(new URL('./arena.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
/** Phần CSS của hộp trận (vòng #C13): từ chú thích "Hộp trận Luận Đạo" tới điểm gãy màn hẹp cuối file. */
const box = css.slice(css.lastIndexOf('/*', css.indexOf('Hộp trận Luận Đạo')), css.lastIndexOf('@media (max-width: 700px)')).replace(/\/\*[\s\S]*?\*\//g, '');

async function battle() {
  const api = createMockArena(() => 1);
  const r = await api.attack(api.view()!.opponents[0]!.id);
  if (!r.ok) throw new Error(r.err);
  return r.battle;
}

describe('hộp trận Luận Đạo (Cổ Tịch Sống, vòng #C13)', () => {
  it('nổi lên từ sương trên màn mực loang; đang đóng thì chìm lại, không nhận thao tác', async () => {
    const b = await battle();
    const open = renderToStaticMarkup(<ArenaBattle battle={b} onClose={() => {}} />);
    expect(open).toContain('idle-modal-veil tm-mist-veil');
    expect(open).toContain('ld-bt tm-mist-rise');
    expect(open).toContain('aria-modal="true"');
    expect(open).not.toContain('inert');
    const gone = renderToStaticMarkup(<ArenaBattle battle={b} leaving onClose={() => {}} />);
    expect(gone).toContain('idle-modal-veil tm-mist-lift');
    expect(gone).toContain('ld-bt tm-mist-sink');
    expect(gone).toContain('inert');
  });

  it('hai thanh máu nét cọ (lõi + vệt kim đuổi theo) giữ vai trò progressbar, co bằng biến --v', async () => {
    const html = renderToStaticMarkup(<ArenaBattle battle={await battle()} onClose={() => {}} />);
    expect(html.match(/role="progressbar"/g)).toHaveLength(2);
    expect(html.match(/class="ld-bt-trail" style="--v:1"/g)).toHaveLength(2);
    expect(html).toContain('data-testid="arena-skip"');
  });

  it('CSS: chỉ token --u-tm-* (không đỏ), chỉ animate transform/opacity/filter/clip-path, có luật giảm chuyển động', () => {
    expect(box.length).toBeGreaterThan(500);
    expect(box).not.toMatch(/--u-tm-(bad|dot)\b/);
    expect(box).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    for (const v of box.match(/var\(--[\w-]+/g) ?? []) expect(v).toMatch(/^var\(--(u-tm-|u-font-|u-num|tm-mist-ease|v\b)/);
    for (const t of box.match(/transition:[^;]+;/g) ?? []) expect(t).not.toMatch(/\b(width|height|left|top|margin|padding)\b/);
    for (const sel of ['.ld-bt-verdict', '.ld-bt-delta', '.ld-bt-rw > li', '.ld-bt-bar > i']) {
      expect(box).toContain(`:root[data-reduce-motion='true'] :is(`);
      expect(box.split('prefers-reduced-motion')[1]).toContain(sel);
    }
  });
});
