import { describe, expect, it } from 'vitest';
import { MAX_LEVEL, majorRealmOf } from '@dtl/shared';
import { realmPath, realmStarts } from './realmPath';

describe('đạo lộ cảnh giới (ns02)', () => {
  it('mỗi đại cảnh giới một mốc, bắt đầu ở cấp 1, tăng dần', () => {
    const s = realmStarts();
    expect(s[0]).toBe(1);
    expect(s).toHaveLength(majorRealmOf(MAX_LEVEL) - majorRealmOf(1) + 1);
    for (let i = 1; i < s.length; i++) expect(majorRealmOf(s[i]!)).toBe(majorRealmOf(s[i - 1]!) + 1);
  });
  it('đúng một mốc "now", các mốc trước "done", đường leo lên (y giảm)', () => {
    const { nodes, d } = realmPath(21);
    expect(nodes.filter((x) => x.state === 'now')).toHaveLength(1);
    const k = nodes.findIndex((x) => x.state === 'now');
    expect(nodes.slice(0, k).every((x) => x.state === 'done')).toBe(true);
    expect(nodes.slice(k + 1).every((x) => x.state === 'next')).toBe(true);
    for (let i = 1; i < nodes.length; i++) expect(nodes[i]!.y).toBeLessThan(nodes[i - 1]!.y);
    expect(d.startsWith('M')).toBe(true);
  });
});
