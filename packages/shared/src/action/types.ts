// Kiểu dữ liệu và hằng số của chế độ chơi tay (action mode). SSOT: docs/handbook/action-mode.md.
// Trận chơi tay chạy TỪNG BƯỚC ở client (`ActionSim`, 30 Hz) trên cùng lõi chiến đấu với mô phỏng idle (`../idle/combatCore.ts`).
// Kết quả trận do client báo (ngoại lệ có chủ đích, game chơi với bạn bè); server chỉ cấp thưởng có giới hạn (PR3).
import type { IdleBossRules, IdleBuild, IdleEnemy, IdleMarkRule } from '../idle/simtypes';

/** Nhịp mô phỏng (bước/giây) và bước cố định. */
export const ACTION_HZ = 30;
export const ACTION_DT = 1 / ACTION_HZ;
/** Bầy quái: mỗi nhóm quái thường nhân số lượng, chia máu mỗi con. Tinh anh/Ải Chủ giữ nguyên. */
export const HORDE_MUL = 3;
export const HORDE_HP_DIV = 2.4;
/** Tốc độ chạy của người chơi (m/s). */
export const ACTION_PLAYER_SPEED = 6;
/** Quái sinh trên vòng cách người chơi trong khoảng này (m). */
export const ACTION_SPAWN_RING: readonly [number, number] = [12, 16];
/** Vạch cảnh báo đòn đặc biệt của quái hiện bao lâu trước khi nổ (giây). */
export const ACTION_TELE_SEC = 0.8;
/** Số quái sống cùng lúc tối đa: desktop / chất lượng thấp, di động. */
export const ACTION_ALIVE_MAX = { desktop: 40, low: 24 } as const;
/** Tầm đòn thường của người chơi (m, tính từ mép thân). */
export const ACTION_BASIC_RANGE = 3.2;
/** Bán kính "thấy địch" để chọn mục tiêu chiêu/điều kiện Pháp Lệnh khi tự động (m). */
export const ACTION_AGGRO = 11;
/** Kẹp tầm chiêu (dữ liệu cũ có tầm 26–30 m của MMORPG). */
export const ACTION_REACH_CLAMP: readonly [number, number] = [3, 12];
/** Khoảng nghỉ giữa hai đợt (giây). */
export const ACTION_WAVE_GAP_SEC = 0.6;
/** Ô chiêu: 0..3 = 4 luật Pháp Lệnh dồn theo thứ tự khe (`actionSlotRules`), 4 = tuyệt chiêu. */
export const ACTION_SLOTS = 5;
export const ACTION_ULT_SLOT = 4;

export interface ActionWaveGroup {
  enemy: IdleEnemy;
  /** Số con (đã nhân bầy). */
  count: number;
  /** Bán kính vòng sinh quanh người chơi (m). */
  ring: number;
  /** Giây kể từ đầu đợt tới con đầu tiên. */
  delaySec: number;
}

export interface ActionWave {
  groups: ActionWaveGroup[];
  /** Giãn cách giữa hai con liên tiếp trong cùng nhóm (giây). */
  trickleSec: number;
}

/** Kế hoạch một trận chơi tay: dữ liệu thuần JSON, server dựng (`actionPlan()` ở `packages/content/src/idleBuild.ts`) và gửi kèm token. */
export interface ActionPlan {
  v: 1;
  seed: number;
  mode: 'farm' | 'boss';
  stage: string;
  tier: number;
  build: IdleBuild;
  waves: ActionWave[];
  /** Luật Ải Chủ (quái `boss` đầu tiên của trận). */
  boss?: IdleBossRules;
  marks: IdleMarkRule[];
  /** Trần thời gian (giây): hết giờ = hòa (`timeout`). */
  maxSec: number;
  /** Sân: tâm và nửa cạnh (hình vuông). Người chơi bắt đầu ở tâm. */
  arena: { cx: number; cz: number; half: number };
  /** Số quái sống cùng lúc tối đa; số còn lại xếp hàng chờ. */
  aliveMax: number;
}

/** Ý định người chơi ở một bước: hướng chạy (−1..1, tự chuẩn hóa), ô chiêu bấm ở bước này (−1 = không), tự động. */
export interface ActionInput {
  mx: number;
  mz: number;
  cast: -1 | 0 | 1 | 2 | 3 | 4;
  auto: boolean;
}

/** Thực thể đọc được từ ngoài (dựng hình, HUD). */
export interface ActionEnt {
  idx: number;
  team: 0 | 1;
  id: string;
  x: number;
  z: number;
  yaw: number;
  /** Bán kính thân (m). */
  r: number;
  hp: number;
  hpMax: number;
  alive: boolean;
  /** Đã vào sân (đang sống hoặc vừa chết). */
  visible: boolean;
  /** Đang di chuyển ở bước vừa rồi. */
  moving: boolean;
  stunned: boolean;
  elite: boolean;
  boss: boolean;
  /** Đợt (từ 0); quái triệu tập mang đợt hiện tại. */
  wave: number;
  /** Quái do Ải Chủ triệu tập (không tính vào tổng quái của trận). */
  summoned: boolean;
}

/** Cấp đòn cho trình bày: 0 thường, 1 nặng, 2 rất nặng (khớp `HitTier` của trình phát nhật ký client). */
export type ActionHitTier = 0 | 1 | 2;

/** Tín hiệu trình bày. Bao trùm kiểu `Cue` của trình phát nhật ký client (`apps/client/src/game/idle/replay.ts`), thêm `tele`/`move`. */
export type ActionCue =
  | { k: 'spawn'; idx: number }
  | { k: 'cast'; idx: number; skill: string; target: number }
  | { k: 'swing'; src: number; dst: number; skill?: string }
  | { k: 'hit'; src: number; dst: number; v: number; crit: boolean; skill?: string; tier: ActionHitTier; kill: boolean }
  | { k: 'heal'; idx: number; v: number }
  | { k: 'stun'; idx: number; sec: number }
  | { k: 'death'; idx: number; boss: boolean }
  | { k: 'wave'; n: number }
  | { k: 'enrage' }
  | { k: 'mech'; idx: number; kind: string }
  | { k: 'end'; winner: string }
  /** Vạch cảnh báo trên đất: tròn bán kính `r` tại (x,z), nổ sau `sec` giây. */
  | { k: 'tele'; x: number; z: number; r: number; sec: number; src: number };

export type ActionWinner = 'A' | 'B' | 'timeout';

/** Tổng kết trận (client gửi `kills/elites/bossKilled/won/durMs` cho server ở `action.finish`). */
export interface ActionSummary {
  kills: number;
  elites: number;
  /** Tổng quái của kế hoạch (không gồm quái triệu tập), xem `actionTotals`. */
  total: number;
  bossKilled: boolean;
  ended: boolean;
  winner: ActionWinner | '';
  won: boolean;
  /** Thời lượng mô phỏng (giây, bội của bước). */
  sec: number;
  durMs: number;
  /** Đợt hiện tại (từ 1) và tổng số đợt. */
  wave: number;
  waveCount: number;
}

export interface ActionCooldown {
  /** id chiêu ở ô; rỗng nếu ô trống. */
  id: string;
  /** Giây còn lại tới khi hồi xong (0 = sẵn sàng). */
  left: number;
  /** Tổng hồi chiêu (giây, sau giảm hồi chiêu). */
  total: number;
  /** Đủ linh lực/tư thế để ra (bỏ qua hồi chiêu). */
  usable: boolean;
}

export interface ActionSimOpts {
  /** Đẩy điểm `p` (bán kính `r`) ra khỏi vật cản của sân; đổi `p` tại chỗ. Không có thì chỉ kẹp trong `arena`. */
  collide?: (p: { x: number; z: number }, r: number) => void;
}
