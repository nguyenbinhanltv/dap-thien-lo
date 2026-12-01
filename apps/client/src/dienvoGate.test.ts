import { readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** Cổng phòng tập: mọi chỗ nạp `dienvo/` phải nằm sau `import.meta.env.DEV` để bundle production loại bỏ. */
describe('phòng tập Diễn Võ Trường không lọt vào bản build', () => {
  const src = dirname(fileURLToPath(import.meta.url));
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
  it('chỉ frameLoop.ts nạp dienvo/mount, và ngay sau cổng DEV', () => {
    const users = walk(src).filter((f) => /\.tsx?$/.test(f) && !f.replaceAll('\\', '/').includes('/dienvo/') && !/\.test\.ts/.test(f) && /dienvo\/(mount|DienVoPanel)/.test(readFileSync(f, 'utf8')));
    expect(users.map((f) => basename(f))).toEqual(['frameLoop.ts']);
    expect(readFileSync(users[0]!, 'utf8')).toMatch(/import\.meta\.env\.DEV && FLAGS\.dienvo\) void import\('\.\.\/dienvo\/mount'\)/);
  });
});
