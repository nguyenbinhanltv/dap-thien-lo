import { useEffect } from 'react';
import { realmName } from '@dtl/content';
import { I } from './common';
import { DOTPHA_MS, goldFlakes, vortexPath } from './dotphaLogic';
import './dotpha.css';

const STRANDS = [
  { phase: 0, w: 58, reach: 1, tone: 'a' },
  { phase: 2.3, w: 36, reach: 0.92, tone: 'b' },
  { phase: 4.4, w: 22, reach: 0.7, tone: 'c' },
  { phase: 1.1, w: 14, reach: 0.55, tone: 'c' },
] as const;
const PATHS = STRANDS.map((s) => ({ ...s, d: vortexPath(s.phase, s.w, s.reach) }));
const FLAKES = goldFlakes();

/**
 * Màn Đột Phá cảnh giới (lát cắt "Thủy Mặc sống", concept ns05; phần "chút C": khoảnh khắc lớn mới bùng kim tuyến). Giấy phủ mờ sân khấu, ba dải
 * mực xoáy bốc lên quanh tâm rồi bùng ánh vàng ở đỉnh, vảy kim tuyến rơi, chữ thư pháp "Đột Phá" + tên cảnh giới mới. Tự đóng sau `DOTPHA_MS`,
 * chạm/Enter/Esc để bỏ qua. Chỉ trình diễn: cấp do server quyết định, màn chỉ được bật khi view đã đổi (`dotPhaTriggered`).
 */
export function DotPha({ level, onDone }: { level: number; onDone: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onDone, DOTPHA_MS);
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') onDone();
    };
    window.addEventListener('keydown', key);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('keydown', key);
    };
  }, [onDone]);
  return (
    <div className="dp" role="dialog" aria-modal="true" aria-label={I('dotpha.title')} onClick={onDone} data-testid="idle-dotpha">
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
        <b>{I('dotpha.title')}</b>
        <span>{I('dotpha.sub', { realm: realmName(level) })}</span>
        <small>{I('dotpha.tap')}</small>
      </div>
    </div>
  );
}
