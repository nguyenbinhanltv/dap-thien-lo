import { PILLS_PER_BATTLE, pillDef, type IdleViewState } from '@dtl/shared';
import { I, pillName } from './common';
import './alch.css';
import { TmArt } from './TmArt';
import { ownedPills, pillEffect, pillPick, usePillPick } from './pillpick';

/**
 * Hàng chọn đan trước nút đánh Ải Chủ/Tháp/boss Tông Môn (P7-2): chip theo viên có trong túi, tối đa 2 loại khác chỉ số.
 * Vòng tinh chỉnh #C5 ("Cổ Tịch Sống", cùng ngôn ngữ chip mực của thẻ Ải Chủ #C3): mỗi viên là một chip giấy viền cọ mực —
 * tranh viên đan trên đĩa giấy tròn, tên + hiệu lực (Công/Thủ/Chí mạng +n%) + số viên trong túi; chọn thì chip thấm mực, chữ giấy,
 * đĩa viền kim và một dấu ấn kim ở góc. Đầu hàng có ấn đếm "n/2". Chỉ ý định gửi kèm tin đánh (server kiểm túi, trừ viên).
 */
export function PillPicker({ v }: { v: Pick<IdleViewState, 'bag' | 'alch'> }) {
  const sel = usePillPick();
  if (!v.alch?.unlocked) return null;
  const owned = ownedPills(v.bag);
  return (
    <div className="pp" data-testid="idle-pill-picker" data-has={owned.length ? '1' : undefined}>
      <div className="pp-h">
        <small className="idle-dim">{owned.length ? I('pill.pick') : I('pill.none')}</small>
        {owned.length > 0 && (
          <span className="pp-n" data-on={sel.length ? '1' : undefined}>
            {sel.length}/{PILLS_PER_BATTLE}
          </span>
        )}
      </div>
      {owned.length > 0 && (
        <div className="pp-chips">
          {owned.map((p) => {
            const on = sel.includes(p.id);
            return (
              <button key={p.id} type="button" className="pp-chip" aria-pressed={on} data-stat={pillDef(p.id)?.stat} onClick={() => pillPick.toggle(p.id)} data-testid={'idle-pill-' + p.id}>
                <TmArt id={p.id} size={30} fallback="elixir" kind="pill" round tone={on ? 'gold' : undefined} className="pp-art" />
                <span className="pp-t">
                  <b>{pillName(p.id)}</b>
                  <small>{pillEffect(p.id)}</small>
                </span>
                <span className="pp-q">×{p.n}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
