import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { TUNE_SOURCES } from './tuneSources';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..');
const SRC = path.join(ROOT, 'apps/client/src');

function walk(dir: string, out: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) out.push(p);
  }
  return out;
}

describe('nguồn code của nhóm sổ núm (tuneSources.ts, cho "Chép bản vá")', () => {
  it('mọi lời gọi tunables() trong apps/client/src có dòng nguồn đúng file + tên hằng, và ngược lại', () => {
    const found = new Map<string, { file: string; name: string }>();
    const re = /export const (\w+) = tunables\(\s*'([^']+)'/g;
    for (const f of walk(SRC)) {
      // bỏ dòng chú thích (ví dụ trong chú thích không phải lời gọi thật)
      const text = fs
        .readFileSync(f, 'utf8')
        .split('\n')
        .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
        .join('\n');
      if (!text.includes('tunables(')) continue;
      const rel = path.relative(ROOT, f).replaceAll('\\', '/');
      if (rel === 'apps/client/src/base/tune.ts') continue;
      for (const m of text.matchAll(re)) found.set(m[2]!, { file: rel, name: m[1]! });
      // lời gọi không theo mẫu `export const TÊN = tunables('nhóm'` thì bản vá không ghi được tên hằng
      const calls = [...text.matchAll(/tunables\(\s*'([^']+)'/g)].map((m) => m[1]!);
      for (const g of calls) expect(found.has(g), `${rel}: khai '${g}' bằng \`export const TÊN = tunables('${g}', …)\``).toBe(true);
    }
    expect(found.size).toBeGreaterThan(0);
    for (const [g, s] of found) expect(TUNE_SOURCES[g], `thêm '${g}': ${JSON.stringify(s)} vào game/dienvo/tuneSources.ts`).toEqual(s);
    for (const g of Object.keys(TUNE_SOURCES)) expect(found.has(g), `tuneSources.ts còn nhóm '${g}' không có trong code`).toBe(true);
  });
});
