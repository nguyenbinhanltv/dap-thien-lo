// Khởi động trang quản trị Diễn Võ Trường (`/dienvo`, chỉ bản dev; nạp động từ `main.tsx` sau khi sổ núm đã bật).
// Không màn tiêu đề, không khung đăng nhập, không vỏ idle 5 tab: tự đăng nhập tài khoản thử, dựng ĐÚNG engine/renderer/sân khấu của game
// (cùng mã nên hình giống hệt), chỉ thêm HUD sân khấu (`StageHud`) và vỏ "Xưởng" (gắn qua móc sân khấu `game/engine/stageHooks.ts`).
// Dữ liệu idle giả cục bộ (`FLAGS.idleMock`, mặc định của trang); `?gm=1` nối server thật + lệnh GM idle (server cần `IDLE_DEV_GM=1`).
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { APPEARANCE, t } from '@dtl/content';
import { type Appearance, ROOM_IDLE, defaultAppearance, parseAppearance, validName } from '@dtl/shared';
import '../styles.css';
import '../styles.kit.css';
import '../ui/u2/tm/tm.css';
import './page.css';
import { FLAGS } from '../base/flags';
import { Game } from '../game/engine';
import { setStageHooks } from '../game/engine/stageHooks';
import { prefetchManifest } from '../game/core/preload';
import { startHires } from '../game/hires';
import { unlockAudio } from '../game/audio/audio';
import { mountDienVo, mountDienVoAction } from '../game/dienvo/mount';
import { installTouchMode } from '../input/touchMode';
import { applyUiArt } from '../ui/Art';
import { type IdleApi, idleApi, setIdleApi } from '../ui/idle/api';
import { BattleHud } from '../ui/idle/BattleHud';
import { PlayHud } from '../ui/idle/action/ActionHud';
import { LinkBanner } from '../ui/idle/LinkBanner';
import { I } from '../ui/idle/common';
import { connectRemoteIdle } from '../ui/idle/remote';
import '../ui/idle/idle.css';
import '../ui/idle/shell.css';
import { set, useUI } from '../ui/store';
import { BrushButton } from '../ui/u2/tm';
import { installMotion } from '../ui/u2/shell/motion';
import { installUiScale } from '../ui/uiScale';

/** Đạo hiệu tài khoản thử của trang (riêng với `dtl.devName` của trang game để hai tab không đá nhau). */
const NAME_KEY = 'dtl.dienvo.name';

/** `?auto=<tên>` thắng; không thì tên đã nhớ; chưa có thì sinh `DienVo<4 số>` và nhớ. */
export function dvLoginName(auto: string | null, store: Pick<Storage, 'getItem' | 'setItem'> | null, rnd: () => number = Math.random): string {
  if (auto && validName(auto)) return auto.trim();
  try {
    const v = store?.getItem(NAME_KEY);
    if (v && validName(v)) return v;
  } catch {
    /* localStorage bị chặn: dùng tên mới */
  }
  const n = `DienVo${1000 + Math.floor(rnd() * 9000)}`;
  try {
    store?.setItem(NAME_KEY, n);
  } catch {
    /* không nhớ được cũng không sao */
  }
  return n;
}

/** Ngoại hình như màn đăng nhập của game (`dtl.look`; nhân vật nữ: `{"g":"f"}`). */
function look(): Appearance {
  try {
    return parseAppearance(APPEARANCE, JSON.parse(localStorage.getItem('dtl.look') ?? 'null')) ?? defaultAppearance(APPEARANCE);
  } catch {
    return defaultAppearance(APPEARANCE);
  }
}

const storage = (): Storage | null => {
  try {
    return localStorage;
  } catch {
    return null;
  }
};

function connect(): void {
  void Game.connect({ dev: dvLoginName(FLAGS.auto, storage()), ap: look() });
}

/**
 * API idle của trang: mặc định API cục bộ (`FLAGS.idleMock`); `?gm=1` vào hub idle của server thật (cùng đường với `IdleRoot` của game,
 * để lệnh GM `window.__idleGm` có kênh). Không dùng `IdleRoot` vì trang không có vỏ idle.
 */
function useDvIdleApi(): { api: IdleApi | null; failed: boolean } {
  const [api, setApi] = useState<IdleApi | null>(() => (FLAGS.idleMock ? idleApi() : null));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (FLAGS.idleMock) return;
    let closed = false;
    let close: (() => void) | null = null;
    void (async () => {
      try {
        const conn = await connectRemoteIdle(await Game.join(ROOM_IDLE, {}), undefined, async (old) => {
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
      } catch {
        if (!closed) setFailed(true);
      }
    })();
    return () => {
      closed = true;
      close?.();
    };
  }, []);
  return { api, failed };
}

/** Chỉ HUD sân khấu của game (HUD phát lại / HUD chơi tay), không thanh trên, không dock 5 tab, không trang tab. */
function StageHud() {
  const { api, failed } = useDvIdleApi();
  if (!api)
    return (
      <div className="idle-ui idle-wait" data-testid="idle-connecting">
        <p className="idle-note" role={failed ? 'alert' : 'status'}>
          {I(failed ? 'remote.error' : 'remote.connecting')}
        </p>
      </div>
    );
  return (
    <div className="idle-ui idle-app" data-testid="idle-stage-hud">
      <LinkBanner api={api} />
      {FLAGS.play === 'action' ? <PlayHud api={api} /> : <BattleHud api={api} variant="home" />}
    </div>
  );
}

function DienVoPage() {
  const phase = useUI((s) => s.phase);
  const error = useUI((s) => s.error);
  useEffect(() => void applyUiArt(), []);
  if (phase === 'game') return <StageHud />;
  return (
    <div className="dvp-boot" role="status" aria-live="polite" data-testid="dienvo-boot" data-phase={phase}>
      <p className="dvp-title">{t('dienvo.title')}</p>
      {phase === 'error' ? (
        <>
          <p className="dvp-err" role="alert">
            {error}
          </p>
          <BrushButton
            variant="gold"
            onClick={() => {
              Game.current?.dispose();
              set({ error: '' });
              connect();
            }}
          >
            {t('ui.login.retry')}
          </BrushButton>
        </>
      ) : (
        <p className="dvp-line">{I('remote.connecting')}</p>
      )}
    </div>
  );
}

/** Dựng trang: móc sân khấu → khung `#stage` → React → nối server (đăng nhập thử). */
export function bootDienVo(root: HTMLElement): void {
  // Vỏ Xưởng gắn lên sân khấu game qua móc (game không import phòng tập); trận luôn dựng cục bộ (trừ `?gm=1`: FLAGS.idleMock = false)
  setStageHooks({ localLab: true, onIdleStage: mountDienVo, onActionStage: mountDienVoAction });
  const stage = document.createElement('div');
  stage.id = 'stage';
  document.body.prepend(stage);
  document.body.dataset.page = 'dienvo';
  installTouchMode();
  installUiScale();
  installMotion();
  prefetchManifest();
  const unlock = () => unlockAudio();
  document.addEventListener('pointerdown', unlock, { once: true, capture: true });
  document.addEventListener('keydown', unlock, { once: true, capture: true });
  createRoot(root).render(<DienVoPage />);
  startHires();
  connect();
}
