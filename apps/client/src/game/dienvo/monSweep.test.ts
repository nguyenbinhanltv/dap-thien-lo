import { describe, expect, it } from 'vitest';
import { MONSTERS } from '@dtl/content';
import { IDLE_BOSSES } from '@dtl/content/idle';
import type { MonBench } from './monLab';
import { atkCellText, flagRows, rowOf, runSweep, sweepEntries, sweepMarkdown, sweepSample, sweepSummary, type SweepDeps, type SweepEntry, type SweepRow } from './monSweep';

/** Hàng soi giả: đủ trường `rowOf` đọc. */
const fakeBench = (id: string, o: { size?: boolean; rigged?: boolean; clips?: string[]; missing?: string[]; over?: boolean } = {}): MonBench =>
  ({
    id,
    rigged: o.rigged ?? true,
    size: o.size === false ? null : { height: 2, top: 2.2, lift: 0.2, width: 1, depth: 1, radius: 0.8, min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: 2, z: 1 } },
    fits: { horde: { fits: !o.over, fill: 0.2, over: 0 }, action: { fits: !o.over, fill: 0.4, over: 0 }, replay: { fits: true, fill: 0.3, over: 0 } },
    lab: { clipsOf: () => (o.clips ?? ['idle', 'attack']).map((name) => ({ name, dur: 1 })) },
    missing: () => o.missing ?? [],
  }) as unknown as MonBench;

describe('monSweep: danh sách', () => {
  it('mọi quái (monsters.json) rồi mọi Ải Chủ (bosses.json), Ải Chủ mang id quái của nó', async () => {
    const all = await sweepEntries();
    expect(all).toHaveLength(MONSTERS.length + IDLE_BOSSES.length);
    expect(all.filter((e) => e.kind === 'monster').map((e) => e.id)).toEqual(MONSTERS.map((m) => m.id));
    const b = all.find((e) => e.kind === 'boss')!;
    expect(b.id).toBe(IDLE_BOSSES[0]!.id);
    expect(b.enemy).toBe(IDLE_BOSSES[0]!.enemy);
  });

  it('mẫu Kiểm toàn bộ: quái thường, tinh anh, đầu lĩnh, Ải Chủ đầu + cuối, không trùng', async () => {
    const all = await sweepEntries();
    const s = sweepSample(all);
    expect(s).toHaveLength(5);
    expect(new Set(s.map((e) => `${e.kind}:${e.id}`)).size).toBe(5);
    const def = (e: SweepEntry) => MONSTERS.find((m) => m.id === e.id)!;
    expect(!def(s[0]!).boss && !def(s[0]!).elite).toBe(true);
    expect(def(s[1]!).elite).toBe(true);
    expect(def(s[2]!).boss).toBe(true);
    expect(s[3]!.id).toBe(IDLE_BOSSES[0]!.id);
    expect(s[4]!.id).toBe(IDLE_BOSSES.at(-1)!.id);
  });
});

describe('monSweep: hàng + bộ chạy', () => {
  const e: SweepEntry = { kind: 'boss', id: 'ac_x', enemy: 'boss_kiem_khoi' };

  it('rowOf: tải được khi hàng soi đúng quái + đo được + không lỗi dựng', () => {
    const ok = rowOf(e, fakeBench('boss_kiem_khoi', { missing: ['hit'] }), { errors: [], ms: 812.4, error: '' });
    expect(ok).toMatchObject({ loaded: true, block: false, height: 2, top: 2.2, radius: 0.8, clips: 2, missing: ['hit'], ms: 812, why: '', fill: 0.2 });
    expect(ok.fits).toEqual({ horde: true, action: true, replay: true });
    expect(rowOf(e, null, { errors: [], ms: 0, error: '' })).toMatchObject({ loaded: false, why: 'no-bench', clips: 0 });
    expect(rowOf(e, fakeBench('khac'), { errors: [], ms: 0, error: '' })).toMatchObject({ loaded: false, why: 'wrong' });
    expect(rowOf(e, fakeBench('boss_kiem_khoi', { size: false }), { errors: [], ms: 0, error: '' })).toMatchObject({ loaded: false, why: 'not-measured', height: 0 });
    expect(rowOf(e, fakeBench('boss_kiem_khoi'), { errors: [], ms: 0, error: 'boom' })).toMatchObject({ loaded: false, why: 'boom' });
    expect(rowOf(e, fakeBench('boss_kiem_khoi', { rigged: false, clips: [] }), { errors: [], ms: 0, error: '' })).toMatchObject({ loaded: true, block: true, clips: 0 });
  });

  /** Môi trường giả: chọn → hàng soi hiện sau `lag` lần hỏi; đồng hồ ảo theo `sleep`. */
  const env = (o: { lag?: number; errs?: Record<string, string[]>; never?: string } = {}) => {
    let now = 0;
    let cur: MonBench | null = null;
    let polls = 0;
    let target = '';
    const log: string[] = [];
    const errs: string[] = [];
    const d: SweepDeps = {
      select: async (x) => {
        log.push(x.id);
        target = x.enemy;
        polls = 0;
        errs.push(...(o.errs?.[x.id] ?? []));
      },
      bench: () => {
        if (target !== o.never && ++polls > (o.lag ?? 0)) cur = fakeBench(target, { over: target === 'boss_kiem_khoi' });
        return cur;
      },
      error: () => '',
      busy: () => false,
      errMark: () => errs.length,
      errSince: (n) => errs.slice(n),
      sleep: async (ms) => {
        now += ms;
      },
      now: () => now,
      timeout: 2000,
    };
    return { d, log };
  };
  const list: SweepEntry[] = [
    { kind: 'monster', id: 'mon_a', enemy: 'mon_a' },
    { kind: 'boss', id: 'ac_1', enemy: 'boss_kiem_khoi' },
    { kind: 'monster', id: 'mon_b', enemy: 'mon_b' },
  ];

  it('duyệt lần lượt, chờ model đo xong, gom lỗi console riêng từng mục', async () => {
    const { d, log } = env({ lag: 3, errs: { ac_1: ['shader x'] } });
    const seen: number[] = [];
    const rows = await runSweep(list, { ...d, onRow: (_r, i, n) => seen.push(i * 10 + n) });
    expect(log).toEqual(['mon_a', 'ac_1', 'mon_b']);
    expect(seen).toEqual([3, 13, 23]);
    expect(rows.map((r) => r.loaded)).toEqual([true, true, true]);
    expect(rows.map((r) => r.errors)).toEqual([[], ['shader x'], []]);
    const s = sweepSummary(rows);
    expect(s).toMatchObject({ total: 3, loaded: 3, block: 0, errors: 1, missing: 0 });
    expect(s.over).toEqual({ horde: 1, action: 1, replay: 0 });
  });

  it('hết giờ chờ thì ghi không tải được; Dừng giữa chừng thì ngừng', async () => {
    const { d } = env({ never: 'mon_b' });
    const rows = await runSweep(list, d);
    // mục cuối không bao giờ có hàng soi của nó: hàng soi cũ (con trước) bị loại vì sai id
    expect(rows[2]).toMatchObject({ id: 'mon_b', loaded: false, why: 'wrong' });
    expect(rows[2]!.ms).toBeGreaterThanOrEqual(2000);
    let n = 0;
    const cut = await runSweep(list, { ...env().d, cancelled: () => n++ >= 1 });
    expect(cut).toHaveLength(1);
  });

  it('bảng markdown: đầu bảng + một dòng mỗi mục, cột khung từng camera', async () => {
    const { d } = env();
    const rows = await runSweep(list.slice(0, 2), d);
    const md = sweepMarkdown(rows).split('\n');
    // đầu + phân cách + 2 dòng + dòng trống + danh sách tràn khung Biển Quái / Chơi tay (DV2-4b)
    expect(md).toHaveLength(7);
    expect(md[0]).toContain('khung horde');
    expect(md[0]).toContain('thiếu clip chuẩn');
    expect(md[0]).toContain('đặc chiêu ms');
    expect(md[1]!.split('|').length).toBe(md[0]!.split('|').length);
    expect(md[2]!.split('|').length).toBe(md[0]!.split('|').length);
    expect(md[3]).toContain('| boss | ac_1 | boss_kiem_khoi | boss | ✓ |');
    expect(md[3]).toContain('✗');
    expect(md[5]).toBe('- Tràn khung horde (1): ac_1');
    expect(md[6]).toBe('- Tràn khung action (1): ac_1');
  });

  it('DV2-4b: đo đòn từng mục qua `attack`, cờ lệch > 50 ms, tóm tắt đòn + mục tràn khung', async () => {
    const { d } = env();
    const seen: string[] = [];
    const rows = await runSweep(list, {
      ...d,
      attack: (x, b) => {
        seen.push(`${x.id}:${b.id}`);
        if (x.id === 'mon_b') return { atk: {}, harmless: true };
        return x.id === 'ac_1'
          ? { atk: { basic: { dmg: 0.3, hit: 0.3, tele: null, skew: 0, clip: 'Sword_Attack', move: 'strike' }, special: { dmg: 0.8, hit: 0.9, tele: 0.8, skew: 100, clip: 'Slam', move: 'slam' } }, harmless: false }
          : { atk: { basic: { dmg: 0.3, hit: null, tele: null, skew: null, clip: 'attack', move: 'attack' } }, harmless: false };
      },
    });
    expect(seen).toEqual(['mon_a:mon_a', 'ac_1:boss_kiem_khoi', 'mon_b:mon_b']);
    expect(rows[1]!.cls).toBe('boss');
    expect(rows[1]!.flags).toEqual(['skew']);
    expect(rows[0]!.flags).toEqual([]);
    const s = sweepSummary(rows);
    expect(s).toMatchObject({ attacks: 3, harmless: 1, skewMax: 100, flags: { clip: 0, size: 0, skew: 1 } });
    expect(rows[2]!.harmless).toBe(true);
    expect(sweepMarkdown(rows)).toContain('(không ra đòn)');
    expect(s.overIds).toEqual({ horde: ['ac_1'], action: ['ac_1'], replay: [] });
    expect(sweepMarkdown(rows)).toContain('800 / 900 / +100');
    expect(atkCellText(undefined)).toBe('–');
    // đo đòn hỏng không làm hỏng mục
    const bad = await runSweep(list.slice(0, 1), { ...env().d, attack: () => Promise.reject(new Error('x')) });
    expect(bad[0]).toMatchObject({ loaded: true, atk: {} });
  });

  it('flagRows: cỡ lạ so với median đỉnh của nhóm cùng hạng thân (≥ 3 mục), thiếu clip chuẩn', () => {
    const mk = (id: string, top: number, missing: string[] = []): SweepRow => ({ ...rowOf({ kind: 'monster', id, enemy: 'mon_soi_xam' }, fakeBench('mon_soi_xam', { missing }), { errors: [], ms: 0, error: '' }), top });
    const rows = flagRows([mk('a', 1), mk('b', 1.2), mk('c', 1.1), mk('d', 3), mk('e', 0.4, ['hit'])]);
    expect(rows.map((r) => r.flags)).toEqual([[], [], [], ['size'], ['clip', 'size']]);
    // nhóm < 3 mục: không so cỡ
    expect(flagRows([mk('a', 1), mk('d', 9)]).every((r) => !r.flags.includes('size'))).toBe(true);
  });
});
