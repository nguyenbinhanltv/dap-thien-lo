// Hình TRẠNG THÁI kéo dài trên quái/người (Họa Pháp Lô 2, PR2): làm chậm, độc, bỏng, choáng (quái) và hồi dần (người).
// Server chỉ gửi bit hiển thị (`MF_SLOW/MF_POISON/MF_BURN/MF_DAZED` ở `MonS.mf`, `PF_HOT` ở `PlayerS.fl`), suy ra từ trạng thái server, KHÔNG ảnh hưởng luật.
// Cách vẽ: timeline ngắn (≈1 s, sinh bởi `tools/vfx-forge/trung-don.mjs`, khóa `fx_st_*`) bám theo thực thể (`follow`), phát lại khi còn cờ.
// Ngân sách: mỗi thực thể ≤ 1 trạng thái (ưu tiên cao nhất), tối đa `STATUS_MAX_ENTS` thực thể gần camera nhất, bỏ phần của người khác khi đông.

import { FX_TIMELINE } from '@dtl/content';
import {
  MF_BURN,
  MF_DAZED,
  MF_FACE,
  MF_FACE_T,
  MF_POISON,
  MF_REAL,
  MF_REFLECT,
  MF_SENSED,
  MF_SLOW,
  MF_WEAK,
  PF_DEAD,
  PF_HOT,
  PF_SHIELD,
} from '@dtl/shared';
import type { FxCaster, FxRunner } from './fxTimeline';
import { OTHERS_FX_LIVE_MAX } from './fxBudget';

/** Tối đa thực thể có hình trạng thái cùng lúc (gần camera nhất). */
export const STATUS_MAX_ENTS = 8;
/** Xa hơn mức này (m, tới camera) thì không vẽ. */
export const STATUS_DIST = 45;
/** Nhịp quét (giây). */
const SCAN_EVERY = 0.2;

/**
 * Loại trạng thái hiển thị. Nhóm 2a (cờ quái mở rộng): `yin` (mặt Âm, không đánh được), `reflect` (phản đòn), `weak` (lộ yếu điểm), `yang` (mặt Dương, dễ tổn thương),
 * `sensed` (bị thần thức soi), `real` (thể thật Kính Nguyệt); người: `ward` (hộ thể/khiên, `PF_SHIELD`).
 */
export type StatusKind = 'yin' | 'reflect' | 'stun' | 'weak' | 'yang' | 'sensed' | 'burn' | 'poison' | 'slow' | 'real' | 'ward' | 'hot';

/** Timeline, bảng màu và chu kỳ phát lại (giây) của từng trạng thái; mảng thứ tự = ưu tiên (đứng trước thắng). */
export const STATUS_DEF: Record<StatusKind, { key: string; pal: string; period: number }> = {
  stun: { key: 'fx_st_stun', pal: 'hit_chung', period: 0.9 },
  burn: { key: 'fx_st_burn', pal: 'st_burn', period: 1.0 },
  poison: { key: 'fx_st_poison', pal: 'st_poison', period: 1.1 },
  slow: { key: 'fx_st_slow', pal: 'hit_guard', period: 1.0 },
  hot: { key: 'fx_st_hot', pal: 'hit_heal', period: 1.2 },
  yin: { key: 'fx_st_yin', pal: 'st_yin', period: 1.1 },
  reflect: { key: 'fx_st_reflect', pal: 'hit_guard', period: 0.95 },
  weak: { key: 'fx_st_weak', pal: 'st_gold', period: 1.0 },
  yang: { key: 'fx_st_yang', pal: 'st_gold', period: 1.0 },
  sensed: { key: 'fx_st_sensed', pal: 'st_gold', period: 1.1 },
  real: { key: 'fx_st_real', pal: 'env_gate', period: 1.2 },
  ward: { key: 'fx_st_ward', pal: 'hit_guard', period: 1.0 },
};

/** Hết khiên (cờ `PF_SHIELD` rơi, vỡ hoặc hết giờ): mảnh mai rùa vỡ tản ra, một lần. */
export const WARD_END_KEY = 'fx_st_ward_end';

/** Trạng thái hiển thị ưu tiên cao nhất của một quái từ `mf`; undefined nếu không có. */
export function monStatusOf(mf: number): StatusKind | undefined {
  // Bit riêng cho choáng THẬT: `MF_STUN` còn bật cho khựng/ngã 350 ms của đòn nặng, không được vẽ đốm choáng.
  // Ưu tiên theo điều người chơi cần biết ngay: mặt Âm (không đánh được) > phản đòn (đừng đánh) > choáng > yếu điểm / mặt Dương (đánh mạnh) > bị soi > DoT > chậm > thể thật.
  if (mf & MF_FACE) return 'yin';
  if (mf & MF_REFLECT) return 'reflect';
  if (mf & MF_DAZED) return 'stun';
  if (mf & MF_WEAK) return 'weak';
  if (mf & MF_FACE_T) return 'yang';
  if (mf & MF_SENSED) return 'sensed';
  if (mf & MF_BURN) return 'burn';
  if (mf & MF_POISON) return 'poison';
  if (mf & MF_SLOW) return 'slow';
  if (mf & MF_REAL) return 'real';
  return undefined;
}

/** Trạng thái hiển thị của một người từ `fl`. */
export function playerStatusOf(fl: number): StatusKind | undefined {
  if (fl & PF_DEAD) return undefined;
  if (fl & PF_SHIELD) return 'ward';
  return fl & PF_HOT ? 'hot' : undefined;
}

export interface StatusEnt {
  id: string;
  x: number;
  y: number;
  z: number;
  /** Hệ số cỡ theo thân (người = 1). */
  scale: number;
  kind: StatusKind;
  mine: boolean;
  /** Đối tượng sống (vị trí cập nhật mỗi khung) để timeline `follow`. */
  actor: FxCaster;
}

interface StatusEnv {
  camera(): { position: { x: number; z: number } };
  live(): number;
  /**
   * Gọi `visit` cho mọi thực thể đang có trạng thái hiển thị (đã lọc bỏ quái chết), theo thứ tự ổn định.
   * Bên gọi được phép đưa CÙNG MỘT đối tượng `StatusEnt` đã ghi đè cho mọi lần gọi (không cấp phát mỗi lượt quét):
   * `StatusFx` chỉ đọc trong lúc gọi và tự chép những gì cần giữ.
   */
  eachEntity(visit: (e: StatusEnt) => void): void;
}

/** `actor` giả để thả tham chiếu thực thể khỏi bộ đệm sống lâu (không giữ quái/người đã rời cảnh). */
const NO_ACTOR: FxCaster = { x: 0, y: 0, z: 0, yaw: 0, model: {} };

const newEnt = (): StatusEnt => ({ id: '', x: 0, y: 0, z: 0, scale: 1, kind: 'ward', mine: false, actor: NO_ACTOR });

function copyEnt(dst: StatusEnt, src: StatusEnt): StatusEnt {
  dst.id = src.id;
  dst.x = src.x;
  dst.y = src.y;
  dst.z = src.z;
  dst.scale = src.scale;
  dst.kind = src.kind;
  dst.mine = src.mine;
  dst.actor = src.actor;
  return dst;
}

const KINDS = Object.keys(STATUS_DEF) as StatusKind[];

export class StatusFx {
  /** Mốc phát lại kế tiếp theo loại → id (tách theo loại thay vì khóa chuỗi `id:kind`: không nối chuỗi mỗi lượt quét). */
  private next = Object.fromEntries(KINDS.map((k) => [k, new Map<string, number>()])) as Record<StatusKind, Map<string, number>>;
  /** Người đang có khiên ở lượt quét trước (để biết khi nào khiên vỡ/hết); giá trị là BẢN CHÉP, trả về `wardFree` khi hết lượt. */
  private wards = new Map<string, StatusEnt>();
  private acc = 0;
  private clock = 0;
  /** Phòng thử (`?vfxlab=1`): bỏ quét theo cờ, chỉ `labPlay`. */
  lab = false;
  /** Nhật ký dev: `__game.statusFx.log`. */
  readonly log: { kind: StatusKind; id: string; at: number }[] = [];

  constructor(
    private runner: FxRunner,
    private env: StatusEnv,
  ) {}

  /** Ứng viên của lượt quét, dùng lại giữa các lượt; mỗi ô SỞ HỮU một `StatusEnt` (chép từ đối tượng env đưa vào). */
  private cand: { e: StatusEnt; d: number }[] = [];
  private candN = 0;
  /** Bộ đệm thứ hai cho `wards` (đổi chỗ mỗi lượt thay vì `new Map`). */
  private wardsNext = new Map<string, StatusEnt>();
  /** Bản chép khiên rảnh (dùng lại giữa các lượt). */
  private wardFree: StatusEnt[] = [];
  private camX = 0;
  private camZ = 0;
  /** Tùy chọn `startAt` dùng lại (runner chép trường, chỉ giữ `tgt` — `tgt` vẫn tạo mới mỗi lần phát). */
  private opts: { actor: FxCaster; palette: string; tgt: { x: number; y: number; z: number; chest: number }; mul: number; mine: boolean } = {
    actor: NO_ACTOR,
    palette: '',
    tgt: { x: 0, y: 0, z: 0, chest: 1 },
    mul: 1,
    mine: false,
  };

  /** Hàm duyệt dựng sẵn cho `env.eachEntity` (không closure mỗi lượt quét). */
  private readonly visit = (e: StatusEnt): void => {
    const d = Math.hypot(e.x - this.camX, e.z - this.camZ);
    if (d > STATUS_DIST) return;
    const n = this.candN++;
    const slot = this.cand[n];
    if (slot) {
      copyEnt(slot.e, e);
      slot.d = d;
    } else this.cand[n] = { e: copyEnt(newEnt(), e), d };
    if (e.kind === 'ward') this.wardsNext.set(e.id, copyEnt(this.wardFree.pop() ?? newEnt(), e));
  };

  update(dt: number): void {
    this.clock += dt;
    this.acc += dt;
    if (this.acc < SCAN_EVERY) return;
    this.acc = 0;
    if (this.lab) return;
    const c = this.env.camera().position;
    this.camX = c.x;
    this.camZ = c.z;
    const cand = this.cand;
    this.candN = 0;
    const wardNow = this.wardsNext;
    if (wardNow.size) wardNow.clear(); // `Map.clear` cấp bảng băm mới kể cả khi rỗng: chỉ xóa khi có phần tử
    this.env.eachEntity(this.visit);
    const n = this.candN;
    // Khiên vừa hết/vỡ: mảnh mai rùa tản ra một lần ở chỗ cuối cùng; rồi trả bản chép khiên lượt trước về `wardFree`.
    this.wards.forEach(this.endIfGone);
    this.wardsNext = this.wards;
    if (this.wardsNext.size) this.wardsNext.clear();
    this.wards = wardNow;
    if (!n) {
      this.clearNext();
      return;
    }
    // Sắp gần → xa bằng chèn (ổn định như `Array.sort`, không closure, chỉ trên `n` ô đầu của bộ đệm).
    // Chỉ xoay vòng tham chiếu `e` giữa các ô, nên mỗi ô vẫn sở hữu đúng một đối tượng.
    for (let i = 1; i < n; i++) {
      const x = cand[i]!;
      const xe = x.e;
      const xd = x.d;
      let j = i - 1;
      while (j >= 0 && cand[j]!.d > xd) {
        cand[j + 1]!.e = cand[j]!.e;
        cand[j + 1]!.d = cand[j]!.d;
        j--;
      }
      cand[j + 1]!.e = xe;
      cand[j + 1]!.d = xd;
    }
    const crowded = this.env.live() >= OTHERS_FX_LIVE_MAX;
    const lim = Math.min(n, STATUS_MAX_ENTS);
    for (let i = 0; i < lim; i++) {
      const e = cand[i]!.e;
      if (crowded && !e.mine) continue;
      this.play(e, false);
    }
    // thả tham chiếu thực thể (bộ đệm sống lâu hơn lượt quét)
    for (let i = 0; i < n; i++) cand[i]!.e.actor = NO_ACTOR;
    // Dọn mốc của thực thể không còn trạng thái.
    let size = 0;
    for (let i = 0; i < KINDS.length; i++) size += this.next[KINDS[i]!].size;
    if (size > 64) for (let i = 0; i < KINDS.length; i++) this.next[KINDS[i]!].forEach(this.dropStale);
  }

  private clearNext(): void {
    for (let i = 0; i < KINDS.length; i++) {
      const m = this.next[KINDS[i]!];
      if (m.size) m.clear();
    }
  }

  /** `Map.forEach` trên mốc của một loại: bỏ mốc cũ hơn 5 s (xóa trong lúc duyệt `Map` là an toàn). */
  private readonly dropStale = (at: number, id: string, m: Map<string, number>): void => {
    if (this.clock - at > 5) m.delete(id);
  };

  /** `Map.forEach` trên khiên của lượt trước: khiên không còn ở lượt này thì phát cảnh vỡ; bản chép trả về `wardFree`. */
  private readonly endIfGone = (e: StatusEnt, id: string): void => {
    if (!this.wardsNext.has(id)) this.playEnd(e);
    e.actor = NO_ACTOR;
    this.wardFree.push(e);
  };

  /** Điền tùy chọn `startAt` dùng lại cho thực thể `e` (`tgt` mới vì runner giữ nó suốt timeline). */
  private optsFor(e: StatusEnt, palette: string) {
    const o = this.opts;
    o.actor = e.actor;
    o.palette = palette;
    o.tgt = { x: e.x, y: e.y, z: e.z, chest: 1.15 * e.scale };
    o.mul = Math.min(1.6, Math.max(0.8, e.scale));
    o.mine = e.mine;
    return o;
  }

  /** Phát cảnh khiên vỡ (cũng dùng cho phòng thử `fx_st_ward_end`). */
  playEnd(e: StatusEnt): void {
    const tl = FX_TIMELINE.get(WARD_END_KEY);
    if (!tl) return;
    if (!e.mine && this.env.live() >= OTHERS_FX_LIVE_MAX) return;
    this.runner.startAt(tl, this.optsFor(e, STATUS_DEF.ward.pal));
    this.opts.actor = NO_ACTOR;
  }

  /** Phát một lượt nếu đã tới chu kỳ (hoặc `force`: phòng thử). */
  play(e: StatusEnt, force: boolean): boolean {
    const def = STATUS_DEF[e.kind];
    const tl = FX_TIMELINE.get(def.key);
    if (!tl) return false;
    const next = this.next[e.kind];
    if (!force && this.clock < (next.get(e.id) ?? 0)) return false;
    next.set(e.id, this.clock + def.period);
    this.runner.startAt(tl, this.optsFor(e, def.pal));
    this.opts.actor = NO_ACTOR;
    if (import.meta.env.DEV) {
      this.log.push({ kind: e.kind, id: e.id, at: performance.now() });
      if (this.log.length > 200) this.log.shift();
    }
    return true;
  }
}
