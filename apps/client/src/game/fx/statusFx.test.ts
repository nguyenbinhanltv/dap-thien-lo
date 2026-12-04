import { describe, expect, it } from 'vitest';
import { FX_TIMELINE } from '@dtl/content';
import {
  MF_BURN,
  MF_DAZED,
  MF_FACE,
  MF_FACE_T,
  MF_POISON,
  MF_REAL,
  MF_REFLECT,
  MF_SENSED,
  MF_SLOW,
  MF_STUN,
  MF_WEAK,
  PF_DEAD,
  PF_HOT,
  PF_SHIELD,
} from '@dtl/shared';
import { FX_PALETTE } from '../../render/vfx/palette';
import { STATUS_DEF, StatusFx, WARD_END_KEY, monStatusOf, playerStatusOf, type StatusEnt, type StatusKind } from './statusFx';
import type { FxRunner } from './fxTimeline';

describe('hình trạng thái kéo dài (HPL2 PR2)', () => {
  it('ưu tiên: choáng > bỏng > độc > chậm', () => {
    expect(monStatusOf(MF_SLOW | MF_POISON | MF_BURN | MF_DAZED)).toBe('stun');
    expect(monStatusOf(MF_SLOW | MF_POISON | MF_BURN)).toBe('burn');
    expect(monStatusOf(MF_SLOW | MF_POISON)).toBe('poison');
    expect(monStatusOf(MF_SLOW)).toBe('slow');
    expect(monStatusOf(0)).toBeUndefined();
  });
  it('MF_STUN (khựng của đòn nặng) không vẽ choáng, không che bỏng/độc/chậm', () => {
    expect(monStatusOf(MF_STUN)).toBeUndefined();
    expect(monStatusOf(MF_STUN | MF_BURN)).toBe('burn');
  });
  it('hồi dần chỉ vẽ khi còn sống', () => {
    expect(playerStatusOf(PF_HOT)).toBe('hot');
    expect(playerStatusOf(PF_HOT | PF_DEAD)).toBeUndefined();
    expect(playerStatusOf(0)).toBeUndefined();
  });
  it('mỗi trạng thái có timeline fx_st_* và bảng màu', () => {
    for (const k of Object.keys(STATUS_DEF) as StatusKind[]) {
      const d = STATUS_DEF[k];
      expect(FX_TIMELINE.get(d.key), k).toBeTruthy();
      expect(FX_PALETTE[d.pal], d.pal).toBeTruthy();
      expect(d.period).toBeGreaterThan(0.5);
    }
    expect(FX_TIMELINE.get(WARD_END_KEY)).toBeTruthy();
  });
});

describe('trạng thái nhóm 2a (cờ quái mở rộng, khiên)', () => {
  it('mỗi cờ ra đúng loại', () => {
    expect(monStatusOf(MF_FACE)).toBe('yin');
    expect(monStatusOf(MF_FACE_T)).toBe('yang');
    expect(monStatusOf(MF_REFLECT)).toBe('reflect');
    expect(monStatusOf(MF_WEAK)).toBe('weak');
    expect(monStatusOf(MF_SENSED)).toBe('sensed');
    expect(monStatusOf(MF_REAL)).toBe('real');
  });
  it('ưu tiên: mặt Âm > phản đòn > choáng > yếu điểm > mặt Dương > bị soi > bỏng > độc > chậm > thể thật', () => {
    const chain: [number, StatusKind][] = [
      [MF_FACE, 'yin'],
      [MF_REFLECT, 'reflect'],
      [MF_DAZED, 'stun'],
      [MF_WEAK, 'weak'],
      [MF_FACE_T, 'yang'],
      [MF_SENSED, 'sensed'],
      [MF_BURN, 'burn'],
      [MF_POISON, 'poison'],
      [MF_SLOW, 'slow'],
      [MF_REAL, 'real'],
    ];
    let mf = 0;
    for (let i = chain.length - 1; i >= 0; i--) {
      mf |= chain[i]![0];
      expect(monStatusOf(mf), String(chain[i]![1])).toBe(chain[i]![1]);
    }
  });
  it('khiên: người có PF_SHIELD vẽ ward, ưu tiên hơn hồi dần; chết thì không vẽ', () => {
    expect(playerStatusOf(PF_SHIELD)).toBe('ward');
    expect(playerStatusOf(PF_SHIELD | PF_HOT)).toBe('ward');
    expect(playerStatusOf(PF_SHIELD | PF_DEAD)).toBeUndefined();
  });
  it('mọi timeline nhóm 2a bám thân (at self + follow) và không dùng bảng đỏ/cam', () => {
    for (const k of ['yin', 'reflect', 'weak', 'yang', 'sensed', 'real', 'ward'] as StatusKind[]) {
      const tl = FX_TIMELINE.get(STATUS_DEF[k].key)!;
      const meshes = tl.events.filter((e) => e.type === 'mesh') as { at?: string; follow?: boolean }[];
      expect(meshes.length, k).toBeGreaterThan(0);
      for (const m of meshes) {
        expect(m.at, k).toBe('self');
        expect(m.follow, k).toBe(true);
      }
    }
  });
  it('phản đòn: 4–6 mảnh gương xoay quanh thân (orbit, pha khác nhau, không vòm); khiên/mặt Âm là lưới lục giác rỗng đứng yên', () => {
    const ev = (k: StatusKind) =>
      FX_TIMELINE.get(STATUS_DEF[k].key)!.events as { type: string; sprite?: string; orbit?: { r: number; w: number; phase?: number } }[];
    const shards = ev('reflect').filter((e) => e.sprite === 'chung_mirror');
    expect(shards.length).toBeGreaterThanOrEqual(4);
    expect(shards.length).toBeLessThanOrEqual(6);
    expect(new Set(shards.map((e) => e.orbit?.phase)).size).toBe(shards.length);
    for (const e of shards) expect(e.orbit?.w).toBeGreaterThan(1);
    expect(ev('reflect').some((e) => e.sprite === 'chung_ward' || e.sprite === 'chung_hexweb')).toBe(false);
    for (const k of ['ward', 'yin'] as StatusKind[]) {
      expect(
        ev(k).some((e) => e.sprite === 'chung_hexweb'),
        k,
      ).toBe(true);
      expect(
        ev(k).some((e) => e.orbit),
        k,
      ).toBe(false);
    }
    expect(ev('real').some((e) => e.sprite === 'chung_pool')).toBe(true);
  });
});

describe('khiên vỡ (StatusFx)', () => {
  type Started = { skill: string; id: string; x: number; z: number; chest: number; mul: number; mine: boolean; actor: unknown; palette: string };
  /**
   * `reuse`: env đưa CÙNG MỘT đối tượng `StatusEnt` ghi đè cho mọi lần gọi (như `Engine.eachStatusEnt`), để chắc `StatusFx` tự chép
   * những gì giữ qua lượt quét (ứng viên, khiên). Runner chụp tùy chọn ngay lúc gọi vì `StatusFx` dùng lại đối tượng tùy chọn.
   */
  function setup(ents: () => StatusEnt[], reuse = false, live = 0) {
    const started: string[] = [];
    const calls: Started[] = [];
    const runner = {
      startAt: (tl: { skill: string }, o: { actor: { id?: string }; palette: string; tgt: { x: number; z: number; chest: number }; mul: number; mine: boolean }) => {
        started.push(tl.skill);
        calls.push({ skill: tl.skill, id: o.actor.id ?? '', x: o.tgt.x, z: o.tgt.z, chest: o.tgt.chest, mul: o.mul, mine: o.mine, actor: o.actor, palette: o.palette });
      },
    } as unknown as FxRunner;
    const scratch: StatusEnt = { id: '', x: 0, y: 0, z: 0, scale: 1, kind: 'ward', mine: false, actor: null as never };
    const fx = new StatusFx(runner, {
      camera: () => ({ position: { x: 0, z: 0 } }),
      live: () => live,
      eachEntity: (visit) => {
        for (const e of ents()) visit(reuse ? Object.assign(scratch, e) : e);
        if (reuse) Object.assign(scratch, { id: 'rác', x: 999, z: 999, kind: 'ward', actor: null });
      },
    });
    return { fx, started, calls };
  }
  const actor = (id: string, x: number) => ({ id, x, y: 0, z: 0, yaw: 0, model: {} });
  const ward = (id = 'p', x = 3): StatusEnt => ({
    id,
    x,
    y: 0,
    z: 0,
    scale: 1,
    kind: 'ward',
    mine: true,
    actor: actor(id, x),
  });

  for (const reuse of [false, true]) {
    it(`còn khiên thì chỉ phát fx_st_ward, hết khiên phát fx_st_ward_end đúng một lần${reuse ? ' (env dùng lại đối tượng)' : ''}`, () => {
      let list: StatusEnt[] = [ward()];
      const { fx, started, calls } = setup(() => list, reuse);
      fx.update(0.3);
      expect(started).toEqual(['fx_st_ward']);
      list = [];
      fx.update(0.3);
      expect(started).toEqual(['fx_st_ward', WARD_END_KEY]);
      // cảnh vỡ ở chỗ cuối cùng của lượt trước, đúng thực thể (không phải đối tượng env đã bị ghi đè)
      expect(calls[1]).toMatchObject({ id: 'p', x: 3, mine: true, palette: STATUS_DEF.ward.pal });
      fx.update(0.3);
      expect(started.filter((k) => k === WARD_END_KEY).length).toBe(1);
    });
    it(`trạng thái khác (độc) biến mất không phát khiên vỡ${reuse ? ' (env dùng lại đối tượng)' : ''}`, () => {
      let list: StatusEnt[] = [{ ...ward(), kind: 'poison' }];
      const { fx, started } = setup(() => list, reuse);
      fx.update(0.3);
      list = [];
      fx.update(0.3);
      expect(started).not.toContain(WARD_END_KEY);
    });
  }

  it('env dùng lại đối tượng: chọn 8 thực thể gần nhất, đúng thứ tự gần → xa, đúng vị trí/cỡ/loại; nhịp phát lại theo từng loại', () => {
    const kinds: StatusKind[] = ['burn', 'stun', 'ward', 'poison', 'slow', 'hot', 'burn', 'weak', 'real', 'yin', 'burn'];
    const dists = [20, 4, 9, 30, 2, 50, 12, 7, 15, 40, 1];
    const list: StatusEnt[] = kinds.map((kind, i) => ({
      id: 'e' + i,
      x: dists[i]!,
      y: 0,
      z: 0,
      scale: i === 1 ? 2 : 1,
      kind,
      mine: kind === 'ward' || kind === 'hot',
      actor: actor('e' + i, dists[i]!),
    }));
    const a = setup(() => list, false);
    const b = setup(() => list, true);
    for (const t of [0.3, 0.3, 0.3, 0.3, 0.3, 0.3]) {
      a.fx.update(t);
      b.fx.update(t);
    }
    // e5 (50 m) ngoài STATUS_DIST; e9 (40 m) là thứ 10 → ngoài STATUS_MAX_ENTS
    const first = b.calls.slice(0, 8).map((c) => c.id);
    expect(first).toEqual(['e10', 'e4', 'e1', 'e7', 'e2', 'e6', 'e8', 'e0']);
    expect(b.calls.some((c) => c.id === 'e5' || c.id === 'e9' || c.id === 'e3')).toBe(false);
    expect(b.calls[2]).toMatchObject({ skill: 'fx_st_stun', x: 4, chest: 1.15 * 2, mul: 1.6 });
    for (const c of b.calls) expect(c.actor).toBe(list.find((e) => e.id === c.id)!.actor);
    // giống hệt env trả đối tượng riêng
    expect(b.calls).toEqual(a.calls);
    // 1,8 s: mỗi thực thể phát lại theo chu kỳ của loại nó (≥ 1 lần nữa với chu kỳ ≤ 1,2 s)
    expect(b.calls.filter((c) => c.id === 'e10').length).toBeGreaterThanOrEqual(2);
  });

  it('đông FX (live ≥ OTHERS_FX_LIVE_MAX): chỉ phát của mình', () => {
    const list: StatusEnt[] = [ward('me', 5), { ...ward('q', 2), kind: 'burn', mine: false }];
    const { fx, calls } = setup(() => list, true, 999);
    fx.update(0.3);
    expect(calls.map((c) => c.id)).toEqual(['me']);
  });
});
