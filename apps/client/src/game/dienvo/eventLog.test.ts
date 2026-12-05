import { describe, expect, it, vi } from 'vitest';
import type { Cue } from '../idle/replay';
import type { DvRate } from './transport';
import { cueRow, DvEventLog, filterRows, groupOf, seekLeadOf, SEEK_LEAD_FRAMES, type ActionLogSrc, type LogClock, type ReplayLogSrc } from './eventLog';

const hit = (src: number, dst: number, v: number, kill = false): Cue => ({ k: 'hit', src, dst, v, crit: false, skill: 'kiem_1', tier: 'normal' as never, kill });

/** Đồng hồ giả: Bước n khung = n lần advance(1/60) khi được đẩy. */
function clock(): LogClock & { pending: number } {
  return {
    paused: false,
    rate: 1 as DvRate,
    pending: 0,
    setPaused(p) {
      this.paused = p;
    },
    setRate(r) {
      this.rate = r;
    },
    step(n = 1) {
      this.pending += n;
    },
  };
}

describe('nhật ký trận: phần thuần', () => {
  it('cue → dòng: nhóm, nguồn/đích, khung 60 Hz', () => {
    const r = cueRow(hit(0, 3, 120, true), 1.5, 7, (i) => (i === 0 ? 'ally' : `m${i}`));
    expect(r).toMatchObject({ i: 7, t: 1.5, frame: 90, k: 'hit', group: 'hit', src: 0, dst: 3, v: 120, kill: true, who: 'ally', whom: 'm3', skill: 'kiem_1' });
    expect(cueRow({ k: 'wave', n: 2 }, 0, 0)).toMatchObject({ group: 'wave', v: 2, src: -1, dst: -1, who: '' });
    expect(cueRow({ k: 'death', idx: 4, boss: true }, 2, 0).boss).toBe(true);
    expect(groupOf('swing')).toBe('cast');
    expect(groupOf('stun')).toBe('hit');
    expect(groupOf('spawn')).toBe('wave');
    expect(groupOf('mech')).toBe('other');
    expect(groupOf('enrage')).toBe('other');
  });

  it('lọc theo nhóm + chữ, giữ thứ tự', () => {
    const rows = [cueRow({ k: 'cast', idx: 0, skill: 'kiem_1', target: 1 }, 0, 0), cueRow(hit(0, 1, 5), 0.1, 1), cueRow({ k: 'death', idx: 1, boss: false }, 0.2, 2)];
    expect(filterRows(rows, new Set(['death'])).map((r) => r.i)).toEqual([2]);
    expect(filterRows(rows, null, 'KIEM').map((r) => r.i)).toEqual([0, 1]);
    expect(filterRows(rows, new Set()).length).toBe(3);
  });

  it('mốc tua lùi SEEK_LEAD_FRAMES khung, không âm', () => {
    expect(seekLeadOf(1)).toBeCloseTo(1 - SEEK_LEAD_FRAMES / 60);
    expect(seekLeadOf(0.01)).toBe(0);
  });
});

/** Trận Phát lại giả: cue ở 0.5 / 1.0 / 2.0 s; devSeek tua không hình tới t, Bước đẩy giờ. */
function replaySrc() {
  const cues: { t: number; cue: Cue }[] = [
    { t: 0.5, cue: { k: 'cast', idx: 0, skill: 'kiem_1', target: 1 } },
    { t: 1, cue: hit(0, 1, 50) },
    { t: 2, cue: { k: 'death', idx: 1, boss: false } },
  ];
  const src: Omit<ReplayLogSrc, 'devRun'> & { devRun: unknown; time: number } = {
    devRun: {},
    time: 0,
    devCueTimes: vi.fn(() => cues),
    devSeek: vi.fn((t: number) => {
      src.time = Math.floor(t * 60) / 60;
      return src.time;
    }),
    player: {
      get time() {
        return src.time;
      },
      ent: (i: number) => ({ id: i === 0 ? 'ally' : 'soi_xam' }),
    },
  };
  return src;
}

describe('nhật ký trận: Phát lại', () => {
  it('dòng dựng một lần mỗi trận, trận mới dựng lại', () => {
    const src = replaySrc();
    const tm = clock();
    const L = new DvEventLog({ replay: () => src, action: null, time: tm, frame: async () => undefined });
    expect(L.source).toBe('replay');
    expect(L.rows().map((r) => r.k)).toEqual(['cast', 'hit', 'death']);
    expect(L.rows()[2]?.who).toBe('soi_xam');
    L.rows();
    expect(src.devCueTimes).toHaveBeenCalledTimes(1);
    src.devRun = {};
    L.rows();
    expect(src.devCueTimes).toHaveBeenCalledTimes(2);
  });

  it('tua tới dòng: Dừng, tua không hình tới trước mốc rồi Bước nốt tới đúng khung', async () => {
    const src = replaySrc();
    const tm = clock();
    // mỗi khung vẽ: Transport đang dừng mà có Bước chờ thì tiến 1 khung
    const frame = async () => {
      if (tm.pending > 0) {
        tm.pending--;
        src.time += 1 / 60;
      }
    };
    const L = new DvEventLog({ replay: () => src, action: null, time: tm, frame });
    const seen: boolean[] = [];
    L.onChange(() => seen.push(L.busy));
    const r = await L.seek(1, { index: true });
    expect(tm.paused).toBe(true);
    expect(src.devSeek).toHaveBeenCalledWith(seekLeadOf(1));
    expect(r.via).toBe('replay');
    expect(r.frame).toBe(60);
    expect(L.current?.i).toBe(1);
    expect(L.busy).toBe(false);
    expect(seen).toEqual([true, false]);
  });

  it('lỗi rõ: không có dòng, giây âm, không có trận', async () => {
    const src = replaySrc();
    const L = new DvEventLog({ replay: () => src, action: null, time: clock(), frame: async () => undefined });
    await expect(L.seek(9, { index: true })).rejects.toThrow(/không có dòng 9/);
    await expect(L.seek(-1)).rejects.toThrow(/không hợp lệ/);
    const none = new DvEventLog({ replay: () => null, action: null, time: clock(), frame: async () => undefined });
    expect(none.source).toBeNull();
    expect(none.rows()).toEqual([]);
    await expect(none.seek(1)).rejects.toThrow(/không có trận Phát lại/);
  });
});

/** Trận Chơi tay giả: mô phỏng 30 Hz xác định, cue hit mỗi 0.5 s; restart về 0 (trận mới). */
function actionSrc(tm: LogClock) {
  let run = {};
  let n = 0;
  let f: ((c: readonly Cue[]) => void) | null = null;
  const tick = (): void => {
    n++;
    f?.(n % 15 === 0 ? [hit(0, 1, n)] : []);
  };
  const src: ActionLogSrc & { tick(): void } = {
    run: () => run,
    time: () => n / 30,
    ended: () => n >= 300,
    idOf: (i) => (i === 0 ? 'ally' : 'soi_xam'),
    listen(fn) {
      f = fn;
      return () => (f = null);
    },
    restart: vi.fn(async () => {
      run = {};
      n = 0;
    }),
    tick,
  };
  // khung vẽ: chạy theo rate khi không dừng, hoặc Bước
  const frame = async (): Promise<void> => {
    const tmc = tm as LogClock & { pending: number };
    if (!tm.paused) for (let i = 0; i < tm.rate; i++) tick();
    else if (tmc.pending > 0) {
      tmc.pending--;
      tick();
    }
  };
  return { src, frame };
}

describe('nhật ký trận: Chơi tay', () => {
  it('ghi cue theo giờ mô phỏng; trận mới (không phải tua) xóa nhật ký', () => {
    const tm = clock();
    const { src } = actionSrc(tm);
    const L = new DvEventLog({ replay: () => null, action: src, time: tm, frame: async () => undefined });
    expect(L.source).toBe('action');
    for (let i = 0; i < 30; i++) src.tick();
    expect(L.rows().map((r) => r.t)).toEqual([0.5, 1]);
    expect(L.rows()[0]).toMatchObject({ who: 'ally', whom: 'soi_xam', group: 'hit' });
    void src.restart();
    src.tick();
    expect(L.rows().length).toBe(0);
  });

  it('tua lùi: dựng lại cùng hạt giống, chạy nhanh rồi Bước tới mốc, không ghi trùng, trả rate cũ', async () => {
    const tm = clock();
    const { src, frame } = actionSrc(tm);
    const L = new DvEventLog({ replay: () => null, action: src, time: tm, frame });
    for (let i = 0; i < 90; i++) src.tick();
    expect(L.rows().length).toBe(6);
    const target = L.rows()[1]!;
    const r = await L.seek(target);
    expect(src.restart).toHaveBeenCalledTimes(1);
    expect(r.rebuilt).toBe(true);
    expect(r.t).toBeCloseTo(1, 5);
    expect(tm.paused).toBe(true);
    expect(tm.rate).toBe(1);
    // cue lặp lại tới mốc cũ không ghi thêm
    expect(L.rows().length).toBe(6);
  });

  it('tua tiến: không dựng lại', async () => {
    const tm = clock();
    const { src, frame } = actionSrc(tm);
    const L = new DvEventLog({ replay: () => null, action: src, time: tm, frame });
    src.tick();
    const r = await L.seek(2);
    expect(src.restart).not.toHaveBeenCalled();
    expect(r.rebuilt).toBe(false);
    expect(r.t).toBeCloseTo(2, 5);
  });

  it('không cho tua chồng', async () => {
    const tm = clock();
    const { src, frame } = actionSrc(tm);
    const L = new DvEventLog({ replay: () => null, action: src, time: tm, frame });
    const p = L.seek(3);
    await expect(L.seek(1)).rejects.toThrow(/đang tua/);
    await p;
    L.dispose();
  });
});
