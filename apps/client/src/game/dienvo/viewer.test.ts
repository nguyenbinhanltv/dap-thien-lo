import { describe, expect, it } from 'vitest';
import { MONSTER } from '@dtl/content';
import { HOLD_TICKS, SOI_LEVEL, castTimes, freezeRun, monsterOf, onceRun, skillTrack, soiPlan, soiSample } from './viewer';
import { skillIds } from './scene';
import { buildLibrary, findItem } from './library';
import type { IdleRun } from '../idle/mock';

const run = (events: unknown[]): IdleRun => ({ result: { events } } as unknown as IdleRun);

describe('Soi: trận dựng từ nhật ký', () => {
  const ev = [
    { t: 0, e: 'wave', n: 0 },
    { t: 0, e: 'spawn', a: 0, id: 'p' },
    { t: 0, e: 'spawn', a: 1, id: 'm' },
    { t: 5, e: 'cast', a: 0, s: 'x' },
    { t: 8, e: 'hit', a: 0, s: 'x' },
    { t: 30, e: 'cast', a: 0, s: 'x' },
    { t: 33, e: 'hit', a: 0, s: 'x' },
    { t: 40, e: 'end' },
  ];
  it('freezeRun: chỉ giữ vào sân, kéo dài một giờ; bỏ phe địch khi cần', () => {
    const f = freezeRun(run(ev), true).result.events;
    expect(f.map((e) => e.e)).toEqual(['wave', 'spawn', 'spawn', 'mark']);
    expect(f.at(-1)!.t).toBe(HOLD_TICKS);
    expect(freezeRun(run(ev), false).result.events.filter((e) => e.e === 'spawn')).toHaveLength(1);
  });
  it('castTimes: mốc ra chiêu (giây) và độ trễ tới mốc trúng đầu', () => {
    expect(castTimes(run(ev), 'x')).toEqual({ casts: [0.5, 3], hitDelay: 0.3 });
    expect(castTimes(run(ev), 'y')).toEqual({ casts: [], hitDelay: 0 });
  });
  it('onceRun: cắt từ lần ra chiêu thứ hai, bỏ end, đứng yên tới hết giờ', () => {
    const o = onceRun(run(ev), 'x').result.events;
    expect(o.filter((e) => e.e === 'cast')).toHaveLength(1);
    expect(o.some((e) => e.e === 'end')).toBe(false);
    expect(o.at(-1)).toEqual({ t: HOLD_TICKS, e: 'mark' });
  });
});

describe('Soi: kế hoạch theo loại đối tượng', () => {
  it('mẫu mỗi loại hợp lệ; quái/boss ra id quái', async () => {
    const sk = await soiSample('skill');
    expect((await skillIds('kiem_tu', SOI_LEVEL)).includes(sk.id)).toBe(true);
    // đứng nghỉ `base_idle` nếu thư viện có, không thì thế thủ `base_guard`, không nữa thì clip đầu
    // Kiếm tu nam có `base_idle` riêng từ T2 08/12
    expect((await soiSample('clip')).id).toBe('base_idle');
    expect((await soiSample('clip', ['atk_1', 'base_guard'])).id).toBe('base_guard');
    expect((await soiSample('clip', ['atk_1', 'base_guard', 'base_idle'])).id).toBe('base_idle');
    expect((await soiSample('clip', ['atk_1', 'base_run'])).id).toBe('atk_1');
    expect(await monsterOf(await soiSample('monster'))).toBe('mon_soi_xam');
    expect(MONSTER.get(await monsterOf(await soiSample('boss')))).toBeTruthy();
    // mẫu nào cũng là mục có trong Thư viện (để `__dienvo.select` nhận)
    const lib = buildLibrary();
    for (const k of ['char', 'clip', 'skill', 'monster', 'boss', 'item'] as const) {
      const s = await soiSample(k);
      expect(findItem(lib, s.kind, s.id, s.owner), `${k}:${s.id}`).not.toBeNull();
    }
    await expect(monsterOf({ kind: 'monster', id: 'khong_co' })).rejects.toThrow();
  });
  it('chiêu: có track timeline FX; quái: ẩn nhân vật, giữ quái; món đồ: ghi chú sắp có', async () => {
    const sk = await soiSample('skill');
    const p = await soiPlan(sk, { dummies: 2, loop: true });
    expect(p.hidePlayer).toBe(false);
    expect(p.casts.length).toBeGreaterThan(0);
    expect(p.rows).toEqual(skillTrack(sk.id, p.hitDelay));
    const once = await soiPlan(sk, { dummies: 2, loop: false });
    expect(once.run.result.events.filter((e) => e.e === 'cast' && e.a === 0 && (e as { s?: string }).s === sk.id)).toHaveLength(1);

    const m = await soiPlan(await soiSample('monster'), { dummies: 1, loop: true });
    expect(m.hidePlayer).toBe(true);
    expect(m.run.result.events.some((e) => e.e === 'spawn' && e.a === 1)).toBe(true);
    expect(m.run.result.events.some((e) => e.e === 'hit')).toBe(false);

    const it = await soiPlan(await soiSample('item'), { dummies: 1, loop: true });
    expect(it).toMatchObject({ hidePlayer: true, note: 'item' });
    expect(it.run.result.events.some((e) => e.e === 'spawn' && e.a === 1)).toBe(false);

    const c = await soiPlan({ kind: 'char', id: 'tuyet_thuc' }, { dummies: 3, loop: true });
    expect(c).toMatchObject({ hidePlayer: false, note: '' });
  });
});
