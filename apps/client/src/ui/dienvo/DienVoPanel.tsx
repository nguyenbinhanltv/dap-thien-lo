import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import { DV_CAM_MODES, type DvCamMode } from '../../game/dienvo/camera';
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

/** Dòng trận đang phát: theo kịch bản của phòng tập (đổi mỗi lần dựng trận); `?dienvo=gm` thì theo nhãn trận server đẩy. */
function RunLabel({ ctx }: { ctx: DienVoCtx }) {
  const read = (): string => (FLAGS.dienvoGm ? ctx.stage.status().label : ctx.scene.label());
  const [label, setLabel] = useState(read);
  useEffect(() => {
    if (!FLAGS.dienvoGm) return ctx.scene.onChange(() => setLabel(ctx.scene.label()));
    const id = window.setInterval(() => setLabel(ctx.stage.status().label), 500);
    return () => window.clearInterval(id);
  }, [ctx]);
  return (
    <p className="dv-run" data-testid="dienvo-run">
      {label}
    </p>
  );
}

/** Nhóm Thời gian: tốc độ hình, dừng (Space), bước 1/5 khung (. và ,), lặp, phát lại. */
function TimeGroup({ tr }: { tr: Transport }) {
  const [, bump] = useState(0);
  useEffect(() => tr.onChange(() => bump((n) => n + 1)), [tr]);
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
        <BrushButton size="s" variant="ink" selected={tr.loop} onClick={() => tr.setLoop(!tr.loop)} data-testid="dienvo-loop">
          {t('dienvo.time.loop')}
        </BrushButton>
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
        {DV_CAM_MODES.map((m) => (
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
 * Bảng Diễn Võ Trường (DV-1: khung + số đo). Nổi ở cạnh phải (≥ 700 px) hoặc ngăn kéo đáy (điện thoại), thu gọn bằng F3 hoặc nút.
 * Nhóm Camera (DV-5); các nhóm khác thêm ở DV-2..DV-8.
 */
export function DienVoPanel({ ctx }: { ctx: DienVoCtx }) {
  const [open, setOpen] = useToggleKey();
  return (
    <aside className="dienvo" data-open={open} data-testid="dienvo" aria-label={t('dienvo.title')}>
      <header className="dv-head">
        <b className="dv-title">{t('dienvo.title')}</b>
        <BrushButton size="s" variant="text" onClick={() => setOpen(!open)} data-testid="dienvo-toggle" aria-expanded={open}>
          {open ? t('dienvo.hide') : t('dienvo.show')}
        </BrushButton>
      </header>
      {open && (
        <div className="dv-body">
          <p className="dv-hint">{FLAGS.dienvoGm ? t('dienvo.hint_gm') : t('dienvo.hint')}</p>
          <RunLabel ctx={ctx} />
          {FLAGS.dienvoGm ? <GmGroup /> : <SceneGroup scene={ctx.scene} display={activeDisplay(ctx.meters().backend, fxQuality(), FLAGS.chrHi)} />}
          <TimeGroup tr={ctx.time} />
          <CameraGroup ctx={ctx} />
          <AnimGroup bench={ctx.anim} cam={ctx.cam} />
          <HudGroup hud={ctx.hud} />
          {!FLAGS.dienvoGm && <LayersGroup scene={ctx.scene} restart={() => void ctx.time.restart()} />}
        </div>
      )}
      <MeterStrip ctx={ctx} />
      <Palette ctx={ctx} />
    </aside>
  );
}
