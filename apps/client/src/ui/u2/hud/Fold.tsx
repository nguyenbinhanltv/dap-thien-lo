import type { MouseEvent } from 'react';

/** Mũi tên thu/mở (dùng chung với Chat.tsx) của khối có thể thu gọn. */
export function Fold({ open, onClick, label }: { open: boolean; onClick: (e: MouseEvent<HTMLElement>) => void; label: string }) {
  return (
    <button type="button" className="u2h-fold" aria-expanded={open} aria-label={label} onClick={onClick}>
      <svg viewBox="0 0 12 12" aria-hidden="true">
        <path
          d={open ? 'M2 8l4-4 4 4' : 'M2 4l4 4 4-4'}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );
}
