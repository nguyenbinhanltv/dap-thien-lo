import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import type { DvCamMode } from '../../game/dienvo/camera';
import { DV_RATES, type Transport } from '../../game/dienvo/transport';
import { DV_BUDGET, activeDisplay, budgetTone, type Meters } from '../../game/dienvo/meters';
import { fxQuality } from '../../game/fx/fxSettings';
import type { DienVoCtx } from '../../game/dienvo/mount';
import { AnimGroup } from './AnimGroup';
import { HudGroup } from './HudGroup';
import { LayersGroup } from './LayersGroup';
import { Palette } from './Palette';
import { FLAGS } from '../../base/flags';
import { GmGroup } from './GmGroup';
import { SceneGroup } from './SceneGroup';
import { DV_TABS, tabLabel, type DvTab } from '../../game/dienvo/tabs';
import { fmtSec, resultOf, statusChips, type DvLive, type DvResult } from '../../game/dienvo/status';
import { copyShare } from './share';
import { ActionGroup } from './ActionGroup';
import { CrowdGroup } from './CrowdGroup';
import { SwordGroup } from './SwordGroup';
import { UiGroup } from './UiGroup';
import { CheckButton } from './CheckButton';
import './dienvo.css';

/** Phím mở/đóng bảng: F3 (bỏ qua khi đang gõ trong ô nhập). */
function useToggleKey(): [boolean, (v: boolean) => void] {
  const [open, setOpen] = useState(() => window.innerWidth > 700);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'F3' || e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target;
      if (el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      e.preventDefault();
      setOpen((o) => !o);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return [open, setOpen];
}

function MeterCell({ label, value, tone = 'ok' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="dv-m" data-tone={tone}>
      <b>{value}</b>
      <span>{label}</span>
    </div>
  );
}

/** Số đo góc màn hình: fps, CPU ms, draw call, tam giác, texture, renderer. Màu theo ngân sách (CLAUDE.md). */
function MeterStrip({ ctx }: { ctx: DienVoCtx }) {
  const [m, setM] = useState<Meters>(() => ctx.meters());
  useEffect(() => {
    const id = window.setInterval(() => setM(ctx.meters()), 250);
    return () => window.clearInterval(id);
  }, [ctx]);
  return (
    <div className="dv-meters" data-testid="dienvo-meters">
      <MeterCell label={t('dienvo.m.fps')} value={String(m.fps)} tone={m.fps < 55 ? 'near' : 'ok'} />
      <MeterCell label={t('dienvo.m.cpu')} value={m.cpuMs.toFixed(1)} tone={budgetTone(m.cpuMs, DV_BUDGET.cpuMs)} />
      <MeterCell label={t('dienvo.m.draw')} value={String(m.drawCalls)} tone={budgetTone(m.drawCalls, DV_BUDGET.drawCalls)} />
      <MeterCell label={t('dienvo.m.tri')} value={`${Math.round(m.triangles / 1000)}k`} tone={budgetTone(m.triangles, DV_BUDGET.triangles)} />
      <MeterCell label={t('dienvo.m.tex')} value={String(m.textures)} />
      <MeterCell label={t('dienvo.m.backend')} value={m.backend} />
    </div>
  );
}

const live = (ctx: DienVoCtx): DvLive => ctx.live();

const resultText = (r: DvResult): string => (r === 'live' ? t('dienvo.status.live') : r === 'win' ? t('dienvo.status.win') : r === 'lose' ? t('dienvo.status.lose') : t('dienvo.status.draw'));

/**
 * Thanh trạng thái gọn (Đ2): đấu trường · hướng tu · cấp · chiêu · hạt giống · kết quả · thời lượng; dòng dưới là nhãn trận đang phát (`dienvo-run`).
 * `?dienvo=gm`: nhãn trận server đẩy + kết quả + thời lượng (không có kịch bản cục bộ).
 */
function StatusBar({ ctx }: { ctx: DienVoCtx }) {
  const [l, setL] = useState<DvLive>(() => live(ctx));
  const [, bump] = useState(0);
  useEffect(() => ctx.scene.onChange(() => bump((n) => n + 1)), [ctx]);
  useEffect(() => {
    const id = window.setInterval(() => setL(live(ctx)), 250);
    return () => window.clearInterval(id);
  }, [ctx]);
  const r = resultOf(l);
  const chips = FLAGS.dienvoGm
    ? [
        { key: 'result', text: resultText(r) },
        { key: 'time', text: fmtSec(l.time) },
      ]
    : statusChips(ctx.scene.running, l);
  return (
    <div className="dv-status" data-testid="dienvo-status">
      <div className="dv-chips">
        {chips.map((c) => (
          <span key={c.key} className="dv-chip" data-k={c.key} data-r={c.key === 'result' ? r : undefined} data-testid={`dienvo-st-${c.key}`}>
            {c.text}
          </span>
        ))}
      </div>
      <p className="dv-run" data-testid="dienvo-run">
        {FLAGS.dienvoGm ? (ctx.stage?.status().label ?? '') : ctx.scene.label()}
      </p>
    </div>
  );
}

/** Nút Chia sẻ kịch bản: chép URL mở lại đúng bảng + trận đầu; trình duyệt chặn chép thì hiện URL để tự chép. */
function ShareButton({ ctx }: { ctx: DienVoCtx }) {
  const [msg, setMsg] = useState('');
  const [manual, setManual] = useState('');
  const go = (): void => {
    void copyShare(ctx).then((r) => {
      setMsg(r.ok ? t('dienvo.share.copied') : t('dienvo.share.manual'));
      setManual(r.ok ? '' : r.url);
      window.setTimeout(() => setMsg(''), 2500);
    });
  };
  return (
    <>
      <BrushButton size="s" variant="text" onClick={go} data-testid="dienvo-share">
        {t('dienvo.share.btn')}
      </BrushButton>
      {msg && (
        <span className="dv-hint" role="status" data-testid="dienvo-share-msg">
          {msg}
        </span>
      )}
      {manual && <input className="dv-wide" readOnly value={manual} onFocus={(e) => e.currentTarget.select()} data-testid="dienvo-share-url" />}
    </>
  );
}

/** Thanh thẻ: ←/→ đổi thẻ khi đang ở thanh (vai trò tablist). */
function TabBar({ ctx, cur }: { ctx: DienVoCtx; cur: DvTab }) {
  const onKey = (e: React.KeyboardEvent): void => {
    const i = DV_TABS.indexOf(cur);
    if (e.key === 'ArrowRight') ctx.tabs.set(DV_TABS[(i + 1) % DV_TABS.length]!);
    else if (e.key === 'ArrowLeft') ctx.tabs.set(DV_TABS[(i + DV_TABS.length - 1) % DV_TABS.length]!);
  };
  return (
    <div className="dv-tabs dv-row" role="tablist" aria-label={t('dienvo.tab.label')} onKeyDown={onKey}>
      {DV_TABS.map((k) => (
        <BrushButton key={k} size="s" variant="ink" selected={cur === k} role="tab" aria-selected={cur === k} onClick={() => ctx.tabs.set(k)} data-testid={`dienvo-tab-${k}`}>
          {tabLabel(k)}
        </BrushButton>
      ))}
    </div>
  );
}

/** Phím thời gian (Space dừng/chạy, `.` bước 1, `,` bước 5): gắn ở cấp bảng để vẫn chạy khi đang mở thẻ khác. */
function useTimeKeys(tr: Transport): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const el = e.target;
      if (e.ctrlKey || e.metaKey || e.altKey || (el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)))) return;
      if (e.key === ' ') tr.toggle();
      else if (e.key === '.') tr.step(1);
      else if (e.key === ',') tr.step(5);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tr]);
}

/** Nhóm Thời gian: tốc độ hình, dừng (Space), bước 1/5 khung (. và ,), lặp, phát lại. */
function TimeGroup({ tr }: { tr: Transport }) {
  const [, bump] = useState(0);
  useEffect(() => tr.onChange(() => bump((n) => n + 1)), [tr]);
  return (
    <section className="dv-group" data-testid="dienvo-time">
      <h4>{t('dienvo.time.title')}</h4>
      <div className="dv-row">
        {DV_RATES.map((r) => (
          <BrushButton key={r} size="s" variant="ink" selected={tr.rate === r} onClick={() => tr.setRate(r)} data-testid={`dienvo-rate-${Math.round(r * 100)}`}>
            {`${Math.round(r * 100)}%`}
          </BrushButton>
        ))}
      </div>
      <div className="dv-row">
        <BrushButton size="s" variant="gold" selected={tr.paused} onClick={() => tr.toggle()} data-testid="dienvo-pause">
          {tr.paused ? t('dienvo.time.play') : t('dienvo.time.pause')}
        </BrushButton>
        <BrushButton size="s" variant="ink" onClick={() => tr.step(1)} data-testid="dienvo-step1">
          {t('dienvo.time.step1')}
        </BrushButton>
        <BrushButton size="s" variant="ink" onClick={() => tr.step(5)} data-testid="dienvo-step5">
          {t('dienvo.time.step5')}
        </BrushButton>
        {tr.hasLoop && (
          <BrushButton size="s" variant="ink" selected={tr.loop} onClick={() => tr.setLoop(!tr.loop)} data-testid="dienvo-loop">
            {t('dienvo.time.loop')}
          </BrushButton>
        )}
        {tr.restartable && (
          <BrushButton size="s" variant="text" onClick={() => void tr.restart()} data-testid="dienvo-restart">
            {t('dienvo.time.restart')}
          </BrushButton>
        )}
      </div>
      <p className="dv-hint">{t('dienvo.time.keys')}</p>
    </section>
  );
}

/** Nhóm Camera: Toàn cảnh / Đạo diễn (Director của game) / Tự do (chuột: kéo trái xoay, kéo phải dịch, lăn zoom). */
function CameraGroup({ ctx }: { ctx: DienVoCtx }) {
  const [mode, setMode] = useState<DvCamMode | null>(ctx.cam.mode);
  useEffect(() => {
    const id = window.setInterval(() => setMode(ctx.cam.mode), 300);
    return () => window.clearInterval(id);
  }, [ctx]);
  const pick = (m: DvCamMode): void => {
    ctx.cam.set(m);
    setMode(m);
  };
  return (
    <section className="dv-group" data-testid="dienvo-cam">
      <h4>{t('dienvo.cam.title')}</h4>
      <div className="dv-row">
        {ctx.cam.modes.map((m) => (
          <BrushButton key={m} size="s" variant="ink" selected={mode === m} onClick={() => pick(m)} data-testid={`dienvo-cam-${m}`}>
            {t(`dienvo.cam.${m}`)}
          </BrushButton>
        ))}
        <BrushButton size="s" variant="text" onClick={() => { ctx.cam.reset(); setMode(ctx.cam.mode); }} data-testid="dienvo-cam-reset">
          {t('dienvo.cam.reset')}
        </BrushButton>
      </div>
      {mode === 'free' && <p className="dv-hint">{t('dienvo.cam.free_hint')}</p>}
    </section>
  );
}

/**
 * Bảng Diễn Võ Trường. Nổi ở cạnh phải (≥ 700 px) hoặc ngăn kéo đáy (điện thoại), thu gọn bằng F3 hoặc nút.
 * Đ2: thanh trạng thái luôn hiện ở đầu, các nhóm chia thẻ Trận · Chiêu/VFX · Thời gian/Camera · HUD (nhớ thẻ cuối), nút Chia sẻ kịch bản.
 */
export function DienVoPanel({ ctx }: { ctx: DienVoCtx }) {
  const [open, setOpen] = useToggleKey();
  const [tab, setTab] = useState<DvTab>(ctx.tabs.cur);
  useEffect(() => ctx.tabs.onChange(() => setTab(ctx.tabs.cur)), [ctx]);
  useTimeKeys(ctx.time);
  return (
    <aside className="dienvo" data-open={open} data-tab={tab} data-testid="dienvo" aria-label={t('dienvo.title')}>
      <header className="dv-head">
        <b className="dv-title">{t('dienvo.title')}</b>
        <BrushButton size="s" variant="text" onClick={() => setOpen(!open)} data-testid="dienvo-toggle" aria-expanded={open}>
          {open ? t('dienvo.hide') : t('dienvo.show')}
        </BrushButton>
      </header>
      <StatusBar ctx={ctx} />
      {open && (
        <div className="dv-body">
          {!FLAGS.dienvoGm && (
            <div className="dv-row dv-tools">
              <ShareButton ctx={ctx} />
              <CheckButton ctx={ctx} />
            </div>
          )}
          <TabBar ctx={ctx} cur={tab} />
          <div role="tabpanel" className="dv-panel" data-testid={`dienvo-panel-${tab}`}>
            {tab === 'scene' && (FLAGS.dienvoGm ? <GmGroup /> : <SceneGroup scene={ctx.scene} display={activeDisplay(ctx.meters().backend, fxQuality(), FLAGS.chrHi)} />)}
            {tab === 'play' && (FLAGS.dienvoGm ? <p className="dv-hint">{t('dienvo.act.gm_off')}</p> : <ActionGroup act={ctx.act} scene={ctx.scene} />)}
            {tab === 'play' && !FLAGS.dienvoGm && <CrowdGroup crowd={ctx.crowd} />}
            {tab === 'fx' && (
              <>
                {!FLAGS.dienvoGm && ctx.stage && <LayersGroup scene={ctx.scene} restart={() => void ctx.time.restart()} />}
                <SwordGroup />
                <AnimGroup bench={ctx.anim} cam={ctx.cam} />
              </>
            )}
            {tab === 'time' && (
              <>
                <TimeGroup tr={ctx.time} />
                <CameraGroup ctx={ctx} />
              </>
            )}
            {tab === 'hud' && <HudGroup hud={ctx.hud} />}
            {tab === 'ui' && <UiGroup scene={ctx.scene} />}
          </div>
          <p className="dv-hint">{FLAGS.dienvoGm ? t('dienvo.hint_gm') : t('dienvo.hint')}</p>
        </div>
      )}
      <MeterStrip ctx={ctx} />
      <Palette ctx={ctx} />
    </aside>
  );
}
