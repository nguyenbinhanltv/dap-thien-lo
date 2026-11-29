// Idle auto-battler (P1): kiểu dữ liệu của Đồ Phổ, Khoáng Thạch, Ải, Ải Chủ, Pháp Lệnh, phần thưởng.
// SSOT thiết kế: docs/handbook/idle-design.md. Chỉ là schema; logic mô phỏng nằm ở P2 (`packages/shared/src/idle/`).
import type { Element } from '../elements';
import type { EquipSlot } from '../types';

/** Đại cảnh giới theo chỉ số `glossary.realms`: 0 Ngưng Khí … 8 Dương Thực. */
export const IDLE_REALM_COUNT = 9;

/** Hệ số 4 khe chủ động của Pháp Lệnh. */
export const TACTIC_SLOTS = 4;

/** Số lò rèn song song tối đa. */
export const FORGE_SLOTS_MAX = 3;

/** Phẩm chất 0..5 (Phàm → Thần), khớp `qualities.json`. */
export const IDLE_QUALITY_COUNT = 6;

/** Phần thưởng của một trận/lần mở/lần thắng. Số lượng là kỳ vọng hoặc khoảng, việc lấy mẫu có hạt do mô phỏng (P2). */
export interface IdleRewardDef {
  /** Tu Vi. */
  tuVi?: number;
  /** Linh Thạch (tiền mềm, cột `gold` trong DB). */
  linhThach?: number;
  /** Khoáng Thạch: id → [min, max] mỗi lần nhận. */
  ores?: Record<string, [number, number]>;
  /** Mảnh Đồ Phổ: id Đồ Phổ → xác suất rơi 1 mảnh (0..1). */
  shards?: Record<string, number>;
  /** Linh Trần. */
  linhTran?: number;
  /** Trang bị rơi: mỗi lần nhận có xác suất `chance` rơi một món ô ngẫu nhiên, phẩm chất theo `weights` (6 số), ilvl = cấp quái. */
  drop?: { chance: number; weights: number[] };
}

/** Khoáng Thạch: nguyên liệu rèn/cường hóa, gắn với một đại cảnh giới. */
export interface IdleOreDef {
  id: string;
  /** Đại cảnh giới nơi rơi chính (0..8). */
  realm: number;
  /** Hạng 1..9 (= realm + 1). */
  tier: number;
  /** Giá trị quy đổi sang Linh Thạch khi phân giải trả lại (chống lỗ hổng mua-rồi-phân-giải). */
  value: number;
}

/** Đường cong chi phí: `base × growth^(bậc)`. */
export interface IdleCostCurve {
  base: number;
  growth: number;
}

/** Đồ Phổ (bản thiết kế): mở khóa và lên cấp bằng mảnh, tiêu Khoáng Thạch + Linh Thạch để rèn. */
export interface IdleBlueprintDef {
  id: string;
  slot: EquipSlot;
  /** Đại cảnh giới tối thiểu để mở. */
  realm: number;
  element?: Element;
  /** Số mảnh để mở khóa món (cấp Đồ Phổ 1). */
  unlockShards: number;
  /** Số mảnh để lên cấp k→k+1 (độ dài = maxLevel - 1). */
  levelShards: number[];
  maxLevel: number;
  /** Hệ số chỉ số gốc tại cấp 1 (nhân với main của ô), cộng thêm `levelMul` mỗi cấp. */
  baseMul: number;
  levelMul: number;
  /** Trọng số phẩm chất (6 số, tại cấp 1) và độ dịch về phẩm cao mỗi cấp Đồ Phổ (0..1). */
  qualityWeights: number[];
  qualityShiftPerLevel: number;
  /** Khoáng Thạch dùng để rèn và chi phí theo ilvl. */
  ore: string;
  oreCost: IdleCostCurve;
  linhThachCost: IdleCostCurve;
  /** Thời gian rèn một món (giây). */
  forgeSeconds: number;
  /** Tên bộ (sets.json) nếu là món của bộ. */
  setId?: string;
}

/** Nhóm quái trong một đợt. */
export interface IdleWaveGroupDef {
  /** id trong monsters.json. */
  enemy: string;
  count: number;
  /** Hàng: trước (cận chiến) hay sau (xa). */
  row: 'front' | 'back';
  /** Giây kể từ đầu đợt đến khi vào hàng trước. */
  arriveSec: number;
}

export interface IdleWaveDef {
  groups: IdleWaveGroupDef[];
  /** Đợt tinh anh (chỉ có thể là đợt cuối của tầng). */
  elite?: boolean;
}

/** Ải: một vùng cày theo cảnh giới, gồm nhiều Tầng. */
export interface IdleStageDef {
  id: string;
  /** Đại cảnh giới (0..8) và thứ tự trong cảnh giới (từ 1). */
  realm: number;
  order: number;
  /** Số Tầng (1..tiers). Boss Ải Chủ ở tầng cuối mỗi 10 tầng và tầng cuối. */
  tiers: number;
  /** Cấp quái của tầng 1; tăng `levelPerTier` mỗi tầng. */
  enemyLevel: number;
  levelPerTier: number;
  /** Quái/ATK tăng theo `growth^(tầng-1)` (đề xuất 1.07). */
  growth: number;
  element?: Element;
  /** Danh sách đợt (5–8 đợt nhỏ; đợt cuối tinh anh). Lặp lại cho đến khi dừng. */
  waves: IdleWaveDef[];
  /** Phần thưởng mỗi trận thắng ở tầng 1; nhân `rewardGrowth^(tầng-1)`. */
  reward: IdleRewardDef;
  rewardGrowth: number;
  /** id các Ải Chủ chặn cổng (mỗi bội số 10 tầng và tầng cuối; mỗi Ải Chủ khai `tier` riêng). */
  bosses: string[];
  /** Ải cần thắng trước (mở khóa). */
  requires?: string;
}

export type IdleBossMechanicKind = 'shield' | 'heal' | 'summon' | 'buff_purge' | 'enrage_dmg';

export interface IdleBossMechanicDef {
  kind: IdleBossMechanicKind;
  /** Mốc HP (0..1) hoặc thời điểm (giây) kích hoạt, tùy kind. */
  atHpFrac?: number;
  atSec?: number;
  /** Tham số chung: hệ số (khiên % HP, hồi % HP, số quái triệu tập…). */
  value: number;
}

/** Ải Chủ: trận stat-check có enrage. */
export interface IdleBossDef {
  id: string;
  /** id trong monsters.json. */
  enemy: string;
  stage: string;
  /** Tầng chặn (mốc 10 hoặc tầng cuối). */
  tier: number;
  hpMul: number;
  atkMul: number;
  /** Sau mốc này sát thương boss tăng (giây). 60–90 s. */
  enrageSec: number;
  /** Mỗi giây sau enrage, ATK boss tăng thêm phần này (0..1). */
  enrageRamp: number;
  mechanics: IdleBossMechanicDef[];
  /** Đột Phá: Ải Chủ cuối cảnh giới, dùng VFX/kịch bản Độ Kiếp làm trình bày. */
  breakthrough: boolean;
  firstClear: IdleRewardDef;
  /** Thưởng mỗi lần thắng lại (tùy). */
  repeat?: IdleRewardDef;
}

/** Điều kiện của Pháp Lệnh (bảng ưu tiên chiêu). */
export type IdleTacticCondKind =
  | 'ready' // luôn khi sẵn sàng
  | 'targets_gte' // khi ≥ N mục tiêu
  | 'target_elite' // mục tiêu là tinh anh/boss
  | 'hp_below' // HP bản thân < X (0..1)
  | 'mark_has' // có dấu ấn (param = id dấu ấn)
  | 'mp_gte'; // Linh lực ≥ X (0..1)

export const TACTIC_COND_KINDS: readonly IdleTacticCondKind[] = ['ready', 'targets_gte', 'target_elite', 'hp_below', 'mark_has', 'mp_gte'];

export interface IdleTacticCond {
  kind: IdleTacticCondKind;
  /** Số (N, tỉ lệ 0..1) cho kind có tham số số. */
  n?: number;
  /** Chuỗi (id dấu ấn) cho `mark_has`. */
  mark?: string;
}

/** Một luật Pháp Lệnh gắn vào khe (0..3). Thứ tự khe = ưu tiên (0 cao nhất). */
export interface IdleTacticRule {
  slot: number;
  skill: string;
  when: IdleTacticCond;
}

/** Mẫu Pháp Lệnh dựng sẵn cho một hướng tu (dữ liệu mẫu và gợi ý). */
export interface IdleTacticPreset {
  id: string;
  path: string;
  /** Khe tuyệt chiêu riêng (chiêu `ult` của công pháp), kiểm trước các khe chủ động. */
  ult?: { skill: string; when: IdleTacticCond };
  rules: IdleTacticRule[];
}

/** Kinh Mạch: ba tuyến nâng cấp bằng Linh Thạch. */
export type MeridianLine = 'cong' | 'thu' | 'menh';
export const MERIDIAN_LINES: readonly MeridianLine[] = ['cong', 'thu', 'menh'];
