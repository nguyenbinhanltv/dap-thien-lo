import { useCallback, useEffect, useRef, useState } from 'react';
import { realmName } from '@dtl/content';
import { playerBaseStats } from '@dtl/shared';
import { BrushButton } from '../u2/tm';
import { I, fmt } from './common';
import { DOTPHA_MS, DOTPHA_OUT_MS, goldFlakes, vortexPath } from './dotphaLogic';
import './dotpha.css';

const STRANDS = [
  { phase: 0, w: 58, reach: 1, tone: 'a' },
  { phase: 2.3, w: 36, reach: 0.92, tone: 'b' },
  { phase: 4.4, w: 22, reach: 0.7, tone: 'c' },
  { phase: 1.1, w: 14, reach: 0.55, tone: 'c' },
] as const;
const PATHS = STRANDS.map((s) => ({ ...s, d: vortexPath(s.phase, s.w, s.reach) }));
const FLAKES = goldFlakes();
const STATS = ['hp', 'mp', 'atk', 'def'] as const;

/** Phần căn cơ tăng khi đột phá từ cấp `from` lên `level` (chỉ hiển thị; công thức `playerBaseStats` của shared, không tính lại gì cho server). */
export function dotPhaGains(from: number, level: number): { key: (typeof STATS)[number]; n: number }[] {
  const a = playerBaseStats(Math.max(1, Math.min(from, level)));
  const b = playerBaseStats(level);
  return STATS.map((key) => ({ key, n: b[key] - a[key] })).filter((g) => g.n > 0);
}

/**
 * Màn Đột Phá cảnh giới (lát cắt "Thủy Mặc sống", concept ns05; phần "chút C": khoảnh khắc lớn mới bùng kim tuyến). Giấy phủ mờ sân khấu, ba dải
 * mực xoáy bốc lên quanh tâm rồi bùng ánh vàng ở đỉnh, vảy kim tuyến rơi. Chỉ trình diễn: cấp do server quyết định, màn chỉ được bật khi view
 * đã đổi (`dotPhaTriggered`).
 * Vòng #C34 (chuẩn ấn/sương của #C32): tên cảnh giới mới là dòng chính (thư pháp lớn + nét kim vuốt dưới tên), dòng nhỏ "Tiến vào" phía trên;
 * ấn MỰC "Đột Phá" đóng xuống cạnh tên (không son); căn cơ tăng (Sinh lực/Linh lực/Công kích/Phòng thủ) nổi khỏi sương nối đuôi (`--dp-i`);
 * nút "Củng Cố" nổi cuối. Bấm nút / chạm / Enter / Esc / hết `DOTPHA_MS` thì nút lún + vành ấn kim đóng (150 ms) rồi cả màn tan vào sương
 * (`DOTPHA_OUT_MS`). Giảm chuyển động: hiện thẳng, không nhịp nào.
 */
export function DotPha({ level, from = level - 1, onDone }: { level: number; from?: number; onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const left = useRef(false);
  const leave = useCallback(() => {
    if (left.current) return;
    left.current = true;
    setLeaving(true);
    window.setTimeout(onDone, DOTPHA_OUT_MS);
  }, [onDone]);
  useEffect(() => {
    const t = window.setTimeout(leave, DOTPHA_MS);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') leave();
    };
    window.addEventListener('keydown', key);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', key);
    };
  }, [leave]);
  const gains = dotPhaGains(from, level);
  return (
    <div className={leaving ? 'dp is-leaving' : 'dp'} role="dialog" aria-modal="true" aria-label={I('dotpha.title')} onClick={leave} data-testid="idle-dotpha" inert={leaving || undefined}>
      <svg className="dp-svg" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <defs>
          <filter id="dp-bleed" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="0.009 0.02" numOctaves="2" seed="7" result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale="9" xChannelSelector="R" yChannelSelector="G" />
          </filter>
          <filter id="dp-wash" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="14" />
          </filter>
          {/* mực đậm ở chân, nhạt dần rồi hóa kim tuyến khi bốc lên đỉnh */}
          <linearGradient id="dp-ink" gradientUnits="userSpaceOnUse" x1="0" y1="880" x2="0" y2="170">
            <stop offset="0" stopColor="var(--u-tm-ink)" />
            <stop offset="0.55" stopColor="var(--u-tm-ink-dim)" />
            <stop offset="0.8" stopColor="var(--u-tm-jade)" />
            <stop offset="1" stopColor="var(--u-tm-gold)" />
          </linearGradient>
          {/* mực dâng từ đất lên: khung cắt trượt từ dưới lên trong 1,1 s */}
          <clipPath id="dp-rise">
            <rect className="dp-rise" x="0" y="0" width="1000" height="1000" />
          </clipPath>
          <radialGradient id="dp-gold" cx="50%" cy="50%" r="50%">
            <stop offset="0" stopColor="var(--u-tm-paper)" stopOpacity="1" />
            <stop offset="0.2" stopColor="var(--u-tm-gold)" stopOpacity="0.9" />
            <stop offset="0.6" stopColor="var(--u-tm-gold)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--u-tm-gold)" stopOpacity="0" />
          </radialGradient>
        </defs>
        <ellipse className="dp-pool" cx="500" cy="880" rx="380" ry="90" filter="url(#dp-wash)" />
        {/* lớp loang (mờ, rộng) dưới, nét bút sắc trên */}
        <g clipPath="url(#dp-rise)">
          <g filter="url(#dp-wash)" className="dp-washes">
            {PATHS.slice(0, 2).map((s) => (
              <path key={s.phase} d={s.d} fill="url(#dp-ink)" transform="translate(500 525) scale(1.5 1.12) translate(-500 -525)" />
            ))}
          </g>
          <g filter="url(#dp-bleed)">
            {PATHS.map((s) => (
              <path key={s.phase} className={`dp-strand dp-strand-${s.tone}`} d={s.d} fill="url(#dp-ink)" />
            ))}
          </g>
        </g>
        <g className="dp-burst">
          <circle cx="500" cy="150" r="300" fill="url(#dp-gold)" />
          {/* lưỡi lửa kim tuyến bốc lên (concept ns05), không tia nắng cứng */}
          <g filter="url(#dp-bleed)">
            {[-26, -9, 8, 24].map((a, i) => (
              <path key={a} className="dp-plume" d="M500 230 C 440 120, 560 20, 500 -120 C 545 10, 580 120, 500 230 Z" transform={`rotate(${a} 500 200) scale(${1 - i * 0.12})`} style={{ transformOrigin: '500px 200px' }} />
            ))}
          </g>
        </g>
      </svg>
      <div className="dp-flakes" aria-hidden="true">
        {FLAKES.map((f, i) => (
          <i key={i} style={{ left: `${f.x}%`, width: f.size, height: f.size * 0.6, animationDelay: `${f.delay}s`, ['--dx' as string]: `${f.drift}vw` }} />
        ))}
      </div>
      <div className="dp-text">
        <div className="dp-head">
          <small className="dp-kicker">{I('dotpha.enter')}</small>
          <h2 className="dp-realm">{realmName(level)}</h2>
          {/* ấn mực "Đột Phá" (trang trí: nhãn hộp thoại đã đọc tên màn cho trình đọc màn hình) */}
          <span className="dp-seal" aria-hidden="true" data-testid="idle-dotpha-seal">
            {I('dotpha.title')}
          </span>
        </div>
        {gains.length > 0 && (
          <ul className="dp-gains" aria-label={I('dotpha.gains')}>
            {gains.map((g, i) => (
              <li key={g.key} style={{ ['--dp-i' as string]: i }}>
                <span>{I('stat.' + g.key)}</span>
                <b>{fmt(g.n)}</b>
              </li>
            ))}
          </ul>
        )}
        <div className="dp-act tm-weighty" style={{ ['--dp-i' as string]: gains.length }}>
          {/* tiêu điểm vào nút ngay khi hiện; bấm nút cũng nổi bọt lên `.dp` (`leave` chỉ chạy một lần) */}
          <BrushButton variant="gold" size="l" icon="seal" autoFocus onClick={leave} data-testid="idle-dotpha-ok">
            {I('dotpha.ok')}
          </BrushButton>
        </div>
      </div>
    </div>
  );
}
