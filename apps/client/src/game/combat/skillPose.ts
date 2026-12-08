import { comboNext, skillLock, GCD, lungeReach, skillTiming, usesStrikeTiming, type SkillDef } from '@dtl/shared';
import { FX_TIMELINE, METHOD_SKILLS, SKILL, SKILLS } from '@dtl/content';
import type { CharacterView, PerformOpts } from '../character/view';
import { BASIC_HIT, basicMoveOf } from '../character/skillClips';

/** FX của chiêu → chiêu (mỗi chiêu một fx riêng trong skills.json). */
// Chiêu tư thế (VS-2e) mượn fx (và hình) của một chiêu thường: tra theo fx luôn ra chiêu thường đó. Chiêu tư thế có fx RIÊNG (Hóa Hình của
// Cổ Thần, TN-5) không mượn của ai nên vào bảng như chiêu thường (nếu không thì không có động tác, timeline và tên chiêu).
const ALL_SKILLS = [...SKILLS, ...METHOD_SKILLS];
const SKILL_BY_FX = new Map<string, SkillDef>(ALL_SKILLS.filter((s) => s.kind !== 'stance' && !s.stanceOf).map((s) => [s.fx, s]));
for (const s of ALL_SKILLS) if (s.kind === 'stance' && !s.stanceOf && !SKILL_BY_FX.has(s.fx)) SKILL_BY_FX.set(s.fx, s);
/** FX mà model khối cũ phản ứng bằng `attack()` (giữ nguyên hành vi khi model không có động tác riêng). */
const SKILL_BY_ID = new Map<string, SkillDef>(ALL_SKILLS.map((s) => [s.id, s]));
/** Chiêu của FX: ưu tiên id chiêu thật (`FxMsg.s`) khi cùng `fx`, vì nhiều chiêu tư thế của hướng khác mượn chung một `fx` (vd. `phananh`) mà tra theo fx chỉ ra chiêu của Kiếm tu. Chiêu `stanceOf` KHÔNG có timeline riêng (mượn hình chiêu nền, vd. `skl_doan_nhan`) giữ tra theo fx để còn timeline mượn. */
export function skillOfFx(fx: string, id?: string): SkillDef | undefined {
  const exact = id ? SKILL_BY_ID.get(id) : undefined;
  return exact && exact.fx === fx && (!exact.stanceOf || FX_TIMELINE.has(exact.id) || FX_TIMELINE.has(exact.id + '__kiem')) ? exact : SKILL_BY_FX.get(fx);
}
/**
 * Id chiêu LƯỚT của một S.FX lướt: nhiều chiêu cùng `fx` (`dash`: Kiếm Ảnh Bộ của Kiếm tu và Phong Ảnh Bộ của Tuyệt Thức), bảng `SKILL_BY_FX` chỉ giữ chiêu đứng sau, nên ưu tiên
 * id thật của tin nhắn (`FxMsg.s`), rồi chiêu có `method` của người ra chiêu, rồi mới tới tra theo fx.
 */
export function dashSkillIdOf(fx: string, id?: string, method?: string): string | undefined {
  const exact = id ? SKILL_BY_ID.get(id) : undefined;
  if (exact && exact.fx === fx) return exact.id;
  const mine = method ? ALL_SKILLS.find((s) => s.fx === fx && s.method === method && s.kind !== 'stance' && !s.stanceOf) : undefined;
  return (mine ?? SKILL_BY_FX.get(fx))?.id;
}
const ATTACK_FX = new Set(['sword', 'slash', 'thunder', 'rain', 'kanh', 'vankiem']);

/** Động tác bắt đầu sớm hơn lúc ra đòn bao nhiêu khi chỉ biết qua FX (đủ cho nhịp vào thế). */
export const FX_LEAD = 0.06;
/** Dung sai (ms) cho khe tối thiểu giữa hai lần dự đoán (engine cho ra chiêu từ 60 ms trước hết GCD). */
const PREDICT_GAP_SLACK = 100;
/** Đòn chuỗi bấm trong vòng ngần này (ms) sau khi hết khóa đòn trước thì coi là nối chuỗi (không bù trễ mạng). */
const CHAIN_GAP_MS = 300;
/** Dự đoán còn hiệu lực bao lâu chờ FX của server (ms). Quá thì coi như server từ chối. */
const PREDICT_TTL = 800;
/** Trễ hiệu ứng tối đa để chờ động tác dự đoán tới lúc ra đòn (giây). */
export const MAX_HOLD = 0.25;

/** Khoảng cách tới mục tiêu mà dưới đó không lao người nữa (m): đứng sát thì đòn vung tại chỗ. */
const LUNGE_STAND_OFF = 1.3;

/**
 * Tùy chọn `perform` từ dữ liệu chiêu (K-4): thời gian, đòn trong chuỗi, tầm lao người. Chiêu niệm chú không dùng mốc
 * `hitAt` từ lúc bấm (động tác xếp lịch theo thanh niệm) nên không kèm thời gian. `gap`: khoảng cách tới mục tiêu (m) nếu biết.
 */
export function performOpts(skill: SkillDef, combo: number | undefined, gap: number | undefined): PerformOpts {
  if (!usesStrikeTiming(skill)) return { skill: skill.id };
  const idx = combo !== undefined && combo >= 0 && skill.combo?.hits[combo] ? combo : undefined;
  const timing = skillTiming(skill, idx);
  // Lao người chỉ cho chuỗi đánh thường, và không vượt quá chỗ đứng sát mục tiêu.
  const reach = skill.combo && gap !== undefined ? Math.max(0, Math.min(lungeReach(timing, true), gap - LUNGE_STAND_OFF)) : 0;
  return { timing, skill: skill.id, combo: idx ?? -1, reach };
}

/**
 * Động tác `perform` của chiêu (id trong `skillClips.ts#BASIC_MOVES`): chỉ đòn thường (chuỗi `combo`) có động tác căn mốc; chiêu khác không có
 * (07/12: đã gỡ pose IK), sân khấu phát clip Tripo của chiêu qua `clipApi.castClipOf` (bảng mượn tạm `SKILL_CLIP_BORROW`).
 */
export function moveOf(skill: SkillDef, combo?: number): string | undefined {
  return skill.combo ? basicMoveOf(combo !== undefined && combo >= 0 ? combo : 0) : undefined;
}

/** Lúc ra đòn (giây trong clip) của động tác chiêu `skill`, 0 nếu chiêu không có động tác. */
export function releaseAt(skill: SkillDef | undefined): number {
  return skill && moveOf(skill) ? BASIC_HIT : 0;
}

/**
 * Động tác chiêu (M3-4), chỉ là lớp hình: server vẫn quyết định chiêu có ra hay không.
 * - Đòn của mình: vào thế ngay khi bấm phím (dự đoán). FX về sớm hơn lúc ra đòn thì giữ hiệu ứng (và số sát thương)
 *   lại tới đúng lúc ra đòn để kiếm khí phóng ra từ nhát vung, không phải trước nó.
 * - Người khác (và đòn của mình không dự đoán, vd. tự đánh): FX tới là lúc ra đòn nên động tác bắt đầu từ
 *   `hit[0] − FX_LEAD`, bỏ bớt nhịp chuẩn bị.
 * - Chiêu niệm chú: động tác chém xếp lịch từ FX `cast` để ra đòn đúng lúc niệm xong; chú hỏng thì hủy.
 */
/**
 * Ping engine ước (`Game.ping`, ms) gồm cả chờ tick và nhịp gửi patch của server, nên cao hơn độ muộn thật của tin sát thương chừng này.
 * Đo ở Diễn Võ Trường (28/11, `pnpm shots xuong`): máy cạnh server ping ước 45 đến 70 ms mà sát thương chỉ muộn 5 đến 35 ms so với khung trúng;
 * ping giả 150 ms thì ping ước ~210 ms, sát thương muộn 140 đến 220 ms.
 */
export const NET_LAG_FREE_MS = 30;
/** Trần độ bù (giây): quá mức này nhịp vào thế trông ì; phần trễ còn lại đành để tiếng trúng đi sau nhát chém. */
export const NET_LAG_MAX = 0.15;

/** Độ bù khung trúng (giây) cho đòn dự đoán theo ping engine ước (ms). */
export function netLagOf(pingMs: number): number {
  if (!Number.isFinite(pingMs)) return 0;
  return Math.max(0, Math.min(NET_LAG_MAX, (pingMs - NET_LAG_FREE_MS) / 1000));
}

export class SkillPoses {
  private predicted: { fx: string; at: number; release: number } | null = null;
  /** Đòn thường liên hoàn của mình: chỉ số đòn gần nhất và lúc đó (ms), để đoán đòn kế khi chưa có FX. */
  private combo = { idx: -1, at: 0 };
  /** Lúc dự đoán gần nhất (ms): tự đánh gửi lặp mỗi 220 ms tới khi tin hồi chiêu của server về, mỗi lần gửi lặp không được dự đoán lại. */
  private lastPredictAt = -Infinity;
  /** Khóa (ms) của đòn vừa dự đoán: đòn chuỗi khóa theo `lock` riêng (0,42 s…), chiêu khác 1 GCD. */
  private lastLockMs = GCD * 1000;
  /** Hiệu ứng đòn của mình đang được giữ tới lúc này (performance.now, ms). */
  private holdUntil = 0;
  /**
   * Bù trễ mạng cho đòn dự đoán (giây, engine cập nhật theo ping đo được, xem `netLagOf`): khung trúng dời muộn chừng này để trùng lúc
   * sát thương server về. 0 = không bù.
   */
  netLag = 0;

  /** Người chơi vừa gửi chiêu và mọi điều kiện kiểm được ở client đều qua: vào thế ngay. */
  predict(model: CharacterView | undefined, skill: SkillDef, now: number, gap?: number): void {
    if (!model?.perform || !skill.combo || skill.cast > 0) return;
    // Mỗi đòn dự đoán một lần: server chỉ nhận một chiêu mỗi lần hết khóa của đòn trước (đòn chuỗi: `lock` của đòn đó; chiêu khác: GCD), nên
    // trong lúc còn khóa (trừ dung sai 100 ms của `ready` ở engine) mọi lần gọi thêm chỉ là gửi lặp, không khởi động lại nhát vung,
    // không tăng chỉ số liên hoàn, không phát lại sự kiện windup/hit.
    if (now - this.lastPredictAt < this.lastLockMs - PREDICT_GAP_SLACK) return;
    const idx = skill.combo ? comboNext(skill.combo, this.combo.idx, this.combo.at, now) : undefined;
    // Chỉ ghi dự đoán khi động tác thật sự bắt đầu: bị bỏ qua (trên không, bay, chết) thì FX về phải phát ngay,
    // không giữ hiệu ứng chờ một nhát vung không có.
    const move = moveOf(skill, idx)!;
    // Đòn nối chuỗi không bù: lệnh của nó đã được gửi SỚM theo ping (`attackLeadMs`) hoặc nằm trong bộ đệm của server, sát thương về trước
    // khung trúng sẵn rồi (đo: sớm ~60 ms ở cả ping 0 lẫn 150). Chỉ đòn mở đầu chuỗi và chiêu thường mới muộn đúng một vòng mạng.
    const chained = idx !== undefined && now - this.lastPredictAt < this.lastLockMs + CHAIN_GAP_MS;
    const lag = chained ? 0 : this.netLag;
    if (!model.perform(move, { ...performOpts(skill, idx, gap), lag }) || !model.performing?.(move)) return;
    this.lastPredictAt = now;
    this.lastLockMs = skillLock(skill, idx) * 1000;
    if (idx !== undefined) this.combo = { idx, at: now };
    this.predicted = { fx: skill.fx, at: now, release: now + (releaseAt(skill) + lag) * 1000 };
  }

  /**
   * FX chiêu của người chơi `model` tới. Trả về số giây nên giữ hiệu ứng lại (chỉ với đòn của mình đã dự đoán),
   * 0 = phát ngay.
   */
  onFx(
    fx: string,
    model: CharacterView | undefined,
    mine: boolean,
    now: number,
    extra: { n?: number; gap?: number; skill?: string; moving?: boolean } = {},
  ): number {
    const skill = skillOfFx(fx, extra.skill);
    if (!skill || !model) return 0;
    const p = this.predicted;
    // Đòn thứ mấy của chuỗi: server là nguồn thật; khớp lại đồng hồ chuỗi của mình để đòn kế không lệch.
    if (mine && skill.combo && extra.n !== undefined) this.combo = { idx: extra.n, at: now };
    if (mine && p && p.fx === fx && now - p.at < PREDICT_TTL) {
      this.predicted = null;
      const hold = Math.min(MAX_HOLD, (p.release - now) / 1000);
      if (hold <= 0.02) return 0;
      this.holdUntil = now + hold * 1000;
      return hold;
    }
    // Đã xếp lịch từ lúc niệm chú.
    const move = moveOf(skill, extra.n);
    if (move && model.performing?.(move)) return 0;
    // Đang chạy (`moving`): thân đã đi theo mô phỏng, không lao thân tới (#C53, như `hordeFeelFx`): cả lớp thân Kiếm tu (`lunge`) lẫn tầm lao
    // `reach`. Trước đây đường FX này vẫn lao: đòn bắt đầu ở `from` = khung trúng − FX_LEAD nên thân nhảy 0,26–0,3 m trong một khung, kéo chân trụ
    // đang ghim ra quá `maxShift` (chân nhảy ~0,5 m, T3).
    const opts: PerformOpts = { ...performOpts(skill, extra.n, extra.gap), from: Math.max(0, releaseAt(skill) - FX_LEAD) };
    if (extra.moving) {
      opts.lunge = false;
      opts.reach = 0;
    }
    const done = move ? model.perform?.(move, opts) : false;
    if (!done && ATTACK_FX.has(fx)) {
      // Cùng quy ước `perform`: combo chuẩn hóa (-1 nếu không phải chuỗi) và `kb` theo mốc thời gian của đòn.
      const po = performOpts(skill, extra.n, extra.gap);
      model.attack({ skill: skill.id, combo: po.combo, kb: !!po.timing?.kb });
    }
    return 0;
  }

  /**
   * FX `cast` (bắt đầu niệm chiêu `skillId` trong `d` giây, cả hai do server gửi): xếp lịch động tác chém để ra đòn
   * đúng lúc niệm xong. Không có id (server cũ) hoặc id lạ thì không xếp lịch: FX chiêu tới sẽ phát động tác như
   * người khác, không đoán chiêu theo thời lượng.
   */
  onCast(model: CharacterView | undefined, skillId: string | undefined, d: number): void {
    const skill = skillId ? SKILL.get(skillId) : undefined;
    const move = skill ? moveOf(skill) : undefined;
    if (!model?.perform || !skill || !move) return;
    model.perform(move, { ...performOpts(skill, undefined, undefined), delay: Math.max(0, d - releaseAt(skill)) });
  }

  /** Chiêu lướt (K-2) ứng với FX `fx`, nếu có. */
  dashOf(fx: string): SkillDef | undefined {
    const s = SKILL_BY_FX.get(fx);
    return s?.dash ? s : undefined;
  }

  /** Chú bị phá (FX `castend`). */
  onCastEnd(model: CharacterView | undefined): void {
    model?.cancelPerform?.();
  }

  /** Còn giữ hiệu ứng đòn của mình bao lâu (giây): sát thương của mình trễ theo cho khớp. */
  holdLeft(now: number): number {
    return Math.max(0, (this.holdUntil - now) / 1000);
  }
}
