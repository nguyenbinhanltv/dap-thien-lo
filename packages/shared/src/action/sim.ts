// Mô phỏng trận chơi tay TỪNG BƯỚC (30 Hz) có tọa độ: người chơi chạy theo `ActionInput`, đòn thường tự đánh quái gần nhất, chiêu bấm tay
// hoặc tự động theo Pháp Lệnh; quái theo bầy/đợt, đuổi và đánh gần, đòn đặc biệt có vạch cảnh báo né được.
// Dùng chung lõi chiến đấu với mô phỏng idle (`../idle/combatCore.ts`): cùng công thức sát thương, chí mạng tích lũy, ấn, hồi chiêu, Pháp Lệnh,
// cơ chế Ải Chủ. Xác định: chỉ dùng PRNG có hạt của kế hoạch, không đọc đồng hồ; cùng (kế hoạch, chuỗi ý định) → cùng chuỗi cue.
// SSOT: docs/handbook/action-mode.md.
import { ccStunTicks, type IdleDrState } from '../idle/cc';
import { baseCdSec, bossMechDue, cdTicks, condOk, idleMarkCount, rollHit, skillMaxTargets, skillReady, stanceOn, type CombatStats, type HitCtx } from '../idle/combatCore';
import { capStats } from '../idle/formulas';
import { makeRng } from '../idle/rng';
import { TICKS_PER_SEC, type IdleBuild, type IdleEnemy, type IdleMarkRule, type IdleSkill } from '../idle/simtypes';
import { TACTIC_SLOTS, type IdleTacticCond } from '../idle/types';
import {
  ACTION_AGGRO,
  ACTION_BASIC_RANGE,
  ACTION_HZ,
  ACTION_PLAYER_SPEED,
  ACTION_REACH_CLAMP,
  ACTION_SLOTS,
  ACTION_TELE_SEC,
  ACTION_ULT_SLOT,
  ACTION_WAVE_GAP_SEC,
  HORDE_HP_DIV,
  HORDE_MUL,
  type ActionCooldown,
  type ActionCue,
  type ActionEnt,
  type ActionHitTier,
  type ActionInput,
  type ActionPlan,
  type ActionSimOpts,
  type ActionSummary,
  type ActionWinner,
} from './types';
import { actionSlotRules, actionTotals } from './plan';

const s2f = (s: number): number => Math.round(s * ACTION_HZ);
/** Số bước mô phỏng ứng với một tick idle (0,1 s): dùng cho giảm dần hiệu lực choáng (`ccStunTicks` tính theo tick idle). */
const F_PER_TICK = ACTION_HZ / TICKS_PER_SEC;
const PLAYER_R = 0.45;
const ENEMY_R = { mon: 0.5, elite: 0.75, boss: 1.4 } as const;
const ENEMY_SPEED = { mon: 3.4, elite: 3.0, boss: 2.6 } as const;
/** Tầm đánh gần của quái (m, từ mép thân tới mép thân). */
const ENEMY_MELEE = { mon: 0.9, elite: 1.1, boss: 1.6 } as const;
/** Quái vung tay bao lâu trước khi đòn thường trúng (bước): né ra khỏi tầm kịp thì trượt. */
const ENEMY_WINDUP_F = 9;
const TELE_R = { mon: 2.6, elite: 3.2, boss: 4.5 } as const;
/** Bộ đệm bấm chiêu: ô bấm khi chiêu chưa sẵn sàng được giữ bấy nhiêu bước. */
const CAST_BUFFER_F = 9;
const GRID = 2.5;

/** Thực thể nội bộ của mô phỏng (người chơi, tinh anh, Ải Chủ, quái thường của chế độ cũ). Lớp con Biển Quái (`horde/sim.ts`) dùng. */
export interface ActionSimEnt extends ActionEnt, CombatStats {
  build?: IdleBuild;
  enemy?: IdleEnemy;
  skills: Map<string, IdleSkill>;
  mp: number;
  mpMax: number;
  cdr: number;
  lifesteal: number;
  reflect: number;
  regenHp: number;
  regenMp: number;
  readyAt: Map<string, number>;
  stanceId?: string;
  stanceUntil: number;
  busyUntil: number;
  skillBusyUntil: number;
  nextBasicAt: number;
  basicIdx: number;
  shield: number;
  shieldUntil: number;
  stunUntil: number;
  dr: IdleDrState;
  resV: number;
  resExpire: number;
  specialReadyAt: number;
  hotPerSec: number;
  hotUntil: number;
  fired: Set<number>;
  sat: number;
  speed: number;
  melee: number;
  size: 'mon' | 'elite' | 'boss';
}

/** Hướng ngắm lúc ra chiêu. */
export interface ActionAim {
  ox: number;
  oz: number;
  dx: number;
  dz: number;
  /** Mục tiêu lúc ra chiêu (idx, −1 nếu không có) và vị trí của nó. */
  target: number;
  tx: number;
  tz: number;
  /** Có điểm ngắm (thực thể `target`, hoặc quái lính của Biển Quái khi `target` = −1) và bán kính thân của nó. */
  has: boolean;
  tr: number;
}
type Ent = ActionSimEnt;
type Aim = ActionAim;

interface Effect {
  at: number;
  src: Ent;
  skill?: IdleSkill;
  aim?: Aim;
  basic?: { power: number; dst: number };
  enemyBasic?: { dst: number };
  special?: { mul: number; x: number; z: number; r: number };
}

interface Ticker {
  src: Ent;
  skill: IdleSkill;
  kind: 'summon' | 'formation';
  startAt: number;
  until: number;
  nextAt: number;
  every: number;
  x: number;
  z: number;
}

interface Pending {
  enemy: IdleEnemy;
  at: number;
  ring: number;
  wave: number;
}

/** Cấp đòn trình bày (khớp `hitTier` của trình phát nhật ký client). */
export function actionHitTier(v: number, mhp: number, crit: boolean, ult: boolean, killBoss: boolean): ActionHitTier {
  const f = mhp > 0 ? v / mhp : 0;
  if (ult || killBoss || f >= 0.35) return 2;
  if (crit || f >= 0.12) return 1;
  return 0;
}

export const clampReach = (r: number | undefined, d: number): number => Math.min(ACTION_REACH_CLAMP[1], Math.max(ACTION_REACH_CLAMP[0], r ?? d));
const finite = (v: number): number => (Number.isFinite(v) ? v : 0);

export class ActionSim {
  readonly plan: ActionPlan;
  protected readonly ents_: Ent[] = [];
  protected readonly rng: () => number;
  protected readonly marks: Map<string, IdleMarkRule>;
  protected readonly collide?: ActionSimOpts['collide'];
  protected readonly player: Ent;
  private readonly slots: (IdleSkill | undefined)[] = [];
  private readonly slotWhen: (IdleTacticCond | undefined)[] = [];
  protected readonly totals: { total: number; elites: number };
  private readonly maxF: number;
  private readonly enrageF: number;
  private enraged = false;
  protected f = 0;
  private effects: Effect[] = [];
  private tickers: Ticker[] = [];
  private pending: Pending[] = [];
  protected curWave = -1;
  private nextWaveAt = 0;
  protected cues: ActionCue[] = [];
  private queued: { slot: number; until: number } | null = null;
  private teleList: { x: number; z: number; r: number; until: number }[] = [];
  private compNextAt = 0;
  private compLowReadyAt = 0;
  protected sum: ActionSummary;

  constructor(plan: ActionPlan, opts: ActionSimOpts = {}) {
    this.plan = plan;
    this.rng = makeRng(plan.seed);
    this.marks = new Map(plan.marks.map((m) => [m.id, m]));
    if (opts.collide) this.collide = opts.collide;
    this.maxF = s2f(plan.maxSec);
    this.enrageF = plan.boss ? s2f(plan.boss.enrageSec) : Number.POSITIVE_INFINITY;
    this.totals = actionTotals(plan);
    this.player = this.addPlayer(plan.build);
    actionSlotRules(plan.build.tactics, TACTIC_SLOTS).forEach((r, i) => {
      this.slots[i] = this.player.skills.get(r.skill);
      this.slotWhen[i] = r.when;
    });
    if (plan.build.ult) {
      this.slots[ACTION_ULT_SLOT] = this.player.skills.get(plan.build.ult.skill);
      this.slotWhen[ACTION_ULT_SLOT] = plan.build.ult.when;
    }
    const comp = plan.build.companion;
    this.compNextAt = comp ? Math.max(1, s2f(comp.every)) : 0;
    this.sum = { kills: 0, elites: 0, total: this.totals.total, bossKilled: false, ended: false, winner: '', won: false, sec: 0, durMs: 0, wave: 0, waveCount: plan.waves.length };
  }

  // ---- đọc ----

  get ents(): readonly ActionEnt[] {
    return this.ents_;
  }
  ent(i: number): ActionEnt | undefined {
    return this.ents_[i];
  }
  /** Giây mô phỏng đã qua. */
  get time(): number {
    return this.f / ACTION_HZ;
  }
  get ended(): boolean {
    return this.sum.ended;
  }
  get winner(): ActionWinner | '' {
    return this.sum.winner;
  }
  /** Đợt hiện tại (từ 1; 0 trước đợt đầu) và tổng số đợt. */
  get wave(): number {
    return Math.max(0, this.curWave + 1);
  }
  get waveCount(): number {
    return this.plan.waves.length;
  }
  get summary(): ActionSummary {
    return { ...this.sum, sec: this.time, durMs: Math.round(this.time * 1000), wave: this.wave };
  }
  /** Số quái đang sống trên sân. */
  aliveFoes(): number {
    return this.entFoes();
  }
  /** Số thực thể địch đang sống (không gồm quái lính của Biển Quái): trần `plan.aliveMax` tính theo số này. */
  protected entFoes(): number {
    let n = 0;
    for (const e of this.ents_) if (e.team === 1 && e.alive && e.visible) n++;
    return n;
  }

  // ---- móc cho Biển Quái (`horde/sim.ts`); ở chế độ chơi tay thường đều rỗng ----

  /** Trước khi người chơi và quái hành động ở bước này (sinh quái lính, kiếm bay). */
  protected preAct(): void {}
  /** Sau khi người chơi và thực thể địch hành động, trước khi tách thực thể (quái lính di chuyển, cắn). */
  protected postAct(): void {}
  /** Bầy quái lính đã sạch (hết lượt sinh và không còn con nào sống): điều kiện thắng thêm. */
  protected fieldCleared(): boolean {
    return true;
  }
  /** Chiêu `sk` của `src` (đã trúng `entsHit` thực thể) quét thêm quái lính theo hình. */
  protected skillOnField(_src: Ent, _sk: IdleSkill, _aim: Aim, _entsHit: number): void {}
  /** Vùng tròn (trận pháp) quét thêm tối đa `cap` quái lính. */
  protected circleOnField(_src: Ent, _x: number, _z: number, _rad: number, _power: number, _elem: string | undefined, _skill: IdleSkill | undefined, _cap: number): void {}
  /** Đánh một quái lính gần `src` nhất trong `within` (hiện thân, Linh Bạn) khi không có thực thể địch trong tầm; true = có trúng. */
  protected fieldStrike(_src: Ent, _within: number, _power: number, _elem: string | undefined, _skill: IdleSkill | undefined): boolean {
    return false;
  }
  /** Hướng ngắm của chiêu `sk` lúc ra chiêu (`R` = tầm theo `reach`). Biển Quái thay bằng cách ngắm theo hình chiêu của bầy. */
  protected skillAim(p: Ent, _sk: IdleSkill, R: number): Aim {
    return this.aimFrom(p, R);
  }
  /** Lăn sát thương một đòn (mặc định `rollHit`, sàn 1). Biển Quái thay cho cú cắn của quái lính (cộng dồn phần lẻ, có thể ra 0 = sượt qua, không cue). */
  protected roll(src: Ent, dst: Ent, power: number, elem: string | undefined, extraMul: number, ctx: HitCtx): { dmg: number; crit: boolean } {
    return rollHit(src, dst, power, elem, extraMul, ctx);
  }
  /** Áp hiệu quả của chiêu thay cho đường mặc định (true = đã xử lý xong). Biển Quái dùng cho bộ chiêu vùng của bầy. */
  protected skillOverride(_src: Ent, _sk: IdleSkill, _aim: Aim): boolean {
    return false;
  }
  /** Địch trong tầm thấy của người chơi cho điều kiện Pháp Lệnh khi tự động. */
  protected autoFoes(p: Ent): readonly { elite: boolean; boss: boolean }[] {
    return this.foes(p).filter((o) => this.gap(p, o) <= ACTION_AGGRO);
  }
  /** Linh lực hiện có / tối đa của người chơi. */
  mana(): { mp: number; max: number } {
    return { mp: this.player.mp, max: this.player.mpMax };
  }
  hasResource(i: number): boolean {
    return i === 0 && !!this.player.build?.resource;
  }
  resource(i: number): number {
    return i === 0 ? this.player.resV : 0;
  }
  markStacks(i: number, id: string): number {
    const e = this.ents_[i];
    return e ? idleMarkCount(e, id, this.f) : 0;
  }
  /** Vạch cảnh báo đang hiện (để AI tự lái né). */
  teles(): readonly { x: number; z: number; r: number; until: number }[] {
    return this.teleList;
  }
  /** Ô chiêu 0..3 (Pháp Lệnh) và 4 (tuyệt chiêu): hồi chiêu còn lại để vẽ vòng hồi. */
  cooldowns(): ActionCooldown[] {
    const out: ActionCooldown[] = [];
    for (let i = 0; i < ACTION_SLOTS; i++) {
      const sk = this.slots[i];
      if (!sk) {
        out.push({ id: '', left: 0, total: 0, usable: false });
        continue;
      }
      const p = this.player;
      out.push({
        id: sk.id,
        left: Math.max(0, (p.readyAt.get(sk.id) ?? 0) - this.f) / ACTION_HZ,
        total: cdTicks(sk, p.cdr, ACTION_HZ) / ACTION_HZ,
        usable: sk.kind !== 'revive' && p.mp >= sk.mp && (!sk.stanceOf || stanceOn(p, sk.stanceOf, this.f)),
      });
    }
    return out;
  }

  // ---- bước ----

  /** Tiến đúng MỘT bước cố định `ACTION_DT` (tham số `dt` chỉ để rõ ý; bước luôn là 1/30 s để xác định). */
  step(_dt: number, inp: ActionInput): ActionCue[] {
    if (this.sum.ended) return [];
    const f = this.f;
    const p = this.player;
    if (p.resV > 0 && f >= p.resExpire) this.resSet(p, 0, false);
    this.runWaves();
    if (!this.enraged && f >= this.enrageF) {
      this.enraged = true;
      this.cues.push({ k: 'enrage' });
    }
    if (this.teleList.length > 0) this.teleList = this.teleList.filter((t) => t.until > f);
    if (this.effects.length > 0) {
      const due = this.effects.filter((e) => e.at <= f);
      if (due.length > 0) {
        this.effects = this.effects.filter((e) => e.at > f);
        for (const e of due) this.runEffect(e);
      }
    }
    if (this.checkEnd()) return this.finish();
    this.mech();
    this.runTickers();
    this.runCompanion();
    if (f % ACTION_HZ === 0 && f > 0) {
      for (const e of this.ents_) {
        if (!e.alive || !e.visible) continue;
        if (e.regenHp > 0) this.heal(e, Math.floor(e.regenHp));
        if (e.regenMp > 0) e.mp = Math.min(e.mpMax, e.mp + e.regenMp);
        if (e.hotUntil > f) this.heal(e, e.hotPerSec);
      }
    }
    this.preAct();
    this.actPlayer(inp);
    for (const e of this.ents_) if (e.team === 1) this.actEnemy(e);
    this.postAct();
    this.separate();
    if (this.checkEnd()) return this.finish();
    this.f++;
    if (this.f >= this.maxF) {
      this.sum.winner = 'timeout';
      return this.finish();
    }
    return this.flush();
  }

  /** Trả các cue của bước (gồm cue dựng lúc khởi tạo ở bước đầu) và làm rỗng hàng đợi. */
  private flush(): ActionCue[] {
    const out = this.cues;
    this.cues = [];
    return out;
  }

  private finish(): ActionCue[] {
    this.sum.ended = true;
    this.sum.won = this.sum.winner === 'A';
    this.cues.push({ k: 'end', winner: this.sum.winner });
    return this.flush();
  }

  private checkEnd(): boolean {
    if (!this.player.alive) {
      this.sum.winner = 'B';
      return true;
    }
    if (this.plan.mode === 'boss' && this.sum.bossKilled) {
      this.sum.winner = 'A';
      return true;
    }
    if (this.curWave >= this.plan.waves.length - 1 && this.curWave >= 0 && this.nextWaveAt === 0 && this.waveCleared(this.curWave) && this.fieldCleared()) {
      this.sum.winner = 'A';
      return true;
    }
    return false;
  }

  // ---- dựng thực thể ----

  protected mk(p: Partial<Ent> & Pick<Ent, 'team' | 'id' | 'level' | 'hpMax' | 'atk' | 'def' | 'x' | 'z' | 'r' | 'size'>): Ent {
    const e: Ent = {
      idx: this.ents_.length,
      yaw: 0,
      hp: p.hpMax,
      alive: true,
      visible: true,
      moving: false,
      stunned: false,
      elite: false,
      boss: false,
      wave: 0,
      summoned: false,
      critChance: 0,
      critMul: 1,
      critAcc: this.rng(),
      dmgPct: 0,
      atkMul: 1,
      resElem: {},
      guardReduce: 0,
      guardUntil: 0,
      exposedUntil: 0,
      exposedAmp: 0,
      marks: new Map(),
      skills: new Map(),
      mp: 0,
      mpMax: 0,
      cdr: 0,
      lifesteal: 0,
      reflect: 0,
      regenHp: 0,
      regenMp: 0,
      readyAt: new Map(),
      stanceUntil: 0,
      busyUntil: 0,
      skillBusyUntil: 0,
      nextBasicAt: 0,
      basicIdx: 0,
      shield: 0,
      shieldUntil: 0,
      stunUntil: 0,
      dr: { n: 0, last: -1_000_000 },
      resV: 0,
      resExpire: 0,
      specialReadyAt: 0,
      hotPerSec: 0,
      hotUntil: 0,
      fired: new Set(),
      sat: 0,
      speed: 0,
      melee: 0,
      ...p,
    };
    this.ents_.push(e);
    return e;
  }

  private addPlayer(b: IdleBuild): Ent {
    const s = capStats(b.stats);
    const e = this.mk({
      team: 0,
      id: b.id,
      build: b,
      level: s.level,
      hpMax: Math.max(1, Math.floor(s.hp)),
      mpMax: Math.max(0, Math.floor(s.mp)),
      mp: Math.max(0, Math.floor(s.mp)),
      atk: s.atk,
      def: s.def,
      critChance: s.critChance,
      critMul: s.critMul,
      cdr: s.cdr,
      dmgPct: s.dmgPct,
      resElem: s.resElem,
      lifesteal: s.lifesteal,
      reflect: s.reflect ?? 0,
      regenHp: s.regenHp,
      regenMp: s.regenMp,
      ...(b.element ? { elem: b.element } : {}),
      x: this.plan.arena.cx,
      z: this.plan.arena.cz,
      r: PLAYER_R,
      size: 'mon',
      speed: ACTION_PLAYER_SPEED,
    });
    for (const sk of b.skills) {
      e.skills.set(sk.id, sk);
      e.readyAt.set(sk.id, sk.ult && sk.kind !== 'revive' ? s2f(baseCdSec(sk) * 0.5) : 0);
    }
    this.cues.push({ k: 'spawn', idx: e.idx });
    return e;
  }

  private addEnemy(en: IdleEnemy, x: number, z: number, wave: number, summoned: boolean): Ent {
    const size = en.boss ? 'boss' : en.elite ? 'elite' : 'mon';
    const e = this.mk({
      team: 1,
      id: en.id,
      enemy: en,
      level: en.level,
      hpMax: Math.max(1, Math.floor(en.hp)),
      atk: en.atk,
      def: en.def,
      ...(en.element ? { elem: en.element } : {}),
      elite: !!en.elite,
      boss: !!en.boss,
      wave,
      summoned,
      x,
      z,
      r: ENEMY_R[size],
      size,
      speed: ENEMY_SPEED[size],
      melee: ENEMY_MELEE[size],
    });
    e.yaw = Math.atan2(this.player.x - x, this.player.z - z);
    e.nextBasicAt = this.f + Math.floor(s2f(en.attackCd) / 2);
    if (en.special) e.specialReadyAt = this.f + s2f(en.special.cd);
    this.cues.push({ k: 'spawn', idx: e.idx });
    return e;
  }

  // ---- đợt quái ----

  private waveCleared(wi: number): boolean {
    if (this.pending.some((p) => p.wave === wi)) return false;
    for (const e of this.ents_) if (e.team === 1 && e.wave === wi && !e.summoned && e.alive) return false;
    return true;
  }

  private startWave(wi: number): void {
    this.curWave = wi;
    this.sum.wave = wi + 1;
    this.cues.push({ k: 'wave', n: wi + 1 });
    const w = this.plan.waves[wi];
    if (!w) return;
    for (const g of w.groups) {
      for (let k = 0; k < g.count; k++) this.pending.push({ enemy: g.enemy, at: this.f + s2f(g.delaySec + k * w.trickleSec), ring: g.ring, wave: wi });
    }
    this.pending.sort((a, b) => a.at - b.at);
  }

  private runWaves(): void {
    const f = this.f;
    if (this.curWave === -1) this.startWave(0);
    else if (this.nextWaveAt > 0 && f >= this.nextWaveAt) {
      this.nextWaveAt = 0;
      this.startWave(this.curWave + 1);
    } else if (this.nextWaveAt === 0 && this.curWave + 1 < this.plan.waves.length && this.waveCleared(this.curWave)) {
      this.nextWaveAt = f + Math.max(1, s2f(ACTION_WAVE_GAP_SEC));
    }
    if (this.pending.length === 0) return;
    let alive = this.entFoes();
    const keep: Pending[] = [];
    for (const p of this.pending) {
      if (p.at > f || alive >= this.plan.aliveMax) {
        keep.push(p);
        continue;
      }
      const a = this.rng() * Math.PI * 2;
      const pt = this.clampArena({ x: this.player.x + Math.cos(a) * p.ring, z: this.player.z + Math.sin(a) * p.ring }, 1);
      this.addEnemy(p.enemy, pt.x, pt.z, p.wave, false);
      alive++;
    }
    this.pending = keep;
  }

  protected clampArena(p: { x: number; z: number }, r: number): { x: number; z: number } {
    const A = this.plan.arena;
    const lim = Math.max(0, A.half - r);
    p.x = Math.min(A.cx + lim, Math.max(A.cx - lim, finite(p.x)));
    p.z = Math.min(A.cz + lim, Math.max(A.cz - lim, finite(p.z)));
    if (this.collide) {
      this.collide(p, r);
      p.x = Math.min(A.cx + lim, Math.max(A.cx - lim, finite(p.x)));
      p.z = Math.min(A.cz + lim, Math.max(A.cz - lim, finite(p.z)));
    }
    return p;
  }

  // ---- chiến đấu ----

  protected foes(src: Ent): Ent[] {
    return this.ents_.filter((o) => o.team !== src.team && o.alive && o.visible);
  }

  /** Khoảng cách mép–mép. */
  protected gap(a: { x: number; z: number; r: number }, b: { x: number; z: number; r: number }): number {
    return Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r;
  }

  protected nearestFoe(src: Ent, within: number): Ent | undefined {
    let best: Ent | undefined;
    let bd = Number.POSITIVE_INFINITY;
    for (const o of this.ents_) {
      if (o.team === src.team || !o.alive || !o.visible) continue;
      const d = this.gap(src, o);
      if (d <= within && (d < bd || (d === bd && best !== undefined && o.idx < best.idx))) {
        bd = d;
        best = o;
      }
    }
    return best;
  }

  private enrageMul(e: Ent): number {
    const b = this.plan.boss;
    return e.team === 1 && b && this.f >= this.enrageF ? 1 + b.enrageRamp * ((this.f - this.enrageF) / ACTION_HZ) : 1;
  }

  private tryRevive(dst: Ent): boolean {
    let best: IdleSkill | null = null;
    for (const sk of dst.skills.values()) if (sk.kind === 'revive' && (dst.readyAt.get(sk.id) ?? 0) <= this.f && (!best || sk.power > best.power)) best = sk;
    if (!best) return false;
    dst.readyAt.set(best.id, this.f + cdTicks(best, dst.cdr, ACTION_HZ));
    dst.hp = Math.max(1, Math.floor(dst.hpMax * best.power));
    dst.shield = 0;
    this.cues.push({ k: 'cast', idx: dst.idx, skill: best.id, target: -1 });
    this.cues.push({ k: 'heal', idx: dst.idx, v: dst.hp });
    return true;
  }

  private kill(dst: Ent): void {
    if (this.tryRevive(dst)) return;
    dst.alive = false;
    dst.hp = 0;
    dst.moving = false;
    this.cues.push({ k: 'death', idx: dst.idx, boss: dst.boss });
    if (dst.team === 1 && !dst.summoned) {
      this.sum.kills++;
      if (dst.elite) this.sum.elites++;
    }
    if (dst.boss) this.sum.bossKilled = true;
  }

  protected damage(src: Ent, dst: Ent, power: number, elem: string | undefined, extraMul: number, skill?: IdleSkill): number {
    if (!dst.alive || power <= 0) return 0;
    const roll = this.roll(src, dst, power, elem, extraMul, { t: this.f, marks: this.marks, enrageMul: this.enrageMul(src) });
    // `rollHit` mặc định sàn 1 nên nhánh này chỉ chạy khi lớp con ghi đè `roll` (cú cắn sượt của Biển Quái): bỏ qua khiên, cue và thù hận.
    if (roll.dmg <= 0) return 0;
    let dmg = roll.dmg;
    if (dst.shield > 0 && dst.shieldUntil > this.f) {
      const ab = Math.min(dst.shield, dmg);
      dst.shield -= ab;
      dmg -= ab;
    }
    const dealt = Math.min(dmg, dst.hp);
    dst.hp -= dealt;
    const kill = dst.hp <= 0;
    this.cues.push({
      k: 'hit',
      src: src.idx,
      dst: dst.idx,
      v: dealt,
      crit: roll.crit,
      ...(skill ? { skill: skill.id } : {}),
      tier: actionHitTier(dealt, dst.hpMax, roll.crit, !!skill?.ult, kill && dst.boss),
      kill,
    });
    if (src.lifesteal > 0 && dealt > 0) this.heal(src, Math.floor(dealt * src.lifesteal));
    if (dst.reflect > 0 && dealt > 0 && src.alive) {
      const back = Math.min(src.hp, Math.floor(dealt * dst.reflect));
      if (back > 0) {
        src.hp -= back;
        this.cues.push({ k: 'hit', src: dst.idx, dst: src.idx, v: back, crit: false, skill: 'reflect', tier: 0, kill: src.hp <= 0 });
        if (src.hp <= 0) this.kill(src);
      }
    }
    if (kill) this.kill(dst);
    return dealt;
  }

  protected heal(e: Ent, amount: number): void {
    if (!e.alive || amount <= 0) return;
    const a = Math.min(amount, e.hpMax - e.hp);
    if (a <= 0) return;
    e.hp += a;
    this.cues.push({ k: 'heal', idx: e.idx, v: a });
  }

  private stun(dst: Ent, sec: number): void {
    if (!dst.alive) return;
    const tIdle = Math.floor(this.f / F_PER_TICK);
    const r = ccStunTicks(sec, dst, dst.dr, tIdle);
    if (r.ticks <= 0) return;
    dst.dr = r.dr;
    dst.stunUntil = Math.max(dst.stunUntil, this.f + r.ticks * F_PER_TICK);
    dst.busyUntil = Math.max(dst.busyUntil, dst.stunUntil);
    this.cues.push({ k: 'stun', idx: dst.idx, sec: r.ticks / TICKS_PER_SEC });
  }

  private applyMarkTo(dst: Ent, id: string, add = 1): void {
    const rule = this.marks.get(id);
    if (!rule || !dst.alive) return;
    const n = Math.min(rule.max, idleMarkCount(dst, id, this.f) + add);
    dst.marks.set(id, { n, until: this.f + s2f(rule.dur) });
    if (rule.stun) this.stun(dst, rule.stun);
  }

  protected resSet(src: Ent, v: number, refresh: boolean): void {
    const r = src.build?.resource;
    if (!r || src.team !== 0) return;
    const nv = Math.max(0, Math.min(r.max, v));
    if (refresh && nv > 0) src.resExpire = this.f + s2f(r.decaySec);
    src.resV = nv;
  }

  protected satTick(src: Ent, kind: string): void {
    const ps = src.build?.passive;
    if (!ps || !src.alive || !['damage', 'aoe', 'line', 'dash'].includes(kind)) return;
    if (src.sat < ps.max) {
      src.sat++;
      return;
    }
    src.sat = 0;
    const tgt = this.nearestFoe(src, ACTION_AGGRO);
    this.cues.push({ k: 'cast', idx: src.idx, skill: ps.id, target: tgt?.idx ?? -1 });
    const psv = { id: ps.id, kind: 'line', power: ps.power, cd: 0, mp: 0, lock: 0, hitAt: 0, maxTargets: ps.targets } as IdleSkill;
    const aim = this.aimFrom(src, 10);
    const hits = this.shapeTargets(src, psv, aim);
    for (const dst of hits) this.damage(src, dst, ps.power, src.elem, 1, psv);
    this.skillOnField(src, psv, aim, hits.length);
  }

  /** Hướng ngắm từ `src`: về mục tiêu gần nhất trong `range` (hoặc trong tầm nhìn), không có thì theo hướng mặt. */
  protected aimFrom(src: Ent, range: number): Aim {
    const t = this.nearestFoe(src, range) ?? this.nearestFoe(src, ACTION_AGGRO);
    let dx = Math.sin(src.yaw);
    let dz = Math.cos(src.yaw);
    if (t) {
      const l = Math.hypot(t.x - src.x, t.z - src.z);
      if (l > 1e-6) {
        dx = (t.x - src.x) / l;
        dz = (t.z - src.z) / l;
      }
    }
    return { ox: src.x, oz: src.z, dx, dz, target: t?.idx ?? -1, tx: t?.x ?? src.x, tz: t?.z ?? src.z, has: !!t, tr: t?.r ?? 0 };
  }

  /** Mục tiêu trúng chiêu theo hình: đơn mục tiêu (`damage`), vùng tròn (`aoe`), đường thẳng (`line`), lướt (`dash`), nón (`reach.arc`). */
  protected shapeTargets(src: Ent, sk: IdleSkill, aim: Aim): Ent[] {
    const R = clampReach(sk.reach?.range, 4);
    const multi = sk.kind === 'aoe' || sk.kind === 'line' || sk.kind === 'dash';
    const cap = skillMaxTargets(sk) * (multi ? HORDE_MUL : 1);
    const foes = this.foes(src);
    type Scored = { e: Ent; d: number };
    const pick: Scored[] = [];
    if (sk.kind === 'aoe') {
      const rad = Math.min(10, Math.max(2, sk.reach?.radius ?? 4.5));
      const onTarget = aim.has && R > rad + 1 && Math.hypot(aim.tx - aim.ox, aim.tz - aim.oz) <= R + 1;
      const cx = onTarget ? aim.tx : aim.ox;
      const cz = onTarget ? aim.tz : aim.oz;
      for (const e of foes) {
        const d = Math.hypot(e.x - cx, e.z - cz);
        if (d <= rad + e.r) pick.push({ e, d });
      }
    } else if (sk.kind === 'line' || sk.kind === 'dash') {
      const len = sk.kind === 'dash' ? Math.hypot(src.x - aim.ox, src.z - aim.oz) + 1.5 : R;
      const half = sk.kind === 'dash' ? 1.6 : 1.3;
      for (const e of foes) {
        const rx = e.x - aim.ox;
        const rz = e.z - aim.oz;
        const along = rx * aim.dx + rz * aim.dz;
        const perp = Math.abs(rx * aim.dz - rz * aim.dx);
        if (along >= -e.r && along <= len + e.r && perp <= half + e.r) pick.push({ e, d: along });
      }
    } else {
      const arc = sk.reach?.arc;
      for (const e of foes) {
        const d = this.gap(src, e);
        if (d > R) continue;
        if (arc !== undefined) {
          const l = Math.hypot(e.x - src.x, e.z - src.z) || 1;
          const cos = ((e.x - src.x) * aim.dx + (e.z - src.z) * aim.dz) / l;
          if (cos < Math.cos(arc / 2)) continue;
        }
        pick.push({ e, d });
      }
    }
    pick.sort((a, b) => a.d - b.d || a.e.idx - b.e.idx);
    return pick.slice(0, cap).map((p) => p.e);
  }

  /** Một thực thể trúng chiêu `sk`: tiêu ấn, sát thương (+ đòn phụ), choáng / Đoạn Thế, đặt ấn. */
  protected strikeEnt(src: Ent, dst: Ent, sk: IdleSkill): void {
    const f = this.f;
    let mul = 1;
    let extra = 0;
    if (sk.consumeMark) {
      const n = idleMarkCount(dst, sk.consumeMark.id, f);
      if (n > 0) {
        mul += (sk.consumeMark.perMark ?? 0) * n;
        extra = (sk.consumeMark.extraHit ?? 0) * n;
        dst.marks.delete(sk.consumeMark.id);
      }
    }
    this.damage(src, dst, sk.power, sk.elem, mul, sk);
    if (extra > 0) this.damage(src, dst, extra, sk.elem, 1, sk);
    if (dst.alive && sk.stun) {
      const was = dst.stunUntil;
      this.stun(dst, sk.stun);
      if (sk.breakStance && dst.stunUntil === was) {
        dst.exposedUntil = Math.max(dst.exposedUntil, f + s2f(sk.breakStance.dur));
        dst.exposedAmp = sk.breakStance.amp;
      }
    }
    if (dst.alive && sk.applyMark) this.applyMarkTo(dst, sk.applyMark.id, sk.applyMark.n ?? 1);
  }

  private resolveSkill(src: Ent, sk: IdleSkill, aim: Aim): void {
    if (this.skillOverride(src, sk, aim)) return;
    const f = this.f;
    switch (sk.kind) {
      case 'summon': {
        const every = Math.max(1, s2f(sk.summon?.every ?? 1));
        this.tickers.push({ src, skill: sk, kind: 'summon', startAt: f, until: f + s2f(sk.duration ?? 10), nextAt: f + every, every, x: src.x, z: src.z });
        return;
      }
      case 'formation': {
        const fm = sk.formation;
        const every = Math.max(1, s2f(fm?.every ?? 1));
        const startAt = f + s2f(fm?.arm ?? 0);
        this.tickers.push({ src, skill: sk, kind: 'formation', startAt, until: startAt + s2f(sk.duration ?? 8), nextAt: startAt, every, x: src.x, z: src.z });
        return;
      }
      case 'stance':
        src.stanceId = sk.id;
        src.stanceUntil = f + s2f(sk.duration ?? 10);
        if (sk.stance?.reduce) {
          src.guardReduce = Math.max(src.guardReduce, sk.stance.reduce);
          src.guardUntil = Math.max(src.guardUntil, src.stanceUntil);
        }
        return;
      case 'guard':
        src.guardReduce = sk.reduce ?? 0;
        src.guardUntil = f + s2f(sk.duration ?? 5);
        return;
      case 'shield':
        src.shield += Math.floor(src.hpMax * sk.power);
        src.shieldUntil = f + s2f(sk.duration ?? 6);
        this.cues.push({ k: 'heal', idx: src.idx, v: Math.floor(src.hpMax * sk.power) });
        return;
      case 'heal':
        this.heal(src, Math.floor(src.hpMax * sk.power));
        return;
      case 'revive':
        return;
      case 'hot':
        src.hotPerSec = Math.floor((src.hpMax * sk.power) / Math.max(1, sk.duration ?? 5));
        src.hotUntil = f + s2f(sk.duration ?? 5);
        return;
      case 'dash': {
        const dist = Math.min(clampReach(sk.reach?.range, 6), 7);
        const t = aim.target >= 0 ? this.ents_[aim.target] : undefined;
        const stop =
          t && t.alive
            ? Math.max(0, Math.hypot(t.x - src.x, t.z - src.z) - src.r - t.r - 0.4)
            : aim.target < 0 && aim.has
              ? Math.max(0, Math.hypot(aim.tx - src.x, aim.tz - src.z) - src.r - aim.tr - 0.4)
              : dist;
        const go = Math.min(dist, stop);
        const pt = this.clampArena({ x: src.x + aim.dx * go, z: src.z + aim.dz * go }, src.r);
        src.x = pt.x;
        src.z = pt.z;
        break;
      }
      default:
        break;
    }
    const hits = this.shapeTargets(src, sk, aim);
    for (const dst of hits) this.strikeEnt(src, dst, sk);
    this.skillOnField(src, sk, aim, hits.length);
  }

  private runEffect(fx: Effect): void {
    const src = fx.src;
    if (!src.alive) return;
    if (fx.skill && fx.aim) {
      this.resolveSkill(src, fx.skill, fx.aim);
      const rs = fx.skill.res;
      if (rs?.spendAll) this.resSet(src, 0, false);
      else if (rs?.gain) this.resSet(src, src.resV + rs.gain, true);
      this.satTick(src, fx.skill.kind);
      return;
    }
    if (fx.special) {
      const p = this.player;
      if (p.alive && Math.hypot(p.x - fx.special.x, p.z - fx.special.z) <= fx.special.r + p.r * 0.5) this.damage(src, p, fx.special.mul, src.elem, 1);
      return;
    }
    if (fx.enemyBasic) {
      const dst = this.ents_[fx.enemyBasic.dst];
      if (dst && dst.alive && this.gap(src, dst) <= src.melee + 0.8) this.damage(src, dst, 1, undefined, 1);
      return;
    }
    if (fx.basic) {
      let dst: Ent | undefined = this.ents_[fx.basic.dst];
      if (!dst || !dst.alive || this.gap(src, dst) > ACTION_BASIC_RANGE * 1.3) dst = this.nearestFoe(src, ACTION_BASIC_RANGE);
      if (dst) this.damage(src, dst, fx.basic.power, undefined, 1);
      this.satTick(src, 'damage');
      const r = src.build?.resource;
      if (r && dst) this.resSet(src, src.resV + r.gainBasic, true);
    }
  }

  private runTickers(): void {
    if (this.tickers.length === 0) return;
    const f = this.f;
    for (const k of this.tickers) {
      if (!k.src.alive || f >= k.until) {
        k.until = -1;
        continue;
      }
      if (f < k.nextAt) continue;
      k.nextAt += k.every;
      if (k.kind === 'summon') {
        for (let i = 0; i < (k.skill.summon?.count ?? 1); i++) {
          const dst = this.nearestFoe(k.src, ACTION_AGGRO);
          if (dst) this.damage(k.src, dst, k.skill.power, k.skill.elem, 1, k.skill);
          else this.fieldStrike(k.src, ACTION_AGGRO, k.skill.power, k.skill.elem, k.skill);
        }
      } else {
        const fm = k.skill.formation;
        const rad = Math.min(10, Math.max(2, k.skill.reach?.radius ?? 5));
        if (fm && fm.power > 0) {
          const hit = this.foes(k.src)
            .map((e) => ({ e, d: Math.hypot(e.x - k.x, e.z - k.z) }))
            .filter((p) => p.d <= rad + p.e.r)
            .sort((a, b) => a.d - b.d || a.e.idx - b.e.idx)
            .slice(0, 5 * HORDE_MUL);
          for (const p of hit) this.damage(k.src, p.e, fm.power, k.skill.elem, 1, k.skill);
          this.circleOnField(k.src, k.x, k.z, rad, fm.power, k.skill.elem, k.skill, 5 * HORDE_MUL - hit.length);
        }
        if (fm?.heal) this.heal(k.src, Math.floor(k.src.hpMax * fm.heal));
      }
    }
    this.tickers = this.tickers.filter((k) => k.until >= 0);
  }

  private runCompanion(): void {
    const comp = this.plan.build.companion;
    const p = this.player;
    if (!comp || !p.alive) return;
    const f = this.f;
    if (comp.guardOnLow && p.hp < p.hpMax * 0.5 && f >= this.compLowReadyAt) {
      this.compLowReadyAt = f + s2f(10);
      p.guardReduce = Math.max(p.guardReduce, 0.1);
      p.guardUntil = Math.max(p.guardUntil, f + s2f(3));
    }
    if (f < this.compNextAt) return;
    this.compNextAt += Math.max(1, s2f(comp.every));
    if (comp.role === 'strike') {
      const dst = this.nearestFoe(p, ACTION_AGGRO);
      if (!dst) {
        if (this.fieldStrike(p, ACTION_AGGRO, comp.power, comp.element, undefined)) this.cues.push({ k: 'cast', idx: p.idx, skill: comp.id, target: -1 });
        return;
      }
      this.cues.push({ k: 'cast', idx: p.idx, skill: comp.id, target: dst.idx });
      this.damage(p, dst, comp.power, comp.element, 1);
    } else if (comp.role === 'guard') {
      this.cues.push({ k: 'cast', idx: p.idx, skill: comp.id, target: -1 });
      p.shield += Math.floor(p.hpMax * comp.power);
      p.shieldUntil = Math.max(p.shieldUntil, f + s2f(comp.every + 1));
    } else {
      this.heal(p, Math.floor(p.hpMax * comp.power));
    }
  }

  private mech(): void {
    const rules = this.plan.boss;
    const boss = this.ents_.find((e) => e.boss && e.team === 1);
    if (!rules || !boss || !boss.alive) return;
    rules.mechanics.forEach((m, i) => {
      if (boss.fired.has(i) || !bossMechDue(m, boss.hp / boss.hpMax, this.f, ACTION_HZ)) return;
      boss.fired.add(i);
      this.cues.push({ k: 'mech', idx: boss.idx, kind: m.kind });
      switch (m.kind) {
        case 'shield':
          boss.shield += Math.floor(boss.hpMax * m.value);
          boss.shieldUntil = Number.POSITIVE_INFINITY;
          break;
        case 'heal':
          this.heal(boss, Math.floor(boss.hpMax * m.value));
          break;
        case 'enrage_dmg':
          boss.atkMul *= 1 + m.value;
          break;
        case 'buff_purge':
          this.player.shield = 0;
          this.player.guardUntil = 0;
          break;
        case 'summon': {
          const sm = rules.summon;
          if (!sm) break;
          const n = Math.floor(m.value) * HORDE_MUL;
          const en: IdleEnemy = { ...sm, hp: Math.max(1, Math.round(sm.hp / HORDE_HP_DIV)) };
          for (let k = 0; k < n && this.entFoes() < this.plan.aliveMax; k++) {
            const a = (k / n) * Math.PI * 2 + this.rng();
            const pt = this.clampArena({ x: boss.x + Math.cos(a) * 3, z: boss.z + Math.sin(a) * 3 }, ENEMY_R.mon);
            this.addEnemy(en, pt.x, pt.z, this.curWave, true);
          }
          break;
        }
      }
    });
  }

  // ---- hành động ----

  private castSkill(p: Ent, sk: IdleSkill): void {
    const f = this.f;
    p.mp -= sk.mp;
    p.readyAt.set(sk.id, f + cdTicks(sk, p.cdr, ACTION_HZ));
    const lock = Math.max(1, s2f(sk.lock));
    p.busyUntil = f + lock;
    p.skillBusyUntil = f + lock;
    const R = sk.kind === 'aoe' ? Math.max(clampReach(sk.reach?.range, 4), sk.reach?.radius ?? 0) : clampReach(sk.reach?.range, 4);
    const aim = this.skillAim(p, sk, R);
    p.yaw = Math.atan2(aim.dx, aim.dz);
    this.cues.push({ k: 'cast', idx: p.idx, skill: sk.id, target: aim.target });
    this.effects.push({ at: f + Math.min(Math.max(0, s2f(sk.hitAt)), lock), src: p, skill: sk, aim });
  }

  private actPlayer(inp: ActionInput): void {
    const p = this.player;
    const f = this.f;
    p.stunned = f < p.stunUntil;
    p.moving = false;
    if (!p.alive) return;
    if (!p.stunned) {
      let mx = finite(inp.mx);
      let mz = finite(inp.mz);
      const l = Math.hypot(mx, mz);
      if (l > 1) {
        mx /= l;
        mz /= l;
      }
      if (l > 0.05) {
        const step = p.speed / ACTION_HZ;
        const pt = this.clampArena({ x: p.x + mx * step, z: p.z + mz * step }, p.r);
        p.moving = Math.hypot(pt.x - p.x, pt.z - p.z) > 1e-4;
        p.x = pt.x;
        p.z = pt.z;
        p.yaw = Math.atan2(mx, mz);
      }
    }
    if (inp.cast >= 0 && inp.cast < ACTION_SLOTS && Number.isInteger(inp.cast)) this.queued = { slot: inp.cast, until: f + CAST_BUFFER_F };
    if (this.queued && f > this.queued.until) this.queued = null;
    if (p.stunned) return;
    if (f >= p.skillBusyUntil) {
      let cast: IdleSkill | undefined;
      if (this.queued) {
        const sk = this.slots[this.queued.slot];
        if (sk && sk.kind !== 'revive' && skillReady(p, sk, f)) {
          cast = sk;
          this.queued = null;
        }
      }
      if (!cast && inp.auto) {
        const foes = this.autoFoes(p);
        if (foes.length > 0) {
          const order = [ACTION_ULT_SLOT, ...Array.from({ length: TACTIC_SLOTS }, (_, i) => i)];
          for (const i of order) {
            const sk = this.slots[i];
            const when = this.slotWhen[i];
            if (!sk || !when || sk.kind === 'revive' || !skillReady(p, sk, f)) continue;
            if (condOk(p, when, foes, () => this.nearestFoe(p, ACTION_AGGRO), (o, id) => idleMarkCount(o as Ent, id, f))) {
              cast = sk;
              break;
            }
          }
        }
      }
      if (cast) return this.castSkill(p, cast);
    }
    this.basicAttack(p);
  }

  /** Đòn thường của người chơi: chém quái gần nhất trong tầm. Biển Quái thay bằng kiếm bay tự bắn. */
  protected basicAttack(p: Ent): void {
    const f = this.f;
    const b = p.build as IdleBuild;
    if (f >= p.busyUntil && f >= p.nextBasicAt && b.basic.length > 0) {
      const dst = this.nearestFoe(p, ACTION_BASIC_RANGE);
      if (!dst) return;
      const hit = b.basic[p.basicIdx % b.basic.length] as (typeof b.basic)[number];
      p.basicIdx++;
      const lock = Math.max(1, s2f(hit.lock));
      p.busyUntil = f + lock;
      p.nextBasicAt = f + lock;
      if (!p.moving) p.yaw = Math.atan2(dst.x - p.x, dst.z - p.z);
      this.cues.push({ k: 'cast', idx: p.idx, skill: 'basic', target: dst.idx });
      this.cues.push({ k: 'swing', src: p.idx, dst: dst.idx });
      this.effects.push({ at: f + Math.min(Math.max(0, s2f(hit.hitAt)), lock), src: p, basic: { power: hit.power, dst: dst.idx } });
    }
  }

  private actEnemy(e: Ent): void {
    const f = this.f;
    e.moving = false;
    e.stunned = f < e.stunUntil;
    if (!e.alive || !e.visible || e.stunned) return;
    const p = this.player;
    if (!p.alive) return;
    const en = e.enemy as IdleEnemy;
    const d = this.gap(e, p);
    e.yaw = Math.atan2(p.x - e.x, p.z - e.z);
    if (f < e.busyUntil || en.atk <= 0) return;
    if (en.special && f >= e.specialReadyAt && d <= 7) {
      e.specialReadyAt = f + s2f(en.special.cd);
      const tf = s2f(ACTION_TELE_SEC);
      e.busyUntil = f + tf + 6;
      const r = TELE_R[e.size];
      this.cues.push({ k: 'cast', idx: e.idx, skill: 'special', target: p.idx });
      this.cues.push({ k: 'tele', x: p.x, z: p.z, r, sec: ACTION_TELE_SEC, src: e.idx });
      this.teleList.push({ x: p.x, z: p.z, r, until: f + tf });
      this.effects.push({ at: f + tf, src: e, special: { mul: en.special.mul, x: p.x, z: p.z, r } });
      return;
    }
    if (d <= e.melee) {
      if (f >= e.nextBasicAt) {
        e.nextBasicAt = f + Math.max(1, s2f(en.attackCd));
        e.busyUntil = f + ENEMY_WINDUP_F;
        this.cues.push({ k: 'cast', idx: e.idx, skill: 'basic', target: p.idx });
        this.cues.push({ k: 'swing', src: e.idx, dst: p.idx });
        this.effects.push({ at: f + ENEMY_WINDUP_F, src: e, enemyBasic: { dst: p.idx } });
      }
      return;
    }
    const step = Math.min(e.speed / ACTION_HZ, d - e.melee * 0.6);
    if (step <= 0) return;
    const l = Math.hypot(p.x - e.x, p.z - e.z) || 1;
    const pt = this.clampArena({ x: e.x + ((p.x - e.x) / l) * step, z: e.z + ((p.z - e.z) / l) * step }, e.r);
    e.moving = true;
    e.x = pt.x;
    e.z = pt.z;
  }

  /** Tách quái chồng lên nhau (lưới ô `GRID` m) và đẩy quái ra khỏi thân người chơi. Thứ tự duyệt theo idx: xác định. */
  private separate(): void {
    const live = this.ents_.filter((e) => e.team === 1 && e.alive && e.visible);
    if (live.length === 0) return;
    const grid = new Map<number, Ent[]>();
    const key = (cx: number, cz: number): number => cx * 100_003 + cz;
    for (const e of live) {
      const k = key(Math.floor(e.x / GRID), Math.floor(e.z / GRID));
      const c = grid.get(k);
      if (c) c.push(e);
      else grid.set(k, [e]);
    }
    const mass = (e: Ent): number => (e.boss ? 6 : e.elite ? 2 : 1);
    for (const a of live) {
      const cx = Math.floor(a.x / GRID);
      const cz = Math.floor(a.z / GRID);
      for (let ix = -1; ix <= 1; ix++) {
        for (let iz = -1; iz <= 1; iz++) {
          const cell = grid.get(key(cx + ix, cz + iz));
          if (!cell) continue;
          for (const b of cell) {
            if (b.idx <= a.idx) continue;
            let dx = b.x - a.x;
            let dz = b.z - a.z;
            let dd = Math.hypot(dx, dz);
            const min = a.r + b.r;
            if (dd >= min) continue;
            if (dd < 1e-6) {
              const ang = ((a.idx * 7 + b.idx * 13) % 360) * (Math.PI / 180);
              dx = Math.cos(ang);
              dz = Math.sin(ang);
              dd = 1;
            }
            const push = (min - Math.min(dd, min)) / 2;
            const ma = mass(a);
            const mb = mass(b);
            const wa = mb / (ma + mb);
            const wb = ma / (ma + mb);
            a.x -= (dx / dd) * push * 2 * wa;
            a.z -= (dz / dd) * push * 2 * wa;
            b.x += (dx / dd) * push * 2 * wb;
            b.z += (dz / dd) * push * 2 * wb;
          }
        }
      }
    }
    const p = this.player;
    for (const e of live) {
      const dx = e.x - p.x;
      const dz = e.z - p.z;
      const dd = Math.hypot(dx, dz);
      const min = e.r + p.r;
      if (dd < min && dd > 1e-6) {
        e.x = p.x + (dx / dd) * min;
        e.z = p.z + (dz / dd) * min;
      }
      this.clampArena(e, e.r);
    }
  }
}
