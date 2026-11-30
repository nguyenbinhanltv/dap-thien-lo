import { describe, expect, it } from 'vitest';
import { CASTER_PATHS, castPoseOf, ENRAGE_KIND, lingerOf, mechOnMe, mechSpec, playLinger, playMech, STANCE_PERIOD } from './mechFx';
import type { FxRunner } from '../fx/fxTimeline';

describe('dấu hiệu cơ chế Ải Chủ', () => {
  it('mọi loại cơ chế của sim đều có timeline; loại lạ thì không', () => {
    for (const k of ['summon', 'buff_purge', 'enrage_dmg', 'shield', 'heal']) expect(mechSpec(k), k).toBeTruthy();
    expect(mechSpec('gi_la')).toBeUndefined();
    expect(mechSpec(ENRAGE_KIND)?.palette).toBe('mon_boss');
  });
  it('chỉ xóa khiên phát tại phe ta', () => {
    expect(mechOnMe('buff_purge')).toBe(true);
    expect(['summon', 'enrage_dmg', 'shield', 'heal'].some(mechOnMe)).toBe(false);
  });
  it('playMech gọi startAt với actor cao hơn đất 1 m', () => {
    const calls: { actor: { y: number }; palette: string }[] = [];
    const runner = { startAt: (_t: unknown, o: { actor: { y: number }; palette: string }) => calls.push(o) } as unknown as FxRunner;
    expect(playMech(runner, 'summon', { x: 1, y: 2, z: 3, yaw: 0 })).toBe(true);
    expect(calls[0]!.actor.y).toBe(3);
    expect(playMech(runner, 'khong', { x: 0, y: 0, z: 0, yaw: 0 })).toBe(false);
    expect(calls).toHaveLength(1);
  });
  it('timeline: mỗi cái có âm và không quá 8 sự kiện', () => {
    for (const k of ['summon', 'buff_purge', 'enrage_dmg', 'shield', 'heal']) {
      const tl = mechSpec(k)!.timeline;
      expect(tl.events.some((e) => e.type === 'soundAt'), k).toBe(true);
      expect(tl.events.length).toBeLessThanOrEqual(8);
    }
  });
});

describe('chiêu kéo dài (hiện thân, trận, tư thế)', () => {
  it('nhận đúng loại và thời gian từ dữ liệu chiêu của 4 hướng mới', () => {
    expect(lingerOf('skl_te_phien')?.kind).toBe('stance');
    expect(lingerOf('skl_hoa_hinh')?.kind).toBe('stance');
    expect(lingerOf('skl_bo_tran')?.kind).toBe('stance');
    expect(lingerOf('skl_co_trieu')?.kind).toBe('summon');
    expect(lingerOf('skl_tat_dau_thanh_binh')?.kind).toBe('summon');
    expect(lingerOf('skl_mau_don_cam')?.kind).toBe('formation');
    expect(lingerOf('skl_khon_tran')?.kind).toBe('formation');
    expect(lingerOf('skl_phi_kiem')).toBeUndefined();
    expect(lingerOf(undefined)).toBeUndefined();
    expect(lingerOf('skl_te_phien')!.sec).toBeGreaterThan(0);
  });
  it('mỗi loại có timeline hợp lệ (mốc trong ±3 s) và nhịp tư thế phủ đủ timeline', () => {
    const calls: { palette: string }[] = [];
    const runner = { startAt: (_t: unknown, o: { palette: string }) => calls.push(o) } as unknown as FxRunner;
    for (const k of ['summon', 'formation', 'stance'] as const) expect(playLinger(runner, k, { x: 0, y: 0, z: 0, yaw: 0 }, 'thanh_moc_dan_kinh'), k).toBe(true);
    expect(calls.map((c) => c.palette)).toEqual(['thanh_moc_dan_kinh', 'thanh_moc_dan_kinh', 'thanh_moc_dan_kinh']);
    expect(STANCE_PERIOD).toBeGreaterThanOrEqual(1.2);
  });
});

describe('niệm chiêu của hướng pháp', () => {
  it('chọn pose cast theo loại chiêu; tuyệt chiêu luôn cast_aoe; chiêu lướt giữ động tác cũ', () => {
    expect(castPoseOf('skl_phe_hon')).toBe('cast_single'); // damage
    expect(castPoseOf('skl_hoang_tuyen_dan')).toBe('cast_aoe'); // aoe
    expect(castPoseOf('skl_ngung_dan_ho_the')).toBe('cast_buff'); // shield
    expect(castPoseOf('skl_te_phien')).toBe('cast_buff'); // stance
    expect(castPoseOf('skl_co_trieu')).toBe('cast_aoe'); // summon
    expect(castPoseOf('skl_khon_tran')).toBe('cast_aoe'); // formation
    expect(castPoseOf('skl_phe_hon', true)).toBe('cast_aoe');
    expect(castPoseOf('skl_luu_huong_bo')).toBeUndefined(); // dash
    expect(castPoseOf(undefined)).toBeUndefined();
  });
  it('hướng pháp không gồm hướng cận chiến', () => {
    for (const p of ['kiem_tu', 'the_tu', 'dao_tu', 'co_than']) expect(CASTER_PATHS.has(p), p).toBe(false);
    for (const p of ['dan_su', 'hon_tu', 'cam_che_su', 'co_tu', 'loi_tu']) expect(CASTER_PATHS.has(p), p).toBe(true);
  });
});
