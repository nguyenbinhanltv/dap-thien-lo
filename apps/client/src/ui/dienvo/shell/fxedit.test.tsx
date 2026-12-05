import fs from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { FX_TIMELINE } from '@dtl/content';
import type { HotResult } from '@dtl/content/hot';
import type { FxTimeline } from '@dtl/shared';
import { DvFxEdit } from '../../../game/dienvo/fxEdit';
import { eventRows } from '../../../game/dienvo/fxEditData';
import { LiveData } from '../../../game/dienvo/liveData';
import { UndoStack } from '../../../game/dienvo/undo';
import { Transport } from '../../../game/dienvo/transport';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import type { DvFxBench } from '../../../game/dienvo/fxbench';
import { TimelineDock } from './TimelineDock';
import { FxEventPanel } from '../inspect/FxEventPanel';

const ID = 'dv_test_fxedit_ui';
const TL = {
  skill: ID,
  palette: 'kiem',
  events: [
    { type: 'mesh', t: 0, shape: 'ring', anchor: 'self', dur: 0.4, scale: 2, alpha: 0.8, tone: 'rim', billboard: true },
    { type: 'flash', t: 0.05, amount: 0.2 },
  ],
};

const css = fs.readFileSync(new URL('./fxedit.css', import.meta.url), 'utf8');

const setup = () => {
  FX_TIMELINE.set(ID, JSON.parse(JSON.stringify(TL)) as FxTimeline);
  const live = new LiveData({ read: async () => JSON.parse(JSON.stringify(TL)) as unknown, write: async () => ({ ok: true, unchanged: true }) }, (path): HotResult => ({ ok: true, kind: 'fx', path }));
  const span = { a: 0.1, b: 0.9 };
  const fe = new DvFxEdit(live, new UndoStack(), { tlId: ID, active: true, replan: () => {}, setSpan: () => {}, fire: () => {}, spanFor: () => span });
  fe.bind(ID);
  const rows = eventRows(FX_TIMELINE.get(ID)!.events, [0.5], 2).map((r) => ({ ...r }));
  const plan = { id: ID, rows, dur: 2 };
  const fx = { active: true, mode: 'fx', plan, span: null, onChange: () => () => {} } as unknown as DvFxBench;
  const eng = { timeScale: 1, stepLeft: 0 } as unknown as ConstructorParameters<typeof Transport>[0];
  const viewer = { active: true, track: () => ({ kind: 'skill', dur: 2, t: 0, rows, active: '', scrub: true, edit: true, span: null }) };
  const ctx = { time: new Transport(eng, null), act: null, viewer, fx, fxEdit: fe } as unknown as DienVoCtx;
  return { fe, ctx };
};

afterEach(() => void FX_TIMELINE.delete(ID));

describe('bộ chỉnh sự kiện FX: Thanh thời gian + Thanh tra (DV2-3b)', () => {
  it('track = mỗi sự kiện thật: mắt/solo/khóa, thanh chính kéo được hai mép, chọn = viền kim; nút tắt hiệu ứng màn hình', () => {
    const { fe, ctx } = setup();
    fe.select(0);
    fe.eye(1);
    const html = renderToStaticMarkup(<TimelineDock ctx={ctx} />);
    for (const i of [0, 1]) for (const k of ['row', 'eye', 'solo', 'lock', 'pick', 'bar']) expect(html).toContain(`data-testid="dienvo-fe-${k}-${i}"`);
    expect(html).toContain('data-testid="dienvo-fe-screen"');
    expect(html.match(/data-edge="(start|end)"/g)?.length).toBe(4);
    expect(html).toContain('data-sel="true" data-off="false" data-lock="false" data-skip="false" data-idx="0"');
    expect(html).toMatch(/data-off="true" data-lock="false" data-skip="false" data-idx="1"/);
  });

  it('Thanh tra mục Sự kiện: thẻ loại/track/thời điểm, Cỡ/Thời lượng/Cường độ, ô màu chỉ tầng bảng màu nhánh, tùy chọn, Xem trước đoạn, Lưu', () => {
    const { fe, ctx } = setup();
    expect(renderToStaticMarkup(<FxEventPanel ctx={ctx} />)).toContain('data-sel="-1"');
    fe.select(0);
    const html = renderToStaticMarkup(<FxEventPanel ctx={ctx} />);
    for (const id of ['dienvo-fe-card', 'dienvo-fe-at', 'dienvo-fe-tones', 'dienvo-fe-preview', 'dienvo-fe-save']) expect(html).toContain(`data-testid="${id}"`);
    for (const k of ['scale', 'dur', 'alpha', 't', 'billboard']) expect(html).toContain(`data-knob="fx0/${k}"`);
    for (const k of ['core', 'body', 'rim', 'accent', 'shadow']) expect(html).toContain(`data-testid="dienvo-fe-tone-${k}"`);
    expect(html).not.toMatch(/type="color"/);
  });

  it('CSS: chỉ token --u-tm-*/--dv-*, chữ ≥ 12 px', () => {
    for (const v of css.match(/var\(--[a-z0-9_-]+/g) ?? []) expect(v).toMatch(/^var\(--(u-tm-|dv-)/);
    for (const px of css.match(/font-size: (\d+)px/g) ?? []) expect(Number(px.replace(/\D/g, ''))).toBeGreaterThanOrEqual(12);
    expect(css).not.toMatch(/#[0-9a-f]{3,6}\b|rgb\(/i);
  });
});
