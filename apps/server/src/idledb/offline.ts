// Thu Hoạch offline (idle-design mục 8): khi đăng nhập, cộng thưởng cho thời gian vắng mặt bằng "hồ sơ cày" từ mô phỏng.
// Server quyết định: chỉ dùng giờ server (`now` do caller truyền = Date.now()), không bao giờ tin giờ client.
//   Δ = min(now − last_settle_ts, trần)   trần = offline_cap_h (8, nâng 12 bằng Tụ Linh Trận)
// Chống tua đồng hồ / nhân đôi:
//  - đồng hồ server lùi (now ≤ last_settle_ts): không cộng gì và KHÔNG kéo mốc lùi (đã lỡ thì chịu, không thưởng hai lần);
//  - mốc nằm xa trong tương lai (> 36 giờ, dữ liệu hỏng/đồng hồ nhảy): đặt lại mốc = now, không thưởng;
//  - cộng + dời mốc trong MỘT transaction với khóa `offline:<charId>:<last_settle_ts>` và so sánh-và-đặt mốc (`expectSettleTs`),
//    nên hai lần đăng nhập đồng thời hoặc gửi lại chỉ có một lần được tính;
//  - Δ < 60 s: không làm gì và không dời mốc (đăng nhập dồn dập không bào mòn thời gian, cũng không sinh dòng ledger rác).
import { hashSeed, makeRng, MAX_LEVEL, idleXpNeed, type IdleStageDef } from '@dtl/shared';
import { IDLE_STAGES } from '@dtl/content/idle';
import type Database from 'better-sqlite3';
import { applyIdleDelta, idleKey, type IdleDelta, type IdleFail } from './store';

export const OFFLINE_CAP_DEFAULT_H = 8;
export const OFFLINE_CAP_MAX_H = 12;
export const OFFLINE_MIN_SEC = 60;
/** Mốc lớn hơn `now` quá ngưỡng này (ms) coi là hỏng/đồng hồ nhảy. */
export const SETTLE_FUTURE_SLACK_MS = 36 * 3600_000;

/** Hồ sơ cày: kết quả của mô phỏng cho (Ải, Tầng, build) — IdleService (-333) cung cấp, có cache. */
export interface FarmProfile {
  stageId: string;
  tier: number;
  /** Chu kỳ một trận (giây, gồm thời gian chờ giữa trận). */
  cycleSec: number;
  /** Xác suất thắng 0..1. */
  winProb: number;
  /** Đã tự lùi về tầng thấp hơn vì xác suất thắng < 0,5 (mục 8). */
  fellBack?: boolean;
}

export interface FarmChar {
  charId: number;
  level: number;
  xp: number;
  path: string;
  /** `"<stageId>:<tier>"` hoặc ''. */
  farmStage: string;
}

export interface OfflineDeps {
  /** Dựng hồ sơ cày từ trạng thái nhân vật; null = chưa cày được (chưa chọn hướng tu/Ải). */
  profile(c: FarmChar): FarmProfile | null;
  stageById?: (id: string) => IdleStageDef | undefined;
  /** Hạt lấy mẫu thưởng; mặc định `hashSeed(charId, last)`. Server thật truyền hạt có khóa bí mật để người chơi không đoán/mài được kết quả. */
  seed?: (charId: number, last: number) => number;
}

export interface FarmGain {
  runs: number;
  wins: number;
  tuVi: number;
  linhThach: number;
  linhTran: number;
  ores: Record<string, number>;
  shards: Record<string, number>;
}

/** Cấp đầu mỗi đại cảnh giới (Ngưng Khí … Dương Thực); cấp cuối cảnh giới là cổng Đột Phá. */
export const IDLE_REALM_START = [1, 16, 20, 24, 28, 32, 36, 40, 44] as const;
/** Cấp bị chặn tới khi qua Ải Chủ Đột Phá (cuối đại cảnh giới), và cấp trần. */
export function levelGate(level: number): number {
  for (const s of IDLE_REALM_START) if (s - 1 >= level) return s - 1;
  return MAX_LEVEL;
}

/** Cộng Tu Vi, lên cấp tự động tới cổng; ở cổng thì Tu Vi dừng ở mức đầy. Chỉ làm tròn xuống số nguyên. */
export function addTuVi(level: number, xp: number, gain: number): { level: number; xp: number } {
  let lv = level;
  let x = xp + Math.floor(gain);
  const gate = levelGate(level);
  while (lv < gate && x >= idleXpNeed(lv)) {
    x -= idleXpNeed(lv);
    lv++;
  }
  if (lv >= gate) x = Math.min(x, idleXpNeed(lv));
  return { level: lv, xp: x };
}

/**
 * Lấy mẫu thưởng cho `seconds` giây cày. Xác định theo `seed`: cùng (seed, hồ sơ, giây) → cùng kết quả.
 * Lặp từng trận với RNG có hạt (≤ 43 200 vòng cho 12 giờ ở chu kỳ 1 s; thường vài trăm) nên không cần xấp xỉ.
 */
export function sampleFarm(stage: IdleStageDef, p: FarmProfile, seconds: number, seed: number): FarmGain {
  const out: FarmGain = { runs: 0, wins: 0, tuVi: 0, linhThach: 0, linhTran: 0, ores: {}, shards: {} };
  if (!Number.isFinite(p.cycleSec) || !Number.isFinite(p.winProb) || !Number.isFinite(p.tier) || !(seconds > 0)) return out;
  const winProb = Math.min(1, Math.max(0, p.winProb));
  // Sàn chu kỳ 1 s: chặn hồ sơ hỏng làm vòng lặp hàng chục triệu lần; tầng bị kẹp trong [1, stage.tiers].
  const cycle = Math.max(1, p.cycleSec);
  const tier = Math.min(Math.max(1, Math.floor(p.tier)), stage.tiers);
  const runs = Math.floor(seconds / cycle);
  const rng = makeRng(seed);
  const scale = Math.pow(stage.rewardGrowth, tier - 1);
  const r = stage.reward;
  let tuVi = 0;
  let linhThach = 0;
  let linhTran = 0;
  for (let i = 0; i < runs; i++) {
    if (!(rng() < winProb)) continue;
    out.wins++;
    tuVi += (r.tuVi ?? 0) * scale;
    linhThach += (r.linhThach ?? 0) * scale;
    linhTran += (r.linhTran ?? 0) * scale;
    for (const [id, [lo, hi]] of Object.entries(r.ores ?? {})) {
      const n = lo + Math.floor(rng() * (hi - lo + 1));
      if (n > 0) out.ores[id] = (out.ores[id] ?? 0) + n;
    }
    for (const [id, prob] of Object.entries(r.shards ?? {})) if (rng() < prob) out.shards[id] = (out.shards[id] ?? 0) + 1;
  }
  out.runs = runs;
  out.tuVi = Math.floor(tuVi);
  out.linhThach = Math.floor(linhThach);
  out.linhTran = Math.floor(linhTran);
  return out;
}

export type OfflineOutcome =
  | { kind: 'init'; anchored: number }
  | { kind: 'none'; why: 'clock_back' | 'short' | 'no_profile'; secs: number }
  | { kind: 'reanchor' }
  | { kind: 'settled'; secs: number; capped: boolean; profile: FarmProfile; gain: FarmGain; level: number; xp: number; reason: string }
  | { kind: 'error'; reason: IdleFail; detail?: string };

interface CharRow {
  id: number;
  level: number;
  xp: number;
  path: string;
  farm_stage: string;
  last_settle_ts: number;
  offline_cap_h: number;
}

/** Thu hoạch offline cho `charId` lúc `now` (ms, giờ server). An toàn khi gọi lặp/đồng thời. */
export function settleOffline(sqlite: Database.Database, charId: number, now: number, deps: OfflineDeps): OfflineOutcome {
  const row = sqlite.prepare('SELECT id, level, xp, path, farm_stage, last_settle_ts, offline_cap_h FROM characters WHERE id = ?').get(charId) as CharRow | undefined;
  if (!row) return { kind: 'error', reason: 'no_char' };
  const last = row.last_settle_ts;

  const fail = (r: { ok: false; reason: IdleFail; detail?: string }): OfflineOutcome => ({ kind: 'error', reason: r.reason, ...(r.detail ? { detail: r.detail } : {}) });

  // Lần đầu: đặt mốc, không thưởng (nhân vật mới/vừa reset không nhận "tiền vắng mặt" từ lúc tạo).
  if (last === 0) {
    const r = applyIdleDelta(sqlite, charId, { set: { last_settle_ts: now } }, 'offline:init', idleKey.offline(charId, 0), { now, expectSettleTs: 0 });
    // 'dup' = đã có người neo trước đó: coi như xong.
    if (!r.ok && r.reason !== 'dup' && r.reason !== 'stale') return fail(r);
    return { kind: 'init', anchored: now };
    // (dup/stale = đã có lần neo khác; lần gọi sau sẽ thấy mốc khác 0.)
  }
  if (last - now > SETTLE_FUTURE_SLACK_MS) {
    const r = applyIdleDelta(sqlite, charId, { set: { last_settle_ts: now } }, 'offline:reanchor', `${idleKey.offline(charId, last)}:reanchor`, { now, expectSettleTs: last });
    return r.ok || r.reason === 'dup' || r.reason === 'stale' ? { kind: 'reanchor' } : fail(r);
  }
  if (now <= last) return { kind: 'none', why: 'clock_back', secs: 0 };

  const capH = row.offline_cap_h >= OFFLINE_CAP_MAX_H ? OFFLINE_CAP_MAX_H : OFFLINE_CAP_DEFAULT_H;
  const away = Math.floor((now - last) / 1000);
  if (away < OFFLINE_MIN_SEC) return { kind: 'none', why: 'short', secs: away };
  const secs = Math.min(away, capH * 3600);

  const profile = deps.profile({ charId, level: row.level, xp: row.xp, path: row.path, farmStage: row.farm_stage });
  if (!profile) {
    // Chưa cày được: vẫn dời mốc để không tích Δ vô hạn khi người chơi chưa chọn hướng tu.
    const r = applyIdleDelta(sqlite, charId, { set: { last_settle_ts: now } }, 'offline:noprofile', idleKey.offline(charId, last), { now, expectSettleTs: last });
    return r.ok ? { kind: 'none', why: 'no_profile', secs } : r.reason === 'dup' || r.reason === 'stale' ? { kind: 'none', why: 'no_profile', secs } : fail(r);
  }
  const stage = (deps.stageById ?? ((id: string) => IDLE_STAGES.find((s) => s.id === id)))(profile.stageId);
  if (!stage) return { kind: 'error', reason: 'db', detail: `Ải không tồn tại: ${profile.stageId}` };

  // Báo cáo/kỷ lục dùng tầng đã kẹp (cùng quy tắc với sampleFarm).
  profile.tier = Math.min(Math.max(1, Math.floor(profile.tier)), stage.tiers);
  const gain = sampleFarm(stage, profile, secs, deps.seed ? deps.seed(charId, last) : hashSeed(charId, last));
  const lv = addTuVi(row.level, row.xp, gain.tuVi);
  const reason = `offline secs=${secs} stage=${profile.stageId}:${profile.tier} wins=${gain.wins}/${gain.runs}`;
  const mats: Record<string, number> = { ...gain.ores };
  if (gain.linhTran) mats['linh_tran'] = gain.linhTran;
  const delta: IdleDelta = {
    gold: gain.linhThach,
    mats,
    shards: gain.shards,
    xpLog: gain.tuVi,
    set: { last_settle_ts: now, level: lv.level, xp: lv.xp },
    ...(gain.wins > 0 ? { stageBest: { [profile.stageId]: profile.tier } } : {}),
    report: {
      v: 1,
      at: now,
      secs,
      capped: away > secs,
      capH,
      stageId: profile.stageId,
      tier: profile.tier,
      runs: gain.runs,
      wins: gain.wins,
      tuVi: gain.tuVi,
      linhThach: gain.linhThach,
      linhTran: gain.linhTran,
      ores: gain.ores,
      shards: gain.shards,
      levelFrom: row.level,
      levelTo: lv.level,
      ...(profile.fellBack ? { fellBack: true } : {}),
    },
  };
  const res = applyIdleDelta(sqlite, charId, delta, reason, idleKey.offline(charId, last), { now, expectSettleTs: last });
  if (!res.ok) return res.reason === 'dup' || res.reason === 'stale' ? { kind: 'none', why: 'short', secs: 0 } : fail(res);
  return { kind: 'settled', secs, capped: away > secs, profile, gain, level: lv.level, xp: lv.xp, reason };
}
