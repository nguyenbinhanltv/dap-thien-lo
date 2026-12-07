import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin, UserConfig } from 'vite';
import { describe, expect, it } from 'vitest';

/**
 * Cổng phòng tập: Diễn Võ Trường là TRANG RIÊNG (`/dienvo`, entry `dienvo.html` → `src/dienvo/main.tsx`) chỉ có ở `vite serve`.
 * Mã game không import phòng tập (game/dienvo, ui/dienvo, src/dienvo); phòng tập gắn vào game qua móc `game/engine/stageHooks.ts`.
 * Bản build chỉ có `index.html` nên trang và mã phòng tập không bao giờ vào dist.
 */
describe('phòng tập Diễn Võ Trường không lọt vào trang game / bản build', () => {
  const src = dirname(fileURLToPath(import.meta.url));
  const app = resolve(src, '..');
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  const rel = (f: string) => relative(src, f).replaceAll('\\', '/');
  const isDv = (f: string) => /(^|\/)dienvo\//.test(rel(f));
  const isTest = (f: string) => /\.test\.tsx?$/.test(f);
  const code = walk(src).filter((f) => /\.tsx?$/.test(f) && !isTest(f));

  it('không file game/ui/base/render nào import mã phòng tập (dienvo/)', () => {
    const bad = code.filter((f) => !isDv(f) && /(from\s+|import\(\s*)['"][^'"]*\/dienvo\//.test(readFileSync(f, 'utf8'))).map(rel);
    expect(bad).toEqual([]);
  });

  it('chỉ entry trang Diễn Võ gắn móc sân khấu; game chỉ đọc móc sau cổng DEV', () => {
    const setters = code.filter((f) => /setStageHooks\(/.test(readFileSync(f, 'utf8')) && !rel(f).endsWith('game/engine/stageHooks.ts')).map(rel);
    expect(setters).toEqual(['dienvo/boot.tsx']);
    const fl = readFileSync(join(src, 'game/engine/frameLoop.ts'), 'utf8');
    const reads = fl.split('\n').filter((l) => /stageHooks\(\)/.test(l));
    expect(reads.length).toBeGreaterThan(0);
    for (const l of reads) expect(l).toMatch(/import\.meta\.env\.DEV/);
    expect(fl).not.toMatch(/FLAGS\.dienvo/);
  });

  it('sổ núm chỉ bật từ entry trang Diễn Võ (không theo cờ URL)', () => {
    expect(readFileSync(join(src, 'base/tune.ts'), 'utf8')).not.toMatch(/FLAGS/);
    const callers = code.filter((f) => /enableTuneRegistry\(\)/.test(readFileSync(f, 'utf8')) && !rel(f).endsWith('base/tune.ts')).map(rel);
    expect(callers).toEqual(['dienvo/main.tsx']);
  });

  it('index.html (trang game) không nhắc phòng tập; dienvo.html chỉ nạp src/dienvo/main.tsx', () => {
    expect(readFileSync(join(app, 'index.html'), 'utf8')).not.toMatch(/dienvo/i);
    expect(readFileSync(join(src, 'main.tsx'), 'utf8')).not.toMatch(/\/dienvo/);
    const dv = readFileSync(join(app, 'dienvo.html'), 'utf8');
    expect([...dv.matchAll(/<script[^>]*src="([^"]+)"/g)].map((m) => m[1])).toEqual(['/src/dienvo/main.tsx']);
  });

  it('vite build chỉ có entry index.html; plugin trang /dienvo chỉ ở vite serve', async () => {
    const mk = (await import('../vite.config')).default as unknown as (e: { command: 'build' | 'serve'; mode: string }) => UserConfig;
    const cfg = mk({ command: 'build', mode: 'production' });
    expect(cfg.build?.rollupOptions?.input).toBe(join(app, 'index.html'));
    const dv = (cfg.plugins as Plugin[]).find((p) => p && p.name === 'dtl-dienvo-page');
    expect(dv?.apply).toBe('serve');
    const hot = (cfg.plugins as Plugin[]).find((p) => p && p.name === 'dtl-hot-data');
    if (hot) expect(hot.apply).toBe('serve');
  });
});
