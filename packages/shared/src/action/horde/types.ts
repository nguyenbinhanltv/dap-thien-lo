// Biển Quái (chế độ bầy quái, `?play=horde`): kiểu dữ liệu và hằng số. SSOT: docs/handbook/horde.md.
// Ba bậc quái: "lính" (≈95%, nhỏ, một đòn thường là chết ở build tham chiếu, lao vào người chơi theo bầy, chạm là cắn; lưu dạng mảng phẳng
// trong `MinionField`), tinh anh (vài con mỗi đỉnh, đi đường thực thể sẵn có của `ActionSim`: nhãn, thanh máu, một đòn đặc biệt có vạch báo)
// và Ải Chủ (không đổi). Đòn thường của người chơi là kiếm bay tự bắn vào quái gần nhất, xuyên vài con.
// Các hằng của chế độ chơi tay hiện có (`ACTION_ALIVE_MAX`, `HORDE_MUL`, thưởng) KHÔNG đổi; từ H5 trận Biển Quái nhận thưởng qua cùng `actionFarmReward` (trần `SEA_MAX_CYCLES`, thời lượng tối thiểu `hordeMinDurMs`).
import type { IdleEnemy } from '../../idle/simtypes';
import type { ActionPlan } from '../types';

/** Số quái lính sống cùng lúc tối đa: desktop / chất lượng thấp, di động. */
export const SEA_ALIVE_MAX = { desktop: 300, low: 150 } as const;
/** Mỗi quái thường của Ải thành bấy nhiêu quái lính (Ải có 20 quái thường → 1200 con) khi build tham chiếu đã có đủ bộ chiêu vùng (xem `SEA_ONBOARD_KIT`). */
export const SEA_MUL = 60;
/** Kẹp tổng quái lính của một trận. */
export const SEA_TOTAL_CLAMP: readonly [number, number] = [450, 1200];
/**
 * Máu quái lính = phần này của một đòn thường yếu nhất (không chí mạng) của build tham chiếu, khi build tham chiếu đã có đủ bộ chiêu vùng: kiếm bay cần
 * 2–3 phát, nhịp chiêu vùng hạ được nhưng không dọn sạch sân ngay (H4 để 0,85 thì bộ chiêu dọn nhanh hơn thủy triều, sân chỉ còn 106–126 con).
 */
export const SEA_HP_OF_HIT = 2.0;
/**
 * Nhập môn: build tham chiếu chỉ có ≤ `SEA_ONBOARD_KIT[0]` chiêu của bộ chiêu bầy (Kiếm tu / Lâm Thồn cấp 1–4 chỉ có Kiếm Khí Trảm) thì bầy dùng bộ số
 * `SEA_NEW`; từ `SEA_ONBOARD_KIT[1]` chiêu (cấp 5: thêm mưa kiếm / kiếm xoay) dùng bộ số đầy đủ; ở giữa nội suy tuyến tính. Bầy lớn dần theo bộ chiêu vùng
 * mà người chơi có để chém nó (rủi ro H1: nhân vật cấp 1–3 đứng yên là gục).
 */
export const SEA_ONBOARD_KIT: readonly [number, number] = [1, 3];
export const SEA_NEW = { mul: 34, hpOfHit: 0.85, rise: 0.55, biteMul: 0.3, eliteHp: 0.5 } as const;
/** Sát thương một cú cắn = phần này của ATK quái gốc (cả chục con cắn cùng lúc); nhịp cắn = chu kỳ đòn thường của quái gốc. */
export const SEA_BITE_MUL = 0.4;
/** Số đỉnh tinh anh của một trận và số tinh anh ở từng đỉnh (kẹp 3–8 theo kế hoạch). */
export const SEA_PEAKS = 3;
export const SEA_ELITES_PER_PEAK: readonly number[] = [3, 4, 5];
/**
 * Máu tinh anh nhân hệ số này (nhiều con cùng lúc nên mỗi con mỏng hơn tinh anh đơn của chế độ cũ). H5: 0,5 → 0,8 để tinh anh sống 5–40 giây
 * và gây phần lớn sát thương ở Ải trung/cao; người mới (`SEA_NEW.eliteHp`) giữ 0,5.
 */
export const SEA_ELITE_HP_MUL = 0.8;
/** Tinh anh không có đòn đặc biệt trong dữ liệu thì dùng đòn này (một vạch báo tròn). */
export const SEA_ELITE_SPECIAL = { cd: 7, mul: 1.6 } as const;
/**
 * Thời lượng thủy triều (giây), chia `SEA_PEAKS` pha, pha sau đông hơn. Mỗi pha: quái lính dâng dồn dập trong `SEA_TIDE_RISE` phần đầu (lịch sinh nhanh hơn
 * tốc độ diệt nên sân chạm trần sống, phần còn lại của pha chờ chỗ trống rồi tràn vào tiếp: biển giữ gần trần tới khi pha cạn), rồi triều rút và tinh anh tới.
 */
export const SEA_TIDE_SEC = 96;
export const SEA_PHASE_SHARE: readonly number[] = [0.26, 0.33, 0.41];
export const SEA_TIDE_RISE = 0.25;
/** Tinh anh của một pha tới ở mốc này của pha (0..1). */
export const SEA_PEAK_AT = 0.7;
/** Cỡ một tốp quái lính sinh cùng chỗ. */
export const SEA_PACK = 8;
/** Vòng sinh quanh người chơi (m). */
export const SEA_SPAWN_RING: readonly [number, number] = [13, 17];
/** Trần thời gian trận Biển Quái (giây). */
export const SEA_MAX_SEC = 180;
/** Thời lượng tối thiểu của trận Biển Quái (`hordeMinDurMs`) trừ đi chừng này (ms) cho làm tròn bước mô phỏng / mốc sinh tính bằng bước. */
export const SEA_MIN_SLACK_MS = 500;
/**
 * Trần số chu kỳ cày idle một trận Biển Quái được trả (`actionFarmReward`): trận Biển Quái dài 90–130 s, tức 2–3,5 chu kỳ idle ở Ải đầu, nên trần 2
 * của chế độ chơi tay sẽ cắt thưởng của trận hợp lệ. Thưởng vẫn tỉ lệ đúng theo thời gian thật ở server nên mỗi giờ không vượt cày idle × `ACTION_BONUS`.
 */
export const SEA_MAX_CYCLES = 5;
/** Thân, tốc độ, nhịp cắn của quái lính. */
export const SEA_MINION_R = 0.38;
export const SEA_MINION_SPEED = 3.7;
/** Từ lúc chạm tới lúc cú cắn trúng (bước): lùi ra kịp thì trượt. */
export const SEA_BITE_WINDUP_F = 6;
/** Tầm cắn tính từ mép thân (m). */
export const SEA_BITE_REACH = 0.12;
/** Kiếm bay (đòn thường tự bắn): tầm ngắm, tốc độ (m/s), số quái xuyên, nửa bề rộng. */
export const SEA_SWORD = { range: 10, speed: 26, pierce: 3, half: 0.5 } as const;
/**
 * Số mục tiêu tối đa của chiêu nhiều mục tiêu KHÔNG có hình riêng trong bộ chiêu bầy (`HordeSpec.kit`) nhân hệ số này khi quét quái lính
 * (vùng tròn mặc định 5 × 12 = 60 con: đủ dọn một tốp dày trong bán kính 4,5–6 m; H1 để 8 thì vùng tròn chỉ hạ 40 con, còn sót vành ngoài).
 * Chiêu có hình riêng dùng trần `cap` của hình đó.
 */
export const SEA_TARGET_MUL = 12;
/** Số vùng chiêu kéo dài cùng lúc tối đa (mưa kiếm, quỹ đạo, loạt lưỡi trăng). */
export const SEA_ZONES = 12;
/** Trần quái lính của một bộ mô phỏng (bộ đệm cấp một lần). */
export const SEA_CAPACITY = 512;
/** Số kiếm bay cùng lúc tối đa. */
export const SEA_SHOTS = 24;
/** Mỗi bao nhiêu bước thì một quái lính được đẩy khỏi vật cản của sân (so le theo ô nhớ). */
export const SEA_COLLIDE_EVERY = 4;

/** Một loại quái lính: chỉ số đã chỉnh (máu một đòn chết, ATK cú cắn), thân, tốc độ. */
export interface HordeMinionType {
  enemy: IdleEnemy;
  r: number;
  speed: number;
}

/** Một lượt thủy triều: `count` quái lính loại `type` sinh rải đều từ `fromSec` tới `toSec`, mỗi tốp `pack` con. */
export interface HordeTide {
  type: number;
  fromSec: number;
  toSec: number;
  count: number;
  pack: number;
}

/**
 * Hình chiêu vùng của Biển Quái (H4). Mọi số là mét / giây / radian; `cap` = số quái lính tối đa mỗi nhịp; `mul` = hệ số nhân `power` của chiêu ở các
 * nhịp SAU nhịp đầu lên tinh anh/Ải Chủ và ở MỌI nhịp lên quái lính (nhịp đầu lên tinh anh/Ải Chủ đi nguyên đường chiêu: ấn, choáng, tiêu ấn).
 * Hình một nhịp (`fan`, `drop`) đánh nguyên `power`.
 *  - `fan`: quạt góc `arc` tầm `range` (tính từ tâm người chơi tới mép thân quái) trước mặt, đánh bật `knock` m/s ra xa.
 *  - `rain`: mưa kiếm trong vòng tròn `radius` đặt lên tốp quái dày nhất trong `range`, `ticks` nhịp cách nhau `every`.
 *  - `orbit`: `swords` thanh kiếm xoay `spin` rad/s quanh người chơi ở bán kính `radius` (dải ± `width`) trong `dur` giây, mỗi `every` giây quét một nhịp
 *    cả vành (dữ liệu phải giữ `spin × every × swords ≥ 2π`: giữa hai nhịp các thanh kiếm quét kín vành); tinh anh/Ải Chủ trong vành chịu một nhịp mỗi `entEvery` nhịp.
 *  - `line`: `waves` lưỡi trăng nối nhau (cách `gap` giây) bay thẳng `len` m với tốc độ `speed`, nửa bề rộng `half`, xuyên mọi quái trên đường, nhắm tốp dày nhất.
 *  - `drop`: cự kiếm giáng xuống tốp dày nhất trong `range`, nổ vòng `radius`, đánh bật ra ngoài.
 */
export type HordeShape =
  | { kind: 'fan'; range: number; arc: number; knock: number; cap: number }
  | { kind: 'rain'; range: number; radius: number; ticks: number; every: number; mul: number; cap: number }
  | { kind: 'orbit'; radius: number; width: number; swords: number; spin: number; dur: number; every: number; entEvery: number; mul: number; knock: number; cap: number }
  | { kind: 'line'; len: number; half: number; speed: number; waves: number; gap: number; mul: number; knock: number; cap: number }
  | { kind: 'drop'; range: number; radius: number; knock: number; cap: number };
export type HordeShapeKind = HordeShape['kind'];

/** Một chiêu của bộ chiêu bầy: id chiêu của build → hình. */
export interface HordeKitSkill {
  skill: string;
  shape: HordeShape;
}

const fin = (v: unknown, lo: number, hi: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

/** Kẹp một hình chiêu về miền hợp lệ (kế hoạch là JSON: số lạ không được làm mô phỏng lặp vô hạn hay ra NaN); null nếu loại hình không biết. */
export function clampHordeShape(s: HordeShape): HordeShape | null {
  if (!s || typeof s !== 'object') return null;
  const cap = Math.floor(fin(s.cap, 1, SEA_CAPACITY, 40));
  switch (s.kind) {
    case 'fan':
      return { kind: 'fan', range: fin(s.range, 1, 20, 8), arc: fin(s.arc, 0.2, Math.PI * 2, 2.4), knock: fin(s.knock, 0, 20, 0), cap };
    case 'rain':
      return { kind: 'rain', range: fin(s.range, 0, 20, 9), radius: fin(s.radius, 1, 12, 6), ticks: Math.floor(fin(s.ticks, 1, 12, 4)), every: fin(s.every, 0.1, 2, 0.3), mul: fin(s.mul, 0, 4, 0.4), cap };
    case 'orbit':
      return {
        kind: 'orbit',
        radius: fin(s.radius, 1, 10, 4),
        width: fin(s.width, 0.2, 4, 1),
        swords: Math.floor(fin(s.swords, 1, 12, 7)),
        spin: fin(s.spin, 0.5, 20, 5),
        dur: fin(s.dur, 0.5, 15, 6),
        every: fin(s.every, 0.1, 2, 0.2),
        entEvery: Math.floor(fin(s.entEvery, 1, 60, 5)),
        mul: fin(s.mul, 0, 4, 0.3),
        knock: fin(s.knock, 0, 20, 0),
        cap,
      };
    case 'line':
      return { kind: 'line', len: fin(s.len, 2, 30, 16), half: fin(s.half, 0.3, 4, 1.4), speed: fin(s.speed, 8, 60, 30), waves: Math.floor(fin(s.waves, 1, 6, 3)), gap: fin(s.gap, 0.05, 1, 0.15), mul: fin(s.mul, 0, 4, 0.45), knock: fin(s.knock, 0, 20, 0), cap };
    case 'drop':
      return { kind: 'drop', range: fin(s.range, 0, 20, 6), radius: fin(s.radius, 2, 30, 20), knock: fin(s.knock, 0, 20, 0), cap };
    default:
      return null;
  }
}

/** Số bộ chiêu bầy tối đa trong một kế hoạch (chỉ số chiêu nằm trong một byte của `HordeEvents.type`). */
export const SEA_KIT_MAX = 16;

export interface HordeSpec {
  v: 1;
  types: HordeMinionType[];
  tides: HordeTide[];
  /** Số quái lính sống cùng lúc tối đa. */
  aliveMax: number;
  /** Tổng quái lính của trận. */
  total: number;
  /** Mốc bắt đầu từng pha (giây); pha thứ n hiện banner "Đợt n". */
  phases: number[];
  sword: { range: number; speed: number; pierce: number; half: number };
  /** Bộ chiêu vùng của bầy (H4): chiêu của build có trong bảng này dùng hình riêng thay hình `reach` của chế độ chơi tay. Không khai = không chiêu nào đổi. */
  kit?: HordeKitSkill[];
}

/** Kế hoạch trận Biển Quái: kế hoạch chơi tay (đợt = tinh anh / Ải Chủ) + phần bầy quái lính. Dữ liệu thuần JSON. */
export interface HordePlan extends ActionPlan {
  horde: HordeSpec;
}

export const isHordePlan = (p: ActionPlan): p is HordePlan => !!(p as Partial<HordePlan>).horde;

/** Loại sự kiện trình bày của quái lính (bộ đệm `HordeEvents`). */
export const HEV_SPAWN = 1;
/** Trúng đòn; cờ `HEF_KILL` = chết. (x, z) vị trí, (dx, dz) hướng đòn, `v` sát thương. */
export const HEV_HIT = 2;
/** Bắt đầu cắn (clip cắn). */
export const HEV_BITE = 3;
/** Kiếm bay vừa bắn: `slot` = ô kiếm, (x, z) gốc, (dx, dz) hướng. */
export const HEV_SHOT = 4;
/** Kiếm bay biến mất (hết tầm / hết lượt xuyên): `slot` = ô kiếm. */
export const HEV_SHOT_END = 5;
/** Điểm ngắm của cue `cast` vừa phát khi mục tiêu là quái lính (cue mang `target` = −1). */
export const HEV_AIM = 6;
/**
 * Mốc trình bày của một chiêu trong bộ chiêu bầy (H4): `type` = chỉ số trong `HordeSpec.kit`, `flags` = pha (`HFX_*`), `slot` = ô vùng kéo dài (−1 = hình một nhịp),
 * (x, z) tâm / gốc ĐÚNG của lần hỏi vùng, (dx, dz) hướng.
 *  - `HFX_CAST`: vừa ra chiêu (pha báo trước), `v` = giây tới lúc trúng; (x, z) = tâm đã chốt (`rain`, `drop`) hoặc vị trí người chơi (hình bám người chơi).
 *  - `HFX_HIT`: một nhịp trúng, `v` = thứ tự nhịp / lưỡi (0 = nhịp đầu). `line`: lưỡi thứ `v` vừa rời gốc (x, z) theo (dx, dz).
 *  - `HFX_END`: vùng kéo dài kết thúc (hết nhịp, hết tầm, hoặc người chơi gục).
 */
export const HEV_FX = 7;
export const HFX_CAST = 0;
export const HFX_HIT = 1;
export const HFX_END = 2;
export const HEF_CRIT = 1;
export const HEF_KILL = 2;
/** Đòn của chiêu (không phải kiếm bay đòn thường). */
export const HEF_SKILL = 4;

/** Bộ đệm sự kiện của MỘT bước (mảng phẳng, không cấp phát): `HordeSim.step` xóa ở đầu bước. Tràn thì bỏ (chỉ là trình bày). */
export class HordeEvents {
  n = 0;
  /** Số sự kiện bị bỏ vì tràn từ lúc dựng. */
  dropped = 0;
  readonly kind: Uint8Array;
  readonly slot: Int16Array;
  readonly type: Uint8Array;
  readonly flags: Uint8Array;
  readonly v: Float32Array;
  readonly x: Float32Array;
  readonly z: Float32Array;
  readonly dx: Float32Array;
  readonly dz: Float32Array;

  constructor(readonly capacity = 1024) {
    this.kind = new Uint8Array(capacity);
    this.slot = new Int16Array(capacity);
    this.type = new Uint8Array(capacity);
    this.flags = new Uint8Array(capacity);
    this.v = new Float32Array(capacity);
    this.x = new Float32Array(capacity);
    this.z = new Float32Array(capacity);
    this.dx = new Float32Array(capacity);
    this.dz = new Float32Array(capacity);
  }

  clear(): void {
    this.n = 0;
  }

  push(kind: number, slot: number, type: number, flags: number, v: number, x: number, z: number, dx: number, dz: number): void {
    const i = this.n;
    if (i >= this.capacity) {
      this.dropped++;
      return;
    }
    this.kind[i] = kind;
    this.slot[i] = slot;
    this.type[i] = type;
    this.flags[i] = flags;
    this.v[i] = v;
    this.x[i] = x;
    this.z[i] = z;
    this.dx[i] = dx;
    this.dz[i] = dz;
    this.n = i + 1;
  }
}
