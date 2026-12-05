import { useEffect, useMemo, useState } from 'react';
import { SKILL, t } from '@dtl/content';
import { validateFxTimeline } from '@dtl/shared';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import type { DvFxBench } from '../../../game/dienvo/fxbench';
import type { DvFxEdit, EvVal } from '../../../game/dienvo/fxEdit';
import { FX_TONES, type EvFieldSpec, type EvRole } from '../../../game/dienvo/fxEditData';
import { paletteOf } from '../../../render/vfx/palette';
import { BrushButton } from '../../u2/tm';
import { DvIco, eventIco } from '../shell/Deco';
import { KnobRow } from './controls';
import { hexOf } from './num';
import type { KnobSpec, KnobVal } from './source';
import '../shell/fxedit.css';

// Mục "Sự kiện" của Thanh tra mô-đun Chiêu (DV2-3b, concept dv2-2-vfx "Event"): tham số THẬT của sự kiện đang chọn trên Thanh thời gian, đọc từ JSON timeline
// (dữ liệu đang chạy = file + sửa sống). Thẻ sự kiện (loại, track, thời điểm, neo) · thanh Cỡ/Thời điểm/Thời lượng/Cường độ · trường phụ · Màu (tầng của bảng
// màu nhánh, không có màu tự do) · Tùy chọn (cờ bật/tắt) · Xem trước đoạn (lặp quanh sự kiện) · Lưu vào JSON. Mọi sửa qua `DvFxEdit` (JSON sống + hoàn tác).

const ROLES: readonly EvRole[] = ['size', 'time', 'dur', 'intensity'];
const sec = (v: number): string => v.toFixed(2).replace('.', ',');

function useFx(fe: DvFxEdit, fx: DvFxBench): void {
  const [, bump] = useState(0);
  useEffect(() => {
    const a = fe.on(() => bump((n) => n + 1));
    const b = fx.onChange(() => bump((n) => n + 1));
    return () => {
      a();
      b();
    };
  }, [fe, fx]);
}

/** Một trường sự kiện = một hàng núm chuẩn (chấm kim khi khác file trên đĩa, ↺ về giá trị trên đĩa). */
function FieldRow({ fe, idx, f, label }: { fe: DvFxEdit; idx: number; f: EvFieldSpec; label?: string }) {
  const v = fe.get(idx, f.key);
  if (v === undefined) return null;
  const disk = fe.diskValue(idx, f.key);
  const spec: KnobSpec = {
    v: (disk ?? v) as KnobVal,
    ...(f.min !== undefined ? { min: f.min } : {}),
    ...(f.max !== undefined ? { max: f.max } : {}),
    ...(f.step !== undefined ? { step: f.step } : {}),
    ...(f.unit ? { unit: f.unit } : {}),
    ...(f.options ? { options: f.options } : {}),
    kind: f.kind === 'tone' ? 'enum' : f.kind,
    ...(label ? { label } : {}),
  };
  const edit = (x: KnobVal): void => void fe.set(idx, f.key, x as EvVal);
  const reset = (): void => {
    if (disk !== undefined) void fe.set(idx, f.key, disk).then(() => fe.commit());
  };
  return <KnobRow group={`fx${idx}`} k={f.key} spec={spec} value={v as KnobVal} dirty={fe.dirty(idx, f.key)} onEdit={edit} onCommit={() => fe.commit()} onReset={reset} />;
}

/** Ô màu: các tầng của bảng màu nhánh (`render/vfx/palette.ts`); chỉ chọn trong đây. */
function ToneRow({ fe, idx, palette }: { fe: DvFxEdit; idx: number; palette: string | undefined }) {
  const v = fe.get(idx, 'tone');
  const pal = paletteOf(palette);
  const locked = fe.lock.has(idx);
  if (typeof v !== 'string') return null;
  return (
    <div className="dv-fe-tones" role="radiogroup" aria-label={t('dienvo.fxedit.color')} data-testid="dienvo-fe-tones" data-dirty={fe.dirty(idx, 'tone')}>
      {FX_TONES.map((k) => (
        <button
          key={k}
          type="button"
          role="radio"
          className="dv-fe-tone"
          aria-checked={v === k}
          aria-pressed={v === k}
          disabled={locked}
          title={`${t(`dienvo.fxedit.tone.${k}`)} ${hexOf(pal[k])}`}
          onClick={() => void fe.set(idx, 'tone', k).then(() => fe.commit())}
          data-testid={`dienvo-fe-tone-${k}`}
        >
          <i style={{ background: hexOf(pal[k]) }} aria-hidden="true" />
          {t(`dienvo.fxedit.tone.${k}`)}
        </button>
      ))}
    </div>
  );
}

/** Mục Sự kiện (chỉ khi Soi chiêu ở Phát FX). */
export function FxEventPanel({ ctx }: { ctx: DienVoCtx }) {
  const fe = ctx.fxEdit;
  const fx = ctx.fx;
  if (!fe || !fx) return null;
  return <FxEventBody fe={fe} fx={fx} />;
}

function FxEventBody({ fe, fx }: { fe: DvFxEdit; fx: DvFxBench }) {
  useFx(fe, fx);
  const [msg, setMsg] = useState('');
  const tl = fe.timeline();
  // kiểm luật timeline một lần mỗi phiên bản sửa (không mỗi lần vẽ lại khi playhead chạy); có cảnh báo thì chặn Lưu (fxEdit.save cũng chặn)
  const warn = useMemo(() => (tl ? validateFxTimeline(tl, () => true).slice(0, 4) : []), [tl, fe.ver]);
  if (!fx.active || fx.mode !== 'fx' || !fe.tlId) return null;
  const rows = fx.plan?.rows ?? [];
  const pos = rows.findIndex((r) => r.idx === fe.sel);
  const row = pos >= 0 ? rows[pos] : undefined;
  const ev = fe.event();
  const go = (d: number): void => {
    const next = rows[(pos + d + rows.length) % rows.length];
    if (next?.idx !== undefined) fe.select(next.idx);
  };
  const n = fe.changes();
  const save = (): void => {
    void fe.save().then((r) => setMsg(r.ok ? (r.unchanged ? t('dienvo.live.unchanged') : t('dienvo.live.saved', { file: `${fe.tlId}.json` })) : t('dienvo.live.err', { err: r.err ?? '' })));
  };
  const fields = ev ? fe.fields() : [];
  const role = (r: EvRole): EvFieldSpec | undefined => fields.find((f) => f.role === r);
  const rest = fields.filter((f) => !f.role && f.kind !== 'bool' && f.kind !== 'tone');
  const flags = fields.filter((f) => f.kind === 'bool');
  const pv = fe.sel >= 0 ? (fx.span ?? null) : null;
  const def = tl ? SKILL.get(tl.skill) : undefined;
  const palette = def?.method ?? tl?.palette;
  return (
    <section className="dv-group dv-fe" data-testid="dienvo-fe" data-sel={fe.sel} data-tl={fe.tlId}>
      <h4 className="dv-fe-h">
        <span>{t('dienvo.fxedit.title')}</span>
        <span className="dv-fe-nav">
          <button type="button" disabled={!rows.length} onClick={() => go(-1)} title={t('dienvo.fxedit.prev')} aria-label={t('dienvo.fxedit.prev')} data-testid="dienvo-fe-prev">
            ‹
          </button>
          <b>{row ? row.label : t('dienvo.fxedit.none')}</b>
          <button type="button" disabled={!rows.length} onClick={() => go(1)} title={t('dienvo.fxedit.next')} aria-label={t('dienvo.fxedit.next')} data-testid="dienvo-fe-next">
            ›
          </button>
        </span>
      </h4>
      {!ev || !row ? (
        <p className="dv-hint">{t('dienvo.fxedit.pick')}</p>
      ) : (
        <>
          <div className="dv-fe-card" data-testid="dienvo-fe-card">
            <span className="dv-fe-icon" aria-hidden="true">
              <DvIco name={eventIco(ev.type)} size={40} />
            </span>
            <dl className="dv-fe-meta">
              <dt>{t('dienvo.fxedit.type')}</dt>
              <dd>{row.label}</dd>
              <dt>{t('dienvo.fxedit.track')}</dt>
              <dd>{t('dienvo.fxedit.track_n', { n: pos + 1, i: fe.sel })}</dd>
              <dt>{t('dienvo.fxedit.at')}</dt>
              <dd data-testid="dienvo-fe-at">{t('dienvo.fxedit.at_v', { t: sec(row.t0), anchor: t(ev.from === 'start' ? 'dienvo.fxedit.from_start' : 'dienvo.fxedit.from_hit') })}</dd>
            </dl>
          </div>
          {fe.lock.has(fe.sel) && <p className="dv-hint">{t('dienvo.fxedit.locked')}</p>}
          {ROLES.map((r) => {
            const f = role(r);
            return f ? <FieldRow key={r} fe={fe} idx={fe.sel} f={f} label={`dienvo.fxedit.role.${r}`} /> : null;
          })}
          {rest.map((f) => (
            <FieldRow key={f.key} fe={fe} idx={fe.sel} f={f} />
          ))}
          {fields.some((f) => f.kind === 'tone') && (
            <>
              <h5 className="dv-fe-sub">{t('dienvo.fxedit.color')}</h5>
              <ToneRow fe={fe} idx={fe.sel} palette={palette} />
            </>
          )}
          {flags.length > 0 && (
            <>
              <h5 className="dv-fe-sub">{t('dienvo.fxedit.options')}</h5>
              {flags.map((f) => (
                <FieldRow key={f.key} fe={fe} idx={fe.sel} f={f} />
              ))}
            </>
          )}
          <h5 className="dv-fe-sub">{t('dienvo.fxedit.preview')}</h5>
          <div className="dv-fe-pv">
            <button type="button" className="dv-tl-sq" aria-pressed={fe.previewOn} onClick={() => fe.preview(true)} title={t('dienvo.fxedit.preview_on')} aria-label={t('dienvo.fxedit.preview_on')} data-testid="dienvo-fe-preview">
              <DvIco name="play" size={14} />
            </button>
            <button type="button" className="dv-tl-sq" disabled={!fe.previewOn} onClick={() => fe.preview(false)} title={t('dienvo.fxedit.preview_off')} aria-label={t('dienvo.fxedit.preview_off')} data-testid="dienvo-fe-preview-stop">
              <DvIco name="pause" size={14} />
            </button>
            <output data-testid="dienvo-fe-span-v">{pv ? t('dienvo.fxedit.span', { a: sec(pv.a), b: sec(pv.b) }) : t('dienvo.fxedit.span_off')}</output>
            <DvIco name="loop" size={15} />
          </div>
          {!pv && <p className="dv-hint">{t('dienvo.fxedit.preview_hint')}</p>}
        </>
      )}
      <div className="dv-fe-save" data-testid="dienvo-fe-save-row" data-n={n}>
        <BrushButton size="s" variant="gold" disabled={!n || warn.length > 0} onClick={save} title={warn.length > 0 ? t('dienvo.fxedit.save_blocked') : undefined} data-testid="dienvo-fe-save">
          {t('dienvo.live.save')}
        </BrushButton>
        <button type="button" className="dv-k-reset" disabled={!n} title={t('dienvo.live.revert')} aria-label={t('dienvo.live.revert')} onClick={() => fe.revert()} data-testid="dienvo-fe-revert">
          ↺
        </button>
        <span>{n ? t('dienvo.live.n', { n }) : t('dienvo.live.clean')}</span>
        {msg && <span role="status">{msg}</span>}
      </div>
      {n > 0 && <p className="dv-hint">{t('dienvo.fxedit.gen_hint')}</p>}
      {fe.err && <p className="dv-fe-err" role="alert">{fe.err}</p>}
      {warn.length > 0 && (
        <ul className="dv-fe-warn" aria-label={t('dienvo.fxedit.warn')} data-testid="dienvo-fe-warn">
          {warn.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
