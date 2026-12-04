import type { ReactNode } from 'react';
import { GLOSSARY, t } from '@dtl/content';

/** Chuỗi UI idle (`idle.*`). */
export const I = (k: string, p?: Record<string, string | number>): string => t('idle.' + k, p);

const G = GLOSSARY.idle as unknown as { terms: Record<string, string>; pills: Record<string, string>; herbs: Record<string, string>; ores: Record<string, string>; blueprints: Record<string, string>; stages: Record<string, string>; bosses: Record<string, string> };
export const stageName = (id: string): string => G.stages[id] ?? id;
export const bossName = (id: string): string => G.bosses[id] ?? id;
export const pillName = (id: string): string => G.pills[id] ?? id;
export const herbName = (id: string): string => G.herbs[id] ?? id;
export const oreName = (id: string): string => G.ores[id] ?? id;
export const bpName = (id: string): string => G.blueprints[id] ?? id;
export const term = (k: string): string => G.terms[k] ?? k;
/** Tên Đồ Phổ gọn: bỏ chữ "Đồ Phổ" đầu (glossary), vd. "Pháp Kiếm Thanh Mạch"; tên không có trong glossary giữ nguyên id. */
export function bpShort(id: string): string {
  const bp = bpName(id);
  const head = term('blueprint') + ' ';
  return bp.startsWith(head) ? bp.slice(head.length) : bp;
}
export const slotName = (s: string): string => (GLOSSARY.equipSlots as Record<string, string>)[s] ?? s;
export const skillName = (id: string): string => t('skill.' + id + '.name');
export const qualityName = (q: number): string => (GLOSSARY.qualities as string[])[q] ?? String(q);

/** Số gọn: 12 345 → 12,3k; dưới 10 000 giữ nguyên, ngăn nghìn theo vi-VN. */
export function fmt(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e6) return (n / 1e6).toFixed(1).replace('.', ',') + 'M';
  if (a >= 1e4) return (n / 1e3).toFixed(1).replace('.', ',') + 'k';
  // Dưới 10: giữ một chữ số thập phân (0,18 → "0,2"; dưới 0,05 → "<0,1") để thưởng nhỏ không bị làm tròn thành 0.
  if (a > 0 && a < 10 && !Number.isInteger(n)) {
    const r = Math.round(a * 10) / 10;
    return r === 0 ? '<0,1' : (n < 0 ? '−' : '') + String(r).replace('.', ',');
  }
  return Math.round(n).toLocaleString('vi-VN');
}
export const signed = (n: number): string => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n));
export const pct = (x: number, d = 1): string => (x * 100).toFixed(d).replace('.', ',') + '%';

export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s >= 3600) return I('time.h', { n: (s / 3600).toFixed(1).replace('.', ',').replace(/,0$/, '') });
  if (s >= 60) return I('time.m', { n: Math.round(s / 60) });
  return I('time.s', { n: s });
}

/** Một dòng "nhãn … giá trị". */
export function Row({ label, children, tone }: { label: ReactNode; children: ReactNode; tone?: 'up' | 'down' }) {
  return (
    <div className="idle-row" data-tone={tone}>
      <span>{label}</span>
      <b>{children}</b>
    </div>
  );
}

export function Sec({ title, aside, children }: { title: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="idle-sec">
      <h4 className="idle-sec-h">
        <span>{title}</span>
        {aside}
      </h4>
      {children}
    </section>
  );
}
