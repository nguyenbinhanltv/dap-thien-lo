import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
// audio.ts đọc localStorage lúc nạp module: kho nhớ tạm trước mọi import
vi.hoisted(() => {
  const m = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage ??= { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
});
import { createLocalIdleApi } from './api';
import { demoState } from './demo';
import { SealChoice, SettingsScreen, seekChoice } from './SettingsScreen';

const NOW = 1_700_000_000_000;
const css = fs.readFileSync(new URL('./settings.css', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');

describe('Thiết Lập: cuộn thiết lập mực trên giấy (vòng #C20)', () => {
  it('seekChoice: mũi tên đi vòng, Home/End, phím khác = -1', () => {
    expect(seekChoice('ArrowRight', 2, 3)).toBe(0);
    expect(seekChoice('ArrowDown', 0, 3)).toBe(1);
    expect(seekChoice('ArrowLeft', 0, 3)).toBe(2);
    expect(seekChoice('ArrowUp', 1, 3)).toBe(0);
    expect(seekChoice('Home', 2, 3)).toBe(0);
    expect(seekChoice('End', 0, 3)).toBe(2);
    expect(seekChoice('Enter', 0, 3)).toBe(-1);
    expect(seekChoice('ArrowRight', 0, 0)).toBe(-1);
  });

  it('SealChoice: radiogroup có nhãn, radio aria-checked, Tab chỉ dừng ở lựa chọn đang dùng', () => {
    const html = renderToStaticMarkup(
      <SealChoice label="FPS" value={60} onChange={() => undefined} options={[{ value: 0, label: 'Theo màn', testId: 'f0' }, { value: 60, label: '60', testId: 'f60' }, { value: 30, label: '30' }]} />,
    );
    expect(html).toMatch(/role="radiogroup" aria-label="FPS"/);
    expect(html.match(/role="radio"/g)).toHaveLength(3);
    expect(html).toMatch(/aria-checked="true" tabindex="0"[^>]*data-testid="f60"/);
    expect(html.match(/tabindex="-1"/g)).toHaveLength(2);
    expect(html).not.toContain('data-stamp');
  });

  it('trang: nhóm chọn một là radiogroup, bật/tắt là switch có nhãn, testid giữ nguyên, tiêu đề đoạn có thứ tự sương', () => {
    const api = createLocalIdleApi(() => NOW, demoState(NOW, 'mid'));
    const html = renderToStaticMarkup(<SettingsScreen api={api} />);
    expect(html.match(/role="radiogroup"/g)?.length).toBe(5);
    expect(html.match(/role="switch"/g)?.length).toBe(4);
    for (const id of ['idle-fps-0', 'idle-fps-60', 'idle-power-auto', 'idle-cam-overview', 'idle-sword-thuymac', 'idle-cutin', 'idle-dot-km', 'idle-dot-forge', 'idle-dot-boss', 'idle-link']) expect(html).toContain(`data-testid="${id}"`);
    expect(html).toMatch(/<input[^>]*role="switch"[^>]*aria-label="[^"]+"[^>]*data-testid="idle-cutin"/);
    expect(html).not.toContain('tm-brush');
    expect(html.match(/class="st-h"/g)?.length).toBe(8);
    expect(html).toContain('--st-i:7');
  });

  it('CSS: chỉ token --u-tm-* / --u-font-*, không đỏ, ô chạm ≥ 44 px, giảm chuyển động, không :is() chứa phần tử giả', () => {
    for (const v of rules.match(/var\(--[a-z0-9-]+/g) ?? []) expect(v).toMatch(/^var\(--(u-tm-|u-font-|tm-|st-)/);
    expect(rules).not.toMatch(/u-tm-(bad|root-hoa)|#[0-9a-f]{3}/i);
    expect(rules).toMatch(/\.st-seal \{[^}]*min-height: 44px/);
    expect(rules).toMatch(/\.st-sw \{[^}]*min-height: 44px/);
    expect(rules).toMatch(/\.st-seal:active \{[^}]*translateY\(1\.5px\)/);
    expect(rules).toMatch(/:root\[data-reduce-motion='true'\] \.st-grp/);
    expect(rules).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*\.st-seal\[data-stamp\]::before/);
    expect(rules).not.toMatch(/:is\([^)]*::/);
    expect(rules).not.toMatch(/\.tm-brush|\.tm-bw/);
  });
});
