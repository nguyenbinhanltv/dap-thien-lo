import { useEffect, useRef, useState } from 'react';
import { ROOM_IDLE } from '@dtl/shared';
import { FLAGS } from '../../base/flags';
import { Game } from '../../game/engine';
import { IdleApp } from './IdleApp';
import { type IdleApi, idleApi, setIdleApi } from './api';
import { I } from './common';
import { connectRemoteIdle } from './remote';
import './idle.css';

/**
 * Gốc UI game idle (`?game=idle`): vào room `idle` của server thật rồi dựng `IdleApp`. `?idle=mock` dùng API cục bộ (không server).
 * Hướng tu lúc tạo trạng thái: `?path=kiem_tu|the_tu` (chỉ có tác dụng với nhân vật chưa có trạng thái idle).
 * `show = false` (màn tải còn che): vẫn nối room ngay nhưng chưa vẽ gì, để khi màn tải tắt thì vỏ idle hiện luôn,
 * không lóe thêm một ô "đang vào" giữa hai màn. `onSettled` báo khi đã có API hoặc đã thất bại (màn tải chờ mốc này).
 */
export function IdleRoot({ show = true, onSettled }: { show?: boolean; onSettled?: () => void }) {
  const [api, setApi] = useState<IdleApi | null>(() => (FLAGS.idleMock ? idleApi() : null));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (FLAGS.idleMock) return;
    let closed = false;
    let close: (() => void) | null = null;
    void (async () => {
      try {
        const path = new URLSearchParams(location.search).get('path') === 'the_tu' ? 'the_tu' : 'kiem_tu';
        const room = await Game.join(ROOM_IDLE, { path });
        const conn = await connectRemoteIdle(room, undefined, async (old) => {
          // nối lại phiên cũ; không được (server khởi động lại) thì vào hub mới
          try {
            if (old.reconnectionToken && Game.client) return await Game.client.reconnect(old.reconnectionToken);
          } catch {
            /* vào mới */
          }
          return Game.join(ROOM_IDLE, { path });
        });
        if (closed) return conn.close();
        close = conn.close;
        setIdleApi(conn.api);
        setApi(conn.api);
        // Người mới (chưa thắng trận nào, chưa cày): tự cày Ải 1 Tầng 1 để thấy ngay trận và HUD.
        const v = conn.api.view();
        // (có màn chọn hướng tu thì chọn xong mới cày: PathPicker tự bắt đầu; URL có `?path=` thì không hiện màn nên cày luôn)
        const picking = !!conn.api.setPath && !v.pathLocked && !new URLSearchParams(location.search).has('path');
        if (!picking && !v.farm && v.level === 1 && (v.best.ai_nk_1 ?? 0) === 0) void conn.api.farmStart('ai_nk_1', 1);
      } catch {
        if (!closed) setFailed(true);
      }
    })();
    return () => {
      closed = true;
      close?.();
    };
  }, []);
  const settled = !!api || failed;
  const settledCb = useRef(onSettled);
  settledCb.current = onSettled;
  useEffect(() => {
    if (settled) settledCb.current?.();
  }, [settled]);
  if (!show) return null;
  if (!api)
    return (
      <div className="idle-ui idle-shell idle-wait" data-testid="idle-connecting">
        <p className="idle-note" role={failed ? 'alert' : 'status'}>
          {I(failed ? 'remote.error' : 'remote.connecting')}
        </p>
      </div>
    );
  return <IdleApp api={api} />;
}
