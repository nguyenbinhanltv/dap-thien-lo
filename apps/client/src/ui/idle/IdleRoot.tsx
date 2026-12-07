import { useEffect, useRef, useState } from 'react';
import { ROOM_IDLE } from '@dtl/shared';
import { FLAGS } from '../../base/flags';
import { Game } from '../../game/engine';
import { IdleApp, StageHud } from './IdleApp';
import { type IdleApi, createLocalIdleApi, idleApi, setIdleApi } from './api';
import { demoState, isDemoKind } from './demo';
import { createMockSect, sectMockKind } from './sect/sectMock';
import { createMockGift, giftMockKind } from './gift/giftMock';
import { I } from './common';
import { connectRemoteIdle } from './remote';
import './idle.css';

/**
 * Gốc UI game idle (`?game=idle`): vào room `idle` của server thật rồi dựng `IdleApp`. `?idle=mock` dùng API cục bộ (không server).
 * `show = false` (màn tải còn che): vẫn nối room ngay nhưng chưa vẽ gì, để khi màn tải tắt thì vỏ idle hiện luôn,
 * không lóe thêm một ô "đang vào" giữa hai màn. `onSettled` báo khi đã có API hoặc đã thất bại (màn tải chờ mốc này).
 */
/**
 * API cục bộ của `?idle=mock`. Thêm `&demo=new|mid|far|ready` thì dùng save mẫu của trang xem (`demo.ts`; `far` = cấp 32, đã hạ Ải Chủ cảnh giới đầu; `ready` = còn một Ải Chủ sẵn sàng + có đan)
 * để chụp trên sân khấu 3D các tab bị khóa cấp như Thiên Thử (`pnpm shots idleui --motion 1 --game 1 --only chal`). Chỉ công cụ xem/chụp, không chạm server.
 */
let mockSeeded = false;
function mockApi(): IdleApi {
  const q = new URLSearchParams(location.search);
  const demo = q.get('demo');
  if (!mockSeeded && isDemoKind(demo)) setIdleApi(createLocalIdleApi(Date.now, demoState(Date.now(), demo)));
  const api = idleApi();
  // `&sect=1|claim|spent`: Tông Môn Ải Chủ giả (vòng #C40), để thấy tab Tông Môn trên sân khấu 3D không cần server
  const sect = sectMockKind(q.get('sect'));
  if (!mockSeeded && sect && !api.sect) api.sect = createMockSect(api, Date.now, sect);
  // `&gift=1|empty|spent`: Tặng Lễ / Đạo Hữu giả (vòng #C42), hộp thư quà ở cuối Bảo Các không cần server
  const gift = giftMockKind(q.get('gift'));
  if (!mockSeeded && gift && !api.gift) api.gift = createMockGift(Date.now, gift);
  mockSeeded = true;
  return api;
}

/** `hudOnly`: chỉ HUD sân khấu (`StageHud`), không vỏ idle; trang công cụ dev Diễn Võ dùng. */
export function IdleRoot({ show = true, onSettled, hudOnly = false }: { show?: boolean; onSettled?: () => void; hudOnly?: boolean }) {
  const [api, setApi] = useState<IdleApi | null>(() => (FLAGS.idleMock ? mockApi() : null));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (FLAGS.idleMock) return;
    let closed = false;
    let close: (() => void) | null = null;
    void (async () => {
      try {
        const room = await Game.join(ROOM_IDLE, {});
        const conn = await connectRemoteIdle(room, undefined, async (old) => {
          // nối lại phiên cũ; không được (server khởi động lại) thì vào hub mới
          try {
            if (old.reconnectionToken && Game.client) return await Game.client.reconnect(old.reconnectionToken);
          } catch {
            /* vào mới */
          }
          return Game.join(ROOM_IDLE, {});
        });
        if (closed) return conn.close();
        close = conn.close;
        setIdleApi(conn.api);
        setApi(conn.api);
        // Người mới (chưa thắng trận nào, chưa cày): tự cày Ải 1 Tầng 1 để thấy ngay trận và HUD.
        const v = conn.api.view();
        if (!v.farm && v.level === 1 && (v.best.ai_nk_1 ?? 0) === 0) void conn.api.farmStart('ai_nk_1', 1);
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
  return hudOnly ? <StageHud api={api} /> : <IdleApp api={api} />;
}
