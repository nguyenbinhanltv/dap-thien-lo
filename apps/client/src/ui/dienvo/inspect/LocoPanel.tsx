import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { DIGEST_ROWS, type DvLoco, type LocoRun } from '../../../game/dienvo/locomotion';
import { JadeSwitch } from '../../u2/tm';
import './loco.css';

/** Theo dõi phòng di chuyển (đổi trạng thái) + làm mới tiến độ 4 lần/giây khi đang chạy. */
function useLoco(L: DvLoco | null): void {
  const [, bump] = useState(0);
  useEffect(() => L?.onChange(() => bump((n) => n + 1)), [L]);
  useEffect(() => {
    if (!L?.busy) return;
    const id = window.setInterval(() => bump((n) => n + 1), 250);
    return () => window.clearInterval(id);
  }, [L, L?.busy]);
}

const runName = (r: LocoRun): string => t(`dienvo.loco.s.${r.id}`);

/** Chép văn bản; bị chặn thì false. */
async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Mục "Phòng di chuyển" của Thanh tra mô-đun Nhân vật (DV2-2c): chọn kịch bản lái tự động, Chạy / Chạy cả bộ / A/B (khe A/B của Bộ chỉnh), ghim A,
 * khung nhỏ bên hông, tờ ảnh bên hông; bảng tóm tắt A | B. Đồ thị A/B nằm ở dải dưới ô sân (LocoStage). Logic: game/dienvo/locomotion.ts.
 */
export function LocoPanel({ ctx }: { ctx: DienVoCtx }) {
  const L = ctx.loco;
  useLoco(L);
  const [pick, setPick] = useState('straight');
  const [msg, setMsg] = useState('');
  const [png, setPng] = useState<string | null>(null);
  if (!L) {
    return (
      <section className="dv-sec dv-ib" data-open="true" data-testid="dienvo-loco">
        <h4 className="dv-clip-h">{t('dienvo.loco.title')}</h4>
        <p className="dv-hint" data-testid="dienvo-loco-off">
          {t('dienvo.loco.need_action')}
        </p>
      </section>
    );
  }
  const scripts = L.scripts();
  const id = scripts.some((s) => s.id === pick) ? pick : (scripts[0]?.id ?? 'straight');
  const hasAb = !!(ctx.presets.ab.A && ctx.presets.ab.B);
  const go = (f: () => Promise<unknown>): void => {
    setMsg('');
    void f().catch((e: unknown) => setMsg(t('dienvo.loco.error', { msg: e instanceof Error ? e.message : String(e) })));
  };
  const p = L.progress;
  const all = L.horde ? 'horde' : 'all';
  return (
    <section className="dv-sec dv-ib" data-open="true" data-testid="dienvo-loco" data-busy={L.busy}>
      <h4 className="dv-clip-h">{t('dienvo.loco.title')}</h4>
      <div className="dv-panel dv-loco">
        <div className="dv-loco-list" role="radiogroup" aria-label={t('dienvo.loco.script')} data-testid="dienvo-loco-list">
          {scripts.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              className="dv-tl-btn"
              aria-checked={s.id === id}
              disabled={L.busy}
              onClick={() => setPick(s.id)}
              title={t(`dienvo.loco.d.${s.id}`)}
              data-testid={`dienvo-loco-s-${s.id}`}
            >
              {t(`dienvo.loco.s.${s.id}`)}
            </button>
          ))}
        </div>
        <div className="dv-clip-row">
          <button type="button" className="dv-tl-btn" disabled={L.busy} onClick={() => go(() => L.run(id))} data-testid="dienvo-loco-run">
            {t('dienvo.loco.run')}
          </button>
          <button type="button" className="dv-tl-btn" disabled={L.busy} onClick={() => go(() => L.runAll())} data-testid="dienvo-loco-all">
            {t('dienvo.loco.run_all', { n: scripts.length })}
          </button>
          <button
            type="button"
            className="dv-tl-btn"
            disabled={L.busy || !hasAb}
            title={hasAb ? '' : t('dienvo.loco.ab_need')}
            onClick={() => go(() => L.ab(id))}
            data-testid="dienvo-loco-ab"
          >
            {t('dienvo.loco.ab')}
          </button>
          <button type="button" className="dv-tl-btn" aria-pressed={L.pinned} onClick={() => L.pinA()} data-testid="dienvo-loco-pin">
            {t('dienvo.loco.pin')}
          </button>
        </div>
        <div className="dv-clip-row">
          <small>{t('dienvo.loco.pip')}</small>
          <JadeSwitch checked={ctx.side?.on ?? false} onChange={(e) => L.pip(e.currentTarget.checked)} aria-label={t('dienvo.loco.pip')} data-testid="dienvo-loco-pip" />
          <button
            type="button"
            className="dv-tl-btn"
            disabled={L.busy}
            onClick={() =>
              go(async () => {
                setPng(await L.sheet(id));
              })
            }
            data-testid="dienvo-loco-sheet"
          >
            {t('dienvo.loco.sheet')}
          </button>
          {png && (
            <a className="dv-loco-dl" href={png} download={`dienvo-side-${id}.png`} data-testid="dienvo-loco-sheet-dl">
              {t('dienvo.loco.sheet_dl')}
            </a>
          )}
        </div>
        {!hasAb && <p className="dv-hint">{t('dienvo.loco.ab_need')}</p>}
        {p && (
          <p className="dv-hint" role="status" data-testid="dienvo-loco-busy">
            {p.phase === 'settle' ? t('dienvo.loco.settle', { name: t(`dienvo.loco.s.${p.id}`) }) : t('dienvo.loco.busy', { name: t(`dienvo.loco.s.${p.id}`), f: p.frame, n: p.total })}
          </p>
        )}
        {(msg || L.error) && (
          <p className="dv-hint dv-loco-err" role="alert">
            {msg || t('dienvo.loco.error', { msg: L.error })}
          </p>
        )}
        {L.b ? (
          <>
            <table className="dv-loco-sum" data-testid="dienvo-loco-sum">
              <thead>
                <tr>
                  <th>{t('dienvo.loco.metric')}</th>
                  {L.a && (
                    <th>
                      <i className="dv-pr-ka" aria-hidden="true" /> A · {runName(L.a)}
                    </th>
                  )}
                  <th>
                    <i className="dv-pr-kb" aria-hidden="true" /> {L.b.slot || 'B'} · {runName(L.b)}
                  </th>
                </tr>
              </thead>
              <tbody>
                {DIGEST_ROWS.map((m) => (
                  <tr key={m.id} data-m={m.id}>
                    <th scope="row">{t(`dienvo.loco.m.${m.id}`)}</th>
                    {L.a && <td>{m.get(L.a.digest)}</td>}
                    <td>{m.get(L.b!.digest)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="dv-clip-row">
              <button
                type="button"
                className="dv-tl-btn"
                onClick={() => void copy(L.markdown()).then((ok) => setMsg(ok ? t('dienvo.inspect.copied') : t('dienvo.share.manual')))}
                data-testid="dienvo-loco-md"
              >
                {t('dienvo.loco.copy_md')}
              </button>
              <button type="button" className="dv-tl-btn" disabled={L.busy} onClick={() => L.clear()} data-testid="dienvo-loco-clear">
                {t('dienvo.loco.clear')}
              </button>
              <small className="dv-hint">{t('dienvo.loco.set_hint', { all: t(`dienvo.loco.s.${all}`) })}</small>
            </div>
          </>
        ) : (
          !L.busy && <p className="dv-hint">{t('dienvo.loco.empty')}</p>
        )}
      </div>
    </section>
  );
}
