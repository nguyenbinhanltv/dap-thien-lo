// Điều phối VFX chiến đấu "Âm Dương Long Uyên Kiếm" của Kiếm tu (PR9 chế độ hành động). Hình ở `render/vfx/longUyenCast.ts`; ở đây: bảng chiêu → kiểu,
// canh giờ theo mốc trúng của chiêu (cue), điều khiển tụ lực của thanh kiếm (`LongUyenSword.setCharge`), hạt linh khí qua `PARTICLES`, rung camera.
//
// Ba kiểu (`LONG_UYEN_FX`):
//   basic: một lưỡi trăng dọc đường vung, bay tới mục tiêu đúng lúc trúng rồi tan; kiếm lóe tụ lực nhẹ;
//   cast:  tụ khí (thái cực trận dưới chân + linh khí âm/dương xoay quanh + kiếm tụ lực) → phát: sóng xung kích + 3 lưỡi trăng → tan 1,0 s;
//   ult:   như cast nhưng trận đồ/lưỡi lớn hơn, nhiều hạt hơn, rung mạnh hơn.
// Chiêu có trong bảng và người ra chiêu đang cầm Long Uyên: thay timeline `<id>__kiem` (SkillFx bỏ qua, `longUyenReplaces`) và vết va đòn thường.
// Chiêu không có trong bảng giữ timeline cũ. Chỉ là hình: ai trúng, bao nhiêu sát thương do mô phỏng/server quyết. Giảm chuyển động: không rung camera.
import * as THREE from 'three/webgpu';
import { SKILL } from '@dtl/content';
import { PARTICLES } from '../../render/vfx/particles';
import { longUyenCast, longUyenCastIfAny, ARRAY_DISSOLVE, type ArrayInst } from '../../render/vfx/longUyenCast';
import { LONG_UYEN_STYLES, type LongUyenStyleKey } from '../../render/weapons/longUyen/styles';
import { KIEM_HIT_DELAY } from './kiemSkills';

export type LongUyenKind = 'basic' | 'cast' | 'ult';

/**
 * Chiêu Kiếm tu → kiểu VFX Long Uyên. Chọn theo hình của chiêu: đòn thường (và đòn thường trong Ngự Kiếm Trận) = một lưỡi; Kiếm Khí Trảm
 * = tung chiêu 3 lưỡi. Vạn Kiếm Quy Tông (tuyệt chiêu, cut-in 3D, vạn kiếm), Hoành Kiếm Phá Mạch (Mặc Nhận Liên Bộc), Thiên Kiếm Hóa Hình
 * (Hỏa Thần Kiếm 17 lớp giáng lâm), Trận Kiếm Trảm (Kiếm Khí Quạt 5 đạo), Phi Kiếm Truy Hồn, Thiên Kiếm Vũ (mưa kiếm), chiêu lướt/tư thế/hiện thân
 * giữ bộ VFX `__kiem` riêng vì hình của chúng không phải 3 lưỡi trăng Long Uyên.
 */
export const LONG_UYEN_FX: Readonly<Record<string, LongUyenKind>> = {
  skl_phi_kiem: 'basic',
  skl_tran_kiem: 'basic',
  skl_kiem_khi_tram: 'cast',
};

/** Model đang cầm Long Uyên (thanh kiếm có `setCharge`), null nếu không. */
export function swordOfModel(model: unknown): LuSword | null {
  const lu = (model as { longUyen?: LuSword | null } | null | undefined)?.longUyen;
  return lu ?? null;
}

/** Chiêu này do VFX Long Uyên vẽ (bỏ timeline `__kiem`) khi người ra chiêu cầm Long Uyên. */
export function longUyenReplaces(skill: string, model: unknown): boolean {
  const sw = LONG_UYEN_FX[skill] !== undefined ? swordOfModel(model) : null;
  // chỉ khi VFX Long Uyên THẬT SỰ vừa phát cho thanh này (sân khấu có thể bỏ qua: chưa có VFX/thực thể) — không thì để timeline cũ vẽ
  const at = sw ? lastPlay.get(sw) : undefined;
  return at !== undefined && nowMs() - at < CLAIM_MS;
}
/** Lần phát gần nhất theo thanh kiếm (ms), để SkillFx biết có bỏ timeline `__kiem` không. */
const lastPlay = new WeakMap<LuSword, number>();
const CLAIM_MS = 1500;
const nowMs = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Giây (thời gian trận) từ lúc cast tới lúc kiếm chạm: mốc trúng đầu của chiêu + trễ hiển thị của sân khấu (`KIEM_HIT_DELAY`, cùng số cue hoãn dùng). */
export function luHitTime(skill: string): number {
  return (SKILL.get(skill)?.hitAt?.[0] ?? 0.3) + (KIEM_HIT_DELAY[skill] ?? 0);
}

export interface LuSword {
  setCharge(v: number): void;
  readonly style: LongUyenStyleKey;
}

export interface LuPlayCtx {
  sword: LuSword;
  /** Chân người ra chiêu và chân mục tiêu (m, thế giới). */
  from: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
  /** Giây (thời gian trận) tới lúc trúng. */
  hitIn: number;
  /** Hệ số thời gian (tốc độ phát lại). */
  rate: number;
  /** Của mình (đủ hạt, có rung) hay của đối thủ (nửa hạt, không rung). */
  mine: boolean;
  /** Nhịp đòn thường 0..2 (đổi chiều chém). */
  combo?: number;
  shake?: (level: number, dir: { x: number; z: number }) => void;
  /** Vị trí chân đang vẽ của người ra chiêu (trận đồ + linh khí bám theo khi tụ khí; sau khi phát trận đồ đứng yên). */
  at?: () => { x: number; y: number; z: number } | null;
}

/** Thông số theo kiểu: bán kính sóng xung kích, cỡ lưỡi, rung, hạt. */
const KIND = {
  cast: { radius: 4.6, size0: 1.05, size1: 1.65, linger: 0.55, shake: 0.32, motes: 70, burst: 36, orbit: 1.3 },
  ult: { radius: 5.6, size0: 1.4, size1: 2.3, linger: 0.7, shake: 0.5, motes: 110, burst: 64, orbit: 1.9 },
} as const;
const BASIC = { size0: 0.75, size1: 1.1, linger: 0.32, travel: 0.14 };
/** Chiều chém đòn thường theo nhịp (nghiêng, chiều vung). */
const BASIC_SWING: readonly { roll: number; dir: 1 | -1 }[] = [
  { roll: -0.55, dir: 1 },
  { roll: 0.55, dir: -1 },
  { roll: 0.05, dir: 1 },
];
/** Ba lưỡi của tung chiêu: lệch hướng (rad), nghiêng, chiều vung, lệch giờ (s). */
const FAN: readonly { yaw: number; roll: number; dir: 1 | -1; dt: number }[] = [
  { yaw: -0.15, roll: -0.75, dir: 1, dt: -0.04 },
  { yaw: 0, roll: 0.2, dir: -1, dt: 0 },
  { yaw: 0.15, roll: 0.8, dir: 1, dt: 0.04 },
];
/** Thời gian tắt dần tụ lực của kiếm sau khi phát. */
const CHARGE_FALL = 0.35;
const CHEST = 1.15;

const hex = (s: string): number => new THREE.Color(s).getHex();
const PCOL = Object.fromEntries(
  Object.entries(LONG_UYEN_STYLES).map(([k, s]) => [k, { yang: hex(s.particleYang), yin: hex(s.particleYin), edge: hex(s.bladeEdge), accent: hex(s.accent), light: s.light }]),
) as Record<LongUyenStyleKey, { yang: number; yin: number; edge: number; accent: number; light: boolean }>;

/** Người dùng/hệ điều hành chọn giảm chuyển động (`ui/u2/shell/motion.ts` ghi `data-reduce-motion` trên <html>; chưa chọn thì theo media query). */
export function reduceMotion(): boolean {
  if (typeof document === 'undefined') return false;
  const d = document.documentElement.dataset.reduceMotion;
  if (d === 'true') return true;
  if (d === 'false') return false;
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

interface CastState {
  sword: LuSword | null;
  kind: LongUyenKind;
  combo: number;
  t: number;
  /** Mốc phát (giây hiệu ứng). */
  burst: number;
  /** Đỉnh tụ lực của kiếm (basic nhẹ hơn). */
  peak: number;
  rate: number;
  mine: boolean;
  burstDone: boolean;
  x: number;
  y: number;
  z: number;
  fx: number;
  fz: number;
  style: LongUyenStyleKey;
  shake?: LuPlayCtx['shake'];
  at?: LuPlayCtx['at'];
  arr: ArrayInst | null;
  emitAcc: number;
  /** Mốc kiếm khí chạm mục tiêu (giây hiệu ứng) + chỗ chạm: tia mực/kim tuyến bắn ra (pha trúng). */
  hitAt: number;
  hit: { x: number; y: number; z: number };
  hitDone: boolean;
}

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
let seedSeq = 1;

export class LongUyenFx {
  private readonly casts: CastState[] = [];

  /** Gắn nhóm hình vào cảnh VFX (gọi lại vô hại; Vfx mới sau khi đổi phòng thì gắn lại). */
  attach(parent: THREE.Object3D): void {
    const g = longUyenCast().group;
    if (g.parent !== parent) parent.add(g);
  }

  /** Số tung chiêu đang chạy (kiểm thử). */
  get active(): number {
    return this.casts.length;
  }

  play(kind: LongUyenKind, c: LuPlayCtx): void {
    const style = c.sword.style;
    const dx = c.to.x - c.from.x;
    const dz = c.to.z - c.from.z;
    const dist = Math.hypot(dx, dz);
    const fx = dist > 1e-3 ? dx / dist : 0;
    const fz = dist > 1e-3 ? dz / dist : 1;
    const hitIn = Math.max(0.1, c.hitIn);
    const rate = Math.max(0.1, c.rate);
    const seed = (seedSeq = (seedSeq * 16807) % 2147483647) / 2147483647;
    const sys = longUyenCast();
    lastPlay.set(c.sword, nowMs());
    // tụ lực của kiếm: tung chiêu mới trên cùng thanh thay bản cũ (bản cũ thôi điều khiển kiếm)
    for (const s of this.casts) if (s.sword === c.sword) s.sword = null;
    if (kind === 'basic') {
      const sw = BASIC_SWING[(c.combo ?? 0) % BASIC_SWING.length]!;
      const travel = Math.min(BASIC.travel, hitIn * 0.6);
      const delay = Math.max(0, hitIn - travel);
      _a.set(c.from.x + fx * 0.7, c.from.y + CHEST, c.from.z + fz * 0.7);
      _b.set(c.to.x + fx * 0.5, c.to.y + CHEST * 0.9, c.to.z + fz * 0.5);
      sys.spawnCrescent({ from: _a, to: _b, delay, travel, linger: BASIC.linger, size0: BASIC.size0, size1: BASIC.size1, roll: sw.roll, dir: sw.dir, style, rate, seed });
      this.casts.push(this.state(c, kind, delay, 0.45, style, fx, fz, rate));
      return;
    }
    const k = KIND[kind];
    // phát (sóng xung kích + lưỡi rời tay) sớm hơn mốc trúng đúng thời gian bay; bay nhanh với mục tiêu gần, chậm hơn chút với mục tiêu xa
    let travel = Math.min(0.32, Math.max(0.12, dist / 28));
    let burst = hitIn - travel;
    if (burst < 0.12) {
      burst = Math.min(0.12, hitIn * 0.5);
      travel = Math.max(0.05, hitIn - burst);
    }
    const arr = sys.spawnArray({ x: c.from.x, y: c.from.y, z: c.from.z, radius: k.radius, charge: burst, style, rate, seed });
    for (const f of FAN) {
      const cy = Math.cos(f.yaw);
      const sy = Math.sin(f.yaw);
      const ax = fx * cy - fz * sy;
      const az = fx * sy + fz * cy;
      const reach = Math.max(2.5, dist) + 0.8;
      _a.set(c.from.x + ax * 0.8, c.from.y + CHEST, c.from.z + az * 0.8);
      _b.set(c.from.x + ax * reach, c.to.y + CHEST * 0.9, c.from.z + az * reach);
      sys.spawnCrescent({
        from: _a,
        to: _b,
        delay: Math.max(0, burst + f.dt),
        travel,
        linger: k.linger,
        size0: k.size0,
        size1: k.size1,
        roll: f.roll,
        dir: f.dir,
        style,
        rate,
        seed: seed + f.yaw,
      });
    }
    const st = this.state(c, kind, burst, 1, style, fx, fz, rate);
    st.arr = arr;
    this.casts.push(st);
  }

  private state(c: LuPlayCtx, kind: LongUyenKind, burst: number, peak: number, style: LongUyenStyleKey, fx: number, fz: number, rate: number): CastState {
    return { sword: c.sword, kind, combo: c.combo ?? 0, t: 0, burst, peak, rate, mine: c.mine, burstDone: false, x: c.from.x, y: c.from.y, z: c.from.z, fx, fz, style, shake: c.shake, at: c.at, arr: null, emitAcc: 0, hitAt: Math.max(0.1, c.hitIn), hit: { x: c.to.x, y: c.to.y + CHEST, z: c.to.z }, hitDone: false };
  }

  update(dt: number): void {
    const d = Math.min(Math.max(dt, 0), 0.1);
    // dọn tại chỗ (không `filter`/closure mỗi khung)
    const casts = this.casts;
    let n = 0;
    // vòng chỉ số, không `for…of` (tầng JIT thấp cấp phát kết quả iterator mỗi bước); độ dài đọc sống như `for…of`
    for (let i = 0; i < casts.length; i++) {
      const s = casts[i]!;
      if (this.step(s, d)) casts[n++] = s;
    }
    casts.length = n;
    longUyenCastIfAny()?.update(dt);
  }

  /** Một bước của một tung chiêu; false = đã xong (bỏ khỏi danh sách). */
  private step(s: CastState, d: number): boolean {
    s.t += d * s.rate;
    const end = Math.max(s.hitAt, s.kind === 'basic' ? s.burst + CHARGE_FALL : s.burst + Math.max(CHARGE_FALL, ARRAY_DISSOLVE));
    if (!s.hitDone && s.t >= s.hitAt) {
      s.hitDone = true;
      this.impact(s);
    }
    if (s.t < s.burst) {
      // tụ khí: trận đồ + tâm linh khí bám chân người ra chiêu (nhân vật có thể bước tới trong động tác)
      const p = s.at?.();
      if (p) {
        s.x = p.x;
        s.y = p.y;
        s.z = p.z;
        if (s.arr) {
          s.arr.x = p.x;
          s.arr.y = p.y;
          s.arr.z = p.z;
        }
      }
      // Đường cong tụ lực 5 nhịp: 0..0,78 tụ lực tăng tốc dần (0→0,82) → 0,78..1,0 nén giữ cực đại (0,82→1,0) trước khoảnh khắc bung
      const prog = Math.min(1, s.t / Math.max(s.burst, 1e-3));
      const chargeCurve = prog <= 0.78 ? 0.82 * (prog / 0.78) * (prog / 0.78) : 0.82 + 0.18 * (1 - (1 - (prog - 0.78) / 0.22) ** 2);
      s.sword?.setCharge(s.peak * chargeCurve);
      if (s.kind !== 'basic') this.orbit(s, d);
    } else {
      if (!s.burstDone) {
        s.burstDone = true;
        if (s.kind === 'basic') this.basicReleaseFx(s);
        else this.burstFx(s);
      }
      const fall = Math.max(0, 1 - (s.t - s.burst) / CHARGE_FALL);
      s.sword?.setCharge(s.peak * fall * fall);
    }
    if (s.t >= end) {
      s.sword?.setCharge(0);
      return false;
    }
    return true;
  }

  /** Linh khí âm/dương xoay quanh người ra chiêu khi tụ khí; 22% cuối siết quỹ đạo & tăng lực hút vào thân kiếm (nhịp Hold trước khi phát). */
  private orbit(s: CastState, d: number): void {
    const k = KIND[s.kind as 'cast' | 'ult'];
    const prog = Math.min(1, s.t / Math.max(s.burst, 1e-3));
    const hold = prog > 0.78 ? (prog - 0.78) / 0.22 : 0;
    const rate = (k.motes * (1 + hold * 0.55) * (s.mine ? 1 : 0.5) * PARTICLES.density) / 1;
    s.emitAcc += d * s.rate * rate;
    const n = Math.min(14, Math.floor(s.emitAcc));
    s.emitAcc -= n;
    const pc = PCOL[s.style];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = k.orbit * (0.72 + Math.random() * 0.48) * (1 - prog * 0.35 - hold * 0.28);
      const yang = i % 2 === 0;
      const sp = 2.6 + prog * 2.2 - hold * 0.9;
      const x = s.x + Math.cos(a) * r;
      const z = s.z + Math.sin(a) * r;
      // tiếp tuyến (âm và dương quay ngược chiều nhau) + siết hút cực mạnh ở nhịp Hold cuối pha tụ khí
      const dir = yang ? 1 : -1;
      const pull = 0.85 + prog * 1.15 + hold * 2.4;
      const vx = -Math.sin(a) * sp * dir - Math.cos(a) * pull;
      const vz = Math.cos(a) * sp * dir - Math.sin(a) * pull;
      const hotGlow = yang && (!pc.light || prog > 0.62);
      const layer = hotGlow ? 'glow' : 'dust';
      const col = yang ? (prog > 0.7 ? pc.edge : pc.yang) : pc.yin;
      PARTICLES.emit(layer, x, s.y + 0.25 + Math.random() * 1.3, z, vx, 0.45 + prog * 0.65 + hold * 0.4 + Math.random() * 0.4, vz, 0.4 - hold * 0.12, 0.08 + hold * 0.02, 0.018, col, pc.light ? 0.88 : 0.92, 0, 1.2 + hold * 1.4);
    }
  }

  /** Nhịp phóng đòn thường (`basic`): chùm giọt mực & tia gió kiếm quét đúng chiều vung `BASIC_SWING` lúc lưỡi trăng rời tay (0 draw call thêm). */
  private basicReleaseFx(s: CastState): void {
    const pc = PCOL[s.style];
    const sw = BASIC_SWING[s.combo % BASIC_SWING.length]!;
    const scale = (s.mine ? 1 : 0.5) * PARTICLES.density;
    const n = Math.max(3, Math.round((s.combo % 3 === 2 ? 9 : 6) * scale));
    const rx = -s.fz * sw.dir;
    const rz = s.fx * sw.dir;
    const oy = s.y + CHEST;
    for (let i = 0; i < n; i++) {
      const u = (i / Math.max(1, n - 1)) - 0.5;
      const px = s.x + s.fx * 0.68 + rx * u * 0.9;
      const py = oy + u * Math.sin(sw.roll) * 0.65;
      const pz = s.z + s.fz * 0.68 + rz * u * 0.9;
      const fwd = 4.6 + Math.random() * 2.8;
      const sweep = (1.6 + Math.random() * 1.4) * (0.4 + Math.abs(u));
      const yang = i % 3 === 0;
      const layer = yang && !pc.light ? 'glow' : 'dust';
      const col = yang ? (i === 0 ? pc.edge : pc.accent) : pc.yin;
      PARTICLES.emit(layer, px, py, pz, s.fx * fwd + rx * sweep, Math.sin(sw.roll) * 1.2 + (Math.random() - 0.4) * 0.9, s.fz * fwd + rz * sweep, 0.24, yang ? 0.07 : 0.095, 0.014, col, pc.light ? 0.9 : 0.92, 1.2, 4.2);
    }
    if (s.combo % 3 === 2 && s.mine && s.shake && !reduceMotion()) s.shake(0.08, { x: s.fx, z: s.fz });
  }

  /** Lúc phát: vành tia linh khí lan theo sóng xung kích + 3 dải mực/tia bám trục 3 lưỡi trăng `FAN` + chùm tia bốc dọc thân người ra chiêu + rung camera. */
  private burstFx(s: CastState): void {
    const k = KIND[s.kind as 'cast' | 'ult'];
    const pc = PCOL[s.style];
    const scale = (s.mine ? 1 : 0.5) * PARTICLES.density;
    const n = Math.round(k.burst * scale);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2;
      const sp = 6.2 + Math.random() * 4.2;
      const yang = i % 3 !== 0;
      const layer = pc.light || !yang ? 'dust' : 'glow';
      const col = yang ? (i % 5 === 0 ? pc.edge : pc.yang) : pc.yin;
      PARTICLES.emit(layer, s.x + Math.cos(a) * 0.6, s.y + 0.15, s.z + Math.sin(a) * 0.6, Math.cos(a) * sp, 0.85 + Math.random(), Math.sin(a) * sp, 0.48, 0.09, 0.018, col, 0.92, 2, 3.2);
    }
    // 3 dải hạt mực + kim tuyến phóng dọc đúng góc quạt `FAN` nối trận đồ với 3 lưỡi trăng đang lao đi
    const perLane = Math.max(2, Math.round((s.kind === 'ult' ? 6 : 4) * scale));
    for (const f of FAN) {
      const cy = Math.cos(f.yaw);
      const sy = Math.sin(f.yaw);
      const ax = s.fx * cy - s.fz * sy;
      const az = s.fx * sy + s.fz * cy;
      const tx = -az * f.dir;
      const tz = ax * f.dir;
      for (let i = 0; i < perLane; i++) {
        const u = i / perLane;
        const sp = 7.4 + u * 5.2 + Math.random() * 1.4;
        const side = (Math.random() - 0.5) * 0.55;
        const yang = i % 2 === 0;
        const layer = yang && (!pc.light || i === 0) ? 'glow' : 'dust';
        const col = yang ? (i === 0 ? pc.edge : pc.accent) : pc.yin;
        PARTICLES.emit(layer, s.x + ax * (0.75 + u * 0.65) + tx * side, s.y + CHEST + (Math.random() - 0.5) * 0.35, s.z + az * (0.75 + u * 0.65) + tz * side, ax * sp + tx * 0.9, (Math.random() - 0.35) * 1.1, az * sp + tz * 0.9, 0.34, yang ? 0.08 : 0.11, 0.015, col, 0.92, 1.4, 3.6);
      }
    }
    // Chùm tia kiếm khí bốc lên quanh kiếm đúng khoảnh khắc phát
    const plume = Math.round((s.kind === 'ult' ? 14 : 8) * scale);
    for (let i = 0; i < plume; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.25 + Math.random() * 0.55;
      PARTICLES.emit('glow', s.x + Math.cos(a) * r, s.y + 0.35 + Math.random() * 0.7, s.z + Math.sin(a) * r, Math.cos(a) * 1.4, 3.4 + Math.random() * 2.6, Math.sin(a) * 1.4, 0.28, 0.075, 0.012, i % 2 === 0 ? pc.edge : pc.accent, 0.9, 1.5, 2.5);
    }
    if (s.mine && s.shake && !reduceMotion()) s.shake(k.shake, { x: s.fx, z: s.fz });
  }

  /** Pha trúng 4 tầng (vòng #57): chấm mực đậm làm nền tương phản + chớp lõi tại điểm chạm + tia mực/kim tuyến theo mặt chém + bụi mực sát đất cho chiêu nặng (0 draw call thêm). */
  private impact(s: CastState): void {
    const pc = PCOL[s.style];
    const scale = (s.mine ? 1 : 0.5) * PARTICLES.density;
    // 0. Lõi mực đậm ngắn (0,20 s) nằm sau chớp sáng để tạo tương phản Mực-Khí rõ nét ngay cả trên sân giấy sáng Thủy Mặc
    const inkCoreN = Math.max(2, Math.round((s.kind === 'basic' ? 3 : s.kind === 'ult' ? 6 : 4) * scale));
    for (let i = 0; i < inkCoreN; i++) {
      const a = (i / inkCoreN) * Math.PI * 2 + Math.random() * 0.4;
      PARTICLES.emit('dust', s.hit.x + Math.cos(a) * 0.16, s.hit.y + (Math.random() - 0.5) * 0.22, s.hit.z + Math.sin(a) * 0.16, Math.cos(a) * 1.4, (Math.random() - 0.2) * 1.1, Math.sin(a) * 1.4, 0.22, s.kind === 'ult' ? 0.19 : 0.145, 0.028, pc.yin, 0.94, 0.8, 5.2);
    }
    // 1. Chớp lõi điểm chạm ngắn (0,14 s) tạo cảm giác "trúng đòn" sắc nét trên mọi phong cách
    const flashN = Math.max(2, Math.round((s.kind === 'basic' ? 3 : s.kind === 'ult' ? 7 : 5) * scale));
    for (let i = 0; i < flashN; i++) {
      const a = Math.random() * Math.PI * 2;
      PARTICLES.emit('glow', s.hit.x + Math.cos(a) * 0.12, s.hit.y + (Math.random() - 0.5) * 0.2, s.hit.z + Math.sin(a) * 0.12, Math.cos(a) * 1.1, (Math.random() - 0.3) * 1.2, Math.sin(a) * 1.1, 0.14, s.kind === 'ult' ? 0.16 : 0.12, 0.015, i === 0 ? pc.edge : pc.accent, 0.95, 0, 6);
    }
    // 2. Tia mực đặc + tia sáng văng theo đường chém (vector pháp tuyến ngang mặt chém = (-fz, fx))
    const n = Math.round((s.kind === 'basic' ? 12 : s.kind === 'ult' ? 28 : 20) * scale);
    for (let i = 0; i < n; i++) {
      const sgn = i % 2 === 0 ? 1 : -1;
      const spread = (Math.random() - 0.5) * 2.2;
      const sp = 2.8 + Math.random() * 4.2;
      const vx = s.fx * sp * 0.95 - s.fz * sgn * sp * 0.55 + spread;
      const vz = s.fz * sp * 0.95 + s.fx * sgn * sp * 0.55 + spread;
      const yang = i % 2 === 0;
      const layer = yang && (!pc.light || i % 4 === 0) ? 'glow' : 'dust';
      const col = yang ? (i % 4 === 0 ? pc.edge : pc.yang) : pc.yin;
      PARTICLES.emit(layer, s.hit.x, s.hit.y, s.hit.z, vx, (Math.random() - 0.25) * 3.4, vz, 0.32, 0.085, 0.014, col, 0.92, 4.2, 4);
    }
    // 3. Chiêu nặng (`cast`/`ult`): vòng bụi mực / linh khí văng thấp sát đất quanh chân mục tiêu
    if (s.kind !== 'basic') {
      const lowN = Math.round((s.kind === 'ult' ? 14 : 8) * scale);
      const gy = Math.max(0.08, s.hit.y - CHEST + 0.12);
      for (let i = 0; i < lowN; i++) {
        const a = (i / lowN) * Math.PI * 2 + Math.random() * 0.3;
        const sp = 2.6 + Math.random() * 2.4;
        const yang = i % 3 === 0;
        PARTICLES.emit(yang && !pc.light ? 'glow' : 'dust', s.hit.x + Math.cos(a) * 0.35, gy, s.hit.z + Math.sin(a) * 0.35, Math.cos(a) * sp, 0.35 + Math.random() * 0.45, Math.sin(a) * sp, 0.42, 0.11, 0.025, yang ? pc.accent : pc.yin, 0.85, 1.5, 3.8);
      }
    }
  }

  /** Dừng mọi tung chiêu (đổi trận, bỏ qua, gỡ sân khấu): kiếm về nghỉ, hình biến mất. */
  clear(): void {
    for (const s of this.casts) s.sword?.setCharge(0);
    this.casts.length = 0;
    longUyenCastIfAny()?.clear();
  }
}

let inst: LongUyenFx | null = null;
/** Bộ điều phối (lười); `parent` = nhóm VFX của cảnh để gắn hình. */
export function longUyenFx(parent?: THREE.Object3D): LongUyenFx {
  inst ??= new LongUyenFx();
  if (parent) inst.attach(parent);
  return inst;
}
export function longUyenFxIfAny(): LongUyenFx | null {
  return inst;
}
