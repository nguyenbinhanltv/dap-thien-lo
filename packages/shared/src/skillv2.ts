// Bộ chiêu mở rộng (cờ `?skills=v2`, pilot Kiếm tu; docs/handbook/skill-design.md): cửa nối, nạp/giữ, khống chế + giảm dần hiệu lực,
// phản đòn, bị động chọn, thẻ cảm giác. Hàm thuần dùng chung server (phán định), client (hiển thị) và content:check (kiểm dữ liệu).
// Mọi trường tùy chọn: chiêu cũ không khai thì hành vi không đổi. Server là nơi quyết định; mọi mốc thời gian ở đây là đồng hồ SERVER (ms).

import { tierRank, isHitTier } from './hittier';
import type { HitTier, SkillDef } from './types';

// ---------- kiểu dữ liệu (đọc từ skills.json/methods.json) ----------

/** Loại khống chế. `slow` không thuộc nhóm giảm dần hiệu lực (chồng theo `mergeSlow`). */
export type CcKind = 'root' | 'pull' | 'silence' | 'knockdown' | 'slow';
export const CC_KINDS: readonly CcKind[] = ['root', 'pull', 'silence', 'knockdown', 'slow'];
/** Nhóm khống chế cứng (cùng một thang giảm dần hiệu lực). */
export const HARD_CC: readonly CcKind[] = ['root', 'pull', 'silence', 'knockdown'];
export const isHardCc = (k: CcKind): boolean => HARD_CC.includes(k);

/** Khống chế áp lên QUÁI (chỉ PvE ở pilot). */
export interface CcDef {
  kind: CcKind;
  /** Thời lượng gốc (ms) lên quái thường. */
  ms: number;
  /** Tinh anh nhận `ms × eliteMul` (mặc định 0,5). */
  eliteMul?: number;
  /** Thủ lĩnh miễn khống chế cứng, thay bằng cộng thanh phá thế (tỉ lệ thanh đầy, 0–1). */
  bossPosture?: number;
  /** `slow`: hệ số tốc độ còn lại (0–1) lên quái thường; thủ lĩnh dùng `bossSlow` nếu khai, không thì miễn. */
  slow?: number;
  bossSlow?: number;
  /** `pull`: quãng kéo về phía người dùng chiêu (m). */
  pullM?: number;
  /** `silence`: chỉ phá chú của thủ lĩnh khi `chant.interruptible` (dữ liệu quái); còn lại chỉ cộng phá thế. */
  breaksChant?: boolean;
}

/** Cửa nối: chiêu xuất hiện thay ô của `from` trong `within` giây sau khi `from` áp xong; một lần. */
export interface FollowUpDef {
  from: string;
  within: number;
  /** Khóa của chính chiêu nối (giây); không dùng GCD. */
  lock?: number;
}

export interface ChargeTier {
  /** Giữ tối thiểu (giây) để đạt bậc này. Bậc đầu `hold = 0`. */
  hold: number;
  power: number;
  cd: number;
  mp: number;
  /** Hình vùng của bậc (nếu khác chiêu gốc). */
  line?: { len: number; width: number };
  cone?: { r: number; deg: number };
  /** Bậc này làm quái thường ngã (ms). */
  knockdownMs?: number;
}
export interface ChargeDef {
  tiers: ChargeTier[];
  /** Giữ tối đa (giây): giữ lâu hơn cũng chỉ tính bằng mức này. */
  max: number;
  /** Quá chừng này (giây) không thả thì phiên giữ tự hủy. */
  idleCancel?: number;
  /** Tốc chạy khi giữ (0–1). */
  moveMul?: number;
}

export type ParryKind = 'slam' | 'sweep' | 'chant' | 'line' | 'leap';
export const PARRY_KINDS: readonly ParryKind[] = ['slam', 'sweep', 'chant', 'line', 'leap'];
/** Phản đòn: cửa đỡ ngay sau khi nhận lệnh. */
export interface CounterDef {
  /** Cửa đỡ (giây) tính từ lúc server nhận lệnh. */
  window: number;
  parry: ParryKind[];
  /** Quái thường choáng (ms) khi bị phản; tinh anh ×0,5; thủ lĩnh cộng phá thế `bossPosture`. */
  stunMs: number;
  bossPosture?: number;
  /** Phần mp hoàn khi đỡ đúng (0–1). */
  mpRefund?: number;
  /** Đỡ trượt: khóa thêm (giây), không phạt sát thương. */
  failLock?: number;
}

export interface PassivePickDef {
  tier: number;
  /** Các lựa chọn cùng nhóm là một ô: chỉ chọn một. */
  group: string;
}

/** Thẻ cảm giác: cấp đòn (hit-stop/rung/đẩy theo `HIT_TIER`) + vệt; client trình diễn, server chỉ quyết đẩy/khựng theo cấp. */
export interface FeelDef {
  tier?: HitTier;
  /** Ghi đè hit-stop (ms) cho trường hợp đặc biệt (đỡ đúng). */
  stopMs?: number;
  trail?: string;
}

/** Trường mở rộng của `SkillDef` (cờ `?skills=v2`). */
export interface SkillV2Fields {
  /** Thay đòn thường chung của các hướng tu này (id hướng tu). */
  basicOf?: string[];
  followUp?: FollowUpDef;
  charge?: ChargeDef;
  cc?: CcDef;
  counter?: CounterDef;
  passivePick?: PassivePickDef;
  feel?: FeelDef;
}

export const PASSIVE_TIERS: readonly number[] = [12, 20, 28];

// ---------- giảm dần hiệu lực (DR) ----------

/** Sau chừng này (ms) kể từ lần khống chế cứng gần nhất đã áp, đếm giảm dần về 0 (miễn nhiễm hết). */
export const CC_DR_RESET_MS = 8000;
/** Hệ số theo số lần đã bị khống chế cứng trong cửa sổ: lần 1 đủ, lần 2 một nửa, lần 3 trở đi miễn. */
export const CC_DR_FACTORS: readonly number[] = [1, 0.5, 0];

export interface DrState {
  count: number;
  /** Mốc (ms) lần khống chế đã áp gần nhất. */
  lastAt: number;
}

/** Hệ số giảm dần cho lần khống chế cứng tại `now` (không đổi trạng thái). */
export function drFactor(st: DrState | undefined, now: number): number {
  if (!st || now - st.lastAt >= CC_DR_RESET_MS) return 1;
  return CC_DR_FACTORS[Math.min(st.count, CC_DR_FACTORS.length - 1)] ?? 0;
}

/**
 * Áp một khống chế cứng lên mục tiêu: trả hệ số và trạng thái mới. Lần bị miễn (hệ số 0) KHÔNG làm mới mốc, nên miễn nhiễm
 * kết thúc đúng `CC_DR_RESET_MS` sau lần áp gần nhất (không bị người khác "gia hạn" bằng cách bấm tiếp).
 */
export function drApply(st: DrState | undefined, now: number): { factor: number; state: DrState } {
  const live = st && now - st.lastAt < CC_DR_RESET_MS ? st : undefined;
  const factor = drFactor(live, now);
  if (factor <= 0) return { factor: 0, state: live ?? { count: 0, lastAt: now } };
  return { factor, state: { count: (live?.count ?? 0) + 1, lastAt: now } };
}

export type CcTarget = 'mon' | 'elite' | 'boss';

export interface CcOutcome {
  /** Thời lượng thật (ms) sau giảm dần và hệ quái; 0 = không áp. */
  ms: number;
  /** Cộng thanh phá thế (0–1 của thanh đầy), thường chỉ có với thủ lĩnh. */
  posture: number;
  /** `slow`: hệ số tốc độ; 1 = không chậm. */
  slowMul: number;
  /** Có áp hiệu ứng khống chế cứng không (để ghi trạng thái DR). */
  applied: boolean;
}

/** Kết quả của một khống chế lên loại mục tiêu `target` với hệ số giảm dần `factor` (từ `drApply`; `slow` bỏ qua `factor`). */
export function ccOutcome(cc: CcDef, target: CcTarget, factor: number): CcOutcome {
  if (cc.kind === 'slow') {
    const mul = target === 'boss' ? cc.bossSlow ?? 1 : cc.slow ?? 1;
    return { ms: mul < 1 ? Math.round(cc.ms * (target === 'elite' ? cc.eliteMul ?? 0.5 : 1)) : 0, posture: 0, slowMul: mul, applied: false };
  }
  if (target === 'boss') return { ms: 0, posture: factor > 0 ? cc.bossPosture ?? 0 : 0, slowMul: 1, applied: factor > 0 };
  const base = cc.ms * (target === 'elite' ? cc.eliteMul ?? 0.5 : 1) * factor;
  return { ms: Math.round(base), posture: 0, slowMul: 1, applied: factor > 0 && base > 0 };
}

// ---------- nạp/giữ ----------

/** Giữ tối đa (ms) của một chiêu nạp. */
export const chargeMaxMs = (c: ChargeDef): number => Math.round(c.max * 1000);
export const CHARGE_IDLE_CANCEL_DEFAULT_S = 3;

export interface ChargeResult {
  /** Chỉ số bậc (0-based) đạt được; -1 = phiên bị hủy (không thả kịp). */
  tier: number;
  /** Thời gian giữ do server đo (ms), đã kẹp. */
  holdMs: number;
  cancelled: boolean;
}

/**
 * Phán định một phiên nạp từ HAI mốc đồng hồ server: lúc nhận "bấm xuống" (`downAt`) và lúc nhận "thả" (`upAt`).
 * Client không có tiếng trong thời gian: báo giữ 2 s mà "thả" tới ngay thì vẫn là bậc 1.
 */
export function chargeResolve(c: ChargeDef, downAt: number, upAt: number): ChargeResult {
  const raw = upAt - downAt;
  const idle = (c.idleCancel ?? CHARGE_IDLE_CANCEL_DEFAULT_S) * 1000;
  if (raw < 0 || raw > idle) return { tier: -1, holdMs: 0, cancelled: true };
  const holdMs = Math.min(raw, chargeMaxMs(c));
  let tier = 0;
  for (let i = 0; i < c.tiers.length; i++) if (holdMs >= c.tiers[i]!.hold * 1000) tier = i;
  return { tier, holdMs, cancelled: false };
}

/** Phiên nạp còn mở quá hạn (server dọn). */
export function chargeExpired(c: ChargeDef, downAt: number, now: number): boolean {
  return now - downAt > (c.idleCancel ?? CHARGE_IDLE_CANCEL_DEFAULT_S) * 1000;
}

// ---------- cửa nối ----------

export interface FollowWindow {
  /** id chiêu gốc đã áp xong. */
  from: string;
  /** Mốc (ms) chiêu gốc áp xong. */
  at: number;
  consumed?: boolean;
}

/** Cửa nối của chiêu `skill` đang mở tại `now` theo cửa `win` do server giữ. */
export function followUpOpen(skill: Pick<SkillV2Fields, 'followUp'>, win: FollowWindow | undefined, now: number): boolean {
  const f = skill.followUp;
  if (!f || !win || win.consumed) return false;
  if (win.from !== f.from) return false;
  const dt = now - win.at;
  return dt >= 0 && dt <= f.within * 1000;
}

// ---------- phản đòn ----------

/** Bù trễ tối đa (ms) phía server cho cửa đỡ (người dùng chốt ≤ 100 ms; hạ bằng số đo nếu cần). */
export const PARRY_LAG_COMP_MS = 100;

/**
 * Phán định đỡ đúng. `acceptedAt`: lúc server nhận lệnh; `hitAt`: mốc trúng của đòn quái (đồng hồ server); `lagMs`: độ trễ một chiều
 * ước tính của người chơi (server tự đo, KHÔNG lấy từ client). Cửa = [acceptedAt − min(lag, trần), acceptedAt + window].
 */
export function parryJudge(counter: CounterDef, kind: ParryKind | undefined, acceptedAt: number, hitAt: number, lagMs: number): boolean {
  if (!kind || !counter.parry.includes(kind)) return false;
  const lead = Math.max(0, Math.min(lagMs, PARRY_LAG_COMP_MS));
  return hitAt >= acceptedAt - lead && hitAt <= acceptedAt + counter.window * 1000;
}

// ---------- bị động chọn ----------

/** Lựa chọn bị động: nhóm → id chiêu bị động. Chỉ một id mỗi nhóm hợp lệ. */
export type PassivePicks = Record<string, string>;

export function passiveGroupOf(skills: readonly Pick<SkillDef & SkillV2Fields, 'id' | 'passivePick'>[], id: string): string | undefined {
  return skills.find((s) => s.id === id)?.passivePick?.group;
}

/** Chọn `id` cho nhóm của nó nếu id hợp lệ và đủ cấp; trả bản mới hoặc null nếu không hợp lệ. */
export function pickPassive(
  skills: readonly (Pick<SkillDef, 'id' | 'unlock'> & SkillV2Fields)[],
  picks: PassivePicks,
  id: string,
  level: number,
): PassivePicks | null {
  const s = skills.find((x) => x.id === id);
  const pp = s?.passivePick;
  if (!s || !pp || level < pp.tier) return null;
  return { ...picks, [pp.group]: id };
}

/** Các bị động đang có hiệu lực (đã chọn đúng và còn trong dữ liệu). */
export function activePassives(skills: readonly (Pick<SkillDef, 'id'> & SkillV2Fields)[], picks: PassivePicks, level: number): string[] {
  const out: string[] = [];
  for (const [group, id] of Object.entries(picks)) {
    const s = skills.find((x) => x.id === id);
    if (s?.passivePick && s.passivePick.group === group && level >= s.passivePick.tier) out.push(id);
  }
  return out;
}

// ---------- kiểm dữ liệu ----------

type V2Skill = Pick<SkillDef, 'id' | 'kind' | 'cd' | 'mp' | 'power'> & SkillV2Fields;

/** Lỗi dữ liệu của các trường mở rộng (rỗng = đạt). `ids`: mọi id chiêu; `pathIds`: id hướng tu; `known`: tập chiêu cho `followUp.from`. */
export function skillV2Errors(skills: readonly V2Skill[], pathIds: ReadonlySet<string>): string[] {
  const errs: string[] = [];
  const ids = new Set(skills.map((s) => s.id));
  const groups = new Map<string, { tier: number; ids: string[] }>();
  for (const s of skills) {
    const w = `skill ${s.id}`;
    if (s.basicOf) {
      if (s.basicOf.length === 0) errs.push(`${w}: basicOf rỗng`);
      for (const p of s.basicOf) if (!pathIds.has(p)) errs.push(`${w}: basicOf "${p}" không phải hướng tu`);
    }
    if (s.followUp) {
      const f = s.followUp;
      if (!ids.has(f.from)) errs.push(`${w}: followUp.from "${f.from}" không có`);
      if (f.from === s.id) errs.push(`${w}: followUp.from không được là chính nó`);
      if (!(f.within > 0 && f.within <= 5)) errs.push(`${w}: followUp.within ${f.within} ngoài (0;5] giây`);
      if (f.lock !== undefined && !(f.lock >= 0.1 && f.lock <= 2)) errs.push(`${w}: followUp.lock ${f.lock} ngoài [0,1;2] giây`);
    }
    if (s.charge) {
      const c = s.charge;
      if (c.tiers.length < 2 || c.tiers.length > 4) errs.push(`${w}: charge cần 2–4 bậc (có ${c.tiers.length})`);
      if (c.tiers[0] && c.tiers[0].hold !== 0) errs.push(`${w}: charge bậc đầu phải hold = 0`);
      for (let i = 1; i < c.tiers.length; i++) if (!(c.tiers[i]!.hold > c.tiers[i - 1]!.hold)) errs.push(`${w}: charge.tiers[${i}].hold phải tăng dần`);
      for (let i = 1; i < c.tiers.length; i++) if (c.tiers[i]!.power < c.tiers[i - 1]!.power) errs.push(`${w}: charge.tiers[${i}].power không được thấp hơn bậc trước`);
      const top = c.tiers[c.tiers.length - 1];
      if (top && c.max < top.hold) errs.push(`${w}: charge.max ${c.max} nhỏ hơn hold bậc cao nhất ${top.hold}`);
      if (c.max > 3) errs.push(`${w}: charge.max ${c.max} quá 3 giây`);
      if (c.moveMul !== undefined && !(c.moveMul >= 0 && c.moveMul <= 1)) errs.push(`${w}: charge.moveMul ngoài [0;1]`);
      if (c.idleCancel !== undefined && !(c.idleCancel > c.max)) errs.push(`${w}: charge.idleCancel phải lớn hơn max`);
    }
    if (s.cc) {
      const c = s.cc;
      if (!CC_KINDS.includes(c.kind)) errs.push(`${w}: cc.kind "${String(c.kind)}" không hợp lệ`);
      if (!(c.ms > 0 && c.ms <= 5000)) errs.push(`${w}: cc.ms ${c.ms} ngoài (0;5000]`);
      if (c.bossPosture !== undefined && !(c.bossPosture >= 0 && c.bossPosture <= 0.5)) errs.push(`${w}: cc.bossPosture ngoài [0;0,5]`);
      if (c.kind === 'slow' && !(c.slow !== undefined && c.slow > 0 && c.slow < 1)) errs.push(`${w}: cc slow cần slow trong (0;1)`);
      if (c.kind === 'pull' && !(c.pullM !== undefined && c.pullM > 0 && c.pullM <= 6)) errs.push(`${w}: cc pull cần pullM trong (0;6] m`);
      if (c.kind !== 'silence' && c.breaksChant) errs.push(`${w}: breaksChant chỉ cho cc silence`);
      if (c.eliteMul !== undefined && !(c.eliteMul > 0 && c.eliteMul <= 1)) errs.push(`${w}: cc.eliteMul ngoài (0;1]`);
    }
    if (s.counter) {
      const c = s.counter;
      if (!(c.window >= 0.1 && c.window <= 0.5)) errs.push(`${w}: counter.window ${c.window} ngoài [0,1;0,5] giây`);
      if (c.parry.length === 0) errs.push(`${w}: counter.parry rỗng`);
      for (const k of c.parry) if (!PARRY_KINDS.includes(k)) errs.push(`${w}: counter.parry "${String(k)}" không hợp lệ (đạn bolt và đòn môi trường không đỡ được)`);
      if (!(c.stunMs >= 0 && c.stunMs <= 2000)) errs.push(`${w}: counter.stunMs ngoài [0;2000]`);
      if (c.mpRefund !== undefined && !(c.mpRefund >= 0 && c.mpRefund <= 1)) errs.push(`${w}: counter.mpRefund ngoài [0;1]`);
    }
    if (s.passivePick) {
      const p = s.passivePick;
      if (!PASSIVE_TIERS.includes(p.tier)) errs.push(`${w}: passivePick.tier ${p.tier} không thuộc ${PASSIVE_TIERS.join('/')}`);
      if (!/^[a-z0-9_]+$/.test(p.group)) errs.push(`${w}: passivePick.group "${p.group}" sai dạng`);
      const g = groups.get(p.group) ?? { tier: p.tier, ids: [] };
      if (g.tier !== p.tier) errs.push(`${w}: nhóm bị động "${p.group}" lẫn hai mốc cấp (${g.tier} và ${p.tier})`);
      g.ids.push(s.id);
      groups.set(p.group, g);
      if (s.cd !== 0 || s.mp !== 0) errs.push(`${w}: chiêu bị động không có cd/mp`);
    }
    if (s.feel) {
      if (s.feel.tier !== undefined && !isHitTier(s.feel.tier)) errs.push(`${w}: feel.tier "${String(s.feel.tier)}" không hợp lệ`);
      if (s.feel.stopMs !== undefined && !(s.feel.stopMs >= 0 && s.feel.stopMs <= 150)) errs.push(`${w}: feel.stopMs ngoài [0;150] ms`);
    }
  }
  for (const [g, v] of groups) if (v.ids.length !== 3) errs.push(`nhóm bị động "${g}": cần đúng 3 lựa chọn (có ${v.ids.length})`);
  return errs;
}

/** Cấp đòn hiệu lực của chiêu (thẻ cảm giác nếu có, không thì `tier`), để client/server dùng chung. */
export function feelTierOf(s: Pick<SkillDef, 'tier'> & Pick<SkillV2Fields, 'feel'>): HitTier | undefined {
  return s.feel?.tier ?? s.tier;
}

/** Cấp đòn mạnh hơn trong hai cấp (để gộp cấp của đòn và của thẻ cảm giác). */
export function maxTier(a: HitTier, b: HitTier): HitTier {
  return tierRank(a) >= tierRank(b) ? a : b;
}
