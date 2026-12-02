// Cảnh đo của game idle dùng chung cho `check:black`, `compat`, `bench:load` và `shots`: mọi cảnh phát bằng chính sân khấu idle thật (`Game` + `IdleStage` + HUD),
// chỉ khác cách nạp trận. Cảnh `?idle=mock` là trận THỬ CỤC BỘ (không cần server idle, xác định theo seed); `server` đi qua server thật (đăng nhập thử, trận do server tạo).
//   thiluyen  Đài Thí Luyện (cày Ải 1)         ?idle=mock&play=idle
//   aichu     Ải Chủ (boss, cận cảnh, vạch báo)  ?idle=mock&play=idle&boss=1&stage=ai_nk_1
//   thap      Đạp Thiên Tháp, tầng Ải Chủ (10)    ?idle=mock&tower=10
//   pvp       Luận Đạo (hai lượt đổi bên)        ?idle=mock&pvp=1
//   hanhdao   Chơi tay (mặc định của game): Kiếm tu cấp 8, Ải 1 Tầng 1, bầy quái, tự lái ở bản dev
//             ?idle=mock&play=action&path=kiem_tu&level=8&stage=ai_nk_1&tier=1&seed=1
//   server    Thí Luyện do server thật tạo trận   ?play=idle (không `idle=mock`; cần server, AUTH_DEV_BYPASS)
// Chế độ chơi tay là mặc định của game nên các cảnh phát lại ghi `play=idle` tường minh.
import type { Page } from 'playwright';

export interface IdleScene {
  id: string;
  desc: string;
  /** Chuỗi query thêm vào URL game (không có `&` đầu). */
  query: string;
}

export const IDLE_SCENES: IdleScene[] = [
  { id: 'thiluyen', desc: 'Đài Thí Luyện (trận cày thử)', query: 'idle=mock&play=idle' },
  { id: 'aichu', desc: 'Ải Chủ (boss thử, cận cảnh)', query: 'idle=mock&play=idle&boss=1&stage=ai_nk_1' },
  { id: 'thap', desc: 'Đạp Thiên Tháp, tầng 10 (Ải Chủ của tháp)', query: 'idle=mock&tower=10' },
  { id: 'pvp', desc: 'Luận Đạo (hai lượt đổi bên)', query: 'idle=mock&pvp=1' },
  { id: 'hanhdao', desc: 'Chơi tay (bầy quái, tự lái)', query: 'idle=mock&play=action&path=kiem_tu&level=8&stage=ai_nk_1&tier=1&seed=1' },
  { id: 'server', desc: 'Thí Luyện do server thật tạo trận', query: 'play=idle' },
];

export const sceneById = (id: string): IdleScene => {
  const s = IDLE_SCENES.find((x) => x.id === id);
  if (!s) throw new Error(`cảnh "${id}" không có (có: ${IDLE_SCENES.map((x) => x.id).join(', ')})`);
  return s;
};

/** Danh sách cảnh từ `--scenes a,b` (hoặc `all`). */
export function pickScenes(csv: string): IdleScene[] {
  if (csv === 'all') return IDLE_SCENES;
  return csv.split(',').filter(Boolean).map(sceneById);
}

/**
 * Chờ sân khấu dựng xong và trận đã chạy. Phát lại: có `__idle`, trận đang phát hoặc đã có đợt đầu. Chơi tay (cảnh `hanhdao`): có `__action`,
 * đã chạy hơn nửa giây mô phỏng; bật tự lái (né vạch, áp sát) để cảnh có đánh nhau thật. `__idle`/`__action` chỉ có ở bản dev.
 */
export async function waitIdleStage(page: Page, timeout = 90_000): Promise<void> {
  await page.waitForFunction(
    () => {
      const a = (window as unknown as { __action?: { state(): { steps: number } } }).__action;
      if (a) return a.state().steps > 15;
      const d = (window as unknown as { __idle?: { status(): { wave: number; time: number } } }).__idle;
      if (!d) return false;
      const s = d.status();
      return s.wave >= 1 && s.time > 0.5;
    },
    undefined,
    { timeout, polling: 250 },
  );
  await page.evaluate(() => (window as unknown as { __action?: { autopilot(on: boolean): void } }).__action?.autopilot(true));
}
