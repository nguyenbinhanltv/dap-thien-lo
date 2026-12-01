// Bộ mô phỏng trận idle xác định theo tick 0,1 s, mô hình "hai dải" (hàng trước/hàng sau, không vị trí).
// Hàm thuần `simulateBattle(input) → result`. Không đọc đồng hồ, chỉ dùng PRNG có hạt (khởi tạo bộ tích lũy chí mạng).
// SSOT: docs/handbook/idle-design.md mục 5. Server là nơi tính kết quả chính thức; client chỉ phát lại `events`.
import { counterMul, elemCounter } from '../elements';
import { ccStunTicks, type IdleDrState } from './cc';
import { armorFactor, capStats } from './formulas';
import { makeRng } from './rng';
import {
  MAX_SEC,
  TICKS_PER_SEC,
  ULT_DEFAULT_CD_SEC,
  WAVE_GAP_TICKS,
  type IdleBattleInput,
  type IdleBattleResult,
  type IdleBattleStats,
  type IdleBossRules,
  type IdleBuild,
  type IdleEnemy,
  type IdleEvent,
  type IdleMarkRule,
  type IdleSkill,
  type IdleWave,
} from './simtypes';
import type { IdleTacticCond } from './types';

const sec2t = (s: number): number => Math.round(s * TICKS_PER_SEC);

interface Ent {
  idx: number;
  team: 0 | 1;
  row: 0 | 1;
  wave: number;
  id: string;
  build?: IdleBuild;
  enemy?: IdleEnemy;
  skills: Map<string, IdleSkill>;
  level: number;
  hpMax: number;
  hp: number;
  mpMax: number;
  mp: number;
  atk: number;
  def: number;
  critChance: number;
  critMul: number;
  cdr: number;
  dmgPct: number;
  resElem: Partial<Record<string, number>>;
  lifesteal: number;
  reflect: number;
  regenHp: number;
  regenMp: number;
  elem?: string;
  elite: boolean;
  boss: boolean;
  alive: boolean;
  present: boolean;
  arriveAt: number;
  busyUntil: number;
  nextBasicAt: number;
  basicIdx: number;
  readyAt: Map<string, number>;
  shield: number;
  shieldUntil: number;
  guardReduce: number;
  guardUntil: number;
  stunUntil: number;
  dr: IdleDrState;
  marks: Map<string, { n: number; until: number }>;
  /** Tài nguyên HUD (Kiếm Ý): giá trị và tick rụng hết. */
  resV: number;
  resExpire: number;
  critAcc: number;
  specialReadyAt: number;
  hotPerSec: number;
  hotUntil: number;
  fired: Set<number>;
  atkMul: number;
  stanceId?: string;
  stanceUntil: number;
  /** Nội tại tích tầng (Sát ý) hiện có. */
  sat: number;
  /** Đoạn Thế: nhận thêm `exposedAmp` sát thương tới `exposedUntil`. */
  exposedUntil: number;
  exposedAmp: number;
}

interface Effect {
  at: number;
  src: Ent;
  skill?: IdleSkill;
  /** Đòn thường: hệ số. */
  basicPower?: number;
  special?: { mul: number };
}

/** Hiện thân (`summon`) và trận (`formation`) đang hoạt động: xử lý mỗi tick theo thứ tự thêm vào (xác định). */
interface Ticker {
  src: Ent;
  skill: IdleSkill;
  kind: 'summon' | 'formation';
  /** Mốc bắt đầu có hiệu lực. */
  startAt: number;
  until: number;
  nextAt: number;
  every: number;
}

const frontFirst = (a: Ent, b: Ent): number => a.row - b.row || a.hp - b.hp || a.idx - b.idx;

export function simulateBattle(input: IdleBattleInput): IdleBattleResult {
  const rng = makeRng(input.seed);
  const isPvp = 'build' in input.sideB;
  const maxTicks = sec2t(input.maxSec ?? (isPvp ? MAX_SEC.pvp : MAX_SEC.pve));
  const events: IdleEvent[] = [];
  const ev = (e: IdleEvent): void => {
    if (!input.noEvents) events.push(e);
  };
  const marks = new Map<string, IdleMarkRule>((input.marks ?? []).map((m) => [m.id, m]));

  const ents: Ent[] = [];
  const mk = (team: 0 | 1, row: 0 | 1, wave: number, p: Partial<Ent> & { id: string; level: number; hpMax: number; mpMax: number; atk: number; def: number }): Ent => {
    const e: Ent = {
      idx: ents.length,
      team,
      row,
      wave,
      skills: new Map(),
      hp: p.hpMax,
      mp: p.mpMax,
      critChance: 0,
      critMul: 1,
      cdr: 0,
      dmgPct: 0,
      resElem: {},
      lifesteal: 0,
      reflect: 0,
      regenHp: 0,
      regenMp: 0,
      elite: false,
      boss: false,
      alive: true,
      present: false,
      arriveAt: 0,
      busyUntil: 0,
      nextBasicAt: 0,
      basicIdx: 0,
      readyAt: new Map(),
      shield: 0,
      shieldUntil: 0,
      guardReduce: 0,
      guardUntil: 0,
      stunUntil: 0,
      dr: { n: 0, last: -1_000_000 },
      marks: new Map(),
      resV: 0,
      resExpire: 0,
      critAcc: rng(),
      specialReadyAt: 0,
      hotPerSec: 0,
      hotUntil: 0,
      fired: new Set(),
      atkMul: 1,
      stanceUntil: 0,
      sat: 0,
      exposedUntil: 0,
      exposedAmp: 0,
      ...p,
    };
    ents.push(e);
    return e;
  };

  const addBuild = (team: 0 | 1, b: IdleBuild): Ent => {
    const s = capStats(b.stats);
    const e = mk(team, 0, 0, {
      id: b.id,
      build: b,
      level: s.level,
      hpMax: Math.max(1, Math.floor(s.hp)),
      mpMax: Math.max(0, Math.floor(s.mp)),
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
      elem: b.element,
    });
    for (const sk of b.skills) {
      e.skills.set(sk.id, sk);
      const cd = sk.ult && sk.cd <= 0 ? ULT_DEFAULT_CD_SEC : sk.cd;
      e.readyAt.set(sk.id, sk.ult && sk.kind !== 'revive' ? sec2t(cd * 0.5) : 0);
    }
    return e;
  };

  const addEnemy = (en: IdleEnemy, row: 0 | 1, wave: number): Ent =>
    mk(1, row, wave, {
      id: en.id,
      enemy: en,
      level: en.level,
      hpMax: Math.max(1, Math.floor(en.hp)),
      mpMax: 0,
      atk: en.atk,
      def: en.def,
      elem: en.element,
      elite: !!en.elite,
      boss: !!en.boss,
      specialReadyAt: en.special ? sec2t(en.special.cd) : 0,
    });

  const player = addBuild(0, input.sideA);
  player.present = true;
  ev({ t: 0, e: 'spawn', a: player.idx, s: player.id });
  if (input.startHp !== undefined) player.hp = Math.min(player.hpMax, Math.max(1, Math.floor(input.startHp)));
  if (input.startMp !== undefined) player.mp = Math.min(player.mpMax, Math.max(0, Math.floor(input.startMp)));

  let waves: IdleWave[] = [];
  let bossRules: IdleBossRules | undefined;
  let waveEnts: Ent[][] = [];
  if ('build' in input.sideB) {
    addBuild(1, input.sideB.build);
  } else {
    waves = input.sideB.waves;
    bossRules = input.sideB.boss;
    waveEnts = waves.map((w, wi) => {
      const list: Ent[] = [];
      for (const g of w.groups) for (let i = 0; i < g.count; i++) list.push(addEnemy(g.enemy, g.row === 'front' ? 0 : 1, wi));
      return list;
    });
  }
  const boss = ents.find((e) => e.team === 1 && e.boss);

  // ---- trạng thái trận ----
  const stats: IdleBattleStats = { dmgDealtA: 0, dmgDealtB: 0, hpFracA: 1, hpFracB: 1, hpEndA: 0, mpEndA: 0, crits: 0, hits: 0, maxHit: 0, casts: {} };
  let effects: Effect[] = [];
  let tickers: Ticker[] = [];
  let t = 0;
  let curWave = -1;
  let nextWaveAt = 0;
  let wavesCleared = 0;
  let winner: IdleBattleResult['winner'] = 'timeout';
  const enrageTick = bossRules ? sec2t(bossRules.enrageSec) : Number.POSITIVE_INFINITY;
  let enraged = false;

  if ('build' in input.sideB) {
    for (const e of ents) {
      if (e.idx === player.idx) continue;
      e.present = true;
      ev({ t: 0, e: 'spawn', a: e.idx, s: e.id });
    }
    curWave = 0;
  }

  const opponents = (e: Ent): Ent[] => ents.filter((o) => o.team !== e.team && o.alive && o.present);
  const enrageMul = (e: Ent): number => (e.team === 1 && bossRules && t >= enrageTick ? 1 + bossRules.enrageRamp * ((t - enrageTick) / TICKS_PER_SEC) : 1);

  const markCount = (e: Ent, id: string): number => {
    const m = e.marks.get(id);
    if (!m) return 0;
    if (m.until <= t) {
      e.marks.delete(id);
      return 0;
    }
    return m.n;
  };

  /** Chiêu hồi sinh (`revive`) là phản ứng bị động: sắp chết mà chiêu sẵn sàng thì hồi `power × HP tối đa` thay vì chết, rồi vào hồi chiêu. */
  const tryRevive = (dst: Ent): boolean => {
    let best: IdleSkill | null = null;
    for (const sk of dst.skills.values()) if (sk.kind === 'revive' && (dst.readyAt.get(sk.id) ?? 0) <= t && (!best || sk.power > best.power)) best = sk;
    if (!best) return false;
    dst.readyAt.set(best.id, t + cdTicks(dst, best));
    dst.hp = Math.max(1, Math.floor(dst.hpMax * best.power));
    dst.shield = 0;
    stats.casts[best.id] = (stats.casts[best.id] ?? 0) + 1;
    ev({ t, e: 'cast', a: dst.idx, s: best.id, k: best.ult ? 'ult' : 'skill' });
    ev({ t, e: 'heal', a: dst.idx, v: dst.hp, s: best.id });
    return true;
  };

  const kill = (src: Ent, dst: Ent): void => {
    if (tryRevive(dst)) return;
    dst.alive = false;
    ev({ t, e: 'death', a: src.idx, b: dst.idx });
  };

  const damage = (src: Ent, dst: Ent, power: number, elem: string | undefined, extraMul: number, skill?: IdleSkill): number => {
    if (!dst.alive || power <= 0) return 0;
    src.critAcc += src.critChance;
    const crit = src.critAcc >= 1;
    if (crit) src.critAcc -= 1;
    const el = elem ?? src.elem;
    let m = extraMul * (1 + src.dmgPct) * counterMul(elemCounter(el, dst.elem)) * enrageMul(src) * src.atkMul;
    // ấn trên mục tiêu: người đặt (phe người chơi) gây thêm theo `amp` mỗi tầng
    if (src.team === 0) for (const [id, rule] of marks) if (rule.amp) m *= 1 + rule.amp * markCount(dst, id);
    if (el && dst.resElem[el]) m *= 1 - (dst.resElem[el] ?? 0);
    if (dst.guardUntil > t) m *= 1 - dst.guardReduce;
    if (dst.exposedUntil > t) m *= 1 + dst.exposedAmp;
    const raw = src.atk * power * m * (crit ? src.critMul : 1) * armorFactor(dst.def, src.level);
    let dmg = Math.max(1, Math.floor(raw));
    stats.hits++;
    if (crit) stats.crits++;
    if (dmg > stats.maxHit) stats.maxHit = dmg;
    if (dst.shield > 0 && dst.shieldUntil > t) {
      const ab = Math.min(dst.shield, dmg);
      dst.shield -= ab;
      dmg -= ab;
    }
    const dealt = Math.min(dmg, dst.hp);
    dst.hp -= dealt;
    if (src.team === 0) stats.dmgDealtA += dealt;
    else stats.dmgDealtB += dealt;
    ev(crit ? { t, e: 'hit', a: src.idx, b: dst.idx, v: dealt, s: skill?.id, c: 1 } : { t, e: 'hit', a: src.idx, b: dst.idx, v: dealt, s: skill?.id });
    if (src.lifesteal > 0 && dealt > 0) heal(src, Math.floor(dealt * src.lifesteal));
    if (dst.reflect > 0 && dealt > 0 && src.alive) {
      const back = Math.min(src.hp, Math.floor(dealt * dst.reflect));
      if (back > 0) {
        src.hp -= back;
        if (dst.team === 0) stats.dmgDealtA += back;
        else stats.dmgDealtB += back;
        ev({ t, e: 'hit', a: dst.idx, b: src.idx, v: back, s: 'reflect' });
        if (src.hp <= 0) kill(dst, src);
      }
    }
    if (dst.hp <= 0) kill(src, dst);
    return dealt;
  };

  function heal(e: Ent, amount: number): void {
    if (!e.alive || amount <= 0) return;
    const a = Math.min(amount, e.hpMax - e.hp);
    if (a <= 0) return;
    e.hp += a;
    ev({ t, e: 'heal', a: e.idx, v: a });
  }

  const stun = (dst: Ent, sec: number): void => {
    if (!dst.alive) return;
    const r = ccStunTicks(sec, dst, dst.dr, t);
    if (r.ticks <= 0) return;
    dst.dr = r.dr;
    dst.stunUntil = Math.max(dst.stunUntil, t + r.ticks);
    dst.busyUntil = Math.max(dst.busyUntil, dst.stunUntil);
    ev({ t, e: 'stun', b: dst.idx, v: r.ticks, s: 'stun' });
  };

  const targetsFor = (src: Ent, max: number): Ent[] => opponents(src).sort(frontFirst).slice(0, max);

  const applyMarkTo = (dst: Ent, id: string, add = 1): void => {
    const rule = marks.get(id);
    if (!rule || !dst.alive) return;
    const n = Math.min(rule.max, markCount(dst, id) + add);
    dst.marks.set(id, { n, until: t + sec2t(rule.dur) });
    ev({ t, e: 'mark', b: dst.idx, s: id, v: n, n: sec2t(rule.dur) });
    if (rule.stun) stun(dst, rule.stun);
  };

  const stanceOn = (e: Ent, id: string | undefined): boolean => !!id && e.stanceId === id && e.stanceUntil > t;

  const resolveSkill = (src: Ent, sk: IdleSkill): void => {
    switch (sk.kind) {
      case 'summon': {
        const every = Math.max(1, sec2t(sk.summon?.every ?? 1));
        tickers.push({ src, skill: sk, kind: 'summon', startAt: t, until: t + sec2t(sk.duration ?? 10), nextAt: t + every, every });
        return;
      }
      case 'formation': {
        const f = sk.formation;
        const every = Math.max(1, sec2t(f?.every ?? 1));
        const startAt = t + sec2t(f?.arm ?? 0);
        tickers.push({ src, skill: sk, kind: 'formation', startAt, until: startAt + sec2t(sk.duration ?? 8), nextAt: startAt, every });
        return;
      }
      case 'stance': {
        src.stanceId = sk.id;
        src.stanceUntil = t + sec2t(sk.duration ?? 10);
        if (sk.stance?.reduce) {
          src.guardReduce = Math.max(src.guardReduce, sk.stance.reduce);
          src.guardUntil = Math.max(src.guardUntil, src.stanceUntil);
        }
        return;
      }
      case 'guard':
        src.guardReduce = sk.reduce ?? 0;
        src.guardUntil = t + sec2t(sk.duration ?? 5);
        return;
      case 'shield':
        src.shield += Math.floor(src.hpMax * sk.power);
        src.shieldUntil = t + sec2t(sk.duration ?? 6);
        ev({ t, e: 'heal', a: src.idx, v: Math.floor(src.hpMax * sk.power), s: sk.id });
        return;
      case 'heal':
        heal(src, Math.floor(src.hpMax * sk.power));
        return;
      case 'revive':
        return; // bị động: xử lý ở `tryRevive`
      case 'hot':
        src.hotPerSec = Math.floor((src.hpMax * sk.power) / Math.max(1, sk.duration ?? 5));
        src.hotUntil = t + sec2t(sk.duration ?? 5);
        return;
      default:
        break;
    }
    const max = sk.maxTargets ?? (sk.kind === 'aoe' ? 5 : sk.kind === 'line' ? 3 : 1);
    for (const dst of targetsFor(src, max)) {
      let mul = 1;
      let extra = 0;
      if (sk.consumeMark) {
        const n = markCount(dst, sk.consumeMark.id);
        if (n > 0) {
          mul += (sk.consumeMark.perMark ?? 0) * n;
          extra = (sk.consumeMark.extraHit ?? 0) * n;
          dst.marks.delete(sk.consumeMark.id);
          ev({ t, e: 'mark', b: dst.idx, s: sk.consumeMark.id, v: 0, n: 0 });
        }
      }
      damage(src, dst, sk.power, sk.elem, mul, sk);
      if (extra > 0) damage(src, dst, extra, sk.elem, 1, sk);
      if (dst.alive && sk.stun) {
        const was = dst.stunUntil;
        stun(dst, sk.stun);
        // miễn choáng (Ải Chủ) thì chịu Đoạn Thế thay vì choáng
        if (sk.breakStance && dst.stunUntil === was) {
          dst.exposedUntil = Math.max(dst.exposedUntil, t + sec2t(sk.breakStance.dur));
          dst.exposedAmp = sk.breakStance.amp;
        }
      }
      if (dst.alive && sk.applyMark) applyMarkTo(dst, sk.applyMark.id, sk.applyMark.n ?? 1);
    }
  };

  const cdTicks = (e: Ent, sk: IdleSkill): number => {
    const base = sk.ult && sk.cd <= 0 ? ULT_DEFAULT_CD_SEC : sk.cd;
    return Math.ceil(base * TICKS_PER_SEC * (1 - e.cdr));
  };

  const condOk = (e: Ent, c: IdleTacticCond, foes: Ent[]): boolean => {
    switch (c.kind) {
      case 'ready':
        return foes.length > 0;
      case 'targets_gte':
        return foes.length >= (c.n ?? 2);
      case 'target_elite':
        return foes.some((f) => f.elite || f.boss);
      case 'hp_below':
        return e.hp / e.hpMax < (c.n ?? 0);
      case 'mp_gte':
        return e.mpMax > 0 && e.mp / e.mpMax >= (c.n ?? 0);
      case 'mark_has': {
        const prim = foes.slice().sort(frontFirst)[0];
        return !!prim && !!c.mark && markCount(prim, c.mark) > 0;
      }
      default:
        return false;
    }
  };

  const skillReady = (e: Ent, sk: IdleSkill): boolean => (e.readyAt.get(sk.id) ?? 0) <= t && e.mp >= sk.mp && (!sk.stanceOf || stanceOn(e, sk.stanceOf));

  const cast = (e: Ent, sk: IdleSkill): void => {
    e.mp -= sk.mp;
    e.readyAt.set(sk.id, t + cdTicks(e, sk));
    e.busyUntil = t + Math.max(1, sec2t(sk.lock));
    stats.casts[sk.id] = (stats.casts[sk.id] ?? 0) + 1;
    ev({ t, e: 'cast', a: e.idx, s: sk.id, k: sk.ult ? 'ult' : 'skill' });
    effects.push({ at: t + Math.min(Math.max(0, sec2t(sk.hitAt)), Math.max(1, sec2t(sk.lock))), src: e, skill: sk });
  };

  const actBuild = (e: Ent): void => {
    const b = e.build as IdleBuild;
    const foes = opponents(e);
    if (foes.length === 0) return;
    if (b.ult) {
      const sk = e.skills.get(b.ult.skill);
      if (sk && sk.kind !== 'revive' && skillReady(e, sk) && condOk(e, b.ult.when, foes)) return cast(e, sk);
    }
    for (const r of b.tactics.slice().sort((x, y) => x.slot - y.slot)) {
      const sk = e.skills.get(r.skill);
      if (sk && sk.kind !== 'revive' && skillReady(e, sk) && condOk(e, r.when, foes)) return cast(e, sk);
    }
    if (t >= e.nextBasicAt && b.basic.length > 0) {
      const hit = b.basic[e.basicIdx % b.basic.length] as (typeof b.basic)[number];
      ev({ t, e: 'cast', a: e.idx, s: 'basic', k: 'basic', n: e.basicIdx % b.basic.length });
      e.basicIdx++;
      const lock = Math.max(1, sec2t(hit.lock));
      e.busyUntil = t + lock;
      e.nextBasicAt = t + lock;
      effects.push({ at: t + Math.min(Math.max(0, sec2t(hit.hitAt)), lock), src: e, basicPower: hit.power });
    }
  };

  const actEnemy = (e: Ent): void => {
    const en = e.enemy as IdleEnemy;
    if (en.atk <= 0) return;
    if (en.special && t >= e.specialReadyAt) {
      e.specialReadyAt = t + sec2t(en.special.cd);
      e.busyUntil = t + 5;
      ev({ t, e: 'cast', a: e.idx, s: 'special', k: 'skill' });
      effects.push({ at: t + 3, src: e, special: { mul: en.special.mul } });
      return;
    }
    if (t >= e.nextBasicAt) {
      const cd = Math.max(1, sec2t(en.attackCd));
      e.nextBasicAt = t + cd;
      ev({ t, e: 'cast', a: e.idx, s: 'basic', k: 'basic', n: 0 });
      effects.push({ at: t, src: e, basicPower: 1 });
    }
  };

  /** Hiện thân đánh và trận phát tác theo nhịp; hết hạn hoặc người đặt chết thì gỡ. */
  const runTickers = (): void => {
    if (tickers.length === 0) return;
    for (const k of tickers) {
      if (!k.src.alive || t >= k.until) {
        k.until = -1;
        continue;
      }
      if (t < k.nextAt) continue;
      k.nextAt += k.every;
      if (k.kind === 'summon') {
        const sm = k.skill.summon;
        for (let i = 0; i < (sm?.count ?? 1); i++) {
          const dst = targetsFor(k.src, 1)[0];
          if (dst) damage(k.src, dst, k.skill.power, k.skill.elem, 1, k.skill);
        }
      } else {
        const f = k.skill.formation;
        if (f && f.power > 0) for (const dst of targetsFor(k.src, 5)) damage(k.src, dst, f.power, k.skill.elem, 1, k.skill);
        if (f?.heal) heal(k.src, Math.floor(k.src.hpMax * f.heal));
      }
    }
    tickers = tickers.filter((k) => k.until >= 0);
  };

  // Linh Bạn (P7-3): không phải thực thể (không HP, không bị nhắm); ra tay theo nhịp, chỉ số suy từ chủ. Xác định theo tick, không dùng RNG.
  const comp = input.sideA.companion;
  const compEvery = comp ? Math.max(1, sec2t(comp.every)) : 0;
  let compNextAt = compEvery;
  let compLowReadyAt = 0;
  const runCompanion = (): void => {
    if (!comp || !player.alive) return;
    if (comp.guardOnLow && player.hp < player.hpMax * 0.5 && t >= compLowReadyAt) {
      compLowReadyAt = t + sec2t(10);
      player.guardReduce = Math.max(player.guardReduce, 0.1);
      player.guardUntil = Math.max(player.guardUntil, t + sec2t(3));
    }
    if (t < compNextAt) return;
    compNextAt += compEvery;
    if (comp.role === 'strike') {
      const dst = targetsFor(player, 1)[0];
      if (!dst) return;
      ev({ t, e: 'cast', a: player.idx, k: 'comp', s: comp.id });
      damage(player, dst, comp.power, comp.element, 1, undefined);
    } else if (comp.role === 'guard') {
      ev({ t, e: 'cast', a: player.idx, k: 'comp', s: comp.id });
      const v = Math.floor(player.hpMax * comp.power);
      player.shield += v;
      player.shieldUntil = Math.max(player.shieldUntil, t + sec2t(comp.every + 1));
    } else {
      heal(player, Math.floor(player.hpMax * comp.power));
    }
  };

  /** Nội tại tích tầng: chiêu gây sát thương +1 tầng; đủ `max` (tính từ lần trước) thì bắn đường xuyên rồi xóa tầng. */
  const satTick = (src: Ent, kind: string): void => {
    const ps = src.build?.passive;
    if (!ps || !src.alive || !['damage', 'aoe', 'line', 'dash'].includes(kind)) return;
    if (src.sat < ps.max) {
      src.sat++;
      return;
    }
    src.sat = 0;
    ev({ t, e: 'cast', a: src.idx, s: ps.id, k: 'skill' });
    const psv = { id: ps.id, kind: 'line', power: ps.power, cd: 0, mp: 0, lock: 0, hitAt: 0 } as IdleSkill;
    for (const dst of targetsFor(src, ps.targets)) damage(src, dst, ps.power, src.elem, 1, psv);
  };

  /** Đổi giá trị tài nguyên HUD của `src` (kẹp 0..max), ghi sự kiện `res` khi đổi; mỗi lần tích thêm làm mới hạn rụng. */
  const resSet = (src: Ent, v: number, refresh: boolean): void => {
    const r = src.build?.resource;
    if (!r || src.team !== 0) return;
    const nv = Math.max(0, Math.min(r.max, v));
    if (refresh && nv > 0) src.resExpire = t + sec2t(r.decaySec);
    if (nv === src.resV) return;
    src.resV = nv;
    ev({ t, e: 'res', a: src.idx, s: r.id, v: nv });
  };

  const runEffect = (f: Effect): void => {
    const src = f.src;
    if (!src.alive) return;
    if (f.skill) {
      resolveSkill(src, f.skill);
      const rs = f.skill.res;
      if (rs?.spendAll) resSet(src, 0, false);
      else if (rs?.gain) resSet(src, src.resV + rs.gain, true);
      return satTick(src, f.skill.kind);
    }
    if (f.special) {
      for (const dst of opponents(src)) damage(src, dst, f.special.mul, src.elem, 1);
      return;
    }
    const dst = targetsFor(src, 1)[0];
    if (dst) damage(src, dst, f.basicPower ?? 1, undefined, 1);
    if (f.basicPower !== undefined && src.team === 0) {
      satTick(src, 'damage');
      const r = src.build?.resource;
      if (r && dst) resSet(src, src.resV + r.gainBasic, true);
    }
  };

  const spawnWave = (wi: number): void => {
    curWave = wi;
    ev({ t, e: 'wave', v: wi + 1 });
    const w = waves[wi] as IdleWave;
    let k = 0;
    for (const g of w.groups) {
      for (let i = 0; i < g.count; i++) {
        const e = (waveEnts[wi] as Ent[])[k++] as Ent;
        e.arriveAt = t + sec2t(g.arriveSec);
        e.busyUntil = e.arriveAt;
        e.nextBasicAt = e.arriveAt + Math.floor(sec2t(e.enemy?.attackCd ?? 2) / 2);
        if (e.enemy?.special) e.specialReadyAt = e.arriveAt + sec2t(e.enemy.special.cd);
      }
    }
  };

  const mech = (): void => {
    if (!boss || !bossRules || !boss.alive || !boss.present) return;
    bossRules.mechanics.forEach((m, i) => {
      if (boss.fired.has(i)) return;
      const due = m.atHpFrac !== undefined ? boss.hp / boss.hpMax <= m.atHpFrac : t >= sec2t(m.atSec ?? Number.POSITIVE_INFINITY);
      if (!due) return;
      boss.fired.add(i);
      ev({ t, e: 'mech', a: boss.idx, s: m.kind, v: m.value });
      switch (m.kind) {
        case 'shield':
          boss.shield += Math.floor(boss.hpMax * m.value);
          boss.shieldUntil = Number.POSITIVE_INFINITY;
          break;
        case 'heal':
          heal(boss, Math.floor(boss.hpMax * m.value));
          break;
        case 'enrage_dmg':
          boss.atkMul *= 1 + m.value;
          break;
        case 'buff_purge':
          for (const p of ents) if (p.team === 0) {
            p.shield = 0;
            p.guardUntil = 0;
          }
          break;
        case 'summon':
          if (bossRules.summon) {
            for (let k = 0; k < Math.floor(m.value); k++) {
              const e = addEnemy(bossRules.summon, 0, curWave);
              e.critAcc = 0;
              e.present = true;
              e.arriveAt = t;
              e.nextBasicAt = t + 10;
              ev({ t, e: 'spawn', a: e.idx, s: e.id });
              (waveEnts[curWave] as Ent[]).push(e);
            }
          }
          break;
      }
    });
  };

  // ---- vòng lặp tick ----
  for (t = 0; t < maxTicks; t++) {
    // Kiếm Ý rụng hết khi quá hạn không tích thêm
    if (player.resV > 0 && t >= player.resExpire) resSet(player, 0, false);
    // đợt quái
    if (waves.length > 0) {
      if (curWave === -1 && t === 0) spawnWave(0);
      else if (curWave >= 0 && curWave < waves.length) {
        const cleared = (waveEnts[curWave] as Ent[]).every((e) => !e.alive);
        if (cleared && nextWaveAt === 0) {
          wavesCleared = curWave + 1;
          if (curWave + 1 >= waves.length) {
            winner = 'A';
            break;
          }
          nextWaveAt = t + WAVE_GAP_TICKS;
        }
        if (nextWaveAt > 0 && t >= nextWaveAt) {
          nextWaveAt = 0;
          spawnWave(curWave + 1);
        }
      }
    }
    for (const e of ents) {
      if (e.alive && !e.present && e.team === 1 && e.wave === curWave && e.arriveAt <= t) {
        e.present = true;
        ev({ t, e: 'spawn', a: e.idx, s: e.id });
      }
    }
    if (!enraged && t >= enrageTick) {
      enraged = true;
      ev({ t, e: 'enrage' });
    }

    // hiệu ứng đến hạn (theo thứ tự thêm vào)
    if (effects.length > 0) {
      const due = effects.filter((f) => f.at <= t);
      if (due.length > 0) {
        effects = effects.filter((f) => f.at > t);
        for (const f of due) runEffect(f);
      }
    }

    // phe A thua / thắng PvP
    const aAlive = ents.some((e) => e.team === 0 && e.alive);
    const bAlive = ents.some((e) => e.team === 1 && e.alive);
    if (!aAlive) {
      winner = 'B';
      break;
    }
    if (!bAlive && waves.length === 0) {
      winner = 'A';
      break;
    }

    mech();
    runTickers();
    runCompanion();

    for (const e of ents) {
      if (!e.alive || !e.present) continue;
      if (t % TICKS_PER_SEC === 0 && t > 0) {
        if (e.regenHp > 0) heal(e, Math.floor(e.regenHp));
        if (e.regenMp > 0) e.mp = Math.min(e.mpMax, e.mp + e.regenMp);
        if (e.hotUntil > t) heal(e, e.hotPerSec);
      }
      if (t < e.busyUntil || t < e.stunUntil) continue;
      if (e.build) actBuild(e);
      else actEnemy(e);
    }
  }

  const aEnts = ents.filter((e) => e.team === 0);
  const bEnts = ents.filter((e) => e.team === 1);
  const sum = (l: Ent[], k: 'hp' | 'hpMax'): number => l.reduce((s, e) => s + (k === 'hp' ? Math.max(0, e.hp) : e.hpMax), 0);
  stats.hpFracA = sum(aEnts, 'hp') / sum(aEnts, 'hpMax');
  const bPresent = bEnts.filter((e) => e.present || waves.length === 0);
  stats.hpFracB = bPresent.length > 0 ? sum(bPresent, 'hp') / sum(bPresent, 'hpMax') : 1;
  stats.hpEndA = player.hp;
  stats.mpEndA = player.mp;
  const ticks = Math.min(t, maxTicks);
  ev({ t: ticks, e: 'end', s: winner });
  return {
    winner,
    ticks,
    seconds: ticks / TICKS_PER_SEC,
    waveReached: Math.max(1, curWave + 1),
    wavesCleared,
    stats,
    entities: input.noEvents ? [] : ents.map((e) => ({ idx: e.idx, id: e.id, team: e.team, row: e.row, hpMax: e.hpMax, ...(e.build?.path ? { path: e.build.path } : {}), ...(e.boss ? { boss: true as const } : {}), ...(e.elite ? { elite: true as const } : {}) })),
    events,
  };
}
