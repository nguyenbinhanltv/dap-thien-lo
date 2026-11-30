import { useEffect, useState, useSyncExternalStore } from 'react';
import { Game } from '../../game/engine';
import { Button } from '../u2/win';
import { set } from '../store';
import type { IdleApi } from './api';
import { I } from './common';

const NOOP = (): (() => void) => () => {};

/** Về màn đăng nhập (như `ErrorPanel`). */
function toTitle(): void {
  Game.current?.dispose();
  set({ phase: 'login', error: '', needName: false });
}

/**
 * Thanh mực báo mất kết nối. Đang nối lại (thử mãi, backoff trần 30 s): hiện đếm ngược tới lần thử kế tiếp + "Thử ngay" + "Về tiêu đề".
 * `lost` (server chủ động đóng, vd. phiên bị thay): chỉ còn "Thử lại" về tiêu đề.
 */
export function LinkBanner({ api }: { api: IdleApi }) {
  const status = useSyncExternalStore(api.link?.subscribe ?? NOOP, api.link?.status ?? (() => 'ok' as const));
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (status !== 'retrying') return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [status]);
  if (status === 'ok') return null;
  const at = status === 'retrying' ? (api.link?.nextRetryAt?.() ?? null) : null;
  const secs = at === null ? null : Math.max(0, Math.ceil((at - now) / 1000));
  return (
    <p className="idle-note idle-warn idle-linkbar" role="alert" data-testid="idle-link">
      <span>{I(status === 'retrying' ? 'link.retrying' : 'link.lost')}</span>
      {secs !== null && <span data-testid="idle-link-count">{I('link.countdown', { n: secs })}</span>}
      {status === 'retrying' && api.link?.retryNow && (
        <Button size="s" onClick={() => api.link?.retryNow?.()} data-testid="idle-link-now">
          {I('link.now')}
        </Button>
      )}
      <Button size="s" onClick={toTitle} data-testid="idle-link-title">
        {I(status === 'retrying' ? 'link.title' : 'link.retry')}
      </Button>
    </p>
  );
}
