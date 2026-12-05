import { useEffect, useState } from 'react';
import { t } from '@dtl/content';
import { DV_BUDGET, budgetTone, type Meters } from '../../../game/dienvo/meters';
import type { DienVoCtx } from '../../../game/dienvo/mount';

function MeterCell({ label, value, tone = 'ok' }: { label: string; value: string; tone?: string }) {
  return (
    <span className="dv-m" data-tone={tone}>
      <i aria-hidden="true" />
      <span>{label}</span>
      <b>{value}</b>
    </span>
  );
}

/** Bộ nhớ heap JS (MB) nếu trình duyệt cho đọc rẻ (`performance.memory`, Chromium); không có thì null. */
export function heapMb(): number | null {
  const m = (performance as Performance & { memory?: { usedJSHeapSize?: number } }).memory;
  return m?.usedJSHeapSize ? Math.round(m.usedJSHeapSize / 1048576) : null;
}

/**
 * Chân vỏ (DV2-0a): một dòng số đo fps, CPU ms, draw call, tam giác, texture, renderer (`meters.ts`, mỗi 250 ms);
 * chấm ngọc = trong ngân sách, kim = gần trần, chữ cảnh báo = vượt (CLAUDE.md); DV2-V thêm bộ nhớ heap JS (Chromium) và vạch ngăn mảnh. Bên phải: phím tắt của vỏ.
 */
export function Footer({ ctx }: { ctx: DienVoCtx }) {
  const [m, setM] = useState<Meters>(() => ctx.meters());
  const [mem, setMem] = useState<number | null>(heapMb);
  useEffect(() => {
    const id = window.setInterval(() => {
      setM(ctx.meters());
      setMem(heapMb());
    }, 250);
    return () => window.clearInterval(id);
  }, [ctx]);
  return (
    <footer className="dv-foot">
      <div className="dv-meters" data-testid="dienvo-meters">
        <MeterCell label={t('dienvo.m.fps')} value={String(m.fps)} tone={m.fps < 55 ? 'near' : 'ok'} />
        <MeterCell label={t('dienvo.m.cpu')} value={m.cpuMs.toFixed(1)} tone={budgetTone(m.cpuMs, DV_BUDGET.cpuMs)} />
        <MeterCell label={t('dienvo.m.draw')} value={String(m.drawCalls)} tone={budgetTone(m.drawCalls, DV_BUDGET.drawCalls)} />
        <MeterCell label={t('dienvo.m.tri')} value={`${Math.round(m.triangles / 1000)}k`} tone={budgetTone(m.triangles, DV_BUDGET.triangles)} />
        <MeterCell label={t('dienvo.m.tex')} value={String(m.textures)} />
        {mem !== null && <MeterCell label={t('dienvo.m.mem')} value={`${mem} MB`} />}
        <MeterCell label={t('dienvo.m.backend')} value={m.backend} />
      </div>
      <span className="dv-foot-keys">{ctx.act ? t('dienvo.foot.keys_action') : t('dienvo.foot.keys')}</span>
    </footer>
  );
}
