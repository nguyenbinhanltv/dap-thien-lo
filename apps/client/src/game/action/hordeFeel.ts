// "Nhịp sướng tay" của Biển Quái (`?play=horde`, docs/handbook/horde.md mục H6): đọc `HordeSim.events` sau mỗi bước và cue mỗi khung, rồi
//  - gộp các cú hạ quái lính thành LOẠT (ít nhất `FEEL.flushSec` giữa hai loạt): một tiếng nhiều lớp mỗi loạt (không phải mỗi con), chuỗi "Trảm ×N";
//  - khựng hình (hit-stop) THUẦN HÌNH (`visualStop.ts`, 50–110 ms, mô phỏng vẫn chạy) khi một bước hạ nhiều quái (có khoảng nghỉ) và ở nhịp trúng ĐẦU
//    của mỗi chiêu vùng (sự kiện `HEV_FX`, polish #C1);
//  - MỘT nguồn rung camera cho chiêu vùng: `shake` ở nhịp trúng đầu (cỡ theo hình / tuyệt chiêu); lúc tung tuyệt chiêu chỉ dí camera (dolly, báo hiệu),
//    không rung lần hai;
//  - tiếng ra chiêu / trúng của bộ chiêu bầy (lấy lại tiếng của timeline cũ `fx/<id>__kiem.json`, không thêm asset) theo `HEV_FX`;
//  - tiếng kiếm bay vút + động tác vung của nhân vật (đòn thường tự bắn), có giãn nhịp;
//  - sợi kim tuyến ở chỗ chí mạng (có trần mỗi bước);
//  - đẩy thủy triều + máu tinh anh sang HUD qua `hordeStore`.
// Chỉ là trình bày ở máy mình: không đổi mô phỏng, không gửi gì lên server. Tiếng đi qua móc `sfx` (bản thật là `sfx()` của engine nên `?mute=1` tự im).
// Lớp này THUẦN (không import three / audio / DOM): mọi tác động ra ngoài đi qua `FeelHooks`, nên test node chạy được. Phần nối engine ở `hordeFeelFx.ts`.
// Đường mỗi khung / mỗi bước không cấp phát: bộ đếm vô hướng, một đối tượng ảnh chụp nháp dùng lại.
import { HEF_CRIT, HEF_KILL, HEV_FX, HEV_HIT, HEV_SHOT, HFX_CAST, HFX_HIT, SEA_TIDE_SEC, clampHordeShape, type ActionPlan, type HordePlan, type HordeShape, type HordeSim, type HordeTide } from '@dtl/shared';
import type { Cue } from '../idle/replay';
import { hordeStore, type HordeHudSnap, type HordeStore } from './hordeStore';

export const FEEL = {
  /** Giãn cách tối thiểu giữa hai loạt hạ (giây thật): mọi cú hạ trong khoảng này gộp làm một loạt. */
  flushSec: 0.09,
  /** Loạt từ bấy nhiêu con thì chữ "Trảm" nảy. */
  popMin: 4,
  /** Chuỗi "Trảm ×N" tắt sau bấy nhiêu giây không hạ thêm. */
  chainGapSec: 3,
  /** Khựng hình theo số quái hạ trong MỘT bước mô phỏng: lấy bậc cao nhất đạt được, không cộng dồn (sàn 50 ms của khựng thuần hình, `VSTOP`). */
  stopAt: [10, 20, 36] as readonly number[],
  stopSec: [0.05, 0.06, 0.075] as readonly number[],
  /** Nghỉ tối thiểu giữa hai lần khựng do loạt hạ (giây thật). */
  stopGapSec: 0.45,
  /** Nghỉ tối thiểu giữa hai lần khựng / rung do nhịp trúng chiêu vùng (giây thật); tuyệt chiêu không chờ. Năm chiêu trúng dồn trong 0,5 s vẫn chỉ khựng
   *  ≤ 3 lần, nên lớp hình đứng tối đa ≈ 0,1 / 0,25 = 40% trong một chùm ngắn và ≈ 17% khi chỉ có loạt hạ. */
  skillGapSec: 0.25,
  /** Dí camera (dolly, đơn vị của `StageCam.punch`; `FollowCam` nhân 0,5 thành mét) lúc tung tuyệt chiêu: nhịp báo hiệu, KHÔNG phải rung. */
  kickCast: 0.7,
  /** Tiếng kiếm bay: giãn nhịp tối thiểu (giây) và âm lượng. */
  whooshGapSec: 0.12,
  whooshVol: 0.3,
  /** Động tác vung khi bắn kiếm bay: giãn nhịp tối thiểu (giây), không vung lại khi clip trước chưa kịp đọc. */
  swingGapSec: 0.3,
  /** Trần tiếng của lớp nhịp: thùng `voiceBurst` lượt, nạp `voiceRate` lượt mỗi giây (tệ nhất ≈ 12 tiếng/giây dù hạ 300 con một lúc). */
  voiceRate: 12,
  voiceBurst: 5,
  /** Sợi kim tuyến chí mạng: tối đa bấy nhiêu sợi mỗi bước mô phỏng. */
  critPerStep: 3,
} as const;

/** Giây khựng hình cho `kills` quái hạ trong một bước (0 = không khựng). */
export function batchStop(kills: number): number {
  let s = 0;
  for (let i = 0; i < FEEL.stopAt.length; i++) if (kills >= FEEL.stopAt[i]!) s = FEEL.stopSec[i]!;
  return s;
}

/** Độ lớn 0..1 của một loạt `size` quái: tăng theo log (300 con chết cùng lúc không to gấp 300 lần). 1 con ≈ 0,17 · 8 con ≈ 0,53 · 63 con = 1. */
export function batchGain(size: number): number {
  return size >= 1 ? Math.min(1, Math.log2(1 + size) / 6) : 0;
}

/** Số lớp tiếng của một loạt: loạt nhỏ một tiếng trúng đòn, loạt vừa thêm nhát chém, loạt lớn thêm tiếng đập trầm. */
export function batchLayers(size: number): number {
  return size >= 18 ? 3 : size >= 6 ? 2 : size >= 1 ? 1 : 0;
}

export interface TideNow {
  /** Pha hiện tại (từ 0). */
  phase: number;
  /** Tiến độ trong pha, 0..1. */
  frac: number;
  /** Đang trong lượt dâng (quái lính còn đổ vào). */
  rising: boolean;
}

/** Độ dài pha `p` (giây): tới mốc pha kế; pha cuối dài bằng pha trước nó (một pha duy nhất = cả thủy triều). */
export function phaseLen(phases: readonly number[], p: number): number {
  const a = phases[p] ?? 0;
  const b = phases[p + 1];
  if (b !== undefined) return Math.max(1e-3, b - a);
  if (p > 0) return Math.max(1e-3, a - phases[p - 1]!);
  return SEA_TIDE_SEC;
}

/** Trạng thái thủy triều ở giây `t` của trận (thuần, có test), ghi vào `out`. Hết pha cuối thì đứng ở 1 (trận kéo dài tới khi dọn sạch). */
export function tideOf(phases: readonly number[], tides: readonly HordeTide[], t: number, out: TideNow = { phase: 0, frac: 0, rising: false }): TideNow {
  out.phase = 0;
  out.frac = 0;
  out.rising = false;
  if (phases.length === 0) return out;
  let p = 0;
  while (p + 1 < phases.length && t >= phases[p + 1]!) p++;
  out.phase = p;
  out.frac = Math.min(1, Math.max(0, (t - phases[p]!) / phaseLen(phases, p)));
  for (let i = 0; i < tides.length; i++) {
    const T = tides[i]!;
    if (T.count > 0 && t >= T.fromSec && t < T.toSec) out.rising = true;
  }
  return out;
}

/** Mốc tinh anh tới của từng pha (0..1 trong pha, −1 = không có): nhóm tinh anh sớm nhất của kế hoạch rơi vào pha đó. */
export function elitePeaks(plan: HordePlan): number[] {
  const ph = plan.horde.phases;
  return ph.map((start, p) => {
    const len = phaseLen(ph, p);
    let at = -1;
    for (const w of plan.waves) {
      for (const g of w.groups) {
        if (!g.enemy.elite || g.count <= 0) continue;
        if (g.delaySec < start || g.delaySec >= start + len) continue;
        const f = (g.delaySec - start) / len;
        if (at < 0 || f < at) at = f;
      }
    }
    return at;
  });
}

/** Id các tuyệt chiêu của build (ô thứ 5 + chiêu gắn cờ `ult`). */
export function ultIdsOf(plan: ActionPlan): Set<string> {
  const ids = new Set<string>();
  if (plan.build.ult) ids.add(plan.build.ult.skill);
  for (const s of plan.build.skills) if (s.ult) ids.add(s.id);
  return ids;
}

/** Tiếng lớp nhịp dùng (tên trong `Sfx` của game/audio/audio.ts). */
export type FeelSfx = 'hit' | 'slash' | 'impact' | 'sword' | 'crit';

/** Một lớp tiếng: tên, âm lượng, cao độ, trễ (giây). */
type Voice = readonly [FeelSfx, number, number, number];
export interface SkillFeel {
  /** Khựng hình (giây, kẹp 50–110 ms) và mức rung (`CameraShake.kick`) ở nhịp trúng ĐẦU. */
  stop: number;
  shake: number;
  /** Tiếng lúc ra chiêu (`HFX_CAST`), ở nhịp trúng đầu, và ở mỗi nhịp sau (null = im: kiếm xoay trúng 30 nhịp / 6 s). */
  cast: readonly Voice[];
  hit: readonly Voice[];
  tick: Voice | null;
}

/**
 * Nhịp của từng hình trong bộ chiêu bầy (đọc `HEV_FX`). Tiếng lấy lại từ timeline cũ của chiêu (`packages/content/data/fx/skl_*__kiem.json`, `soundAt`):
 * ra chiêu = tiếng vút kiếm, trúng = chém + đập trầm; tuyệt chiêu (cự kiếm r ≥ 12 m hoặc chiêu `ult`) thêm tiếng chí mạng. Rung ở đây là nguồn DUY NHẤT
 * của chiêu vùng (H4 trước đây rung riêng trong `HordeView`, H6 nảy camera thêm lần nữa ở tuyệt chiêu).
 */
export const SKILL_FEEL: Readonly<Record<HordeShape['kind'] | 'ult', SkillFeel>> = {
  fan: { stop: 0.06, shake: 0.3, cast: [['sword', 0.5, 0.9, 0]], hit: [['slash', 0.7, 0.8, 0], ['impact', 0.6, 0.9, 0.02]], tick: null },
  rain: { stop: 0.05, shake: 0.15, cast: [['sword', 0.5, 0.8, 0]], hit: [['slash', 0.5, 0.9, 0], ['impact', 0.7, 0.85, 0.03]], tick: ['impact', 0.4, 0.95, 0] },
  orbit: { stop: 0.05, shake: 0.12, cast: [['sword', 0.5, 1, 0]], hit: [['slash', 0.6, 1.4, 0], ['impact', 0.5, 0.85, 0.04]], tick: null },
  line: { stop: 0.05, shake: 0.22, cast: [['sword', 0.5, 0.9, 0]], hit: [['slash', 0.7, 0.85, 0], ['impact', 0.6, 0.9, 0.05]], tick: ['slash', 0.45, 0.95, 0] },
  drop: { stop: 0.07, shake: 0.3, cast: [['sword', 0.55, 0.85, 0]], hit: [['slash', 0.6, 0.85, 0], ['impact', 0.8, 0.85, 0.02]], tick: null },
  ult: { stop: 0.1, shake: 0.55, cast: [['sword', 0.6, 0.75, 0]], hit: [['impact', 0.9, 0.8, 0], ['crit', 0.5, 0.9, 0.02]], tick: null },
};
/** Cự kiếm từ bán kính này (m) tính là tuyệt chiêu dù không gắn cờ `ult`. */
const ULT_DROP_R = 12;

/** Nhịp của mục `ki` trong bộ chiêu bầy (null = không có / hình không hợp lệ). */
export function skillFeelOf(plan: HordePlan, ki: number, ultIds: ReadonlySet<string>): SkillFeel | null {
  const k = plan.horde.kit?.[ki];
  const sh = k ? clampHordeShape(k.shape) : null;
  if (!k || !sh) return null;
  if (ultIds.has(k.skill) || (sh.kind === 'drop' && sh.radius >= ULT_DROP_R)) return SKILL_FEEL.ult;
  return SKILL_FEEL[sh.kind];
}

export interface FeelHooks {
  /** Khựng hình THUẦN HÌNH bấy nhiêu giây thật (`VisualStop`: lấy lớn nhất với lần đang chạy, không cộng; mô phỏng không dừng). */
  hold(sec: number): void;
  /** Dí camera (`StageCam.punch`, dolly báo hiệu tuyệt chiêu). */
  punch(amp: number): void;
  /** Rung camera (`CameraShake.kick`): nguồn rung duy nhất của chiêu vùng Biển Quái. */
  shake?(level: number): void;
  /** Phát một tiếng tại (x, z) với cao độ `rate`, trễ `delay` giây. */
  sfx(name: FeelSfx, vol: number, x: number, z: number, rate: number, delay: number): void;
  /** Nhân vật vung kiếm (đòn thường tự bắn) theo hướng (dx, dz). */
  swing?(dx: number, dz: number): void;
  /** Sợi kim tuyến chí mạng tại (x, z), dọc hướng đòn (dx, dz). */
  crit?(x: number, z: number, dx: number, dz: number): void;
  /** Giảm chuyển động (cài đặt app / hệ điều hành): bỏ khựng hình và nảy camera. */
  calm?(): boolean;
  store?: HordeStore;
  rng?: () => number;
}

export class HordeFeel {
  /** Giờ thật đã trôi (giây), kể cả lúc khựng. */
  private clock = 0;
  private pend = 0;
  private sx = 0;
  private sz = 0;
  private lastFlush = -1;
  private lastStop = -1;
  private lastSkillStop = -1;
  private lastShake = -1;
  private chain = 0;
  private chainAt = 0;
  private seq = 0;
  private popSize = 0;
  private shots = 0;
  private shotX = 0;
  private shotZ = 0;
  private shotDx = 0;
  private shotDz = 1;
  private lastWhoosh = -1;
  private lastSwing = -1;
  private voice: number = FEEL.voiceBurst;
  private deadBase = 0;
  private readonly ultIds: Set<string>;
  /** Nhịp của từng mục bộ chiêu bầy (theo chỉ số `HEV_FX.type`), tính sẵn lúc dựng. */
  private readonly kitFeel: (SkillFeel | null)[];
  private readonly store: HordeStore;
  private readonly rng: () => number;
  private readonly tide: TideNow = { phase: 0, frac: 0, rising: false };
  /** Ảnh chụp nháp dùng lại mỗi khung (kho sao chép khi khác). */
  private readonly next: HordeHudSnap;
  /** Số đo (dev, `__action.feel()`): loạt, khựng, tổng giây khựng, tiếng đã gọi / bị trần cắt. */
  readonly stats = { batches: 0, maxBatch: 0, stops: 0, stopSec: 0, voices: 0, voicesCut: 0, whooshes: 0, swings: 0, crits: 0, kicks: 0, shakes: 0, skillCasts: 0, skillHits: 0, skillStops: 0, skillVoices: 0, sec: 0 };

  constructor(
    private readonly plan: HordePlan,
    private readonly hooks: FeelHooks,
  ) {
    this.ultIds = ultIdsOf(plan);
    this.kitFeel = (plan.horde.kit ?? []).map((_, i) => skillFeelOf(plan, i, this.ultIds));
    this.store = hooks.store ?? hordeStore;
    this.rng = hooks.rng ?? Math.random;
    this.next = { live: true, phase: 0, phases: plan.horde.phases.length, frac: 0, mode: 'ebb', peaks: elitePeaks(plan), elites: 0, eliteHp: 0, boss: false };
    // chỉ xóa chuỗi Trảm: ảnh chụp HUD được thay ở khung đầu (không báo `live = false` giữa hai trận Biển Quái liên tiếp)
    this.store.setTram(0, 0, 0);
  }

  /** Sau MỖI bước mô phỏng (sự kiện của bước còn trong `sim.events`). */
  onStep(sim: HordeSim): void {
    const ev = sim.events;
    const { kind, flags, type, v, x, z, dx, dz } = ev;
    let kills = 0;
    let crits = 0;
    let skillStop = 0;
    let shake = 0;
    let ult = false;
    for (let i = 0; i < ev.n; i++) {
      const k = kind[i]!;
      if (k === HEV_HIT) {
        const fl = flags[i]!;
        if (fl & HEF_CRIT && crits < FEEL.critPerStep && this.hooks.crit) {
          crits++;
          this.stats.crits++;
          this.hooks.crit(x[i]!, z[i]!, dx[i]!, dz[i]!);
        }
        if (!(fl & HEF_KILL)) continue;
        kills++;
        this.sx += x[i]!;
        this.sz += z[i]!;
      } else if (k === HEV_SHOT) {
        this.shots++;
        this.shotX = x[i]!;
        this.shotZ = z[i]!;
        this.shotDx = dx[i]!;
        this.shotDz = dz[i]!;
      } else if (k === HEV_FX) {
        const f = this.skill(flags[i]!, type[i]!, v[i]!, x[i]!, z[i]!);
        if (f) {
          skillStop = Math.max(skillStop, f.stop);
          shake = Math.max(shake, f.shake);
          if (f === SKILL_FEEL.ult) ult = true;
        }
      }
    }
    this.pend += kills;
    const calm = this.hooks.calm?.() ?? false;
    // rung: MỘT lần mỗi bước (mức lớn nhất trong bước), cách nhau ≥ `skillGapSec` trừ tuyệt chiêu (rung kiểu trauma của Thủy Mặc cộng dồn nên không được chồng)
    if (shake > 0 && !calm && this.hooks.shake && (ult || this.lastShake < 0 || this.clock - this.lastShake >= FEEL.skillGapSec)) {
      this.lastShake = this.clock;
      this.stats.shakes++;
      this.hooks.shake(shake);
    }
    // khựng: nhịp trúng chiêu vùng khựng khi đã nghỉ `skillGapSec` (tuyệt chiêu luôn khựng); loạt hạ khi đã nghỉ `stopGapSec`. Lấy lớn nhất, một lời gọi mỗi bước.
    if (skillStop > 0 && !ult && this.lastSkillStop >= 0 && this.clock - this.lastSkillStop < FEEL.skillGapSec) skillStop = 0;
    let stop = skillStop;
    const b = batchStop(kills);
    if (b > 0 && (this.lastStop < 0 || this.clock - this.lastStop >= FEEL.stopGapSec)) stop = Math.max(stop, b);
    if (stop > 0 && !calm) {
      this.lastStop = this.clock;
      this.stats.stops++;
      this.stats.stopSec += stop;
      if (skillStop > 0) {
        this.lastSkillStop = this.clock;
        this.stats.skillStops++;
      }
      this.hooks.hold(stop);
    }
  }

  /** Một sự kiện `HEV_FX` (pha `phase`, mục `ki`, `v` = thứ tự nhịp ở `HFX_HIT`): phát tiếng; trả nhịp của chiêu nếu đây là nhịp trúng ĐẦU (khựng + rung). */
  private skill(phase: number, ki: number, v: number, x: number, z: number): SkillFeel | null {
    const f = this.kitFeel[ki];
    if (!f) return null;
    if (phase === HFX_CAST) {
      this.stats.skillCasts++;
      for (const c of f.cast) this.voice1(c, x, z);
      return null;
    }
    if (phase !== HFX_HIT) return null;
    if (v > 0) {
      if (f.tick) this.voice1(f.tick, x, z);
      return null;
    }
    this.stats.skillHits++;
    for (const c of f.hit) this.voice1(c, x, z);
    return f;
  }

  /** Tiếng của chiêu vùng: KHÔNG qua thùng trần của loạt hạ (vài tiếng mỗi lần ra chiêu, đã thưa sẵn) nhưng vẫn trừ lượt để loạt hạ ngay sau nhường. */
  private voice1(c: Voice, x: number, z: number): void {
    this.voice = Math.max(-FEEL.voiceBurst, this.voice - 1);
    this.stats.skillVoices++;
    this.hooks.sfx(c[0], c[1], x, z, c[2] + (this.rng() - 0.5) * 0.06, c[3]);
  }

  /** Mỗi khung (giây thật): xả loạt hạ, tiếng, nảy camera, chuỗi "Trảm", ảnh chụp HUD. `cues` = cue của khung này. */
  frame(dt: number, cues: readonly Cue[], sim: HordeSim): void {
    const d = Math.max(0, dt);
    this.clock += d;
    this.stats.sec = this.clock;
    this.voice = Math.min(FEEL.voiceBurst, this.voice + d * FEEL.voiceRate);
    const now = this.clock;
    for (let i = 0; i < cues.length; i++) {
      const c = cues[i]!;
      if (c.k !== 'cast' || c.idx !== 0 || !this.ultIds.has(c.skill)) continue;
      this.kick(FEEL.kickCast);
    }
    if (this.pend > 0 && (this.lastFlush < 0 || now - this.lastFlush >= FEEL.flushSec)) this.flush(now);
    if (this.chain > 0 && now - this.chainAt > FEEL.chainGapSec) {
      this.chain = 0;
      this.popSize = 0;
    }
    if (this.shots > 0) {
      if (this.lastWhoosh < 0 || now - this.lastWhoosh >= FEEL.whooshGapSec) {
        this.lastWhoosh = now;
        if (this.say('sword', FEEL.whooshVol, this.shotX, this.shotZ, 1.18 + this.rng() * 0.22, 0)) this.stats.whooshes++;
      }
      if (this.hooks.swing && (this.lastSwing < 0 || now - this.lastSwing >= FEEL.swingGapSec)) {
        this.lastSwing = now;
        this.stats.swings++;
        this.hooks.swing(this.shotDx, this.shotDz);
      }
      this.shots = 0;
    }
    this.store.setTram(this.chain, this.seq, this.popSize);
    this.snap(sim);
    this.store.publish(this.next);
  }

  private kick(amp: number): void {
    if (this.hooks.calm?.()) return;
    this.hooks.punch(amp);
    this.stats.kicks++;
  }

  /** Phát một tiếng nếu còn lượt trong thùng (trần tiếng của lớp nhịp). */
  private say(name: FeelSfx, vol: number, x: number, z: number, rate: number, delay: number): boolean {
    if (this.voice < 1) {
      this.stats.voicesCut++;
      return false;
    }
    this.voice--;
    this.stats.voices++;
    this.hooks.sfx(name, vol, x, z, rate, delay);
    return true;
  }

  private flush(now: number): void {
    const size = this.pend;
    const ax = this.sx / size;
    const az = this.sz / size;
    this.lastFlush = now;
    this.chain += size;
    this.chainAt = now;
    this.stats.batches++;
    if (size > this.stats.maxBatch) this.stats.maxBatch = size;
    if (size >= FEEL.popMin) {
      this.seq++;
      this.popSize = size;
    }
    // một tiếng nhiều lớp cho CẢ loạt: lớp nặng trước (hết lượt thì cắt lớp nhẹ), cao độ hạ dần khi loạt lớn, lệch nhẹ cho đỡ lặp
    const k = batchGain(size);
    const n = batchLayers(size);
    const jit = (this.rng() - 0.5) * 0.08;
    if (n >= 3) this.say('impact', 0.2 + 0.4 * k, ax, az, 0.92 - 0.14 * k, 0.03);
    if (n >= 2) this.say('slash', 0.18 + 0.34 * k, ax, az, 1.02 - 0.16 * k + jit, 0.015);
    if (n >= 1) this.say('hit', 0.22 + 0.4 * k, ax, az, 1.12 - 0.3 * k + jit, 0);
    this.pend = 0;
    this.sx = 0;
    this.sz = 0;
  }

  private snap(sim: HordeSim): void {
    const spec = this.plan.horde;
    const tide = tideOf(spec.phases, spec.tides, sim.time, this.tide);
    let elites = 0;
    let hp = 0;
    let seen = 0;
    let boss = false;
    const ents = sim.ents;
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i]!;
      if (e.team !== 1 || !e.visible || !(e.elite || e.boss)) continue;
      seen += e.hpMax;
      if (!e.alive) continue;
      elites++;
      hp += Math.max(0, e.hp);
      if (e.boss) boss = true;
    }
    // tổng máu của "đợt tinh anh" hiện tại = mọi tinh anh đã vào sân trừ những con đã chết từ các đợt trước (con chết trong đợt này vẫn tính, thanh không nhảy ngược)
    if (elites === 0) this.deadBase = seen;
    const max = Math.max(1, seen - this.deadBase);
    const s = this.next;
    s.phase = tide.phase;
    s.frac = Math.round(tide.frac * 25) / 25;
    s.mode = elites > 0 ? 'peak' : tide.rising ? 'rise' : 'ebb';
    s.elites = elites;
    // lượng tử 1/50 (thang 200 của thanh): đợt tinh anh chết nhanh cũng chỉ báo HUD vài chục lần
    s.eliteHp = elites > 0 ? Math.round((hp / max) * 50) * 4 : 0;
    s.boss = boss;
  }

  dispose(): void {
    this.store.reset();
  }
}
