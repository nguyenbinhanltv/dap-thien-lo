// Nhạc Ải của chế độ Idle (`?game=idle`): chọn bài nền theo cảnh giới của Ải / Ải Chủ và âm báo thắng-bại-đợt mới.
// Phần chọn là hàm thuần (test được). `IdleMusic` chỉ nối vào audio.ts (`playMusic`/`playSting`); thiếu file thì im lặng.
// Sân khấu (`game/idle/stage.ts`) gọi `idleMusic.enter(...)`/`event(...)`; module này không import `game/idle`.
import { playMusic, playSting } from './audio';

export type IdleTrack = 'idle_ai_nk' | 'idle_ai_tc' | 'idle_ai_kd' | 'idle_ai_chu';
export type IdleEvent = 'win' | 'lose' | 'wave';

const STING: Record<IdleEvent, string> = { win: 'sting_idle_win', lose: 'sting_idle_lose', wave: 'sting_idle_wave' };
/** Âm báo đợt mới nhỏ hơn thắng/bại để không lấn nhạc nền. */
const STING_VOL: Record<IdleEvent, number> = { win: 1, lose: 0.9, wave: 0.6 };

/** Cảnh giới (0 Ngưng Khí, 1 Trúc Cơ, ≥2 Kết Đan trở lên) → bài nền; Ải Chủ luôn dùng bài riêng. */
export function idleTrackFor(realm: number, boss: boolean): IdleTrack {
  if (boss) return 'idle_ai_chu';
  if (realm <= 0) return 'idle_ai_nk';
  return realm === 1 ? 'idle_ai_tc' : 'idle_ai_kd';
}

export class IdleMusic {
  private track: IdleTrack | null = null;

  /** Vào Ải/tầng: chỉ đổi bài khi bài đổi (cùng nhóm giữ nguyên, không ngắt). Trả bài đang phát. */
  enter(realm: number, boss: boolean, fade = 2.5): IdleTrack {
    const t = idleTrackFor(realm, boss);
    if (t !== this.track) {
      this.track = t;
      playMusic(t, boss ? 1.2 : fade);
    }
    return t;
  }

  /** Âm báo một lần; trả false khi không phát được (tắt tiếng/chưa có file). */
  event(e: IdleEvent): boolean {
    return playSting(STING[e], STING_VOL[e]);
  }

  /** Rời chế độ Idle: tắt nhạc nền. */
  leave(fade = 1.5): void {
    if (this.track === null) return;
    this.track = null;
    playMusic(null, fade);
  }

  get current(): IdleTrack | null {
    return this.track;
  }
}

export const idleMusic = new IdleMusic();
