// Tông Môn Ải Chủ + Nhật Ải Chủ (P7-5). Server quyết định mọi thứ: dựng build từ DB, chạy `simulateBattle` với boss theo cảnh giới của người đánh,
// rồi trong MỘT transaction ghi lượt (UNIQUE), cộng máu chung bằng `UPDATE total = total + ?`, trừ đan và trả thưởng qua `applyIdleDelta` (ledger + khóa idempotency).
// Tuần tính lười theo giờ server (không cron). Không biết Colyseus: nhận tin đã qua `parseSectMsg`.
import { randomBytes } from 'node:crypto';
import type Database from 'better-sqlite3';
import {
  SECT_BOARD_SIZE,
  SECT_BOSS_HP,
  SECT_C,
  SECT_DAILY_ATTEMPTS,
  SECT_GAP_MS,
  SECT_KILL_MIN_ATTEMPTS,
  SECT_MIN_LEVEL,
  SECT_WEEK_MIN_ATTEMPTS,
  applyPills,
  dayBossReward,
  hashSeed,
  makeRng,
  pillsValid,
  realmOfLevel,
  sectAttemptReward,
  sectBossOfWeek,
  sectDayOf,
  sectKillReward,
  sectMilli,
  sectTargetMilli,
  sectWeekEnd,
  sectWeekOf,
  sectWeekReward,
  type IdleCharState,
  type IdleData,
  type SectBattleMsg,
  type SectBoardRow,
  type SectClientMsg,
  type SectErr,
  type SectReward,
  type SectRes,
  type SectView,
} from '@dtl/shared';
import { buildOfState } from '@dtl/content/idle-build';
import { runSect } from '@dtl/content/idle-sect';
import { log } from '../log';
import { applyIdleDelta, idleKey } from '../idledb/store';

export interface SectDeps {
  sqlite: Database.Database;
  data: IdleData;
  loadState: (charId: number) => IdleCharState | null;
  secret?: string;
  now?: () => number;
  /** Gọi sau khi đổi Linh Thạch/vật phẩm ngoài phiên idle: phiên nạp lại từ DB. */
  onChanged?: (charId: number) => void;
}
export interface SectOut {
  res: SectRes;
  view?: SectView;
  battle?: SectBattleMsg;
  board?: SectBoardRow[];
}

const fail = (reqId: number, err: SectErr): SectOut => ({ res: { reqId, ok: false, err } });
const ok = (reqId: number, extra: Omit<SectOut, 'res'> = {}): SectOut => ({ res: { reqId, ok: true }, ...extra });
const ACTIVE_WINDOW_MS = 14 * 86_400_000;
const SEEN_TTL_MS = 30_000;

class Rollback extends Error {
  constructor(readonly code: SectErr) {
    super(code);
  }
}

interface HitRow {
  score: number;
  attempts: number;
  kill_claimed: number;
  week_claimed: number;
}

export class SectService {
  private readonly now: () => number;
  private readonly secret: string;
  private readonly lastHit = new Map<number, number>();
  private readonly seen = new Map<string, { out: SectOut; at: number }>();
  battles = 0;

  constructor(private readonly deps: SectDeps) {
    this.now = deps.now ?? Date.now;
    this.secret = deps.secret ?? randomBytes(16).toString('hex');
  }

  handle(charId: number, msg: SectClientMsg): SectOut {
    const key = `${charId}:${msg.t}:${msg.reqId}`;
    const cached = this.seen.get(key);
    if (cached && this.now() - cached.at < SEEN_TTL_MS) return cached.out;
    let out: SectOut;
    try {
      out = this.dispatch(charId, msg);
    } catch (e) {
      log.error(`[sect] ${msg.t} của nhân vật ${charId} lỗi:`, e);
      out = fail(msg.reqId, 'internal');
    }
    const transient = !out.res.ok && (out.res.err === 'busy' || out.res.err === 'internal');
    if (!transient && (msg.t === SECT_C.HIT || msg.t === SECT_C.DAY || msg.t === SECT_C.CLAIM)) {
      this.seen.set(key, { out, at: this.now() });
      if (this.seen.size > 512) this.seen.delete(this.seen.keys().next().value as string);
    }
    return out;
  }

  private dispatch(charId: number, msg: SectClientMsg): SectOut {
    const rid = msg.reqId;
    const st = this.deps.loadState(charId);
    if (!st) return fail(rid, 'internal');
    switch (msg.t) {
      case SECT_C.STATE:
        return ok(rid, { view: this.view(charId, st) });
      case SECT_C.BOARD:
        return ok(rid, { board: this.board(charId, this.week()) });
      case SECT_C.HIT:
        return this.hit(charId, st, rid, 'sect', msg.pills);
      case SECT_C.DAY:
        return this.hit(charId, st, rid, 'day', msg.pills);
      case SECT_C.CLAIM:
        return msg.what === 'kill' ? this.claimKill(charId, st, rid) : this.claimWeek(charId, st, rid);
    }
  }

  // ---- tuần / dữ liệu ----

  private week(): number {
    return sectWeekOf(this.now());
  }

  /** Tạo lười dòng tuần: số người hoạt động chốt MỘT lần khi tuần được tạo. */
  private ensureWeek(week: number): { total: number; target: number; nActive: number } {
    const db = this.deps.sqlite;
    const have = db.prepare('SELECT total, target, n_active FROM sect_week WHERE week = ?').get(week) as { total: number; target: number; n_active: number } | undefined;
    if (have) return { total: have.total, target: have.target, nActive: have.n_active };
    const now = this.now();
    const n = (db.prepare('SELECT COUNT(*) AS n FROM characters WHERE last_settle_ts >= ?').get(now - ACTIVE_WINDOW_MS) as { n: number }).n;
    db.prepare('INSERT OR IGNORE INTO sect_week (week, boss, target, total, n_active, created) VALUES (?, ?, ?, 0, ?, ?)').run(week, sectBossOfWeek(week), sectTargetMilli(n), n, now);
    const w = db.prepare('SELECT total, target, n_active FROM sect_week WHERE week = ?').get(week) as { total: number; target: number; n_active: number };
    return { total: w.total, target: w.target, nActive: w.n_active };
  }

  private hitRow(week: number, charId: number): HitRow {
    return (this.deps.sqlite.prepare('SELECT score, attempts, kill_claimed, week_claimed FROM sect_hit WHERE week = ? AND char_id = ?').get(week, charId) as HitRow | undefined) ?? { score: 0, attempts: 0, kill_claimed: 0, week_claimed: 0 };
  }

  /** Hạng trong tuần: điểm cao hơn xếp trước, hòa theo `char_id` nhỏ hơn (cùng thứ tự với bảng). `minAttempts` > 0 chỉ xếp người đủ lượt (thưởng cuối tuần). */
  private rankOf(week: number, charId: number, score: number, minAttempts = 0): number {
    if (score <= 0) return 0;
    const better = (this.deps.sqlite.prepare('SELECT COUNT(*) AS n FROM sect_hit WHERE week = ? AND attempts >= ? AND (score > ? OR (score = ? AND char_id < ?))').get(week, minAttempts, score, score, charId) as { n: number }).n;
    return better + 1;
  }

  private todayAttempts(week: number, charId: number, day: number): number {
    return (this.deps.sqlite.prepare('SELECT COUNT(*) AS n FROM sect_try WHERE week = ? AND char_id = ? AND day = ?').get(week, charId, day) as { n: number }).n;
  }

  private view(charId: number, st: IdleCharState): SectView {
    const now = this.now();
    const week = this.week();
    const day = sectDayOf(now);
    const w = this.ensureWeek(week);
    const me = this.hitRow(week, charId);
    const prev = this.deps.sqlite.prepare('SELECT week, score, attempts FROM sect_hit WHERE char_id = ? AND week < ? AND week_claimed = 0 AND attempts >= ? ORDER BY week DESC LIMIT 1').get(charId, week, SECT_WEEK_MIN_ATTEMPTS) as { week: number; score: number; attempts: number } | undefined;
    const dayDone = !!this.deps.sqlite.prepare('SELECT 1 FROM day_boss WHERE char_id = ? AND day = ?').get(charId, day);
    return {
      week,
      boss: sectBossOfWeek(week),
      weekEndsAt: sectWeekEnd(week),
      total: w.total,
      target: w.target,
      nActive: w.nActive,
      attemptsLeft: Math.max(0, SECT_DAILY_ATTEMPTS - this.todayAttempts(week, charId, day)),
      myScore: me.score,
      myAttempts: me.attempts,
      myRank: this.rankOf(week, charId, me.score),
      killReady: w.total >= w.target && me.attempts >= SECT_KILL_MIN_ATTEMPTS && !me.kill_claimed,
      killClaimed: !!me.kill_claimed,
      weekClaim: prev ? { week: prev.week, rank: this.rankOf(prev.week, charId, prev.score, SECT_WEEK_MIN_ATTEMPTS) } : null,
      dayDone,
      gate: { ok: st.level >= SECT_MIN_LEVEL, minLevel: SECT_MIN_LEVEL },
      now,
    };
  }

  private board(charId: number, week: number): SectBoardRow[] {
    const rows = this.deps.sqlite
      .prepare('SELECT h.char_id AS id, c.name AS name, h.score AS score, h.attempts AS attempts FROM sect_hit h JOIN characters c ON c.id = h.char_id WHERE h.week = ? ORDER BY h.score DESC, h.char_id ASC LIMIT ?')
      .all(week, SECT_BOARD_SIZE) as { id: number; name: string; score: number; attempts: number }[];
    return rows.map((r, i) => ({ rank: i + 1, name: r.name, score: r.score, attempts: r.attempts, mine: r.id === charId }));
  }

  // ---- thưởng ----

  private mats(r: SectReward, extra: Record<string, number> = {}): { gold?: number; mats: Record<string, number> } {
    const mats = { ...r.mats };
    for (const [k, v] of Object.entries(extra)) mats[k] = (mats[k] ?? 0) + v;
    return { ...(r.linhThach ? { gold: r.linhThach } : {}), mats };
  }

  private claimKill(charId: number, st: IdleCharState, rid: number): SectOut {
    const week = this.week();
    const w = this.ensureWeek(week);
    const me = this.hitRow(week, charId);
    if (w.total < w.target || me.attempts < SECT_KILL_MIN_ATTEMPTS || me.kill_claimed) return fail(rid, 'nothing');
    const db = this.deps.sqlite;
    try {
      db.transaction(() => {
        if (db.prepare('UPDATE sect_hit SET kill_claimed = 1 WHERE week = ? AND char_id = ? AND kill_claimed = 0').run(week, charId).changes === 0) throw new Rollback('nothing');
        const r = applyIdleDelta(db, charId, this.mats(sectKillReward(this.deps.data, st.level)), 'sectkill', idleKey.sectKill(week, charId), { now: this.now() });
        if (!r.ok) throw new Rollback(r.reason === 'dup' ? 'nothing' : 'internal');
      })();
    } catch (e) {
      return fail(rid, e instanceof Rollback ? e.code : 'internal');
    }
    this.deps.onChanged?.(charId);
    return ok(rid, { view: this.view(charId, st) });
  }

  private claimWeek(charId: number, st: IdleCharState, rid: number): SectOut {
    const db = this.deps.sqlite;
    const week = this.week();
    const prev = db.prepare('SELECT week, score, attempts FROM sect_hit WHERE char_id = ? AND week < ? AND week_claimed = 0 AND attempts >= ? ORDER BY week DESC LIMIT 1').get(charId, week, SECT_WEEK_MIN_ATTEMPTS) as { week: number; score: number; attempts: number } | undefined;
    if (!prev) return fail(rid, 'nothing');
    const n = (db.prepare('SELECT COUNT(*) AS n FROM sect_hit WHERE week = ? AND attempts >= ?').get(prev.week, SECT_WEEK_MIN_ATTEMPTS) as { n: number }).n;
    const rank = this.rankOf(prev.week, charId, prev.score, SECT_WEEK_MIN_ATTEMPTS);
    const rw = sectWeekReward(rank, n, prev.attempts);
    if (!rw) return fail(rid, 'nothing');
    try {
      db.transaction(() => {
        if (db.prepare('UPDATE sect_hit SET week_claimed = 1 WHERE week = ? AND char_id = ? AND week_claimed = 0').run(prev.week, charId).changes === 0) throw new Rollback('nothing');
        const r = applyIdleDelta(db, charId, this.mats(rw), 'sectweek', idleKey.sectWeek(prev.week, charId), { now: this.now() });
        if (!r.ok) throw new Rollback(r.reason === 'dup' ? 'nothing' : 'internal');
      })();
    } catch (e) {
      return fail(rid, e instanceof Rollback ? e.code : 'internal');
    }
    this.deps.onChanged?.(charId);
    return ok(rid, { view: this.view(charId, st) });
  }

  // ---- trận ----

  private hit(charId: number, st: IdleCharState, rid: number, kind: 'sect' | 'day', pills?: string[]): SectOut {
    if (st.level < SECT_MIN_LEVEL) return fail(rid, 'gate');
    if (pillsValid(st, pills) !== 'ok') return fail(rid, 'no_pill');
    const now = this.now();
    const gap = now - (this.lastHit.get(charId) ?? 0);
    if (gap >= 0 && gap < SECT_GAP_MS) return fail(rid, 'busy');
    const db = this.deps.sqlite;
    const week = this.week();
    const day = sectDayOf(now);
    this.ensureWeek(week);
    // Kiểm sớm để khỏi chạy mô phỏng thừa; kiểm lại trong transaction (UNIQUE) cho trường hợp hai lượt đồng thời.
    if (kind === 'sect' && this.todayAttempts(week, charId, day) >= SECT_DAILY_ATTEMPTS) return fail(rid, 'attempts');
    if (kind === 'day' && db.prepare('SELECT 1 FROM day_boss WHERE char_id = ? AND day = ?').get(charId, day)) return fail(rid, 'done');
    this.lastHit.set(charId, now);

    const n = kind === 'sect' ? this.todayAttempts(week, charId, day) + 1 : 1;
    const seed = hashSeed(this.secret, kind, week, charId, day, n);
    const build = applyPills({ ...buildOfState(st) }, pills);
    const run = runSect(build, st.level, seed, kind === 'day' ? dayHp(st.level) : undefined);
    if (!run) return fail(rid, 'internal');
    this.battles++;
    const { result, f } = run;
    const milli = sectMilli(f);
    const used: Record<string, number> = {};
    for (const p of pills ?? []) used[p] = -1;
    const reward = kind === 'sect' ? sectAttemptReward(this.deps.data, st.level) : dayBossReward(st.level, result.winner === 'A', makeRng(hashSeed(seed, 'shard'))());
    const delta = this.mats(reward, used);
    let echo: string[] = [];
    try {
      db.transaction(() => {
        if (kind === 'sect') {
          // PRIMARY KEY (week, char, day, n): hai lượt đồng thời cùng số thứ tự chỉ một cái qua.
          if (this.todayAttempts(week, charId, day) >= SECT_DAILY_ATTEMPTS) throw new Rollback('attempts');
          echo = (db.prepare('SELECT c.name AS name FROM sect_try t JOIN characters c ON c.id = t.char_id WHERE t.week = ? AND t.char_id != ? ORDER BY t.rowid DESC LIMIT 3').all(week, charId) as { name: string }[]).map((r) => r.name);
          db.prepare('INSERT INTO sect_try (week, char_id, day, n, milli) VALUES (?, ?, ?, ?, ?)').run(week, charId, day, n, milli);
          db.prepare('INSERT INTO sect_hit (week, char_id, score, attempts) VALUES (?, ?, ?, 1) ON CONFLICT (week, char_id) DO UPDATE SET score = score + excluded.score, attempts = attempts + 1').run(week, charId, milli);
          db.prepare('UPDATE sect_week SET total = total + ? WHERE week = ?').run(milli, week);
        } else {
          db.prepare('INSERT INTO day_boss (char_id, day, milli) VALUES (?, ?, ?)').run(charId, day, milli);
        }
        const r = applyIdleDelta(db, charId, delta, kind === 'sect' ? 'sect' : 'dayboss', kind === 'sect' ? idleKey.sect(week, charId, day, n) : idleKey.dayBoss(day, charId), { now });
        if (!r.ok) throw new Rollback(r.reason === 'dup' ? 'attempts' : r.reason === 'neg_mat' ? 'no_pill' : 'internal');
      })();
    } catch (e) {
      if (e instanceof Rollback) return fail(rid, e.code);
      // UNIQUE bị vi phạm (lượt đồng thời): coi như hết lượt.
      if (e instanceof Error && /UNIQUE|PRIMARY KEY/i.test(e.message)) return fail(rid, kind === 'sect' ? 'attempts' : 'done');
      throw e;
    }
    this.deps.onChanged?.(charId);
    const battle: SectBattleMsg = { kind, boss: sectBossOfWeek(week), seed, winner: result.winner, seconds: result.seconds, f, score: milli, stats: result.stats, entities: result.entities, events: result.events, echo };
    return ok(rid, { view: this.view(charId, st), battle });
  }
}

/** Nhật Ải Chủ máu thấp hơn boss tuần (đánh một mình, thưởng nhỏ): ≈ 3% máu boss tuần của cảnh giới. */
function dayHp(level: number): number {
  return Math.round((SECT_BOSS_HP[Math.min(SECT_BOSS_HP.length - 1, realmOfLevel(level))] ?? 1e6) * 0.03);
}
