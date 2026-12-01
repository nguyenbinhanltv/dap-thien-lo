import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
import { DV_CAM_MODES, type DvCamMode } from '../../game/dienvo/camera';
import { DV_BUDGET, budgetTone, type Meters } from '../../game/dienvo/meters';
import type { DienVoCtx } from '../../game/dienvo/mount';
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

/** Nhóm Camera: Toàn cảnh / Đạo diễn (Director của game) / Tự do (chuột: kéo trái xoay, kéo phải dịch, lăn zoom). */
function CameraGroup({ ctx }: { ctx: DienVoCtx }) {
  const [mode, setMode] = useState<DvCamMode | null>(ctx.cam.mode);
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
          <p className="dv-hint">{t('dienvo.hint')}</p>
          <p className="dv-run" data-testid="dienvo-run">{ctx.stage.status().label}</p>
          <CameraGroup ctx={ctx} />
        </div>
      )}
      <MeterStrip ctx={ctx} />
    </aside>
  );
}
