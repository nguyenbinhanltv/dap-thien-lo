import { useSyncExternalStore } from 'react';
import { Game } from '../../game/engine';
import { Button } from '../u2/win';
import { set } from '../store';
import type { IdleApi } from './api';
import { I } from './common';

const NOOP = (): (() => void) => () => {};

/** Dải báo mất kết nối: đang nối lại (tự thử nhiều lần ~90 s) rồi hết lần thì mới có nút Thử lại (về màn đăng nhập như `ErrorPanel`). */
export function LinkBanner({ api }: { api: IdleApi }) {
  const status = useSyncExternalStore(api.link?.subscribe ?? NOOP, api.link?.status ?? (() => 'ok' as const));
  if (status === 'ok') return null;
  return (
    <p className="idle-note idle-warn idle-linkbar" role="alert" data-testid="idle-link">
      {I(status === 'retrying' ? 'link.retrying' : 'link.lost')}{' '}
      {status === 'lost' && (
        <Button
          size="s"
          onClick={() => {
            Game.current?.dispose();
            set({ phase: 'login', error: '', needName: false });
          }}
        >
          {I('link.retry')}
        </Button>
      )}
    </p>
  );
}
