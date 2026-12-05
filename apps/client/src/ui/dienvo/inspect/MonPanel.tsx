import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { GAME_CAMS, bodyRadius, gameCamDist, type GameCam } from '../../../game/dienvo/monLab';
import { atkCellText, type SweepRow } from '../../../game/dienvo/monSweep';
import { DvIco } from '../shell/Deco';
import { LabControls, sec } from './LabControls';
import { MonAttackPanel } from './MonAttackPanel';
import '../shell/clip.css';

const m2 = (v: number): string => `${v.toFixed(2).replace('.', ',')} m`;
const pct = (v: number): string => `${Math.round(v * 100)}%`;
const noName = (): string => '';

/** Lệch khung trúng lớn nhất (|ms|, có dấu) của các đòn đo được; '–' khi không đo được đòn nào / không có mốc. */
function skewOf(r: SweepRow): string {
  const xs = Object.values(r.atk).flatMap((a) => (a && a.skew !== null ? [a.skew] : []));
  if (!xs.length) return Object.keys(r.atk).length ? '·' : '–';
  const m = xs.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a));
  return `${m > 0 ? '+' : ''}${m}`;
}

/** Hàng ngắn của bảng duyệt (bảng đầy đủ: nút Chép bảng / `__dienvo.mon.markdown()`). */
function SweepTable({ rows }: { rows: readonly SweepRow[] }) {
  if (!rows.length) return null;
  return (
    <div className="dv-mon-tbl-w">
      <table className="dv-mon-tbl" data-testid="dienvo-mon-table">
        <thead>
          <tr>
            <th>{t('dienvo.mon.col_id')}</th>
            <th>{t('dienvo.mon.col_h')}</th>
            <th>{t('dienvo.mon.col_frame')}</th>
            <th>{t('dienvo.mon.col_clips')}</th>
            <th title={t('dienvo.mon.col_atk_hint')}>{t('dienvo.mon.col_atk')}</th>
            <th>{t('dienvo.mon.col_flags')}</th>
            <th>{t('dienvo.mon.col_err')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.kind}:${r.id}`} data-ok={r.loaded && !r.errors.length} title={r.why || (r.missing.length ? `${t('dienvo.mon.missing')} ${r.missing.join(', ')}` : '')}>
              <td>
                <code>{r.id}</code>
              </td>
              <td>{r.loaded ? r.top.toFixed(2).replace('.', ',') : `✗ ${r.why}`}</td>
              <td data-tone={r.fits.horde === false ? 'over' : ''}>{r.fits.horde === undefined ? '–' : r.fits.horde ? '✓' : '✗'}</td>
              <td>{r.block ? t('dienvo.mon.block_s') : `${r.clips}${r.missing.length ? ` −${r.missing.length}` : ''}`}</td>
              <td title={`${t('dienvo.mon.atk.kind_basic')}: ${atkCellText(r.atk.basic)} · ${t('dienvo.mon.atk.kind_special')}: ${atkCellText(r.atk.special)}`}>{skewOf(r)}</td>
              <td data-tone={r.flags.length ? 'flag' : ''} data-testid={r.flags.length ? 'dienvo-mon-flag' : undefined}>
                {r.flags.map((f) => t(`dienvo.mon.flag.${f}`)).join(' · ')}
              </td>
              <td data-tone={r.errors.length ? 'over' : ''}>{r.errors.length}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Nút "Mở tất cả": duyệt MỌI quái + MỌI Ải Chủ (`ctx.mon.sweep()`), tiến độ, Dừng, tóm tắt, bảng ngắn, Chép bảng (markdown đầy đủ). */
function SweepBlock({ ctx, total }: { ctx: DienVoCtx; total: number }) {
  const api = ctx.mon;
  const run = api.run;
  const s = api.summary();
  const [copied, setCopied] = useState(false);
  const copy = (): void => {
    void navigator.clipboard?.writeText(api.markdown()).then(() => setCopied(true));
  };
  return (
    <div className="dv-mon-sweep" data-testid="dienvo-mon-sweep">
      <div className="dv-clip-row">
        {run.running ? (
          <>
            <span className="dv-mon-prog" data-testid="dienvo-mon-prog">
              {t('dienvo.mon.sweep_prog', { i: run.i, n: run.n, id: run.cur })}
            </span>
            <button type="button" className="dv-tl-btn" onClick={() => api.stop()} data-testid="dienvo-mon-stop">
              {t('dienvo.mon.stop')}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="dv-tl-btn" onClick={() => void api.sweep()} data-testid="dienvo-mon-all" title={t('dienvo.mon.all_hint')}>
              {t('dienvo.mon.all', { n: total || '…' })}
            </button>
            {api.rows.length > 0 && (
              <button type="button" className="dv-tl-btn" onClick={copy} data-testid="dienvo-mon-copy">
                {copied ? t('dienvo.mon.copied') : t('dienvo.mon.copy')}
              </button>
            )}
          </>
        )}
      </div>
      {api.rows.length > 0 && (
        <p className="dv-mon-sum" data-testid="dienvo-mon-sum" data-errors={s.errors} data-loaded={s.loaded} data-total={s.total}>
          {t('dienvo.mon.sum', { loaded: s.loaded, total: s.total, block: s.block, err: s.errors, over: s.over.horde, miss: s.missing })}
        </p>
      )}
      {api.rows.length > 0 && (
        <p className="dv-mon-sum" data-testid="dienvo-mon-sum-atk" data-attacks={s.attacks} data-skew={s.flags.skew} data-size={s.flags.size}>
          {t('dienvo.mon.sum_atk', { atk: s.attacks, h: s.harmless, skew: s.flags.skew, ms: s.skewMax, size: s.flags.size, clip: s.flags.clip })}
        </p>
      )}
      {api.rows.length > 0 &&
        (['horde', 'action'] as const).map((c) =>
          s.overIds[c].length ? (
            <p key={c} className="dv-mon-warn dv-mon-over" data-testid={`dienvo-mon-over-${c}`} data-n={s.overIds[c].length}>
              {t('dienvo.mon.over_list', { cam: t(`dienvo.mon.cam.${c}`, { m: gameCamDist(c) }), n: s.overIds[c].length })} <code>{s.overIds[c].join(', ')}</code>
            </p>
          ) : null,
        )}
      <SweepTable rows={api.rows} />
    </div>
  );
}

/**
 * Thanh tra mô-đun Quái (DV2-4a, theo concept 4): danh sách clip THẬT của model (▶ phát, ⟳ = clip lặp, độ dài), clip chuẩn còn thiếu, chiều phát/hòa/
 * mốc trúng (dùng chung `LabControls` với clip nhân vật), số đo từ hộp bao thật, khung camera game (Biển Quái 26 m · Chơi tay 12 m · Phát lại 20 m)
 * và nút "Mở tất cả". Logic ở game/dienvo/monLab.ts + monApi.ts.
 */
export function MonPanel({ ctx }: { ctx: DienVoCtx }) {
  const v = ctx.viewer;
  const api = ctx.mon;
  const [, bump] = useState(0);
  // mục của Thư viện mô-đun Quái = mọi quái + mọi Ải Chủ (cùng danh sách `sweepEntries`)
  const total = ctx.lib.monster.reduce((n, g) => n + g.items.length, 0);
  useEffect(() => {
    const f = (): void => bump((n) => n + 1);
    const offs = [v?.onChange(f), api.onChange(f), api.hordeCtl?.onChange(f)];
    // nạp model + đo hộp bao xong ở khung sau: làm mới nhẹ
    const id = window.setInterval(f, 300);
    return () => {
      window.clearInterval(id);
      for (const o of offs) o?.();
    };
  }, [v, api]);
  if (!v) return <p className="dv-hint">{t('dienvo.mon.no_soi')}</p>;
  const b = v.active && (v.shown.kind === 'monster' || v.shown.kind === 'boss') ? v.monBench : null;
  if (!b) {
    return (
      <section className="dv-sec dv-ib" data-open="true" data-testid="dienvo-mon">
        <p className="dv-hint" data-testid="dienvo-mon-hint">
          {t('dienvo.mon.pick_hint')}
        </p>
        <SweepBlock ctx={ctx} total={total} />
      </section>
    );
  }
  const st = b.lab.state();
  const clips = b.clips();
  const size = b.size;
  const def = b.def;
  const missing = b.missing();
  const frame = v.frameView();
  const kind = def.boss ? 'boss' : def.elite ? 'elite' : 'normal';
  return (
    <section className="dv-sec dv-ib" data-open="true" data-testid="dienvo-mon" data-id={b.id} data-rigged={b.rigged} data-measured={!!size}>
      <div className="dv-mon-card">
        <span className="dv-mon-ico" aria-hidden="true">
          <DvIco name="beast" size={22} />
        </span>
        <span className="dv-mon-who">
          <b>{t(`mon.${def.id}`)}</b>
          <small>
            {t(`dienvo.mon.kind.${kind}`)} · <code>{def.model}</code> · ×{def.scale}
            {def.hover ? ` · ${t('dienvo.mon.hover', { m: m2(def.hover) })}` : ''}
          </small>
        </span>
        <span className="dv-mon-rig" data-rigged={b.rigged} data-testid="dienvo-mon-rig">
          {!b.ready ? t('dienvo.anim.loading') : b.rigged ? t('dienvo.mon.rigged') : t('dienvo.mon.block')}
        </span>
      </div>

      <h4 className="dv-clip-h">
        <DvIco name="film" size={14} /> {t('dienvo.mon.anim')}
      </h4>
      {!b.ready ? (
        <p className="dv-hint">{t('dienvo.anim.loading')}</p>
      ) : !b.rigged ? (
        <p className="dv-hint" data-testid="dienvo-mon-noclips">
          {t('dienvo.mon.no_clips')}
        </p>
      ) : (
        <ul className="dv-mon-clips" data-testid="dienvo-mon-clips">
          {clips.map((c) => {
            const on = c.name === st.clip;
            return (
              <li key={c.name} data-on={on}>
                <button type="button" className="dv-mon-clip" aria-pressed={on} onClick={() => v.playMon(c.name)} data-testid={`dienvo-mon-clip-${c.name}`} title={c.roles.join(', ')}>
                  <span className="dv-mon-cn">{c.name}</span>
                  <small className="dv-mon-roles">{c.roles.join(' · ')}</small>
                  <span className="dv-mon-play" aria-hidden="true">
                    <DvIco name="play" size={12} />
                  </span>
                  <span className="dv-mon-loop" aria-hidden="true" data-on={c.loop}>
                    <DvIco name="loop" size={12} />
                  </span>
                  <span className="dv-mon-dur">{`${sec(c.dur)} s`}</span>
                  <span className="dv-mon-hit" title={c.hits.length ? t('dienvo.anim.legend_hit') : undefined}>{c.hits.length ? '◆' : ''}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {b.rigged && missing.length > 0 && (
        <p className="dv-mon-warn" data-testid="dienvo-mon-missing">
          {t('dienvo.mon.missing')} {missing.join(', ')}
        </p>
      )}
      {b.rigged && <LabControls lab={b.lab} clips={clips.map((c) => c.name)} name={noName} tid="mon" noMarks={t('dienvo.mon.no_marks')} />}

      <MonAttackPanel ctx={ctx} v={v} />

      <h4 className="dv-clip-h">
        <DvIco name="probe" size={14} /> {t('dienvo.mon.size')}
      </h4>
      {size ? (
        <dl className="dv-mon-size" data-testid="dienvo-mon-size" data-top={size.top} data-height={size.height}>
          <dt>{t('dienvo.mon.top')}</dt>
          <dd>{m2(size.top)}</dd>
          <dt>{t('dienvo.mon.height')}</dt>
          <dd>{m2(size.height)}</dd>
          <dt>{t('dienvo.mon.width')}</dt>
          <dd>{`${m2(size.width)} × ${m2(size.depth)}`}</dd>
          <dt>{t('dienvo.mon.radius')}</dt>
          <dd>{m2(size.radius)}</dd>
          <dt>{t('dienvo.mon.body_r')}</dt>
          <dd>{m2(bodyRadius(def))}</dd>
        </dl>
      ) : (
        <p className="dv-hint">{t('dienvo.mon.measuring')}</p>
      )}
      <div className="dv-clip-row">
        <button type="button" className="dv-tl-btn" onClick={() => v.remeasure()} data-testid="dienvo-mon-measure" title={t('dienvo.mon.measure_hint')}>
          {t('dienvo.mon.measure')}
        </button>
      </div>

      <h4 className="dv-clip-h">
        <DvIco name="camera" size={14} /> {t('dienvo.mon.frame')}
      </h4>
      <div className="dv-clip-row" role="group" aria-label={t('dienvo.mon.frame')}>
        <button type="button" className="dv-tl-btn" aria-pressed={v.frameOn} onClick={() => v.setFrame(!v.frameOn)} data-testid="dienvo-mon-frame">
          {v.frameOn ? t('dienvo.mon.frame_on') : t('dienvo.mon.frame_off')}
        </button>
        {GAME_CAMS.map((c: GameCam) => (
          <button key={c} type="button" className="dv-tl-btn" aria-pressed={v.frameCam === c} onClick={() => v.setFrame(true, c)} data-testid={`dienvo-mon-cam-${c}`}>
            {t(`dienvo.mon.cam.${c}`, { m: gameCamDist(c) })}
          </button>
        ))}
      </div>
      <ul className="dv-mon-fits" data-testid="dienvo-mon-fits">
        {GAME_CAMS.map((c) => {
          const f = b.fits[c];
          return (
            <li key={c} data-fits={f ? f.fits : ''} data-testid={`dienvo-mon-fit-${c}`}>
              <span>{t(`dienvo.mon.cam.${c}`, { m: b.dists[c] ?? gameCamDist(c) })}</span>
              <b>{!f ? '–' : f.fits ? t('dienvo.mon.fits', { p: pct(f.fill) }) : t('dienvo.mon.over', { p: pct(f.fill) })}</b>
            </li>
          );
        })}
      </ul>
      {frame && frame.fits === false && (
        <p className="dv-mon-warn" data-testid="dienvo-mon-overflow">
          {t('dienvo.mon.overflow', { cam: t(`dienvo.mon.cam.${frame.cam}`, { m: frame.dist }) })}
        </p>
      )}
      <p className="dv-hint">{t('dienvo.mon.frame_note')}</p>

      <h4 className="dv-clip-h">
        <DvIco name="list" size={14} /> {t('dienvo.mon.sweep')}
      </h4>
      <SweepBlock ctx={ctx} total={total} />
    </section>
  );
}
