import type { AnimState } from './view';

/**
 * Trạng thái animation. `idle`…`death` là trạng thái nền (lặp hoặc kẹp cuối) chọn từ `AnimState`;
 * `attack`, `hit` là đòn một lần chồng lên nền rồi trả về.
 */
export type CharState =
  | 'idle'
  | 'combatIdle'
  | 'walk'
  | 'run'
  | 'back'
  | 'strafeL'
  | 'strafeR'
  | 'jump'
  | 'fly'
  | 'sky'
  | 'meditate'
  | 'cast'
  | 'stun'
  | 'death'
  | 'attack'
  | 'hit'
  | 'dash';

/** Trạng thái → tên clip trong GLB. Thiếu clip thì lùi theo `FALLBACK`. */
export type ClipMap = Partial<Record<CharState, string>>;

/** Trạng thái lùi khi asset không có clip riêng (null = bỏ qua, giữ clip đang chạy). */
const FALLBACK: Record<CharState, CharState | null> = {
  idle: null,
  combatIdle: 'idle',
  walk: 'run',
  run: 'walk',
  // Đi lùi/ngang thiếu clip K-3 (chưa nạp xong hoặc asset không phải người) thì chạy bình thường.
  back: 'run',
  strafeL: 'run',
  strafeR: 'run',
  dash: 'run',
  jump: 'idle',
  fly: 'idle',
  sky: 'fly',
  meditate: 'idle',
  cast: 'combatIdle',
  stun: 'combatIdle',
  death: null,
  attack: null,
  hit: null,
};

/** Dưới tốc độ này coi là đứng yên (m/s, trước scale). */
export const MOVE_MIN = 0.3;
/**
 * Bước animation (giây) của một khung. `own` = giờ riêng sau khựng đòn (`HitReact.update`), `lag` = độ trễ đồng hồ trận (#C47, chỉ quái chế độ chơi tay),
 * `hold` = đòn lớn đang chờ / chưa chạm (đi theo đồng hồ trận). `keepMover` (T3 08/12): model có ghim chân đang di chuyển thì đi GIỜ THẬT, bỏ khựng đòn:
 * khựng đứng cả hai chân mà gốc vẫn đi theo mô phỏng (6 m/s = 10 cm mỗi khung) nên chân trụ đang ghim bị kéo quá `maxShift` rồi nhả, nhảy 10–20 cm;
 * cùng quy ước với lần chậm `keepMover` của Biển Quái (#C53, `frameLoop`).
 */
export function animStep(realDt: number, own: number, lag: number | undefined, hold: boolean, keepMover: boolean): number {
  if (lag === undefined) return keepMover ? realDt : own;
  return hold ? Math.max(0, realDt - lag) : Math.min(own, Math.max(0, realDt - lag));
}
/** Từ tốc độ này (× tốc độ tham chiếu của clip chạy) chuyển đi → chạy. */
const RUN_FROM = 0.6;

/**
 * Gia tốc (m/s², trị tuyệt đối) mà từ đó tốc độ trong băng "đi" chỉ là đang lướt qua (vừa bấm hoặc vừa thả phím), không phải đi đều.
 * Đường tốc độ làm mượt của người chơi (`stagePresenter`, nội suy #C51) đổ từ 6 m/s về 0 với gia tốc cỡ 20–120 m/s²; đi đều gần 0.
 */
export const LOCO_TRANSIENT = 4;

/**
 * Trạng thái nền theo thứ tự ưu tiên: chết > choáng > thiền > bay > trên không > niệm chú > di chuyển > đứng.
 * `accel` (m/s², mặc định 0 = như cũ): tốc độ chỉ lướt qua băng đi thì KHÔNG vào `walk` (#C54): tăng tốc → `run` ngay, giảm tốc → đứng ngay.
 * Trước đây thả phím lúc chạy đi qua 7 khung `walk` (clip tua về 0) rồi mới đứng, chạm nhẹ phím đi qua 3 trạng thái: chân "vấp" một nhịp.
 */
export function baseState(a: AnimState, refSpeed: number, combatBias = false, accel = 0): CharState {
  if (a.dead) return 'death';
  if (a.stunned) return 'stun';
  if (a.meditating) return 'meditate';
  if (a.flying) return a.sky ? 'sky' : 'fly';
  if (a.airborne) return 'jump';
  if (a.casting) return 'cast';
  if (a.speed > MOVE_MIN) {
    if (a.moveDir === 'back') return 'back';
    if (a.moveDir === 'left') return 'strafeL';
    if (a.moveDir === 'right') return 'strafeR';
    if (a.speed >= refSpeed * RUN_FROM || accel > LOCO_TRANSIENT) return 'run';
    if (accel >= -LOCO_TRANSIENT) return 'walk';
  }
  return a.combat || combatBias ? 'combatIdle' : 'idle';
}

/** Tên clip cho trạng thái, đi theo chuỗi lùi; null nếu không có clip nào phù hợp. */
export function clipFor(state: CharState, map: ClipMap, has: (clip: string) => boolean): string | null {
  const seen = new Set<CharState>();
  let s: CharState | null = state;
  while (s && !seen.has(s)) {
    seen.add(s);
    const c = map[s];
    if (c && has(c)) return c;
    s = FALLBACK[s];
  }
  return null;
}

/** Hệ số tốc độ phát clip di chuyển để chân không trượt: tốc độ thật / tốc độ của clip ở 1×. */
export function locomotionScale(speed: number, refSpeed: number): number {
  return Math.min(2.6, Math.max(0.45, speed / Math.max(0.01, refSpeed)));
}

/** Trạng thái nền là di chuyển (clip lặp theo tốc độ, chân bám đất). */
export const LOCO_STATES: ReadonlySet<CharState> = new Set<CharState>(['walk', 'run', 'back', 'strafeL', 'strafeR']);
