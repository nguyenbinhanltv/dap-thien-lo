import { useState } from 'react';
import type { IdleTowerBoardRow } from '@dtl/shared';
import { Button } from '../../u2/win';
import type { IdleApi } from '../api';
import { I } from '../common';

/** Bảng Đạp Thiên Tháp của mùa (cả nhóm bạn): bấm để tải từ server, bấm lại để ẩn. Chỉ hiện khi API có `towerBoard`. */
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
    <div className="idle-tower-board" data-testid="idle-tower-board">
      <Button size="s" disabled={busy} onClick={() => void load()} data-testid="idle-tower-board-toggle">
        {rows ? I('tower.board.hide') : I('tower.board.show')}
      </Button>
      {failed && (
        <p className="idle-note idle-warn" role="alert">
          {I('tower.board.fail')}
        </p>
      )}
      {rows &&
        (rows.length === 0 ? (
          <p className="idle-note">{I('tower.board.empty')}</p>
        ) : (
          <ol className="idle-list" data-testid="idle-tower-board-rows">
            {rows.map((r) => (
              <li key={r.rank} className="idle-row" data-mine={r.mine ? '1' : undefined}>
                <span>
                  {r.rank}. {r.name}
                </span>
                <b>{I('tower.floor', { n: r.floor })}</b>
              </li>
            ))}
          </ol>
        ))}
    </div>
  );
}
