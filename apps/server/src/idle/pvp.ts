// Luận Đạo Đài (P6): PvP bất đồng bộ. Server quyết định mọi thứ: dựng snapshot hai bên từ DB, ghép đối thủ, chạy `simulateBattle`
// (hai lượt đổi bên), tính Đạo Vị và thưởng trong MỘT transaction (pvp_match + pvp_rating + ledger qua `applyIdleDelta`).
// Không biết Colyseus: nhận tin đã qua `parsePvpMsg`, trả `PvpOut`; room chỉ chuyển tiếp. SSOT thiết kế: docs/handbook/idle-design.md mục 9.
import { createHmac } from 'node:crypto';
import type Database from 'better-sqlite3';
import {
  MAX_LEVEL,
  IDLE_PATHS,
  IDLE_LT_MODEL,
  IDLE_LT_UNLOCK_LEVEL,
  PVP_ATTACK_GAP_MS,
  PVP_BOARD_SIZE,
  PVP_C,
  PVP_DAILY_ATTEMPTS,
  PVP_DEFENSE_LOCK_MS,
  PVP_GHOST_COUNT,
  PVP_K_GHOST,
  PVP_LIST_SIZE,
  PVP_MIN_LEVEL,
  PVP_REFRESH_MS,
  PVP_SEASON_ORE,
  PVP_TIER_BOUNDS,
  PVP_SNAP_VERSION,
  PVP_TOKEN_ID,
  ghostId,
  ghostIndex,
  hashSeed,
  pvpApply,
  pvpDayOf,
  pvpDefenderDelta,
  pvpDelta,
  pvpEligible,
  pvpGhostRating,
  pvpMatchReward,
  pvpMatchWinner,
  pvpSeasonEnd,
  pvpSeasonOf,
  pvpSeasonReward,
  pvpTier,
  simulateBattle,
  snapshotHash,
  type IdleBattleResult,
  type IdleBuild,
  type IdleCharState,
  type PvpBattleMsg,
  type PvpBoardRow,
  type PvpClientMsg,
  type PvpErr,
  type PvpOpponent,
  type PvpRes,
  type PvpRound,
  type PvpSeasonClaim,
  type PvpSnapshot,
  type PvpView,
} from '@dtl/shared';
import { buildOfState, IDLE_MARK_RULES, refBuild } from '@dtl/content/idle-build';
import { pvpBuild } from '@dtl/content/idle-pvp';
import { lcOf } from '@dtl/content/idle-measure';
import { log } from '../log';
import { applyIdleDelta, idleKey } from '../idledb/store';
import { defenseCandidates, ensureRating, getDefense, pendingClaim, peekRating, playerName, putDefense, topBoard, type PendingClaim } from './pvpdb';

export interface PvpDeps {
  sqlite: Database.Database;
  /** Trạng thái idle đã chốt của nhân vật (DB là nguồn sự thật, không phải bộ nhớ phiên). */
  loadState: (charId: number) => IdleCharState | null;
  /** Bí mật server trộn vào hạt trận: client không đoán trước kết quả. */
  secret: string;
  now?: () => number;
  /** Cấp tối thiểu để vào Luận Đạo Đài. */
  minLevel?: number;
  /** Gọi sau khi PvP đổi Linh Thạch/Khoáng của nhân vật ngoài phiên idle (thưởng mùa): phiên nạp lại từ DB. */
  onChanged?: (charId: number) => void;
}

export interface PvpOut {
  res: PvpRes;
  view?: PvpView;
  battle?: PvpBattleMsg;
  board?: PvpBoardRow[];
}

const GHOST_LEVEL_OFFSET = [-2, -1, 0, 1, 2] as const;
/** Phân Ảnh mang hình Lâm Thồn (khi đủ cấp mở model) để người chơi gặp hình đó trong Luận Đạo; lối chơi vẫn là Kiếm tu. */
const GHOST_LT_K = 4;
const REQ_KEEP = 64;
/** Phản hồi nhớ để chống phát lại chỉ sống ngắn: lần kết nối khác đánh số lại `reqId` không nhận nhầm phản hồi cũ. */
const SEEN_TTL_MS = 30_000;

const fail = (reqId: number, err: PvpErr): PvpOut => ({ res: { reqId, ok: false, err } });
const ok = (reqId: number, extra: Omit<PvpOut, 'res'> = {}): PvpOut => ({ res: { reqId, ok: true }, ...extra });

export class PvpService {
  private readonly now: () => number;
  private readonly minLevel: number;
  /** Đệm phản hồi theo (nhân vật, reqId): phát lại cùng `reqId` không chạy lại trận. */
  private readonly seen = new Map<string, { out: PvpOut; at: number }>();
  private readonly lastAttack = new Map<number, number>();
  /** Thống kê tải: số trận và thời gian mô phỏng tích lũy. */
  matches = 0;
  matchMs = 0;

  constructor(private readonly deps: PvpDeps) {
    this.now = deps.now ?? Date.now;
    this.minLevel = deps.minLevel ?? PVP_MIN_LEVEL;
  }

  handle(charId: number, msg: PvpClientMsg): PvpOut {
    const key = `${charId}:${msg.reqId}`;
    const cached = this.seen.get(key);
    if (cached && this.now() - cached.at < SEEN_TTL_MS) return cached.out;
    let out: PvpOut;
    try {
      out = this.dispatch(charId, msg);
    } catch (e) {
      log.error(`[pvp] ${msg.t} của nhân vật ${charId} lỗi:`, e);
      out = fail(msg.reqId, 'internal');
    }
    // Chỉ nhớ phản hồi của lệnh đổi trạng thái; lệnh đọc thì chạy lại để luôn tươi.
    if (msg.t === PVP_C.ATTACK || msg.t === PVP_C.CLAIM || msg.t === PVP_C.DEFENSE) {
      this.seen.set(key, { out, at: this.now() });
      if (this.seen.size > REQ_KEEP * 8) this.seen.delete(this.seen.keys().next().value as string);
    }
    return out;
  }

  // ---- lệnh ----

  private dispatch(charId: number, msg: PvpClientMsg): PvpOut {
    const rid = msg.reqId;
    const st = this.deps.loadState(charId);
    if (!st) return fail(rid, 'internal');
    switch (msg.t) {
      case PVP_C.STATE:
        return ok(rid, { view: this.view(charId, st) });
      case PVP_C.DEFENSE: {
        if (st.level < this.minLevel) return fail(rid, 'gate');
        const now = this.now();
        const cur = getDefense(this.deps.sqlite, charId);
        if (cur && now < cur.lockedUntil) return fail(rid, 'locked');
        this.setDefense(charId, st, now);
        return ok(rid, { view: this.view(charId, st) });
      }
      case PVP_C.LIST: {
        if (st.level < this.minLevel) return fail(rid, 'gate');
        return msg.refresh ? this.refresh(charId, st, rid) : ok(rid, { view: this.view(charId, st) });
      }
      case PVP_C.BOARD:
        return ok(rid, { board: this.board(charId) });
      case PVP_C.CLAIM:
        return this.claim(charId, rid);
      case PVP_C.ATTACK:
        return this.attack(charId, st, msg.opp, rid);
    }
  }

  // ---- phòng thủ ----

  private snapshotOf(charId: number, st: IdleCharState, now: number, withLc: boolean): PvpSnapshot {
    const build = { ...buildOfState(st), companion: undefined }; // Q1: Linh Bạn không vào Luận Đạo v1
    return { v: PVP_SNAP_VERSION, charId, name: playerName(this.deps.sqlite, charId), path: st.path, ...(st.model ? { model: st.model } : {}), level: st.level, lc: withLc ? Math.round(lcOf(build).lc) : 0, ts: now, build };
  }

  private setDefense(charId: number, st: IdleCharState, now: number): PvpSnapshot {
    const snap = this.snapshotOf(charId, st, now, true);
    putDefense(this.deps.sqlite, snap, now + PVP_DEFENSE_LOCK_MS, now);
    return snap;
  }

  // ---- ghép ----

  private refresh(charId: number, st: IdleCharState, rid: number): PvpOut {
    const now = this.now();
    const season = pvpSeasonOf(now);
    const row = ensureRating(this.deps.sqlite, season, charId, pvpDayOf(now));
    if (row.refreshAt > 0 && now - row.refreshAt < PVP_REFRESH_MS) return fail(rid, 'rate');
    this.deps.sqlite.prepare('UPDATE pvp_rating SET refresh_at = ?, refresh_n = refresh_n + 1 WHERE season = ? AND char_id = ?').run(now, season, charId);
    return ok(rid, { view: this.view(charId, st) });
  }

  /** Danh sách đối thủ gợi ý: người thật cùng/kề hạng gần nhất, thiếu thì thêm Phân Ảnh cho đủ. */
  private opponents(charId: number, st: IdleCharState, season: number, rating: number, refreshN: number): PvpOpponent[] {
    const seed = hashSeed('pvp-list', season, charId, refreshN);
    const real = defenseCandidates(this.deps.sqlite, charId)
      .map((s) => ({ s, r: peekRating(this.deps.sqlite, season, s.charId) }))
      .filter((c) => pvpEligible(rating, c.r))
      .sort((a, b) => Math.abs(a.r - rating) - Math.abs(b.r - rating) || hashSeed(seed, a.s.charId) - hashSeed(seed, b.s.charId))
      .slice(0, PVP_LIST_SIZE);
    const out: PvpOpponent[] = real.map(({ s, r }) => ({ id: s.charId, name: s.name, level: s.level, path: s.path, ...(s.model ? { model: s.model } : {}), lc: s.lc, rating: r, tier: pvpTier(r), ghost: false }));
    for (let k = 0; out.length < PVP_LIST_SIZE && k < PVP_GHOST_COUNT; k++) {
      const g = ghostSnapshot(st, k);
      const r = pvpGhostRating(rating, k);
      out.push({ id: ghostId(k), name: '', level: g.level, path: g.path, ...(g.model ? { model: g.model } : {}), lc: 0, rating: r, tier: pvpTier(r), ghost: true });
    }
    return out;
  }

  // ---- xem ----

  private view(charId: number, st: IdleCharState): PvpView {
    const now = this.now();
    const season = pvpSeasonOf(now);
    const gateOk = st.level >= this.minLevel;
    const row = ensureRating(this.deps.sqlite, season, charId, pvpDayOf(now));
    let def = getDefense(this.deps.sqlite, charId);
    if (gateOk && !def) {
      // Vào được Luận Đạo Đài là có phòng thủ ngay: bạn bè luôn tìm thấy nhau.
      this.setDefense(charId, st, now);
      def = getDefense(this.deps.sqlite, charId);
    }
    const pend = pendingClaim(this.deps.sqlite, charId, season);
    return {
      season,
      seasonEndsAt: pvpSeasonEnd(season),
      gate: { ok: gateOk, minLevel: this.minLevel },
      rating: row.rating,
      tier: pvpTier(row.rating),
      wins: row.wins,
      losses: row.losses,
      attemptsLeft: Math.max(0, PVP_DAILY_ATTEMPTS - row.attempts),
      defense: def ? { lockedUntil: def.lockedUntil, lc: def.snap.lc, ts: def.snap.ts } : null,
      opponents: gateOk ? this.opponents(charId, st, season, row.rating, row.refreshN) : [],
      canRefreshAt: row.refreshAt > 0 ? row.refreshAt + PVP_REFRESH_MS : 0,
      claim: pend ? claimView(pend) : null,
      now,
    };
  }

  private board(charId: number): PvpBoardRow[] {
    const season = pvpSeasonOf(this.now());
    return topBoard(this.deps.sqlite, season, PVP_BOARD_SIZE).map((r, i) => ({ rank: i + 1, name: r.name, rating: r.rating, tier: pvpTier(r.rating), wins: r.wins, losses: r.losses, mine: r.charId === charId }));
  }

  // ---- thưởng mùa ----

  private claim(charId: number, rid: number): PvpOut {
    const now = this.now();
    const pend = pendingClaim(this.deps.sqlite, charId, pvpSeasonOf(now));
    if (!pend) return fail(rid, 'nothing');
    const rw = pvpSeasonReward(pend.rating, pend.rank);
    const mats: Record<string, number> = {};
    if (rw.daoBai) mats[PVP_TOKEN_ID] = rw.daoBai;
    if (rw.ores) mats[PVP_SEASON_ORE] = rw.ores;
    const r = applyIdleDelta(this.deps.sqlite, charId, { ...(rw.linhThach ? { gold: rw.linhThach } : {}), mats }, 'season', idleKey.season(pend.season, charId), { now });
    if (!r.ok) return fail(rid, r.reason === 'dup' ? 'nothing' : 'internal');
    this.deps.onChanged?.(charId);
    const st = this.deps.loadState(charId);
    return ok(rid, st ? { view: this.view(charId, st) } : {});
  }

  // ---- trận ----

  private attack(charId: number, st: IdleCharState, oppId: number, rid: number): PvpOut {
    if (st.level < this.minLevel) return fail(rid, 'gate');
    if (oppId === charId) return fail(rid, 'opponent');
    const now = this.now();
    const last = this.lastAttack.get(charId) ?? 0;
    if (now - last < PVP_ATTACK_GAP_MS) return fail(rid, 'busy');
    const db = this.deps.sqlite;
    const season = pvpSeasonOf(now);
    const day = pvpDayOf(now);
    const me = ensureRating(db, season, charId, day);
    if (me.attempts >= PVP_DAILY_ATTEMPTS) return fail(rid, 'attempts');

    // Đối thủ: người thật (có phòng thủ, hạng kề) hoặc Phân Ảnh dựng từ cấp mình.
    const gi = ghostIndex(oppId);
    let oppSnap: PvpSnapshot;
    let oppRating: number;
    if (oppId < 0) {
      if (gi === null) return fail(rid, 'opponent');
      oppSnap = ghostSnapshot(st, gi);
      oppRating = pvpGhostRating(me.rating, gi);
    } else {
      const d = getDefense(db, oppId);
      if (!d) return fail(rid, 'opponent');
      oppRating = peekRating(db, season, oppId);
      if (!pvpEligible(me.rating, oppRating)) return fail(rid, 'opponent');
      oppSnap = d.snap;
    }
    this.lastAttack.set(charId, now);

    const att = this.snapshotOf(charId, st, now, false);
    const matchId = `pm:${season}:${charId}:${day}:${me.attempts + 1}`;
    const seed = this.seedOf(matchId, snapshotHash(att), snapshotHash(oppSnap));
    const t0 = performance.now();
    const r1 = simulate(seed, att.build, oppSnap.build);
    const r2 = simulate(hashSeed(seed, 'r2'), oppSnap.build, att.build);
    this.matches++;
    this.matchMs += performance.now() - t0;
    const rounds: PvpRound[] = [toRound(r1, false), toRound(r2, true)];
    const winner = pvpMatchWinner([
      { atk: r1.stats.hpFracA, def: r1.stats.hpFracB, atkWon: r1.winner === 'A' },
      { atk: r2.stats.hpFracB, def: r2.stats.hpFracA, atkWon: r2.winner === 'B' },
    ]);
    const won = winner === 'attacker';
    const ghost = oppId < 0;
    const delta = pvpDelta(me.rating, oppRating, won, ghost ? PVP_K_GHOST : undefined);
    const reward = pvpMatchReward(won, ghost, oppRating, me.rating);

    let applied = 0;
    let newRating = me.rating;
    try {
      db.transaction(() => {
        // Kiểm lại trong transaction: hai tin song song không vượt được số lượt.
        const cur = db.prepare('SELECT attempts, rating FROM pvp_rating WHERE season = ? AND char_id = ?').get(season, charId) as { attempts: number; rating: number };
        if (cur.attempts >= PVP_DAILY_ATTEMPTS) throw new Error('attempts');
        // Phân Ảnh không đưa Đạo Vị qua hết hạng Sơ: chống cày hạng bằng bot.
        const a = pvpApply(cur.rating, ghost && delta > 0 ? Math.min(delta, Math.max(0, PVP_TIER_BOUNDS[0] - 1 - cur.rating)) : delta);
        applied = a.applied;
        newRating = a.rating;
        db.prepare('INSERT INTO pvp_match (id, season, attacker, defender, seed, winner, rating_delta, ts) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(matchId, season, charId, oppId, seed, won ? 'attacker' : 'defender', applied, now);
        db.prepare(`UPDATE pvp_rating SET rating = ?, ${won ? 'wins = wins + 1' : 'losses = losses + 1'}, attempts = attempts + 1 WHERE season = ? AND char_id = ?`).run(newRating, season, charId);
        if (!ghost) {
          ensureRating(db, season, oppId, day);
          const d = pvpApply(peekRating(db, season, oppId), pvpDefenderDelta(applied));
          db.prepare('UPDATE pvp_rating SET rating = ? WHERE season = ? AND char_id = ?').run(d.rating, season, oppId);
        }
        const rr = applyIdleDelta(db, charId, reward.daoBai ? { mats: { [PVP_TOKEN_ID]: reward.daoBai } } : {}, 'pvp', idleKey.pvp(matchId, charId), { now, nested: true });
        if (!rr.ok) throw new Error(`reward:${rr.reason}`);
      })();
    } catch (e) {
      this.lastAttack.delete(charId);
      const m = String((e as Error).message);
      if (m === 'attempts') return fail(rid, 'attempts');
      log.error(`[pvp] trận ${matchId} lỗi:`, e);
      return fail(rid, m.includes('UNIQUE') ? 'busy' : 'internal');
    }

    const battle: PvpBattleMsg = {
      matchId,
      rounds,
      won,
      ratingDelta: applied,
      rating: newRating,
      reward,
      opp: { id: oppId, name: oppSnap.name, level: oppSnap.level, path: oppSnap.path, ...(oppSnap.model ? { model: oppSnap.model } : {}), ghost, tier: pvpTier(oppRating) },
      attemptsLeft: Math.max(0, PVP_DAILY_ATTEMPTS - (me.attempts + 1)),
    };
    return ok(rid, { battle, view: this.view(charId, st) });
  }

  /** Hạt HMAC-SHA256 khóa bí mật server (không đảo ngược, không đoán trước). */
  private seedOf(...parts: (string | number)[]): number {
    return createHmac('sha256', this.deps.secret).update(parts.join('|')).digest().readUInt32LE(0);
  }

  stats(): { matches: number; avgMs: number } {
    return { matches: this.matches, avgMs: this.matches ? this.matchMs / this.matches : 0 };
  }
}

function simulate(seed: number, a: IdleBuild, b: IdleBuild): IdleBattleResult {
  // Hệ số cân bằng Luận Đạo theo hướng tu/cấp/trang bị (ma trận 9×9 ngang lực chiến, `pnpm idle:pvp`).
  return simulateBattle({ seed, sideA: pvpBuild(a), sideB: { build: pvpBuild(b) }, marks: IDLE_MARK_RULES });
}

function toRound(r: IdleBattleResult, swapped: boolean): PvpRound {
  return { swapped, winner: r.winner, seconds: r.seconds, stats: r.stats, entities: r.entities, events: r.events };
}

function claimView(p: PendingClaim): PvpSeasonClaim {
  return { season: p.season, tier: pvpTier(p.rating), rank: p.rank, reward: pvpSeasonReward(p.rating, p.rank) };
}

/** Phân Ảnh thứ `k` dựng từ hồ sơ tham chiếu của (cấp người tấn công, k): xác định, không lưu. Tên rỗng (client hiện nhãn Phân Ảnh). */
export function ghostSnapshot(st: IdleCharState, k: number): PvpSnapshot {
  const level = Math.max(1, Math.min(MAX_LEVEL, st.level + (GHOST_LEVEL_OFFSET[k] ?? 0)));
  // Phân Ảnh cuối (k = 4, +2 cấp) mang hình Lâm Thồn khi đủ cấp mở model; chiêu/chỉ số vẫn là Kiếm tu (chỉ khác model).
  const path = IDLE_PATHS[0];
  const lt = k === GHOST_LT_K && level >= IDLE_LT_UNLOCK_LEVEL;
  const build = refBuild(path, level, { q: 2, plus: 0 });
  return { v: PVP_SNAP_VERSION, charId: ghostId(k), name: '', path, ...(lt ? { model: IDLE_LT_MODEL } : {}), level, lc: 0, ts: 0, build: { ...build, id: `ghost_${k}`, ...(lt ? { model: IDLE_LT_MODEL } : {}) } };
}

