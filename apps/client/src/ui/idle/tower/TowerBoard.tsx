import { useState, type CSSProperties } from 'react';
import type { IdleTowerBoardRow } from '@dtl/shared';
import { BrushButton } from '../../u2/tm';
import type { IdleApi } from '../api';
import { I, term } from '../common';
import { EmptyArt } from '../ScreenArt';

/**
 * Bảng Đạp Thiên Tháp của mùa (cả nhóm bạn): bấm để tải từ server, bấm lại để ẩn. Chỉ hiện khi API có `towerBoard`.
 * Hình (vòng #C2): "bảng vàng" khung gỗ mực viền kim có mái như bảng xếp hạng Luận Đạo; ba hạng đầu số chữ giấy trên vệt kim, dòng của mình viền ngọc;
 * bảng nổi lên từ sương, từng dòng nối đuôi nhau (`--tw-i`). Nút mở dùng ấn `seal` như Công Trạng Bảng (vòng #C77: cuộn thư xiên 16 px đọc như con bướm).
 */
export function TowerBoard({ api }: { api: IdleApi }) {
  const [rows, setRows] = useState<IdleTowerBoardRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!api.towerBoard) return null;
  const load = async (): Promise<void> => {
    if (!api.towerBoard || busy) return;
    if (rows) return setRows(null);
    setBusy(true);
    const r = await api.towerBoard();
    setBusy(false);
    setFailed(!r.ok);
    if (r.ok) setRows(r.rows);
  };
  return (
    <div className="tw-board-w" data-testid="idle-tower-board">
      <BrushButton
        variant="ink"
        size="s"
        icon="seal"
        selected={!!rows}
        disabled={busy}
        onClick={() => void load()}
        data-testid="idle-tower-board-toggle"
      >
        {rows ? I('tower.board.hide') : I('tower.board.show')}
      </BrushButton>
      {failed && (
        <p className="idle-note idle-warn" role="alert">
          {I('tower.board.fail')}
        </p>
      )}
      {rows && (
        <section className="tw-board tm-mist-rise">
          <h5 className="tw-board-h">{term('tower')}</h5>
          {rows.length === 0 ? (
            <EmptyArt kind="pvp">{I('tower.board.empty')}</EmptyArt>
          ) : (
            <ol className="tw-rank" data-testid="idle-tower-board-rows">
              {rows.map((r, i) => (
                <li
                  key={r.rank}
                  className="tm-mist-rise"
                  style={{ '--tw-i': Math.min(i, 8) } as CSSProperties}
                  data-top={r.rank <= 3 ? '1' : undefined}
                  data-mine={r.mine ? '1' : undefined}
                >
                  <i className="tw-no">{r.rank}</i>
                  <span className="tw-name">{r.name}</span>
                  <b>{I('tower.floor', { n: r.floor })}</b>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}
