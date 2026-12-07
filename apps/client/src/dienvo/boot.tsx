// Khởi động trang quản trị Diễn Võ Trường (`/dienvo`, chỉ bản dev; nạp động từ `main.tsx` sau khi sổ núm đã bật).
// Không màn tiêu đề, không khung đăng nhập, không vỏ idle 5 tab: tự đăng nhập tài khoản thử, dựng ĐÚNG engine/renderer/sân khấu của game
// (cùng mã nên hình giống hệt), chỉ thêm HUD sân khấu (`IdleRoot hudOnly`) và vỏ "Xưởng" (gắn qua móc sân khấu `game/engine/stageHooks.ts`).
// Dữ liệu idle giả cục bộ (`FLAGS.idleMock`, mặc định của trang); `?gm=1` nối server thật + lệnh GM idle (server cần `IDLE_DEV_GM=1`).
import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { APPEARANCE, t } from '@dtl/content';
import { type Appearance, defaultAppearance, parseAppearance, validName } from '@dtl/shared';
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
import { IdleRoot } from '../ui/idle/IdleRoot';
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

function DienVoPage() {
  const phase = useUI((s) => s.phase);
  const error = useUI((s) => s.error);
  useEffect(() => void applyUiArt(), []);
  if (phase === 'game') return <IdleRoot hudOnly />;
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
        <p className="dvp-line">{t(phase === 'loading' ? 'dienvo.page.loading' : 'dienvo.page.connecting')}</p>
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
