import { describe, expect, it } from 'vitest';
import { armOf, CASTER_PATHS, castPoseOf, ENRAGE_KIND, formationFxKey, holdFx, lingerOf, mechOnMe, mechSpec, playLinger, playMech, STANCE_PERIOD, stanceFxKey, summonCountOf, summonFxKey } from './mechFx';
import type { FxRunner } from '../fx/fxTimeline';

describe('dấu hiệu cơ chế Ải Chủ', () => {
  it('mọi loại cơ chế của sim đều có timeline; loại lạ thì không', () => {
    for (const k of ['summon', 'buff_purge', 'enrage_dmg', 'shield', 'heal']) expect(mechSpec(k), k).toBeTruthy();
    expect(mechSpec('gi_la')).toBeUndefined();
    expect(mechSpec(ENRAGE_KIND)?.palette).toBe('mon_boss');
  });
  it('chỉ xóa khiên nhắm tới phe ta: bản cũ phát tại mình, bản Thủy Mặc phát tại boss rồi quét tới người chơi', () => {
    expect(mechOnMe('buff_purge') || mechSpec('buff_purge')?.toward === true).toBe(true);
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

describe('hiệu ứng kéo dài kiểu mới (VFX Thủy Mặc)', () => {
  it('khóa timeline theo hướng tu / id chiêu (bỏ tiền tố skl_)', () => {
    expect(stanceFxKey('kiem_tu')).toBe('fx_stance_kiem_tu');
    expect(formationFxKey('skl_khon_tran')).toBe('fx_formation_khon_tran');
    expect(summonFxKey('skl_co_trieu')).toBe('fx_summon_co_trieu');
  });
  it('chưa có timeline thì holdFx trả undefined và không gọi runner (an toàn)', () => {
    let n = 0;
    const runner = { startAt: () => ++n + '' } as unknown as FxRunner;
    expect(holdFx(runner, 'fx_stance_khong_co', { x: 0, y: 0, z: 0, yaw: 0 }, 'p')).toBeUndefined();
    expect(n).toBe(0);
  });
  it('có timeline thì holdFx giữ khóa + actor cao hơn đất 1 m để bám/tắt sau', () => {
    const runner = { startAt: () => 'sid1' } as unknown as FxRunner;
    const h = holdFx(runner, 'mon_idle_stance', { x: 1, y: 2, z: 3, yaw: 0.5 }, 'p', { r: 1.8, a0: 0 });
    expect(h?.sid).toBe('sid1');
    expect(h?.actor.y).toBe(3);
    expect(h?.off).toEqual({ r: 1.8, a0: 0 });
  });
  it('số hiện thân và thời gian dựng trận lấy từ dữ liệu chiêu', () => {
    expect(summonCountOf('skl_co_trieu')).toBe(4);
    expect(summonCountOf('skl_khong_co')).toBe(1);
    expect(armOf('skl_phi_kiem')).toBe(0);
  });
});
