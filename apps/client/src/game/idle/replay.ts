// Trình phát nhật ký sự kiện trận idle (P3 sân khấu). Lớp thuần: nhận `IdleEvent[]` từ `simulateBattle`, tiến theo thời gian thực
// (tốc độ x1/x2/x4, hit-stop) và trả về (1) trạng thái từng thực thể để dựng hình, (2) các `Cue` đã tới giờ để engine bắn clip/VFX/SFX/số.
// Không đọc đồng hồ, không dùng THREE: mọi thứ suy ra từ `advance(dtSec)`; kết quả trận do server/sim quyết, ở đây CHỈ hiển thị.
import { TICKS_PER_SEC, type IdleEvent } from '@dtl/shared';
import { allyHome, enemyEntry, enemyHome, yawTo, type Pt, type StageKind } from './stageLayout';

export type ReplaySpeed = 1 | 2 | 4;

/** 0 = đòn thường, 1 = nặng (chí mạng / ≥ 12% máu tối đa), 2 = rất nặng (chiêu cuối / ≥ 35% / kết liễu Ải Chủ). */
export type HitTier = 0 | 1 | 2;

export type Cue =
  | { k: 'spawn'; idx: number }
  | { k: 'cast'; idx: number; skill: string; target: number }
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
  /** Độ lao tới mục tiêu hiện tại 0..1 (đòn cận chiến). */
  lunge: number;
  stunned: boolean;
  /** Giây phát lại kể từ lúc chết (−1 = còn sống). */
  deadFor: number;
  home: Pt;
  wave: number;
}

/** Thời gian xác còn hiện trước khi gỡ (giây phát lại). */
export const CORPSE_SEC = 1.3;
/** Thời gian quái bước vào sân (giây phát lại). */
export const ENTER_SEC = 0.9;
/** Thời gian một nhịp lao tới + lùi về (giây phát lại). */
export const LUNGE_SEC = 0.36;
/** Hit-stop (ms thật) theo bậc; x2 chia đôi, x4 chỉ giữ bậc 2. */
export const HITSTOP_MS: Readonly<Record<HitTier, number>> = { 0: 0, 1: 45, 2: 110 };

export function hitTier(v: number, mhp: number, crit: boolean, ult: boolean, killBoss: boolean): HitTier {
  const f = mhp > 0 ? v / mhp : 0;
  if (ult || killBoss || f >= 0.35) return 2;
  if (crit || f >= 0.12) return 1;
  return 0;
}

export class ReplayPlayer {
  readonly ents: StageEnt[] = [];
  /** Giây phát lại (đã tính tốc độ và hit-stop). */
  time = 0;
  speed: ReplaySpeed = 1;
  wave = 0;
  ended = false;
  winner = '';
  /** Số giây thật còn khựng. */
  private hold = 0;
  private cur = 0;
  private readonly lunges = new Map<number, { from: number; to: number }>();
  private readonly arrive = new Map<number, number>();
  private readonly stunUntil = new Map<number, number>();
  private readonly diedAt = new Map<number, number>();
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
    while (this.cur < this.events.length) this.apply(this.events[this.cur++]!, out);
    this.time = this.totalSec;
    this.update();
    return out;
  }

  /** Tiến `dtReal` giây thật. Trả các cue tới giờ (theo thứ tự nhật ký). */
  advance(dtReal: number): Cue[] {
    const out: Cue[] = [];
    if (this.cur >= this.events.length) {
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
    while (this.cur < this.events.length && this.events[this.cur]!.t <= tick) {
      const before = out.length;
      this.apply(this.events[this.cur++]!, out);
      for (let i = before; i < out.length; i++) {
        const c = out[i]!;
        if (c.k === 'hit' && c.tier > 0 && !(this.speed === 4 && c.tier < 2)) {
          const ms = HITSTOP_MS[c.tier] / (this.speed === 1 ? 1 : 2);
          this.hold = Math.max(this.hold, ms / 1000);
        }
      }
    }
    this.update();
    return out;
  }

  private apply(e: IdleEvent, out: Cue[]): void {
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
        if (s && tgt) this.startLunge(s, tgt);
        break;
      }
      case 'hit': {
        if (e.a === undefined || e.b === undefined) break;
        const d = this.ent(e.b);
        const s = this.ent(e.a);
        const v = e.v ?? 0;
        if (d) d.hp = Math.max(0, d.hp - v);
        const kill = !!d && d.hp <= 0;
        const ult = !!e.s && (this.cfg.ultIds?.has(e.s) ?? false);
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
        if (s && d && !e.s) this.startLunge(s, d);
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

  private nearestFoe(s: StageEnt | undefined): StageEnt | undefined {
    if (!s) return undefined;
    if (s.side === 'A') return this.ents.find((e) => e.side === 'B' && e.visible && e.alive);
    return this.ents.find((e) => e.side === 'A' && e.alive);
  }

  private startLunge(s: StageEnt, tgt: StageEnt): void {
    if (this.cfg.rangedIds?.has(s.id) || this.cfg.kind === 'pvp') return;
    this.lunges.set(s.idx, { from: this.time, to: tgt.idx });
  }

  /** Cập nhật vị trí vẽ theo `this.time`. */
  private update(): void {
    const t = this.time;
    for (const e of this.ents) {
      const lay = this.layout.get(e.idx);
      if (!lay) continue;
      if (e.side === 'B' && e.visible) {
        const a = this.arrive.get(e.idx) ?? 0;
        const k = Math.min(1, Math.max(0, (t - a) / ENTER_SEC));
        const ease = 1 - (1 - k) * (1 - k);
        e.x = lay.entry.x + (lay.home.x - lay.entry.x) * ease;
        e.z = lay.entry.z + (lay.home.z - lay.entry.z) * ease;
        e.moving = k < 1 ? 1 : 0;
      } else {
        e.x = lay.home.x;
        e.z = lay.home.z;
        e.moving = 0;
      }
      e.yaw = lay.yaw;
      e.stunned = (this.stunUntil.get(e.idx) ?? -1) > t && e.alive;
      const died = this.diedAt.get(e.idx);
      e.deadFor = died === undefined ? -1 : Math.max(0, t - died);
      if (!e.alive && e.side === 'B' && e.deadFor > CORPSE_SEC) e.visible = false;
      e.lunge = 0;
      const l = this.lunges.get(e.idx);
      if (l && e.alive) {
        const k = (t - l.from) / LUNGE_SEC;
        if (k >= 1) this.lunges.delete(e.idx);
        else if (k >= 0) {
          const tgt = this.ent(l.to);
          if (tgt) {
            e.lunge = Math.sin(Math.PI * k);
            const dx = tgt.home.x - lay.home.x;
            const dz = tgt.home.z - lay.home.z;
            const d = Math.hypot(dx, dz) || 1;
            const reach = Math.max(0, d - 2.2) * 0.5 * e.lunge;
            e.x += (dx / d) * reach;
            e.z += (dz / d) * reach;
            e.yaw = Math.atan2(dx, dz);
          }
        }
      }
    }
  }
}
