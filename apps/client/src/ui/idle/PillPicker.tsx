import type { IdleViewState } from '@dtl/shared';
import { BrushButton } from '../u2/tm';
import { I, pillName } from './common';
import './alch.css';
import { TmArt } from './TmArt';
import { ownedPills, pillPick, usePillPick } from './pillpick';

/** Hàng chọn đan trước nút đánh Ải Chủ/Tháp (P7-2): chip theo viên có trong túi, tối đa 2 loại khác chỉ số. */
export function PillPicker({ v }: { v: Pick<IdleViewState, 'bag' | 'alch'> }) {
  const sel = usePillPick();
  if (!v.alch?.unlocked) return null;
  const owned = ownedPills(v.bag);
  return (
    <div className="pp" data-testid="idle-pill-picker">
      <small className="idle-dim">{owned.length ? I('pill.pick') : I('pill.none')}</small>
      <div className="pp-chips">
        {owned.map((p) => (
          <BrushButton key={p.id} variant="ink" size="s" selected={sel.includes(p.id)} onClick={() => pillPick.toggle(p.id)} data-testid={'idle-pill-' + p.id}>
            <TmArt id={p.id} size={22} fallback="elixir" className="pp-art" /> {pillName(p.id)} ×{p.n}
          </BrushButton>
        ))}
      </div>
    </div>
  );
}
