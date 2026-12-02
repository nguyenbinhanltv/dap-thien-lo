import { useEffect, useRef } from 'react';
import { t } from '@dtl/content';
import { TmIcon } from '../../u2/tm';
import { actionStore, type ActionSlotInfo } from '../../../game/action/actionStore';
import { I } from '../common';
import { cdFrac, cdText, slotKey, slotState } from './cooldown';

const skillName = (id: string): string => (id ? t('skill.' + id + '.name') : '');

/**
 * Thanh kỹ năng chế độ chơi tay: 4 ô Pháp Lệnh + ô tuyệt chiêu (vòng kim tuyến). Bấm ô (hoặc phím 1–5) = xin tung chiêu ở bước mô phỏng kế.
 * Vòng hồi chiêu vẽ bằng biến CSS `--cd` (0..1) ghi THẲNG vào DOM mỗi khung qua `actionStore.onFrame`: không render lại React.
 * `keys` = hiện nhãn phím (desktop); màn chạm ẩn nhãn phím, nút to hơn (≥ 44 px, `action.css`).
 */
export function SkillBar({ slots, keys }: { slots: readonly ActionSlotInfo[]; keys: boolean }) {
  const btn = useRef<(HTMLButtonElement | null)[]>([]);
  const num = useRef<(HTMLElement | null)[]>([]);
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
          if (el.dataset.state !== st) el.dataset.state = st;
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
