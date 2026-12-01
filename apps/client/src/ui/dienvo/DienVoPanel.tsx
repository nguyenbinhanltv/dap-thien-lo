import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import { BrushButton } from '../u2/tm';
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

/**
 * Bảng Diễn Võ Trường (DV-1: khung + số đo). Nổi ở cạnh phải (≥ 700 px) hoặc ngăn kéo đáy (điện thoại), thu gọn bằng F3 hoặc nút.
 * Các nhóm điều khiển (cảnh, nhân vật, quái, chiêu, animation, HUD, GM) thêm ở DV-2..DV-8.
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
        </div>
      )}
      <MeterStrip ctx={ctx} />
    </aside>
  );
}
