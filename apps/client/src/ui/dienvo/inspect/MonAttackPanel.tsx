import { useState } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { ATK_KINDS, HIT_SKEW_MS, type AtkKind } from '../../../game/dienvo/monAttack';
import { FEEL_DEFAULT, FEEL_PARTS, type FeelTarget } from '../../../game/dienvo/monFeel';
import { G1_GATE, MON_HORDE_SIZES } from '../../../game/dienvo/monHorde';
import { fmtSkew, type StrikeResult } from '../../../game/dienvo/monStrike';
import type { DvViewer } from '../../../game/dienvo/viewer';
import { DvIco } from '../shell/Deco';
import { NumField } from './controls';
import '../shell/clip.css';

const ms = (s: number | null): string => (s === null || s < 0 ? '–' : `${Math.round(s * 1000)} ms`);
const m2 = (v: number): string => `${v.toFixed(2).replace('.', ',')} m`;
const deg = (rad: number): string => `${Math.round((rad * 180) / Math.PI)}°`;
const isBad = (v: number | null): boolean => v !== null && Math.abs(v) > HIT_SKEW_MS;

/** Ba mốc + độ lệch + vùng thật của lần đánh vừa xong. */
function StrikeReadout({ r }: { r: StrikeResult }) {
  const z = r.zone;
  return (
    <dl className="dv-mon-size dv-mon-atk" data-testid="dienvo-mon-atk-result" data-dmg={r.dmg} data-hit={r.hit ?? ''} data-tele={r.tele ?? ''} data-skew={r.skewHit ?? ''}>
      <dt>{t('dienvo.mon.atk.hit')}</dt>
      <dd>{r.hit === null ? t('dienvo.mon.no_marks') : ms(r.hit)}</dd>
      <dt>{t('dienvo.mon.atk.dmg')}</dt>
      <dd>{ms(r.dmg)}</dd>
      <dt>{t('dienvo.mon.atk.tele')}</dt>
      <dd>{r.teleSec === null ? t('dienvo.mon.atk.no_tele') : ms(r.tele ?? r.teleSec)}</dd>
      <dt>{t('dienvo.mon.atk.skew_hit')}</dt>
      <dd data-tone={isBad(r.skewHit) ? 'warn' : r.skewHit === null ? '' : 'ok'} data-testid="dienvo-mon-atk-skew">
        {r.skewHit === null ? '–' : fmtSkew(r.skewHit)}
      </dd>
      {r.skewTele !== null && (
        <>
          <dt>{t('dienvo.mon.atk.skew_tele')}</dt>
          <dd data-tone={isBad(r.skewTele) ? 'warn' : 'ok'}>{fmtSkew(r.skewTele)}</dd>
        </>
      )}
      <dt>{t('dienvo.mon.atk.zone')}</dt>
      <dd>
        {z
          ? t(z.arc >= Math.PI * 2 - 1e-3 ? 'dienvo.mon.atk.zone_ring' : 'dienvo.mon.atk.zone_fan', { at: t(`dienvo.mon.atk.at.${z.at}`), r: m2(z.r), a: deg(z.arc) })
          : '–'}
      </dd>
      {r.clip && (
        <>
          <dt>{t('dienvo.mon.atk.clip')}</dt>
          <dd>
            <code>{r.clip.clip}</code> · {t(`dienvo.mon.atk.move.${r.clip.move}`)} · ×{r.clip.rate.toFixed(2).replace('.', ',')}
          </dd>
        </>
      )}
    </dl>
  );
}

/** Nút "Đánh" (to như concept 4) + chọn đòn + kết quả. */
export function StrikeBlock({ v }: { v: DvViewer }) {
  const s = v.monStrike;
  if (!s) return null;
  const st = s.state();
  const r = st.result;
  return (
    <div className="dv-mon-strike-w" data-testid="dienvo-mon-atk" data-running={st.running} data-kind={st.kind}>
      <div className="dv-clip-row" role="group" aria-label={t('dienvo.mon.atk.kind')}>
        {ATK_KINDS.map((k: AtkKind) => (
          <button key={k} type="button" className="dv-tl-btn" aria-pressed={st.kind === k} disabled={!st.can[k]} onClick={() => s.setKind(k)} data-testid={`dienvo-mon-atk-kind-${k}`}>
            {t(`dienvo.mon.atk.kind_${k}`)}
          </button>
        ))}
      </div>
      <button type="button" className="dv-mon-strike" disabled={st.running || !st.can[st.kind]} onClick={() => void v.fireStrike()} data-testid="dienvo-mon-atk-fire" title={t('dienvo.mon.atk.fire_hint')}>
        <DvIco name="sword" size={22} />
        <span>{st.running ? t('dienvo.mon.atk.firing') : t('dienvo.mon.atk.fire')}</span>
      </button>
      {st.error && (
        <p className="dv-mon-warn" data-testid="dienvo-mon-atk-error">
          {st.error === 'no-attack' ? t('dienvo.mon.atk.no_attack') : st.error}
        </p>
      )}
      {r && <StrikeReadout r={r} />}
      <p className="dv-hint">{t('dienvo.mon.atk.note', { ms: HIT_SKEW_MS })}</p>
    </div>
  );
}

/** Thử cảm giác trúng đòn: đích (quái / hình nộm), từng phần, giá trị thử (khựng, nặng, chí mạng, hệ số đẩy). */
function FeelBlock({ v }: { v: DvViewer }) {
  const [target, setTarget] = useState<FeelTarget>('mon');
  const [, bump] = useState(0);
  const o = v.feelOpts;
  const set = (p: Partial<typeof o>): void => {
    v.feelOpts = { ...o, ...p };
    bump((n) => n + 1);
  };
  return (
    <div className="dv-mon-feel" data-testid="dienvo-mon-feel" data-target={target}>
      <div className="dv-clip-row" role="group" aria-label={t('dienvo.mon.feel.target')}>
        <small>{t('dienvo.mon.feel.target')}</small>
        {(['mon', 'dummy'] as const).map((k) => (
          <button key={k} type="button" className="dv-tl-btn" aria-pressed={target === k} onClick={() => setTarget(k)} data-testid={`dienvo-mon-feel-on-${k}`}>
            {t(`dienvo.mon.feel.on_${k}`)}
          </button>
        ))}
      </div>
      <div className="dv-clip-row" role="group" aria-label={t('dienvo.mon.feel.title')}>
        {FEEL_PARTS.map((p) => (
          <button key={p} type="button" className="dv-tl-btn" data-part={p} onClick={() => v.feel(target, p)} data-testid={`dienvo-mon-feel-${p}`} title={t(`dienvo.mon.feel.hint_${p}`)}>
            {t(`dienvo.mon.feel.${p}`)}
          </button>
        ))}
      </div>
      <div className="dv-k" data-kind="num" data-testid="dienvo-mon-feel-stop">
        <NumField spec={{ v: FEEL_DEFAULT.stop, min: 0, max: 0.3, step: 0.01, unit: 's' }} value={o.stop} onEdit={(x) => set({ stop: x })} onCommit={() => undefined} label={t('dienvo.mon.feel.stop_s')} id="dv-mon-feel-stop" />
      </div>
      <div className="dv-k" data-kind="num" data-testid="dienvo-mon-feel-mass">
        <NumField spec={{ v: FEEL_DEFAULT.mass, min: 0.15, max: 1, step: 0.05 }} value={o.mass} onEdit={(x) => set({ mass: x })} onCommit={() => undefined} label={t('dienvo.mon.feel.mass')} id="dv-mon-feel-mass" />
      </div>
      <div className="dv-clip-row">
        <label>
          <input type="checkbox" checked={o.heavy} onChange={(e) => set({ heavy: e.target.checked })} data-testid="dienvo-mon-feel-heavy" /> {t('dienvo.mon.feel.heavy')}
        </label>
        <label>
          <input type="checkbox" checked={o.crit} onChange={(e) => set({ crit: e.target.checked })} data-testid="dienvo-mon-feel-crit" /> {t('dienvo.mon.feel.crit')}
        </label>
      </div>
      <p className="dv-hint">{t('dienvo.mon.feel.note')}</p>
    </div>
  );
}

/** Bầy Biển Quái của quái đang soi + số đo G1 ngay trong phòng (qua bộ đo). */
function HordeBlock({ ctx }: { ctx: DienVoCtx }) {
  const h = ctx.mon.hordeCtl;
  if (!h) return null;
  const r = h.result;
  const g = r ? G1_GATE[r.view] : G1_GATE.desktop;
  const mark = (ok: boolean | null): string => (ok === null ? '–' : ok ? '✓' : '✗');
  return (
    <div className="dv-mon-horde" data-testid="dienvo-mon-horde" data-n={h.n}>
      <div className="dv-clip-row" role="group" aria-label={t('dienvo.mon.horde.size')}>
        <small>{t('dienvo.mon.horde.size')}</small>
        {MON_HORDE_SIZES.map((n) => (
          <button key={n} type="button" className="dv-tl-btn" aria-pressed={h.n === n} disabled={h.loading} onClick={() => void h.spawn(n)} data-testid={`dienvo-mon-horde-${n}`}>
            {n === 0 ? t('dienvo.mon.horde.off') : String(n)}
          </button>
        ))}
        <button type="button" className="dv-tl-btn" disabled={h.measuring || h.n === 0} onClick={() => void h.measure()} data-testid="dienvo-mon-horde-g1">
          {h.measuring ? t('dienvo.mon.horde.measuring') : t('dienvo.mon.horde.measure')}
        </button>
      </div>
      {h.loading && <p className="dv-hint">{t('dienvo.crowd.loading')}</p>}
      {h.error && (
        <p className="dv-mon-warn" data-testid="dienvo-mon-horde-error">
          {h.error}
        </p>
      )}
      {r && (
        <table className="dv-mon-tbl dv-mon-g1" data-testid="dienvo-mon-g1" data-ok={r.ok}>
          <thead>
            <tr>
              <th>{t('dienvo.mon.horde.col_k')}</th>
              <th>{t('dienvo.mon.horde.col_v')}</th>
              <th>{t('dienvo.mon.horde.col_gate')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            <tr data-ok={r.pass.crowd}>
              <td>{t('dienvo.mon.horde.k_crowd')}</td>
              <td>{r.crowd}</td>
              <td>{`≥ ${g.crowd}`}</td>
              <td>{mark(r.pass.crowd)}</td>
            </tr>
            <tr data-ok={r.pass.draw ?? ''}>
              <td>{t('dienvo.mon.horde.k_draw')}</td>
              <td>{`${r.drawP95} (max ${r.drawMax})`}</td>
              <td>{r.view === 'desktop' ? `< ${G1_GATE.desktop.draw}` : '–'}</td>
              <td>{mark(r.pass.draw)}</td>
            </tr>
            <tr data-ok={r.pass.cpu}>
              <td>{t('dienvo.mon.horde.k_cpu')}</td>
              <td>{`${r.cpuP95.toFixed(2).replace('.', ',')} ms (tb ${r.cpuAvg.toFixed(2).replace('.', ',')})`}</td>
              <td>{`< ${g.cpuMs} ms`}</td>
              <td>{mark(r.pass.cpu)}</td>
            </tr>
          </tbody>
          <caption>{t(r.ok ? 'dienvo.mon.horde.pass' : 'dienvo.mon.horde.fail', { view: t(r.view === 'phone' ? 'dienvo.mon.horde.view_phone' : 'dienvo.mon.horde.view_desktop'), frames: r.frames, mon: r.mon })}</caption>
        </table>
      )}
      <div className="dv-clip-row">
        <button type="button" className="dv-tl-btn" onClick={() => ctx.field.set('horde')} data-testid="dienvo-mon-horde-real" title={t('dienvo.mon.horde.real_hint')}>
          {t('dienvo.mon.horde.real')}
        </button>
      </div>
      <p className="dv-hint">{t('dienvo.mon.horde.note')}</p>
    </div>
  );
}

/** Ba mục DV2-4b của Thanh tra mô-đun Quái: Đánh (đòn + vạch báo + vùng thật + độ lệch), Cảm giác trúng đòn, Bầy Biển Quái (+ G1). */
export function MonAttackPanel({ ctx, v }: { ctx: DienVoCtx; v: DvViewer }) {
  return (
    <>
      <h4 className="dv-clip-h">
        <DvIco name="sword" size={14} /> {t('dienvo.mon.atk.title')}
      </h4>
      <StrikeBlock v={v} />
      <h4 className="dv-clip-h">
        <DvIco name="hit" size={14} /> {t('dienvo.mon.feel.title')}
      </h4>
      <FeelBlock v={v} />
      <h4 className="dv-clip-h">
        <DvIco name="beast" size={14} /> {t('dienvo.mon.horde.title')}
      </h4>
      <HordeBlock ctx={ctx} />
    </>
  );
}
