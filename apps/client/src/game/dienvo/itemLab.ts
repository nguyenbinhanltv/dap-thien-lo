// Mô-đun Vật phẩm của Diễn Võ Trường (DV2-5b): Mặc thử, so DPS bằng trận Hình nộm 30 s, Luyện Bảo mô phỏng N lần, bấm thử rơi.
// Logic thuần, không React, CHỈ GỌI công thức thật (không sửa `packages/shared`/`packages/content`), chạy cục bộ ở client trong phòng tập:
//   - nhân vật mẫu = build tham chiếu của `pnpm idle:balance` (`refBuild`: 8 ô cùng phẩm/cường hóa/cấp Đồ Phổ, khí giai = cấp nhân vật);
//   - chỉ số `statBlockFromItems` (qua `refBuild`), DPS/EHP/Lực chiến `lcOf` (DPS = 30 s vào bù nhìn chuẩn của `dpsRef`, idle-design mục 5);
//   - trận Hình nộm = đúng bù nhìn của `dpsRef` (HP rất lớn, không đánh, DEF 5 × cấp), có thể đặt HP hữu hạn để đo thời gian giết;
//   - Luyện Bảo = `pickForgeQuality` (cùng phân phối `forgeQualityOdds`) với `makeRng(hạt giống)`, chi phí `forgeCost` mỗi lần rèn.
// Không gửi gì lên server, không ghi gì (trạng thái xem ở `LabBench`, không phải núm `tunables`).
import { IDLE_BLUEPRINTS } from '@dtl/content/idle';
import { refBuild, IDLE_MARK_RULES } from '@dtl/content/idle-build';
import { lcOf } from '@dtl/content/idle-measure';
import {
  IDLE_GEAR_SLOTS,
  MAX_LEVEL,
  forgeCost,
  forgeQualityOdds,
  makeRng,
  pickForgeQuality,
  simulateBattle,
  type GearItem,
  type IdleBlueprintDef,
  type IdleBuild,
  type Quality,
} from '@dtl/shared';
import { DV_PATHS, dvPathOf, type DvPath } from './scene';

const clampInt = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, Math.round(Number.isFinite(v) ? v : lo)));

// ---- nhân vật mẫu + mặc thử ----

/** Nhân vật mẫu của Mặc thử: hướng tu, cấp, bộ đồ đồng đều (như build tham chiếu của `idle:balance`). */
export interface TryModel {
  path: DvPath;
  /** Cấp nhân vật (= khí giai của bộ đồ đang mặc). */
  level: number;
  /** Cấp theo khí giai của món đang xem (bật mặc định: đổi món là đổi cấp). */
  follow: boolean;
  /** Phẩm, cường hóa, cấp Đồ Phổ của 8 món đang mặc (mặc định q2 +0 cấp 1 = mặc định của `idle:balance`). */
  q: Quality;
  plus: number;
  bpLv: number;
}

/** Bộ đồ mặc định hợp lý cho cấp = build tham chiếu của `pnpm idle:balance` (`--q=2 --plus=0 --bp=1`). */
export const REF_GEAR = { q: 2 as Quality, plus: 0, bpLv: 1 } as const;
/** Cường hóa tối đa trong mô hình trang bị (`enhanceMul`); idle không có bước cường hóa riêng, chỉ để đặt bộ đồ mẫu. */
export const PLUS_MAX = 10;

export const defaultModel = (): TryModel => ({ path: 'kiem_tu', level: 24, follow: true, ...REF_GEAR });

export function normModel(m: TryModel): TryModel {
  return {
    path: DV_PATHS.includes(m.path) ? m.path : 'kiem_tu',
    level: clampInt(m.level, 1, MAX_LEVEL),
    follow: !!m.follow,
    q: clampInt(m.q, 0, 5) as Quality,
    plus: clampInt(m.plus, 0, PLUS_MAX),
    bpLv: clampInt(m.bpLv, 1, 5),
  };
}

/** Nhân vật mẫu thật sự dùng: `follow` bật thì cấp = khí giai của món đang xem. */
export const effModel = (m: TryModel, ilvl: number): TryModel => (m.follow ? { ...m, level: clampInt(ilvl, 1, MAX_LEVEL) } : m);

/** 8 món đang mặc của nhân vật mẫu (đúng `uniformGear` của build tham chiếu). */
export function modelGear(m: TryModel): GearItem[] {
  return IDLE_GEAR_SLOTS.map((slot) => ({ slot, q: m.q, ilvl: m.level, bp: m.bpLv, plus: m.plus }));
}

/** Build trước (bộ đồ mẫu) và sau (thay món `it` vào đúng ô của nó). */
export function tryBuilds(m: TryModel, it: GearItem): { before: IdleBuild; after: IdleBuild; worn: GearItem } {
  const gear = modelGear(m);
  const worn = gear.find((g) => g.slot === it.slot) ?? gear[0]!;
  return {
    before: refBuild(dvPathOf(m.path), m.level, { items: gear }),
    after: refBuild(dvPathOf(m.path), m.level, { items: gear.map((g) => (g.slot === it.slot ? it : g)) }),
    worn,
  };
}

/** Một dòng của bảng trước/sau. `pct` = hiển thị phần trăm. */
export interface StatRow {
  key: 'atk' | 'def' | 'hp' | 'mp' | 'crit' | 'critMul' | 'cdr' | 'dmgPct' | 'dps' | 'ehp' | 'lc' | 'dmg';
  before: number;
  after: number;
  pct: boolean;
}

const STAT_KEYS = ['atk', 'def', 'hp', 'mp'] as const;

/** Bảng chỉ số trước/sau (chỉ số tĩnh của `statBlockFromItems`; không gồm DPS/EHP/LC, xem `tryPower`). */
export function tryStats(before: IdleBuild, after: IdleBuild): StatRow[] {
  const a = before.stats;
  const b = after.stats;
  return [
    ...STAT_KEYS.map((k): StatRow => ({ key: k, before: a[k], after: b[k], pct: false })),
    { key: 'crit', before: a.critChance, after: b.critChance, pct: true },
    { key: 'critMul', before: a.critMul, after: b.critMul, pct: true },
    { key: 'cdr', before: a.cdr, after: b.cdr, pct: true },
    { key: 'dmgPct', before: a.dmgPct, after: b.dmgPct, pct: true },
  ];
}

/** DPS (30 s vào bù nhìn chuẩn) / EHP / Lực chiến trước và sau: đúng `lcOf` của `pnpm idle:balance`. */
export function tryPower(before: IdleBuild, after: IdleBuild): StatRow[] {
  const a = lcOf(before);
  const b = lcOf(after);
  return [
    { key: 'dps', before: a.dps, after: b.dps, pct: false },
    { key: 'ehp', before: a.ehp, after: b.ehp, pct: false },
    { key: 'lc', before: a.lc, after: b.lc, pct: false },
  ];
}

/** Hướng thay đổi của một dòng: tăng (ngọc) / giảm (mực) / không đổi. */
export function trend(r: Pick<StatRow, 'before' | 'after'>): 'up' | 'down' | 'same' {
  const d = r.after - r.before;
  const eps = Math.max(1e-9, Math.abs(r.before) * 1e-6);
  return d > eps ? 'up' : d < -eps ? 'down' : 'same';
}

// ---- trận Hình nộm 30 s ----

export const DUEL_SEC = 30;
/** HP "vô tận" của bù nhìn chuẩn (`dpsRef`). */
export const DUMMY_HP_INF = 1e12;

export interface DuelResult {
  /** Sát thương mỗi giây trên thời lượng trận (giết sớm thì chia cho giây tới lúc giết). */
  dps: number;
  /** Tổng sát thương gây ra. */
  dmg: number;
  /** Giây tới lúc hình nộm gục; null = không gục trong `DUEL_SEC`. */
  killSec: number | null;
  seconds: number;
}

/**
 * Trận Hình nộm: build `b` đánh bù nhìn chuẩn của `dpsRef` (cùng cấp, DEF 5 × cấp, không đánh lại) trong `sec` giây với hạt giống `seed`.
 * `hp` = 0 → HP vô tận (khi đó với hạt 1 DPS trùng `dpsRef`/`lcOf`, tức cột DPS của `pnpm idle:balance`). Xác định theo (build, hạt, HP).
 */
export function dummyDuel(b: IdleBuild, seed: number, hp = 0, sec = DUEL_SEC): DuelResult {
  const dummy = { id: 'dummy', level: b.stats.level, hp: hp > 0 ? hp : DUMMY_HP_INF, atk: 0, def: 5 * b.stats.level, attackCd: 2 };
  const r = simulateBattle({ seed: seed >>> 0, maxSec: sec, sideA: b, sideB: { waves: [{ groups: [{ enemy: dummy, count: 1, row: 'front', arriveSec: 0 }] }] }, marks: IDLE_MARK_RULES, noEvents: true });
  const killed = hp > 0 && r.winner === 'A';
  const t = killed ? r.seconds : sec;
  return { dps: r.stats.dmgDealtA / Math.max(1e-6, t), dmg: r.stats.dmgDealtA, killSec: killed ? r.seconds : null, seconds: r.seconds };
}

/** So DPS: hai trận Hình nộm (trước/sau mặc thử), cùng hạt giống, cùng HP hình nộm. */
export function duelPair(m: TryModel, it: GearItem, seed: number, hp = 0): { before: DuelResult; after: DuelResult } {
  const { before, after } = tryBuilds(m, it);
  return { before: dummyDuel(before, seed, hp), after: dummyDuel(after, seed, hp) };
}

// ---- Luyện Bảo mô phỏng N lần ----

export const FORGE_NS = [100, 1000, 10000] as const;
export type ForgeN = (typeof FORGE_NS)[number];

export interface ForgeSim {
  bp: string;
  bpLv: number;
  level: number;
  n: number;
  seed: number;
  /** Số món mỗi phẩm (q0..q5). */
  counts: number[];
  /** Tỉ lệ lý thuyết (`forgeQualityOdds`) để so với tỉ lệ rút được. */
  odds: number[];
  /** Lần rèn đầu tiên (từ 1) ra phẩm ≥ q; 0 = chưa ra trong N lần. */
  firstAtLeast: number[];
  /** Phẩm cao nhất rèn được. */
  best: Quality;
  /** Chi phí MỖI lần rèn (`forgeCost` theo cấp nhân vật) và tổng N lần. */
  cost: { ore: number; linhThach: number };
  total: { ore: number; linhThach: number };
  /** Số lần rèn trung bình cho MỘT món phẩm ≥ q (= N / số món ≥ q; Infinity nếu chưa ra). */
  perAtLeast: number[];
  /** Thời gian lò cộng dồn (giây, `forgeSeconds` × N). */
  seconds: number;
  ore: string;
}

/** Rèn `n` lần Đồ Phổ `bp` ở cấp Đồ Phổ `bpLv`, nhân vật cấp `level`, hạt giống `seed`. Xác định; không đụng trạng thái nào. */
export function forgeSim(bp: IdleBlueprintDef, bpLv: number, level: number, n: number, seed: number): ForgeSim {
  const lv = clampInt(bpLv, 1, bp.maxLevel);
  const N = clampInt(n, 1, 100_000);
  const rng = makeRng(seed >>> 0);
  const nq = bp.qualityWeights.length;
  const counts = new Array<number>(nq).fill(0);
  const firstAtLeast = new Array<number>(nq).fill(0);
  let best = 0;
  for (let i = 1; i <= N; i++) {
    const q = pickForgeQuality(bp, lv, rng);
    counts[q]!++;
    if (q > best) best = q;
    for (let k = 0; k <= q; k++) if (!firstAtLeast[k]) firstAtLeast[k] = i;
  }
  const cost = forgeCost(bp, level);
  const perAtLeast = counts.map((_, q) => {
    const c = counts.slice(q).reduce((a, x) => a + x, 0);
    return c > 0 ? N / c : Number.POSITIVE_INFINITY;
  });
  return {
    bp: bp.id,
    bpLv: lv,
    level,
    n: N,
    seed: seed >>> 0,
    counts,
    odds: forgeQualityOdds(bp, lv),
    firstAtLeast,
    best: best as Quality,
    cost,
    total: { ore: cost.ore * N, linhThach: cost.linhThach * N },
    perAtLeast,
    seconds: bp.forgeSeconds * N,
    ore: bp.ore,
  };
}

export const bpOf = (id: string): IdleBlueprintDef | undefined => IDLE_BLUEPRINTS.find((b) => b.id === id);

// ---- bước "Vật phẩm" của Kiểm toàn bộ (DV2-6a) ----

/**
 * Số in ra bởi `pnpm idle:balance` cho CÙNG build (5/12/2026), cột LC · DPS · EHP (đổi công thức/dữ liệu cân bằng thì chạy lại và cập nhật):
 *   pnpm idle:balance --paths=kiem_tu --stage=ai_nk_3 --tiers=1 --level=24 --q=2 --plus=0 --bp=1 --n=1   → 13439   1468  19688
 *   pnpm idle:balance --paths=kiem_tu --stage=ai_nk_3 --tiers=1 --level=36 --q=3 --plus=2 --bp=2 --n=1   → 75769   5899 155721
 * Dòng hai là model Lâm Thồn (08/12: chỉ là hình, build Kiếm tu) nên khớp số của Kiếm tu cùng bộ đồ.
 */
export const ITEM_CHECK_REF: readonly { m: TryModel; lc: number; dps: number; ehp: number }[] = [
  { m: { path: 'kiem_tu', level: 24, follow: false, q: 2, plus: 0, bpLv: 1 }, lc: 13439, dps: 1468, ehp: 19688 },
  { m: { path: 'lam_thon', level: 36, follow: false, q: 3, plus: 2, bpLv: 2 }, lc: 75769, dps: 5899, ehp: 155721 },
];

/**
 * Bước Vật phẩm của Kiểm toàn bộ (thuần, không cần sân): Mặc thử build tham chiếu → LC/DPS/EHP khớp `idle:balance`; vũ khí q4 cùng khí giai vào Kiếm tu
 * cấp 24 → Công kích/DPS/LC tăng; So DPS hạt 1 → trước = DPS tham chiếu, sau lớn hơn; Luyện Bảo `dp_weapon_r3` N lần hai lượt cùng hạt → trùng nhau, tổng N.
 * Bản ngắn: build Kiếm tu, N = 1000; bản đủ: cả hai build, N = 10000. Trả mã hỏng ('' = qua).
 */
export function itemCheck(full: boolean): string {
  const refs = full ? ITEM_CHECK_REF : ITEM_CHECK_REF.slice(0, 1);
  for (const r of refs) {
    const { before, after } = tryBuilds(r.m, modelGear(r.m)[0]!);
    const p = tryPower(before, after);
    const got = (k: string): number => Math.round(p.find((x) => x.key === k)?.before ?? NaN);
    if (got('lc') !== r.lc || got('dps') !== r.dps || got('ehp') !== r.ehp) return `ref:${r.m.path}`;
  }
  const m = ITEM_CHECK_REF[0]!.m;
  const up: GearItem = { slot: 'weapon', q: 4, ilvl: m.level, bp: 1 };
  const t = tryBuilds(m, up);
  const ups = [...tryStats(t.before, t.after), ...tryPower(t.before, t.after)].filter((x) => ['atk', 'dps', 'lc'].includes(x.key));
  if (ups.length !== 3 || ups.some((x) => trend(x) !== 'up')) return 'tryon';
  const d = duelPair(m, up, 1);
  if (Math.round(d.before.dps) !== ITEM_CHECK_REF[0]!.dps || !(d.after.dps > d.before.dps)) return 'duel';
  const bp = bpOf('dp_weapon_r3');
  if (!bp) return 'forge:bp';
  const n = full ? 10000 : 1000;
  const a = forgeSim(bp, 1, m.level, n, 7);
  const b = forgeSim(bp, 1, m.level, n, 7);
  if (a.counts.reduce((s, x) => s + x, 0) !== n || a.counts.join() !== b.counts.join()) return 'forge';
  return '';
}

// ---- trạng thái xem của Mặc thử / So DPS / Luyện Bảo / ô xem trước ----

export interface LabView {
  model: TryModel;
  /** Hạt giống của trận Hình nộm (1 = hạt của `dpsRef`) và HP hình nộm (0 = vô tận). */
  duelSeed: number;
  duelHp: number;
  /** Số lần rèn và hạt giống của Luyện Bảo mô phỏng. */
  forgeN: ForgeN;
  forgeSeed: number;
  /** Ô xem trước 3D (góc dưới trái tấm giữa). Tắt = canvas 3D dừng vẽ khi đang ở mô-đun Vật phẩm. */
  preview: boolean;
}

export const defaultLab = (): LabView => ({ model: defaultModel(), duelSeed: 1, duelHp: 0, forgeN: 1000, forgeSeed: 738421, preview: true });

export function normLab(v: LabView): LabView {
  return {
    model: normModel(v.model),
    duelSeed: clampInt(v.duelSeed, 0, 0x7fffffff),
    duelHp: clampInt(v.duelHp, 0, 1e11),
    forgeN: (FORGE_NS as readonly number[]).includes(v.forgeN) ? v.forgeN : 1000,
    forgeSeed: clampInt(v.forgeSeed, 0, 0x7fffffff),
    preview: !!v.preview,
  };
}

/** Trạng thái xem của Mặc thử/Luyện Bảo (một bản cho cả trang). Không ghi gì, không phải núm. */
export class LabBench {
  private v: LabView;
  private readonly subs = new Set<() => void>();
  constructor(v: LabView = defaultLab()) {
    this.v = normLab(v);
  }
  get = (): LabView => this.v;
  on = (f: () => void): (() => void) => {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  };
  set(p: Partial<Omit<LabView, 'model'>> & { model?: Partial<TryModel> }): void {
    const n = normLab({ ...this.v, ...p, model: { ...this.v.model, ...p.model } });
    if (JSON.stringify(n) === JSON.stringify(this.v)) return;
    this.v = n;
    for (const f of this.subs) f();
  }
}

let lab: LabBench | null = null;
export function labBench(): LabBench {
  return (lab ??= new LabBench());
}

/** Canvas 3D dừng vẽ: vỏ mở, đang ở mô-đun Vật phẩm và ô xem trước tắt. */
export const holdRender = (shown: boolean, mod: string, preview: boolean): boolean => shown && mod === 'item' && !preview;
