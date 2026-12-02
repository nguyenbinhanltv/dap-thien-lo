import { useEffect, useRef } from 'react';
import { t } from '@dtl/content';
import { TmIcon } from '../../u2/tm';
import { actionStore, type ActionSlotInfo } from '../../../game/action/actionStore';
import { I } from '../common';
import { cdFrac, cdText, slotKey, slotState } from './cooldown';

const PRESS_SINK: Keyframe[] = [{ transform: 'translateY(0)' }, { transform: 'translateY(2px) scale(0.96)', offset: 0.3 }, { transform: 'translateY(0)' }];
const PRESS_SPLASH: Keyframe[] = [
  { opacity: 0.6, transform: 'scale(0.55)' },
  { opacity: 0, transform: 'scale(1.35)' },
];
const READY_GLINT: Keyframe[] = [
  { opacity: 0, transform: 'rotate(-90deg)' },
  { opacity: 1, transform: 'rotate(40deg)', offset: 0.35 },
  { opacity: 0, transform: 'rotate(250deg)' },
];
const READY_BLOOM: Keyframe[] = [
  { opacity: 0.5, transform: 'scale(0.7)' },
  { opacity: 0, transform: 'scale(1.3)' },
];

/** Giảm chuyển động: theo hệ điều hành hoặc cờ của app (`data-reduce-motion` trên <html>, ui/u2/shell/motion.ts). */
const calm = (): boolean => {
  const f = typeof document !== 'undefined' ? document.documentElement.dataset.reduceMotion : undefined;
  if (f === '1' || f === 'true') return true;
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
};
/** Web Animations nếu trình duyệt có (jsdom không có): một lần, không giữ trạng thái. */
function play(el: Element | null | undefined, kf: Keyframe[], ms: number, easing = 'ease-out'): void {
  if (el && typeof el.animate === 'function') el.animate(kf, { duration: ms, easing });
}

const skillName = (id: string): string => (id ? t('skill.' + id + '.name') : '');

/**
 * Thanh kỹ năng chế độ chơi tay: 4 ô Pháp Lệnh + ô tuyệt chiêu (vòng kim tuyến). Bấm ô (hoặc phím 1–5) = xin tung chiêu ở bước mô phỏng kế.
 * Vòng hồi chiêu vẽ bằng biến CSS `--cd` (0..1) ghi THẲNG vào DOM mỗi khung qua `actionStore.onFrame`: không render lại React.
 * `keys` = hiện nhãn phím (desktop); màn chạm ẩn nhãn phím, nút to hơn (≥ 44 px, `action.css`).
 * Phản hồi hình (Cổ Tịch Sống): bấm ô (chuột, chạm, phím 1–5 qua `actionStore.onPress`) = ô lún + mực bắn; ô vừa hồi xong = vệt kim tuyến
 * lướt viền + đóa mực nở. Chạy bằng Web Animations trên transform/opacity của lớp trang trí (không render lại React, không đổi bố cục);
 * `prefers-reduced-motion` thì bỏ.
 */
export function SkillBar({ slots, keys }: { slots: readonly ActionSlotInfo[]; keys: boolean }) {
  const btn = useRef<(HTMLButtonElement | null)[]>([]);
  const num = useRef<(HTMLElement | null)[]>([]);
  useEffect(
    () =>
      actionStore.onPress((i) => {
        const el = btn.current[i];
        if (!el || el.disabled || calm()) return;
        play(el, PRESS_SINK, 160);
        // mực chỉ bắn khi chiêu thật sự tung được; đang hồi / thiếu linh lực thì chỉ lún
        if (el.dataset.state === 'ready') play(el.querySelector('.act-splash'), PRESS_SPLASH, 380);
      }),
    [],
  );
  useEffect(
    () =>
      actionStore.onFrame((cds) => {
        for (let i = 0; i < btn.current.length; i++) {
          const el = btn.current[i];
          const c = cds[i];
          if (!el) continue;
          const v = c ? cdFrac(c).toFixed(3) : '0.000';
          if (el.dataset.cd !== v) {
            el.dataset.cd = v;
            el.style.setProperty('--cd', v);
          }
          const st = slotState(c);
          if (el.dataset.state !== st) {
            // vừa hồi xong: kim tuyến lướt viền + đóa mực nở (một lần)
            if (el.dataset.state === 'cd' && st === 'ready' && !calm()) {
              play(el.querySelector('.act-glint'), READY_GLINT, 620);
              play(el.querySelector('.act-bloom'), READY_BLOOM, 520);
            }
            el.dataset.state = st;
          }
          const n = num.current[i];
          const txt = c && st === 'cd' ? cdText(c.left) : '';
          if (n && n.textContent !== txt) n.textContent = txt;
        }
      }),
    [],
  );
  return (
    <div className="act-skills" role="group" aria-label={I('action.skills')} data-testid="act-skills">
      {slots.map((s, i) => {
        const name = skillName(s.id);
        // ô trống: chưa có chiêu (chưa mở theo cấp / chưa xếp ở Pháp Lệnh) hoặc tuyệt chiêu chưa mở
        const label = s.id ? I('action.slot', { name, key: slotKey(i) }) : I(s.ult ? 'action.empty.ult' : 'action.empty.tip');
        return (
          <span key={i} className={s.ult ? 'act-cell act-cell-ult' : 'act-cell'}>
            <button
              type="button"
              ref={(el) => {
                btn.current[i] = el;
              }}
              className={s.ult ? 'tm tm-ring tm-ring-gold act-slot act-ult' : 'tm tm-ring act-slot'}
              data-state="empty"
              disabled={!s.id}
              aria-label={label}
              title={label}
              data-testid={`act-slot-${i}`}
              onClick={() => actionStore.pressSlot(i)}
            >
              <i className="act-cd" aria-hidden />
              <i className="act-bloom" aria-hidden />
              <i className="act-splash" aria-hidden />
              <i className="act-glint" aria-hidden />
              <TmIcon name={s.ult ? 'seal' : 'sword'} size={s.ult ? 24 : 20} />
              <b
                className="act-cd-n"
                aria-hidden
                ref={(el) => {
                  num.current[i] = el;
                }}
              />
              {keys && <kbd className="act-key">{slotKey(i)}</kbd>}
            </button>
            {name && <small className="act-name">{name}</small>}
          </span>
        );
      })}
    </div>
  );
}
