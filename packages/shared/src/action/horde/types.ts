// Biển Quái (chế độ bầy quái, `?play=horde`): kiểu dữ liệu và hằng số. SSOT: docs/handbook/horde.md.
// Ba bậc quái: "lính" (≈95%, nhỏ, một đòn thường là chết ở build tham chiếu, lao vào người chơi theo bầy, chạm là cắn; lưu dạng mảng phẳng
// trong `MinionField`), tinh anh (vài con mỗi đỉnh, đi đường thực thể sẵn có của `ActionSim`: nhãn, thanh máu, một đòn đặc biệt có vạch báo)
// và Ải Chủ (không đổi). Đòn thường của người chơi là kiếm bay tự bắn vào quái gần nhất, xuyên vài con.
// Các hằng của chế độ chơi tay hiện có (`ACTION_ALIVE_MAX`, `HORDE_MUL`, thưởng) KHÔNG đổi; trận Biển Quái chưa nhận thưởng tới H5.
import type { IdleEnemy } from '../../idle/simtypes';
import type { ActionPlan } from '../types';

/** Số quái lính sống cùng lúc tối đa: desktop / chất lượng thấp, di động. */
export const SEA_ALIVE_MAX = { desktop: 300, low: 150 } as const;
/** Mỗi quái thường của Ải thành bấy nhiêu quái lính (Ải đầu: 20 con → 900 con). */
export const SEA_MUL = 45;
/** Kẹp tổng quái lính của một trận. */
export const SEA_TOTAL_CLAMP: readonly [number, number] = [450, 1200];
/** Máu quái lính = phần này của một đòn thường yếu nhất (không chí mạng) của build tham chiếu: một đòn là chết. */
export const SEA_HP_OF_HIT = 0.85;
/** Sát thương một cú cắn = phần này của ATK quái gốc (cả chục con cắn cùng lúc); nhịp cắn = chu kỳ đòn thường của quái gốc. */
export const SEA_BITE_MUL = 0.4;
/** Số đỉnh tinh anh của một trận và số tinh anh ở từng đỉnh (kẹp 3–8 theo kế hoạch). */
export const SEA_PEAKS = 3;
export const SEA_ELITES_PER_PEAK: readonly number[] = [3, 4, 5];
/** Máu tinh anh nhân hệ số này (nhiều con cùng lúc nên mỗi con mỏng hơn tinh anh đơn của chế độ cũ). */
export const SEA_ELITE_HP_MUL = 0.5;
/** Tinh anh không có đòn đặc biệt trong dữ liệu thì dùng đòn này (một vạch báo tròn). */
export const SEA_ELITE_SPECIAL = { cd: 7, mul: 1.6 } as const;
/** Thời lượng thủy triều (giây), chia `SEA_PEAKS` pha, pha sau đông hơn. Mỗi pha: quái lính dâng dồn dập trong `SEA_TIDE_RISE` phần đầu (nhanh hơn tốc độ diệt nên sân đầy dần tới trần), rồi triều rút và tinh anh tới. */
export const SEA_TIDE_SEC = 96;
export const SEA_PHASE_SHARE: readonly number[] = [0.26, 0.33, 0.41];
export const SEA_TIDE_RISE = 0.45;
/** Tinh anh của một pha tới ở mốc này của pha (0..1). */
export const SEA_PEAK_AT = 0.7;
/** Cỡ một tốp quái lính sinh cùng chỗ. */
export const SEA_PACK = 8;
/** Vòng sinh quanh người chơi (m). */
export const SEA_SPAWN_RING: readonly [number, number] = [13, 17];
/** Trần thời gian trận Biển Quái (giây). */
export const SEA_MAX_SEC = 180;
/** Thân, tốc độ, nhịp cắn của quái lính. */
export const SEA_MINION_R = 0.38;
export const SEA_MINION_SPEED = 3.7;
/** Từ lúc chạm tới lúc cú cắn trúng (bước): lùi ra kịp thì trượt. */
export const SEA_BITE_WINDUP_F = 6;
/** Tầm cắn tính từ mép thân (m). */
export const SEA_BITE_REACH = 0.12;
/** Kiếm bay (đòn thường tự bắn): tầm ngắm, tốc độ (m/s), số quái xuyên, nửa bề rộng. */
export const SEA_SWORD = { range: 9.5, speed: 26, pierce: 3, half: 0.5 } as const;
/** Số mục tiêu tối đa của chiêu nhiều mục tiêu nhân hệ số này khi quét quái lính. */
export const SEA_TARGET_MUL = 8;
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
