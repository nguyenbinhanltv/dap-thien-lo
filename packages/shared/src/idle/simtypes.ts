// API/kiểu của bộ mô phỏng trận idle (P2). SSOT: docs/handbook/idle-design.md mục 5.
// Đầu vào và đầu ra đều là dữ liệu thuần (JSON được), không có hàm/Map, để lưu snapshot PvP và nhật ký.
import type { Element } from '../elements';
import type { IdleBossMechanicDef, IdleTacticCond, IdleTacticRule } from './types';
import type { IdleCompanionSim } from './companion';

/** Một tick = 0,1 giây. Mọi thời lượng trong mô phỏng là số nguyên tick. */
export const TICKS_PER_SEC = 10;
/** Khoảng nghỉ giữa hai đợt (tick). */
export const WAVE_GAP_TICKS = 5;
/** Chiêu tuyệt chiêu (`ult`) không khai `cd` dùng hồi chiêu này (giây); bắt đầu trận ở nửa chừng. */
export const ULT_DEFAULT_CD_SEC = 30;
/** Trần thời gian mặc định (giây) theo loại trận. */
export const MAX_SEC = { pve: 120, boss: 120, tower: 120, pvp: 90 } as const;

export type IdleSkillKind = 'damage' | 'aoe' | 'line' | 'dash' | 'taunt' | 'guard' | 'shield' | 'heal' | 'hot' | 'revive' | 'summon' | 'formation' | 'stance';

/** Chiêu đã rút gọn cho mô phỏng (dựng từ `SkillDef` bằng `idleSkillFrom`). Thời gian tính bằng giây trong dữ liệu. */
export interface IdleSkill {
  id: string;
  kind: IdleSkillKind;
  elem?: Element;
  /** Hệ số sát thương theo ATK; với `heal/hot/shield` là tỉ lệ HP tối đa. */
  power: number;
  /** Hồi chiêu (giây), mặc định 0; `ult` không khai thì dùng `ULT_DEFAULT_CD_SEC`. */
  cd: number;
  /** Tiêu hao linh lực. */
  mp: number;
  /** Thời gian khóa hành động sau khi ra chiêu = windup + recovery (giây). */
  lock: number;
  /** Thời điểm áp hiệu quả kể từ lúc ra chiêu (giây, ≤ lock). */
  hitAt: number;
  /** Số mục tiêu tối đa (mặc định: aoe 5, line 3, còn lại 1). */
  maxTargets?: number;
  /** `guard`: tỉ lệ giảm sát thương (0..1). */
  reduce?: number;
  /** `guard/shield/hot`: thời lượng (giây). */
  duration?: number;
  /** Choáng (giây) áp lên mục tiêu trúng đòn, qua giảm dần hiệu lực (`ccStunTicks`). */
  stun?: number;
  ult?: boolean;
  /** `summon`: `count` hiện thân, mỗi `every` giây mỗi hiện thân đánh mục tiêu hàng trước `power × ATK`, trong `duration` giây. */
  summon?: { count: number; every: number };
  /** `formation`: trận đặt lên đất, dựng `arm` giây rồi mỗi `every` giây trong `duration` giây gây `power × ATK` lên tối đa 5 địch và hồi `heal` × HP tối đa cho người đặt. */
  formation?: { power: number; every: number; arm: number; heal?: number };
  /** `stance`: vào tư thế `duration` giây (giảm sát thương `reduce`); đòn thường thay bằng chiêu `basic` (nếu có trong build). */
  stance?: { reduce?: number; basic?: string };
  /** Chỉ dùng được khi đang trong tư thế của chiêu này (id). */
  stanceOf?: string;
  applyMark?: { id: string; /** Số tầng mỗi lần đặt (mặc định 1). */ n?: number };
  /** Kẻ miễn choáng trúng chiêu có `stun` chịu Đoạn Thế `dur` giây, nhận thêm `amp` sát thương (Tuyệt Thức Kiếm Tu). */
  breakStance?: { dur: number; amp: number };
  /** Tiêu ấn: sát thương nhân thêm `1 + perMark × tầng`; `extraHit` = thêm một đòn phụ `extraHit × tầng` hệ số. */
  consumeMark?: { id: string; perMark?: number; extraHit?: number };
  /** Tài nguyên riêng (Kiếm Ý): chiêu gây sát thương cộng `gain` điểm khi ra; `spendAll` xả hết. CHỈ ghi trạng thái để vẽ HUD (sự kiện `res`), không đổi sát thương. */
  res?: { gain?: number; spendAll?: boolean };
  /** Tầm của chiêu cho chế độ chơi tay (`packages/shared/src/action`): `range` mét, `radius` vùng tròn, `arc` góc nón (rad). Mô phỏng idle bỏ qua. */
  reach?: IdleSkillReach;
}

export interface IdleSkillReach {
  range: number;
  radius?: number;
  arc?: number;
}

/** Khối chỉ số cuối cùng (đã cộng trang bị, Kinh Mạch, công pháp) của một bên. */
export interface IdleStatBlock {
  /** Cấp hiệu dụng, dùng cho hằng số giáp `K`. */
  level: number;
  hp: number;
  mp: number;
  atk: number;
  def: number;
  critChance: number;
  critMul: number;
  cdr: number;
  /** Tổng % sát thương cộng thêm (0,2 = +20%). */
  dmgPct: number;
  resElem: Partial<Record<Element, number>>;
  lifesteal: number;
  /** Phản sát thương: tỉ lệ sát thương nhận được trả lại kẻ tấn công (Thể tu). Mặc định 0. */
  reflect?: number;
  /** Hồi HP/giây. */
  regenHp: number;
  /** Hồi linh lực/giây. */
  regenMp: number;
}

/**
 * Nội tại tích tầng (Sát Ý Tụ Lôi, Tuyệt Thức Kiếm Tu): mỗi đòn/chiêu ra đòn +1 tầng; đủ `max` thì sau đòn đó bắn thêm một đường xuyên `power × ATK`
 * lên tối đa `targets` mục tiêu (Thần Thức Quy Nhất) rồi xóa tầng.
 */
export interface IdlePassiveSat {
  id: string;
  max: number;
  power: number;
  targets: number;
}

export interface IdleBasicHit {
  power: number;
  lock: number;
  hitAt: number;
}

/** Snapshot build của một nhân vật (cũng là snapshot phòng thủ Luận Đạo Đài). */
export interface IdleBuild {
  id: string;
  /** Hướng tu (chỉ để trình bày/chọn clip; mô phỏng không dùng). */
  path?: string;
  name?: string;
  element?: Element;
  stats: IdleStatBlock;
  /** Chuỗi đòn thường lặp vòng (từ `combo.hits` của chiêu cơ bản). */
  basic: IdleBasicHit[];
  skills: IdleSkill[];
  /** Pháp Lệnh: 4 khe chủ động, khe nhỏ hơn ưu tiên hơn. */
  tactics: IdleTacticRule[];
  /** Nội tại tích tầng (tùy chọn; chỉ Tuyệt Thức Kiếm Tu dùng). */
  passive?: IdlePassiveSat;
  /** Khe tuyệt chiêu riêng (kiểm trước các khe khác). */
  ult?: { skill: string; when: IdleTacticCond };
  /** Tài nguyên riêng hiển thị trên HUD (Kiếm Ý của Kiếm tu): đòn thường trúng +`gainBasic`, rụng hết sau `decaySec` giây không tích thêm. Không đổi sát thương. */
  resource?: { id: string; max: number; gainBasic: number; decaySec: number };
  /** Linh Bạn (P7-3): hiện thân thường trực, không HP; chỉ phe A. */
  companion?: IdleCompanionSim;
}

export interface IdleEnemy {
  id: string;
  level: number;
  hp: number;
  atk: number;
  def: number;
  element?: Element;
  /** Chu kỳ đòn thường (giây); `atk ≤ 0` thì không đánh. */
  attackCd: number;
  elite?: boolean;
  boss?: boolean;
  /** Đòn đặc biệt định kỳ đánh cả hàng: mỗi `cd` giây, sát thương `mul` × ATK lên toàn phe người chơi. */
  special?: { cd: number; mul: number };
}

export interface IdleWaveGroup {
  enemy: IdleEnemy;
  count: number;
  row: 'front' | 'back';
  /** Giây kể từ đầu đợt đến khi vào trận. */
  arriveSec: number;
}

export interface IdleWave {
  groups: IdleWaveGroup[];
}

/** Luật Ải Chủ gắn lên quái `boss` đầu tiên của trận. */
export interface IdleBossRules {
  enrageSec: number;
  enrageRamp: number;
  mechanics: IdleBossMechanicDef[];
  /** Quái được triệu tập bởi cơ chế `summon`. */
  summon?: IdleEnemy;
}

export interface IdleMarkRule {
  id: string;
  max: number;
  dur: number;
  /** Người đặt gây thêm `amp` mỗi tầng lên mục tiêu mang ấn. */
  amp?: number;
  /** Quái thường choáng `stun` giây khi bị đặt ấn. */
  stun?: number;
}

export type IdleSideB = { waves: IdleWave[]; boss?: IdleBossRules } | { build: IdleBuild };

export interface IdleBattleInput {
  seed: number;
  /** Trần thời gian (giây); mặc định theo `MAX_SEC.pve`. */
  maxSec?: number;
  sideA: IdleBuild;
  sideB: IdleSideB;
  marks?: IdleMarkRule[];
  /** Bỏ ghi nhật ký sự kiện (tiết kiệm bộ nhớ khi chạy hàng loạt). Mặc định ghi. */
  noEvents?: boolean;
  /** Khởi đầu với HP/MP đã có (Tháp: không hồi máu giữa tầng). Số tuyệt đối, kẹp trong [1, max]. */
  startHp?: number;
  startMp?: number;
}

export type IdleEventKind = 'spawn' | 'wave' | 'cast' | 'hit' | 'heal' | 'stun' | 'death' | 'enrage' | 'mech' | 'end' | 'mark' | 'res';

/** Sự kiện nén. `t` là tick; `a`/`b` là chỉ số thực thể (A: 0..; thực thể phe B nối tiếp theo thứ tự sinh). */
export interface IdleEvent {
  t: number;
  e: IdleEventKind;
  a?: number;
  b?: number;
  /** Sát thương/hồi/khiên (số nguyên). */
  v?: number;
  /** id chiêu/cơ chế/id quái. */
  s?: string;
  /** 1 nếu chí mạng. */
  c?: 1;
  /** `cast`: loại ra đòn để ánh xạ clip: `basic` (đòn thường, `n` = thứ tự trong chuỗi), `skill`, `ult` (tuyệt chiêu). */
  k?: 'basic' | 'skill' | 'ult' | 'comp';
  /** `cast` đòn thường: chỉ số trong chuỗi đòn (0,1,2…). `mark`: số tick còn lại tới khi ấn hết hạn (0 khi xóa). */
  n?: number;
}

export type IdleWinner = 'A' | 'B' | 'timeout';

export interface IdleBattleStats {
  dmgDealtA: number;
  dmgDealtB: number;
  /** Tổng HP còn lại của phe A / tổng HP tối đa. */
  hpFracA: number;
  hpFracB: number;
  hpEndA: number;
  mpEndA: number;
  crits: number;
  hits: number;
  maxHit: number;
  casts: Record<string, number>;
}

/** Thực thể trong trận (để client dựng và phát lại nhật ký): `idx` là chỉ số dùng trong `events`. */
export interface IdleEntityInfo {
  idx: number;
  id: string;
  team: 0 | 1;
  row: 0 | 1;
  hpMax: number;
  /** Hướng tu của nhân vật (`kiem_tu`, `the_tu`…) để chọn clip đòn thường/ult. */
  path?: string;
  boss?: true;
  elite?: true;
}

export interface IdleBattleResult {
  winner: IdleWinner;
  ticks: number;
  seconds: number;
  /** Đợt cuối được mở (từ 1) khi trận kết thúc; PvP luôn 1. */
  waveReached: number;
  wavesCleared: number;
  stats: IdleBattleStats;
  /** Danh sách thực thể (gồm quái triệu tập giữa trận). Rỗng khi `noEvents`. */
  entities: IdleEntityInfo[];
  events: IdleEvent[];
}
