import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import type { DienVoCtx } from '../../../game/dienvo/mount';
import { GAME_CAMS, type GameCam } from '../../../game/dienvo/monLab';
import { AHEAD_MAX, CAM_GROUP } from '../../../game/dienvo/camRoom';
import { InkRange } from '../../u2/tm';
import { tuneRegistry } from '../../../base/tune';
import './camlog.css';

const pct = (v: number): string => `${Math.round(v * 100)}`;
const deg = (rad: number): string => `${Math.round((rad * 180) / Math.PI)}`;
const r1 = (v: number): string => (Math.round(v * 10) / 10).toLocaleString('vi-VN');

/** Vẽ lại khi Soi đổi (lựa chọn, đo xong, khung) hoặc núm `cam.*` đổi. */
function useCamRoom(ctx: DienVoCtx): void {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = (): void => bump((n) => n + 1);
    const offV = ctx.viewer?.onChange(f);
    const offT = tuneRegistry?.on((g) => {
      if (g.startsWith('cam.')) f();
    });
    // đo hộp bao xong ở khung thứ 3 sau khi model hiện: làm mới nhẹ khi đang chờ đo
    const id = window.setInterval(f, 500);
    return () => {
      offV?.();
      offT?.();
      window.clearInterval(id);
    };
  }, [ctx]);
}

/**
 * Phòng camera (DV2-6b, mục "Camera game" của mô-đun Trận): khung camera game thật (Chơi tay / Biển Quái / Phát lại) trên sân Soi, bộ số gốc đang dùng
 * (núm `cam.action` / `cam.horde` / `cam.replay` + `cam.bossFrame` ở mục Núm), xem trước khung boss với quái đang soi (boss lệch xa), tràn khung trực tiếp.
 * Logic ở game/dienvo/camRoom.ts (`__dienvo.camRoom`); phép đo tràn khung là của mô-đun Quái (monLab.ts `frameFit`).
 */
export function CamRoomPanel({ ctx }: { ctx: DienVoCtx }) {
  useCamRoom(ctx);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!ctx.viewer) return <p className="dv-hint" data-testid="dienvo-camroom-off">{t('dienvo.camroom.off')}</p>;
  const s = ctx.camRoom.state();
  const pick = (on: boolean, cam?: GameCam): void => {
    setErr('');
    try {
      ctx.camRoom.frame(on, cam);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
  };
  const preview = async (): Promise<void> => {
    setBusy(true);
    setErr('');
    try {
      await ctx.camRoom.previewBoss({ cam: s.cam });
      // chọn quái đưa vỏ sang mô-đun Quái: phòng camera ở mô-đun Trận
      ctx.shell.setMod('battle');
      ctx.shell.openSec('cam');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    }
    setBusy(false);
  };
  return (
    <section className="dv-group dv-camroom" data-testid="dienvo-camroom" data-on={s.on} data-cam={s.cam} data-subject={s.subject ?? ''}>
      <div className="dv-row" role="group" aria-label={t('dienvo.camroom.title')}>
        <button type="button" className="dv-tl-btn" aria-pressed={s.on} onClick={() => pick(!s.on)} data-testid="dienvo-camroom-frame">
          {s.on ? t('dienvo.mon.frame_on') : t('dienvo.mon.frame_off')}
        </button>
        {GAME_CAMS.map((c) => (
          <button key={c} type="button" className="dv-tl-btn" aria-pressed={s.on && s.cam === c} onClick={() => pick(true, c)} data-testid={`dienvo-camroom-cam-${c}`}>
            {t(`dienvo.mon.cam.${c}`, { m: r1(s.baseDist[c]) })}
          </button>
        ))}
      </div>
      <table className="dv-camroom-base" data-testid="dienvo-camroom-base">
        <thead>
          <tr>
            <th />
            <th>{t('dienvo.camroom.dist')}</th>
            <th>{t('dienvo.camroom.pitch')}</th>
            <th>{t('dienvo.camroom.fov')}</th>
            <th>{t('dienvo.camroom.fit')}</th>
          </tr>
        </thead>
        <tbody>
          {GAME_CAMS.map((c) => {
            const b = s.base[c];
            const f = s.fits[c];
            return (
              <tr key={c} data-cam={c} data-fits={f ? f.fits : ''} aria-current={s.on && s.cam === c ? 'true' : undefined}>
                <th title={CAM_GROUP[c]}>{t(`dienvo.camroom.cam.${c}`)}</th>
                <td>{r1(b.dist)} m</td>
                <td>{deg(b.pitch)}°</td>
                <td>{Math.round(b.fov)}°</td>
                <td data-testid={`dienvo-camroom-fit-${c}`}>
                  {!f ? '–' : `${f.fits ? t('dienvo.mon.fits', { p: pct(f.fill) }) : t('dienvo.mon.over', { p: pct(f.fill) })} · ${r1(f.dist)} m`}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="dv-row dv-camroom-boss">
        <label htmlFor="dv-camroom-ahead">{t('dienvo.camroom.ahead')}</label>
        <InkRange
          id="dv-camroom-ahead"
          className="dv-k-range"
          min={0}
          max={AHEAD_MAX}
          step={0.5}
          value={s.ahead}
          onChange={(e) => ctx.camRoom.ahead(Number(e.currentTarget.value))}
          data-testid="dienvo-camroom-ahead"
        />
        <output htmlFor="dv-camroom-ahead">{r1(s.ahead)} m</output>
        <button type="button" className="dv-tl-btn" disabled={busy} onClick={() => void preview()} data-testid="dienvo-camroom-boss">
          {busy ? t('dienvo.camroom.boss_busy') : t('dienvo.camroom.boss')}
        </button>
      </div>
      <p className="dv-hint" data-testid="dienvo-camroom-subject">
        {s.subject === 'foe'
          ? s.measured
            ? t('dienvo.camroom.foe', { mon: t(`mon.${s.mon ?? ''}`), top: r1(s.camTop) })
            : t('dienvo.camroom.measuring')
          : s.subject === 'char'
            ? t('dienvo.camroom.char')
            : t('dienvo.camroom.none')}
        {!s.bossFrame && ` · ${t('dienvo.camroom.boss_off')}`}
      </p>
      {s.on && s.subject === 'foe' && s.fits[s.cam]?.fits === false && (
        <p className="dv-mon-warn" data-testid="dienvo-camroom-over">
          {t('dienvo.mon.overflow', { cam: t(`dienvo.mon.cam.${s.cam}`, { m: r1(s.fits[s.cam]!.dist) }) })}
        </p>
      )}
      {err && <p className="dv-mon-warn">{err}</p>}
      <p className="dv-hint">{t('dienvo.camroom.knobs')}</p>
    </section>
  );
}
