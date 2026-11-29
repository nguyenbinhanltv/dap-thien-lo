import { type ReactNode, useEffect, useState } from 'react';
import { t } from '@dtl/content';
import { Game } from '../../../game/engine';
import { Button } from '../../u2/win';
import { GmBtn } from '../GmBtn';

/** Chuỗi của labui v2 (`lab2.*`). */
export const L = (k: string, p?: Record<string, string | number>): string => t('lab2.' + k, p);

/** Một khối có nhãn (đầu mục kim tuyến) của màn. */
export function Sec({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="lab2-sec">
      <h4 className="lab2-sec-h">
        <span>{title}</span>
        {aside}
      </h4>
      {children}
    </section>
  );
}

/** Ô tìm không dấu: phím gõ không lọt sang game. */
export function Find({ value, onChange, label, testId }: { value: string; onChange: (v: string) => void; label: string; testId?: string }) {
  return (
    <label className="lab2-find">
      <span>{label}</span>
      <input data-testid={testId} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
    </label>
  );
}

/** Công tắc bật/tắt GM dạng chip (lệnh GM cố định). */
export function GmChip({ cmd, children }: { cmd: string; children: ReactNode }) {
  return <GmBtn cmd={cmd}>{children}</GmBtn>;
}

/** Nút chạy việc ở client (không qua server). */
export function Act({ onClick, children, primary, pressed, disabled }: { onClick: () => void; children: ReactNode; primary?: boolean; pressed?: boolean; disabled?: boolean }) {
  return (
    <Button size="s" variant={primary ? 'primary' : undefined} pressed={pressed} disabled={disabled} onClick={onClick}>
      {children}
    </Button>
  );
}

/** Đọc một giá trị của Game mỗi `ms` ms (giao diện chỉ hiện, không giữ state engine). */
export function useGame<T>(read: (g: Game) => T, ms = 250): T | null {
  const [v, setV] = useState<T | null>(() => (Game.current ? read(Game.current) : null));
  useEffect(() => {
    const id = window.setInterval(() => {
      const g = Game.current;
      if (g) setV(read(g));
    }, ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return v;
}

/** Thanh tiến độ nhỏ (nền kit, chỉ biến `--u-*`); `frac` 0..1. */
export function MiniBar({ frac, label, tone }: { frac: number; label: string; tone?: string }) {
  return (
    <div className="lab2-bar" role="progressbar" aria-label={label} aria-valuenow={Math.round(frac * 100)} aria-valuemin={0} aria-valuemax={100} data-tone={tone}>
      <i style={{ width: Math.max(0, Math.min(1, frac)) * 100 + '%' }} />
    </div>
  );
}

