import { afterEach, describe, expect, it } from 'vitest';
import { FX_TIMELINE } from '@dtl/content';
import type { HotResult } from '@dtl/content/hot';
import type { FxTimeline } from '@dtl/shared';
import { FX_LAYER_OFF, FX_SCREEN_OFF } from '../fx/fxTimeline';
import { DvFxEdit, type FxEditHost } from './fxEdit';
import { fxEditCheck, fxEditSample } from './fxEditCheck';
import { FRAME, fxPath } from './fxEditData';
import { LiveData, type LiveTransport } from './liveData';
import { UndoStack } from './undo';

const ID = 'dv_test_fxedit';
const P = fxPath(ID);
const TL = {
  skill: ID,
  palette: 'kiem',
  events: [
    { type: 'mesh', t: 0, shape: 'ring', anchor: 'self', dur: 0.4, scale: 2, alpha: 0.8, tone: 'rim', billboard: true },
    { type: 'flash', t: 0.05, amount: 0.2 },
    { type: 'hitstop', t: 0, ms: 60 },
  ],
};

/** Đĩa giả + vá dữ liệu đang chạy vào FX_TIMELINE (giữ danh tính đối tượng như applyHotData). */
const rig = () => {
  const disk: Record<string, unknown> = { [P]: JSON.parse(JSON.stringify(TL)) };
  const writes: unknown[] = [];
  FX_TIMELINE.set(ID, JSON.parse(JSON.stringify(TL)) as FxTimeline);
  const io: LiveTransport = {
    read: async (p) => JSON.parse(JSON.stringify(disk[p])) as unknown,
    write: async (p, json) => {
      const same = JSON.stringify(disk[p]) === JSON.stringify(json);
      if (!same) {
        writes.push(json);
        disk[p] = json;
      }
      return { ok: true, unchanged: same };
    },
  };
  const patch = (path: string, json: unknown): HotResult => {
    const tl = FX_TIMELINE.get(ID)!;
    tl.events = (json as FxTimeline).events;
    return { ok: true, kind: 'fx', path };
  };
  const calls: string[] = [];
  const host: FxEditHost & { span: { a: number; b: number } | null } = {
    tlId: ID,
    active: true,
    span: null,
    replan: () => calls.push('replan'),
    setSpan(s, restart = true) {
      this.span = s;
      calls.push(s ? `span:${s.a}-${s.b}${restart ? '' : ':keep'}` : 'span:off');
    },
    fire: () => calls.push('fire'),
    spanFor: (idx) => (idx >= 0 ? { a: 0.1, b: 0.9 } : null),
  };
  const live = new LiveData(io, patch);
  const undo = new UndoStack();
  const fe = new DvFxEdit(live, undo, host);
  fe.bind(ID);
  return { fe, live, undo, host, calls, disk, writes };
};

const cur = () => FX_TIMELINE.get(ID)!.events as unknown as Record<string, unknown>[];

afterEach(() => {
  FX_TIMELINE.delete(ID);
  FX_LAYER_OFF.clear();
});

describe('bộ chỉnh sự kiện FX (fxEdit.ts)', () => {
  it('chọn → sửa cường độ áp vào dữ liệu đang chạy, chấm đã đổi; Ctrl+Z về đúng gốc; kéo thanh trượt gộp một bước', async () => {
    const { fe, undo } = rig();
    fe.select(0);
    expect(fe.sel).toBe(0);
    expect(fe.fields().map((f) => f.key)).toContain('alpha');
    await fe.set(0, 'alpha', 0.5);
    await fe.set(0, 'alpha', 0.3);
    fe.commit();
    expect(cur()[0]!.alpha).toBe(0.3);
    expect(fe.dirty(0, 'alpha')).toBe(true);
    expect(fe.changes()).toBe(1);
    expect(undo.depth).toBe(1);
    undo.undo();
    await new Promise((r) => setTimeout(r, 0));
    expect(cur()[0]!.alpha).toBe(0.8);
    expect(fe.changes()).toBe(0);
    undo.redo();
    await new Promise((r) => setTimeout(r, 0));
    expect(cur()[0]!.alpha).toBe(0.3);
  });

  it('kẹp theo luật validate, sai kiểu bị bỏ (err), khóa chặn sửa', async () => {
    const { fe } = rig();
    await fe.set(1, 'amount', 0.9);
    expect(cur()[1]!.amount).toBe(0.3);
    expect(await fe.set(0, 'alpha', 'x' as unknown as number)).toBe(false);
    expect(fe.err).toMatch(/alpha/);
    fe.lockToggle(0);
    expect(await fe.set(0, 'alpha', 0.1)).toBe(false);
    expect(await fe.drag(0, 'move', { t: 0, dur: 0.4 }, 0.5)).toBe(false);
    expect(cur()[0]!.alpha).toBe(0.8);
  });

  it('không tạo khóa mới (JSON sống chặn) và không đi qua khóa nguy hiểm', async () => {
    const { fe } = rig();
    expect(await fe.set(1, 'scale', 2)).toBe(false);
    expect(cur()[1]).not.toHaveProperty('scale');
    expect(await fe.set(0, '__proto__', 1)).toBe(false);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('kéo thân dời mốc (hít khung), mép phải đổi thời lượng, mép trái giữ điểm tắt; ms đổi đúng đơn vị; một bước hoàn tác mỗi cử chỉ', async () => {
    const { fe, undo } = rig();
    await fe.drag(0, 'move', { t: 0, dur: 0.4 }, 0.104);
    await fe.drag(0, 'move', { t: 0, dur: 0.4 }, 0.21);
    fe.commit();
    expect(cur()[0]!.t).toBeCloseTo(Math.round(0.21 / FRAME) * FRAME, 4);
    expect(undo.depth).toBe(1);
    await fe.drag(0, 'end', fe.span(0), 0.1);
    fe.commit();
    expect(cur()[0]!.dur).toBeCloseTo(0.5, 2);
    const t0 = cur()[0]!.t as number;
    await fe.drag(0, 'start', fe.span(0), 0.1);
    fe.commit();
    expect(cur()[0]!.t).toBeCloseTo(t0 + 0.1, 2);
    expect((cur()[0]!.t as number) + (cur()[0]!.dur as number)).toBeCloseTo(t0 + 0.5, 2);
    expect(undo.depth).toBe(3);
    undo.undo();
    undo.undo();
    undo.undo();
    await new Promise((r) => setTimeout(r, 0));
    expect(cur()[0]).toMatchObject({ t: 0, dur: 0.4 });
    // ms: kéo mép phải 10 ms
    await fe.drag(2, 'end', fe.span(2), 1 / 60);
    expect(cur()[2]!.ms).toBe(77);
    // sự kiện không có thời lượng (chớp): kéo mép = dời mốc
    await fe.drag(1, 'end', fe.span(1), 0.05);
    expect(cur()[1]!.t).toBeCloseTo(0.05 + 3 * FRAME, 4);
  });

  it('mắt/solo/tắt màn hình ghi FX_LAYER_OFF và phát lại; đổi timeline thì bật lại hết', () => {
    const { fe, calls } = rig();
    fe.eye(1);
    expect([...FX_LAYER_OFF]).toEqual([1]);
    expect(fe.shown(1)).toBe(false);
    fe.soloToggle(0);
    expect([...FX_LAYER_OFF].sort()).toEqual([1, 2]);
    expect(fe.shown(1)).toBe(false);
    expect(fe.shown(0)).toBe(true);
    fe.soloToggle(0);
    fe.setScreenOff(true);
    expect(FX_LAYER_OFF.has(FX_SCREEN_OFF)).toBe(true);
    expect(calls.filter((c) => c === 'fire').length).toBe(4);
    expect(fe.list().map((r) => r.off)).toEqual([false, true, false]);
    fe.bind('');
    expect(FX_LAYER_OFF.size).toBe(0);
    expect(fe.sel).toBe(-1);
  });

  it('Xem trước đoạn lặp quanh sự kiện chọn; sửa trong lúc lặp giữ đoạn (không phát lại giữa lúc kéo)', async () => {
    const { fe, host, calls } = rig();
    fe.preview(true);
    expect(fe.previewOn).toBe(false);
    fe.select(0);
    fe.preview(true);
    expect(host.span).toEqual({ a: 0.1, b: 0.9 });
    calls.length = 0;
    await fe.set(0, 'alpha', 0.2);
    expect(calls).toContain('replan');
    expect(calls).toContain('span:0.1-0.9:keep');
    fe.preview(false);
    expect(host.span).toBeNull();
  });

  it('Lưu: nội dung như đĩa → unchanged (không ghi); có sửa → ghi đúng một file, hết chấm đã đổi; Hoàn lại về bản đĩa', async () => {
    const { fe, writes, disk } = rig();
    await fe.set(0, 'alpha', 0.4);
    fe.revert();
    expect(cur()[0]!.alpha).toBe(0.8);
    const r0 = await fe.save();
    expect(r0).toMatchObject({ ok: true, unchanged: true });
    expect(writes).toHaveLength(0);
    await fe.set(0, 'alpha', 0.4);
    const r1 = await fe.save();
    expect(r1).toMatchObject({ ok: true, unchanged: false });
    expect(writes).toHaveLength(1);
    expect((disk[P] as typeof TL).events[0]!.alpha).toBe(0.4);
    expect(fe.changes()).toBe(0);
    expect(fe.dirty(0, 'alpha')).toBe(false);
  });

  it('Lưu bị chặn khi timeline vi phạm luật validateFxTimeline (luật xuyên sự kiện không kẹp theo trường)', async () => {
    const { fe, writes } = rig();
    await fe.set(0, 'alpha', 0.4);
    (cur()[1] as { amount: number }).amount = 5; // chớp vượt trần
    const r = await fe.save();
    expect(r.ok).toBe(false);
    expect(fe.err).toBeTruthy();
    expect(writes).toHaveLength(0);
  });

  it('bước Kiểm: Ctrl+Z hỏng thì KHÔNG lưu thử (không ghi giá trị đã sửa vào file thật), báo hỏng', async () => {
    const { fe, writes, disk } = rig();
    const r = await fxEditCheck(
      { edit: fe, open: async () => true, played: () => 3, pressUndo: () => {}, wait: () => new Promise((res) => setTimeout(res, 0)) },
      [{ skill: 'x', owner: 'kiem_tu', id: ID }],
    );
    expect(r.ok).toBe(false);
    expect(r.why).toContain('undo');
    expect(writes).toHaveLength(0);
    expect((disk[P] as typeof TL).events[0]!.alpha).toBe(0.8);
    expect(cur()[0]!.alpha).toBe(0.8);
  });

  it('bước Kiểm: chọn mẫu mesh có alpha; đổi → lặp → Ctrl+Z → lưu thử không ghi', async () => {
    const { fe, undo, writes } = rig();
    expect(fxEditSample([{ skill: 'x', owner: 'kiem_tu', id: ID }])).toMatchObject({ id: ID, idx: 0 });
    const r = await fxEditCheck(
      {
        edit: fe,
        open: async () => true,
        played: () => 3,
        pressUndo: () => {
          undo.seal();
          undo.undo();
        },
        wait: () => new Promise((res) => setTimeout(res, 0)),
      },
      [{ skill: 'x', owner: 'kiem_tu', id: ID }],
    );
    expect(r).toMatchObject({ ok: true, why: [] });
    expect(writes).toHaveLength(0);
    expect(cur()[0]!.alpha).toBe(0.8);
    expect(fe.sel).toBe(-1);
    expect(fe.previewOn).toBe(false);
  });
});
