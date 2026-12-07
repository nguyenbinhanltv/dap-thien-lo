// Trình phát nhật ký sự kiện trận idle (P3 sân khấu). Lớp thuần: nhận `IdleEvent[]` từ `simulateBattle`, tiến theo thời gian thực
// (tốc độ x1/x2/x4, hit-stop) và trả về (1) trạng thái từng thực thể để dựng hình, (2) các `Cue` đã tới giờ để engine bắn clip/VFX/SFX/số.
// Không đọc đồng hồ, không dùng THREE: mọi thứ suy ra từ `advance(dtSec)`; kết quả trận do server/sim quyết, ở đây CHỈ hiển thị.
import { TICKS_PER_SEC, type IdleEvent } from '@dtl/shared';
import { allyHome, enemyEntry, enemyHome, yawTo, type Pt, type StageKind } from './stageLayout';
import type { CueSource } from './cueSource';
import { STAGE_HOLD_MS, stageHitTr } from './hitTierMap';

export type ReplaySpeed = 1 | 2 | 4;

/** 0 = đòn thường, 1 = nặng (chí mạng / ≥ 12% máu tối đa), 2 = rất nặng (chiêu cuối / ≥ 35% / kết liễu Ải Chủ). */
export type HitTier = 0 | 1 | 2;

export type Cue =
  | { k: 'spawn'; idx: number }
  | { k: 'cast'; idx: number; skill: string; target: number }
  | { k: 'swing'; src: number; dst: number; skill?: string }
  | { k: 'hit'; src: number; dst: number; v: number; crit: boolean; skill?: string; tier: HitTier; kill: boolean }
  | { k: 'heal'; idx: number; v: number }
  | { k: 'stun'; idx: number; sec: number }
  | { k: 'death'; idx: number; boss: boolean }
  | { k: 'wave'; n: number }
  | { k: 'enrage' }
  | { k: 'mech'; idx: number; kind: string }
  | { k: 'end'; winner: string };

export interface ReplayConfig {
  kind: StageKind;
  /** HP tối đa của phe ta (idx 0). */
  hpA: number;
  /** HP tối đa theo id quái (`IdleEnemy.id`); id lạ dùng `hpFallback`. */
  hpById: Readonly<Record<string, number>>;
  hpFallback?: number;
  /** id quái là Ải Chủ. */
  bossIds?: ReadonlySet<string>;
  /** id chiêu là tuyệt chiêu (hit-stop mạnh + cận cảnh). */
  ultIds?: ReadonlySet<string>;
  /** id quái đánh xa: không lao tới khi đánh. */
  rangedIds?: ReadonlySet<string>;
}

export interface StageEnt {
  idx: number;
  side: 'A' | 'B';
  id: string;
  boss: boolean;
  hp: number;
  mhp: number;
  alive: boolean;
  /** Vị trí vẽ (đã gồm bước vào sân, lao tới khi đánh). */
  x: number;
  z: number;
  yaw: number;
  /** Đang bước vào sân (1) hay đã đứng (0). */
  moving: number;
  /** Hiện trên sân (còn sống hoặc đang tan xác). */
  visible: boolean;
  /** Đang áp sát mục tiêu (1) hay đã/đang về chỗ (0). */
  lunge: number;
  stunned: boolean;
  /** Giây phát lại kể từ lúc chết (−1 = còn sống). */
  deadFor: number;
  home: Pt;
  wave: number;
}

/** Thời gian xác còn hiện trước khi gỡ (giây phát lại). */
/** Địch của thực thể `meIdx`: còn sống, đang hiện, phe đối diện (Luận Đạo lượt đổi bên: mình là phe B, `foesAlive()` chỉ tính phe B nên sẽ trả chính mình). */
export function foesOf<T extends { idx: number; side: 'A' | 'B'; alive: boolean; visible: boolean }>(ents: readonly T[], meIdx: number): T[] {
  const side = ents.find((e) => e.idx === meIdx)?.side;
  return ents.filter((e) => e.alive && e.visible && e.idx !== meIdx && e.side !== side);
}

/**
 * Trạng thái HIỂN THỊ của một thực thể khi còn cue trễ (hit/death của chiêu Kiếm tu hoãn tới lúc kiếm chạm): `ReplayPlayer.apply` đã trừ máu/giết ở giờ mô phỏng,
 * nên dựng hình cộng lại máu của các hit chưa xả, coi còn sống khi còn `death` chưa xả (hoặc đang giữ xác `holdDead`), và giữ `visible` để xác không bị gỡ trước khi
 * số sát thương hiện. Không đụng StageEnt (mô phỏng vẫn đúng).
 */
export function displayState(
  e: Pick<StageEnt, 'idx' | 'hp' | 'mhp' | 'alive' | 'visible'>,
  pending: readonly { cue: Cue }[],
  holdDead = false,
): { hp: number; alive: boolean; visible: boolean } {
  let hp = e.hp;
  let death = holdDead;
  for (const p of pending) {
    const c = p.cue;
    if (c.k === 'hit' && c.dst === e.idx) hp += c.v;
    else if (c.k === 'death' && c.idx === e.idx) death = true;
  }
  return { hp: Math.min(e.mhp, hp), alive: e.alive || (death && !holdDead), visible: e.visible || death };
}

/**
 * Khoảng nghỉ trước trận/lượt kế: không đếm khi còn việc hiển thị trễ (cue hit/death hoãn của chiêu Kiếm tu hoặc xác đang giữ), để đòn kết liễu bằng Vạn Kiếm
 * kịp hiện số và cú ngã trước khi `start()` thay trận (mô phỏng đã `ended` ở `hitAt`, sớm hơn va chạm 1,65 s).
 */
export function gapElapsed(gap: number, dt: number, busy: boolean): number {
  return busy ? 0 : gap + dt;
}

export const CORPSE_SEC = 1.3;
/** Tốc độ quái chạy vào sân (m / giây phát lại): đều, khớp clip chạy (không còn nội suy ease). */
export const ENTER_SPEED = 7.5;
/** Tốc độ chạy áp sát mục tiêu và đi bộ về chỗ đứng (m / giây phát lại). */
export const RUN_SPEED = 8;
/** Đi bộ về chỗ: 1,4 m/s = ngưỡng `locoMix` còn trọn clip đi bộ (trên 2,4 m/s là clip chạy gốc 5,4 m/s phát chậm). */
export const WALK_SPEED = 1.4;
/** Dung sai tầm đánh (m): đang đứng cách mục tiêu ≤ STAND_OFF + chừng này thì không nhích thêm. */
export const REACH_SLACK = 1.1;
/** Trần tốc độ lao khi phải bắt kịp một đòn đã tới giờ (m / giây phát lại). */
export const CATCHUP_SPEED = 18;
/** Giây (đồng hồ game) từ lúc vung tới khung trúng của clip đòn thường (khớp `BASIC_HIT` của character/skillClips.ts: 0,26 s): cue `swing` phát sớm chừng này. */
export const SWING_LEAD = 0.26;
/** Áp sát mục tiêu: thời gian vào (s), giữ sau đòn cuối (s), thời gian lùi về (s) — giây phát lại. */
export const ENGAGE_IN = 0.22;
export const ENGAGE_HOLD = 0.9;
export const ENGAGE_OUT = 0.35;
/** Khoảng đứng khi đánh cận chiến (m), tính từ chỗ đứng của mục tiêu. */
export const STAND_OFF = 1.7;
/** Đứng cách Ải Chủ (thân to): tính từ tâm thân. Ải Chủ không tự bước tới, đánh tại chỗ. */
export const BOSS_STAND_OFF = 6.4;
/**
 * Hit-stop (ms thật) của một đòn bậc `tier` theo thang #C31 (`STAGE_HOLD_MS` của chơi tay, #C35): bậc 1 = 45 ms, bậc 2 = 60 ms (đòn ≥ 35% máu, gần
 * như mọi đòn hạ quái lính), chiêu cuối / đòn hạ Ải Chủ = 90 ms (trước: 110 ms cho MỌI đòn bậc 2, nên Tháp / Luận Đạo khựng 110 ms ở mỗi con gục).
 * x2 chia đôi, x4 chỉ giữ bậc 2 (người gọi lọc). Chỉ là lớp hình: không đổi nhật ký trận.
 */
export function hitStopMs(tier: HitTier, ult: boolean, bossKill: boolean): number {
  return tier > 0 ? STAGE_HOLD_MS[stageHitTr(tier, { ult, bossKill })] : 0;
}

export function hitTier(v: number, mhp: number, crit: boolean, ult: boolean, killBoss: boolean): HitTier {
  const f = mhp > 0 ? v / mhp : 0;
  if (ult || killBoss || f >= 0.35) return 2;
  if (crit || f >= 0.12) return 1;
  return 0;
}

export class ReplayPlayer implements CueSource {
  readonly ents: StageEnt[] = [];
  /** Giây phát lại (đã tính tốc độ và hit-stop). */
  time = 0;
  speed: ReplaySpeed = 1;
  wave = 0;
  /** Tổng số đợt của trận (đếm từ nhật ký). */
  waveCount = 1;
  ended = false;
  winner = '';
  /** Số giây thật còn khựng. */
  private hold = 0;
  private cur = 0;
  /** Các lần ra đòn của từng thực thể (theo nhật ký, sắp theo giờ): nguồn để chạy tới sớm cho kịp khung trúng. */
  private readonly acts = new Map<number, { t: number; to: number; melee: boolean }[]>();
  /** Đã phát cue `swing` cho sự kiện `hit` thứ i chưa. */
  private readonly swung = new Set<number>();
  private readonly ai = new Map<number, number>();
  private sw = 0;
  private lastT = 0;
  /** Thực thể đánh xa/thi pháp đứng yên tại chỗ (hướng pháp). */
  private readonly stay = new Set<number>();
  private readonly arrive = new Map<number, number>();
  private readonly stunUntil = new Map<number, number>();
  private readonly diedAt = new Map<number, number>();
  /** Tài nguyên HUD (Kiếm Ý) theo thực thể và ấn trên thực thể (số tầng + giây phát lại hết hạn), cập nhật từ sự kiện `res`/`mark` của mô phỏng. */
  private readonly resV = new Map<number, number>();
  private readonly markOn = new Map<number, Map<string, { n: number; until: number }>>();
  private readonly layout = new Map<number, { home: Pt; entry: Pt; yaw: number }>();
  private readonly totalSec: number;

  constructor(
    private readonly events: readonly IdleEvent[],
    private readonly cfg: ReplayConfig,
  ) {
    this.totalSec = events.length ? events[events.length - 1]!.t / TICKS_PER_SEC : 0;
    this.prepass();
    this.update();
  }

  /** Tổng thời lượng (giây phát lại, không tính khựng). */
  get duration(): number {
    return this.totalSec;
  }

  /** Dựng sẵn chỗ đứng: gom `spawn` theo đợt để biết `n` của mỗi đợt. */
  private prepass(): void {
    const byWave: { idx: number; id: string }[][] = [];
    let w = -1;
    for (const e of this.events) {
      if (e.e === 'wave') {
        w++;
        byWave[w] = [];
      } else if (e.e === 'spawn' && e.a !== undefined && e.a !== 0) {
        if (w < 0) {
          w = 0;
          byWave[0] = [];
        }
        byWave[w]!.push({ idx: e.a, id: e.s ?? '' });
      }
    }
    for (const e of this.events) {
      if ((e.e === 'hit' || e.e === 'cast') && e.a !== undefined) {
        const to = e.e === 'hit' ? e.b : undefined;
        const list = this.acts.get(e.a) ?? [];
        list.push({ t: e.t / TICKS_PER_SEC, to: to ?? -1, melee: e.e === 'hit' && !e.s });
        this.acts.set(e.a, list);
      }
    }
    this.waveCount = Math.max(1, byWave.length);
    const allyP = allyHome(this.cfg.kind, 0);
    this.add({ idx: 0, side: 'A', id: 'ally', boss: false, mhp: this.cfg.hpA, home: allyP, wave: 0 });
    byWave.forEach((list, wi) => {
      const n = list.length;
      list.forEach((m, i) => {
        const boss = this.cfg.bossIds?.has(m.id) ?? false;
        const home = enemyHome(this.cfg.kind, i, n, boss, i % 2 === 0 || boss);
        const mhp = this.cfg.hpById[m.id] ?? this.cfg.hpFallback ?? 1;
        this.add({ idx: m.idx, side: 'B', id: m.id, boss, mhp, home, wave: wi + 1 });
      });
    });
    const foe = this.ents.find((e) => e.side === 'B');
    for (const e of this.ents) {
      const entry = e.side === 'B' && this.cfg.kind !== 'pvp' ? enemyEntry(e.home, this.cfg.kind, e.boss ? 4 : 9) : e.home;
      const look = e.side === 'A' ? (foe ? foe.home : { x: e.home.x, z: e.home.z - 6 }) : allyP;
      this.layout.set(e.idx, { home: e.home, entry, yaw: yawTo(e.home, look) });
    }
  }

  private add(p: { idx: number; side: 'A' | 'B'; id: string; boss: boolean; mhp: number; home: Pt; wave: number }): void {
    this.ents.push({
      idx: p.idx,
      side: p.side,
      id: p.id,
      boss: p.boss,
      hp: p.mhp,
      mhp: p.mhp,
      alive: true,
      x: p.home.x,
      z: p.home.z,
      yaw: 0,
      moving: 0,
      visible: p.side === 'A',
      lunge: 0,
      stunned: false,
      deadFor: -1,
      home: p.home,
      wave: p.wave,
    });
  }

  ent(idx: number): StageEnt | undefined {
    return this.ents.find((e) => e.idx === idx);
  }

  /** Địch đang hiện và còn sống. */
  foesAlive(): StageEnt[] {
    return this.ents.filter((e) => e.side === 'B' && e.visible && e.alive);
  }

  /** Bỏ qua tới cuối (nút "Bỏ qua"): bắn nốt mọi cue còn lại. */
  skipToEnd(): Cue[] {
    const out: Cue[] = [];
    while (this.cur < this.events.length) this.apply(this.events[this.cur++]!, out, this.cur - 1);
    this.time = this.totalSec;
    this.update();
    return out;
  }

  /** Tiến `dtReal` giây thật. Trả các cue tới giờ (theo thứ tự nhật ký). */
  advance(dtReal: number): Cue[] {
    const out: Cue[] = [];
    if (this.cur >= this.events.length) {
      // hết nhật ký: vẫn cho thời gian trôi để thân lùi về chỗ, xác tan
      this.time += Math.max(0, Math.min(dtReal, 0.25)) * this.speed;
      this.update();
      return out;
    }
    let dt = Math.max(0, Math.min(dtReal, 0.25));
    if (this.hold > 0) {
      const used = Math.min(this.hold, dt);
      this.hold -= used;
      dt -= used;
    }
    this.time += dt * this.speed;
    const tick = this.time * TICKS_PER_SEC;
    // Vung sớm: clip đòn thường cần SWING_LEAD giây (game) để tới khung trúng → phát `swing` trước `hit` chừng đó (nhân tốc độ phát lại).
    const lead = SWING_LEAD * this.speed * TICKS_PER_SEC;
    while (this.sw < this.events.length && this.events[this.sw]!.t <= tick + lead) {
      const ev = this.events[this.sw]!;
      if (ev.e === 'hit' && !ev.s && ev.a !== undefined && ev.b !== undefined && this.sw >= this.cur) {
        this.swung.add(this.sw);
        out.push({ k: 'swing', src: ev.a, dst: ev.b });
      }
      this.sw++;
    }
    while (this.cur < this.events.length && this.events[this.cur]!.t <= tick) {
      const before = out.length;
      this.apply(this.events[this.cur++]!, out, this.cur - 1);
      for (let i = before; i < out.length; i++) {
        const c = out[i]!;
        if (c.k === 'hit' && c.tier > 0 && !(this.speed === 4 && c.tier < 2)) {
          const ult = !!c.skill && (this.cfg.ultIds?.has(c.skill) ?? false);
          const ms = hitStopMs(c.tier, ult, c.kill && !!this.ent(c.dst)?.boss) / (this.speed === 1 ? 1 : 2);
          this.hold = Math.max(this.hold, ms / 1000);
        }
      }
    }
    this.update();
    return out;
  }

  private apply(e: IdleEvent, out: Cue[], at: number): void {
    const t = e.t / TICKS_PER_SEC;
    switch (e.e) {
      case 'spawn': {
        const s = e.a === undefined ? undefined : this.ent(e.a);
        if (!s || s.side === 'A') break;
        s.visible = true;
        this.arrive.set(s.idx, t);
        out.push({ k: 'spawn', idx: s.idx });
        break;
      }
      case 'wave':
        this.wave = e.v ?? this.wave + 1;
        out.push({ k: 'wave', n: this.wave });
        break;
      case 'cast': {
        if (e.a === undefined) break;
        const s = this.ent(e.a);
        const tgt = this.nearestFoe(s);
        out.push({ k: 'cast', idx: e.a, skill: e.s ?? '', target: tgt?.idx ?? -1 });
        break;
      }
      case 'hit': {
        if (e.a === undefined || e.b === undefined) break;
        const d = this.ent(e.b);
        const v = e.v ?? 0;
        if (d) d.hp = Math.max(0, d.hp - v);
        const kill = !!d && d.hp <= 0;
        const ult = !!e.s && (this.cfg.ultIds?.has(e.s) ?? false);
        if (!e.s && !this.swung.has(at)) out.push({ k: 'swing', src: e.a, dst: e.b });
        out.push({
          k: 'hit',
          src: e.a,
          dst: e.b,
          v,
          crit: e.c === 1,
          ...(e.s ? { skill: e.s } : {}),
          tier: hitTier(v, d?.mhp ?? 0, e.c === 1, ult, kill && !!d?.boss),
          kill,
        });
        break;
      }
      case 'heal': {
        if (e.a === undefined) break;
        const s = this.ent(e.a);
        if (s) s.hp = Math.min(s.mhp, s.hp + (e.v ?? 0));
        out.push({ k: 'heal', idx: e.a, v: e.v ?? 0 });
        break;
      }
      case 'stun': {
        if (e.b === undefined) break;
        const sec = (e.v ?? 0) / TICKS_PER_SEC;
        out.push({ k: 'stun', idx: e.b, sec });
        this.stunUntil.set(e.b, t + sec);
        break;
      }
      case 'death': {
        if (e.b === undefined) break;
        const d = this.ent(e.b);
        if (d && d.alive) {
          d.alive = false;
          d.hp = 0;
          this.diedAt.set(d.idx, t);
          out.push({ k: 'death', idx: d.idx, boss: d.boss });
        }
        break;
      }
      case 'res':
        if (e.a !== undefined) this.resV.set(e.a, e.v ?? 0);
        break;
      case 'mark': {
        if (e.b === undefined || !e.s) break;
        const m = this.markOn.get(e.b) ?? new Map<string, { n: number; until: number }>();
        if (!e.v) m.delete(e.s);
        else m.set(e.s, { n: e.v, until: t + (e.n ?? 0) / TICKS_PER_SEC });
        this.markOn.set(e.b, m);
        break;
      }
      case 'enrage':
        out.push({ k: 'enrage' });
        break;
      case 'mech':
        out.push({ k: 'mech', idx: e.a ?? -1, kind: e.s ?? '' });
        break;
      case 'end':
        this.winner = e.s ?? '';
        this.ended = true;
        out.push({ k: 'end', winner: this.winner });
        break;
    }
  }

  /** Mô phỏng đã ghi tài nguyên HUD cho `idx` chưa (có sự kiện `res`). */
  hasResource(idx: number): boolean {
    return this.resV.has(idx);
  }

  /** Giá trị tài nguyên HUD (Kiếm Ý) của thực thể `idx`, 0 nếu không có. */
  resource(idx: number): number {
    return this.resV.get(idx) ?? 0;
  }

  /** Số tầng ấn `id` đang có trên thực thể `idx` (đã trừ ấn hết hạn theo giây phát lại). */
  markStacks(idx: number, id: string): number {
    const m = this.markOn.get(idx)?.get(id);
    return m && m.until > this.time ? m.n : 0;
  }

  private nearestFoe(s: StageEnt | undefined): StageEnt | undefined {
    if (!s) return undefined;
    if (s.side === 'A') {
      let best: StageEnt | undefined;
      let bd = Infinity;
      for (const e of this.ents) {
        if (e.side !== 'B' || !e.visible || !e.alive) continue;
        const d = Math.hypot(e.home.x - s.home.x, e.home.z - s.home.z);
        if (d < bd) {
          bd = d;
          best = e;
        }
      }
      return best;
    }
    return this.ents.find((e) => e.side === 'A' && e.alive);
  }

  /** Đánh dấu thực thể đứng yên thi pháp từ xa (hướng pháp): không áp sát, chỉ đứng tại chỗ. */
  setStay(idx: number, on = true): void {
    if (on) this.stay.add(idx);
    else this.stay.delete(idx);
  }

  /**
   * Chỗ đứng khi ra đòn `a`: đi sát mục tiêu (cách `STAND_OFF`; Ải Chủ cách `BOSS_STAND_OFF`).
   * Luận Đạo: mỗi bên đi nửa quãng. null = chưa có đích hợp lệ (mục tiêu chưa vào sân / không còn).
   */
  private standPoint(e: StageEnt, home: Pt, a: { to: number; t: number }): { p: Pt; face: Pt; at: number } | null {
    const tgt = a.to >= 0 ? this.ent(a.to) : this.nearestFoe(e);
    if (!tgt || tgt.idx === e.idx || (tgt.side === 'B' && !tgt.visible)) return null;
    // phe ta nhắm chỗ đứng gốc của địch để hai bên không đuổi nhau; địch nhắm chỗ phe ta đang đứng
    const tp: Pt = e.side === 'A' || this.cfg.kind === 'pvp' ? tgt.home : tgt;
    const base = tgt.boss ? BOSS_STAND_OFF : STAND_OFF;
    // đã đứng trong tầm đánh của mục tiêu mới (đổi mục tiêu sát bên) thì đứng nguyên, không nhích qua lại
    if (Math.hypot(e.x - tp.x, e.z - tp.z) <= base + REACH_SLACK) return { p: { x: e.x, z: e.z }, face: tp, at: a.t };
    const dx = tp.x - home.x;
    const dz = tp.z - home.z;
    const d = Math.hypot(dx, dz) || 1;
    const stand = base;
    const reach = Math.max(0, d - stand) * (this.cfg.kind === 'pvp' ? 0.5 : 1);
    return { p: { x: home.x + (dx / d) * reach, z: home.z + (dz / d) * reach }, face: tp, at: a.t };
  }

  /** Cập nhật vị trí vẽ theo `this.time`: chuyển động động học (chạy tới / đi bộ về), không dịch chỗ tức thì. */
  private update(): void {
    const t = this.time;
    const dtR = Math.max(0, t - this.lastT);
    this.lastT = t;
    for (const e of this.ents) {
      const lay = this.layout.get(e.idx);
      if (!lay) continue;
      e.stunned = (this.stunUntil.get(e.idx) ?? -1) > t && e.alive;
      const died = this.diedAt.get(e.idx);
      e.deadFor = died === undefined ? -1 : Math.max(0, t - died);
      if (!e.alive && e.side === 'B' && e.deadFor > CORPSE_SEC) e.visible = false;
      e.lunge = 0;
      e.moving = 0;
      if (!e.alive || (!e.visible && e.side === 'B')) {
        if (!e.visible) {
          e.x = lay.home.x;
          e.z = lay.home.z;
        }
        continue; // xác nằm tại chỗ
      }
      // quái chạy vào sân từ rìa: đều tay, hướng thẳng tới chỗ đứng
      if (e.side === 'B') {
        const dist = Math.hypot(lay.home.x - lay.entry.x, lay.home.z - lay.entry.z);
        const travel = ENTER_SPEED * Math.max(0, t - (this.arrive.get(e.idx) ?? 0));
        if (dist > 0.01 && travel < dist) {
          e.x = lay.entry.x + ((lay.home.x - lay.entry.x) * travel) / dist;
          e.z = lay.entry.z + ((lay.home.z - lay.entry.z) * travel) / dist;
          e.yaw = yawTo(lay.entry, lay.home);
          e.moving = 1;
          continue;
        }
      }
      // đòn đang tới gần (trong HOLD) hoặc sắp tới (chạy sớm đúng bằng thời gian chạy + thời gian vung): chọn điểm đứng tương ứng
      let want: { p: Pt; face: Pt; at: number } | null = null;
      const list = this.acts.get(e.idx);
      if (list && !e.boss && !this.stay.has(e.idx) && !(this.cfg.rangedIds?.has(e.id) ?? false)) {
        let ai = this.ai.get(e.idx) ?? 0;
        while (ai < list.length && list[ai]!.t + ENGAGE_HOLD < t) ai++;
        this.ai.set(e.idx, ai);
        // đòn vừa qua (còn trong HOLD) giữ nguyên chỗ đứng; đòn kế tiếp đủ gần giờ (cần chạy tới) thì đổi sang chỗ của nó
        for (let j = ai; j < list.length && list[j]!.t - 3 <= t; j++) {
          const a = list[j]!;
          const sp = this.standPoint(e, lay.home, a);
          if (!sp) continue;
          if (a.t < t - 0.02) {
            want = sp;
            continue;
          }
          const lead = Math.hypot(sp.p.x - e.x, sp.p.z - e.z) / RUN_SPEED + 0.1 + SWING_LEAD * this.speed;
          if (a.t - lead <= t) want = sp;
          break;
        }
      }
      const D = want ? want.p : lay.home;
      const dx = D.x - e.x;
      const dz = D.z - e.z;
      const dist = Math.hypot(dx, dz);
      // đòn sắp/đang tới mà chưa kịp tới nơi (quái vừa vào sân đã bị đánh): lao nhanh hơn để bắt kịp, tối đa CATCHUP_SPEED
      const late = want && want.at >= t - 0.02 ? Math.min(CATCHUP_SPEED, dist / Math.max(0.2, want.at - t)) : 0;
      const step = (want ? Math.max(RUN_SPEED, late) : WALK_SPEED) * dtR;
      if (dist <= step) {
        e.x = D.x;
        e.z = D.z;
      } else {
        e.x += (dx / dist) * step;
        e.z += (dz / dist) * step;
      }
      const near = Math.hypot(D.x - e.x, D.z - e.z) > 0.05;
      e.lunge = want ? 1 : 0;
      // hướng nhìn: đang áp sát thì nhìn mục tiêu; về chỗ thì vẫn nhìn địch còn lại (đi lùi), hết địch thì nhìn hướng đi
      if (want) e.yaw = yawTo(e, want.face);
      else if (e.side === 'A') {
        const f = this.nearestFoe(e);
        e.yaw = f ? yawTo(lay.home, f.home) : near ? Math.atan2(dx, dz) : lay.yaw;
      } else e.yaw = lay.yaw;
    }
  }
}
