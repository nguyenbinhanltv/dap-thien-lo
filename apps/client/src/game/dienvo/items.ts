// Mô-đun Vật phẩm của Diễn Võ Trường (DV2-5a): lưới icon trang bị idle (ô × cảnh giới × phẩm chất) và thẻ món đồ dựng bằng công thức thật.
// Logic thuần, không React: trạng thái xem (`ItemBench`: mẫu, phẩm, khí giai, cấp Đồ Phổ, hạt giống, bộ, số món, cỡ icon, nền) — KHÔNG phải núm
// `tunables`, không ghi gì, không gọi server. Chỉ số qua `itemPoints` (packages/shared, như thẻ khí cụ của UI idle), phẩm rèn theo hạt giống qua
// `pickForgeQuality` + `makeRng`, bậc bộ qua `setStatuses` (mốc thật ở sets.json). UI ở ui/dienvo/items/.
import { GLOSSARY, ITEM_SYS, SETS, t } from '@dtl/content';
import { IDLE_BLUEPRINTS } from '@dtl/content/idle';
import { itemPoints } from '@dtl/content/idle-build';
import {
  IDLE_GEAR_SLOTS,
  IDLE_REALM_START,
  forgeQualityOdds,
  gearIconId,
  makeRng,
  pickForgeQuality,
  realmStartLevel,
  setStatuses,
  MAX_LEVEL,
  type GearItem,
  type IdleBlueprintDef,
  type Quality,
  type SetDef,
} from '@dtl/shared';
import { qualityId } from './library';
import { dvSelection, type DvSel } from './selection';

/** Ba cỡ icon = cỡ dùng thật của `GearIcon` trong UI idle: kết quả luyện 34 px, băng chuyền Luyện Bảo 40 px, thẻ khí cụ / Đồ Phổ Lục 48 px. */
export const ITEM_SIZES = { s: 34, m: 40, l: 48 } as const;
export type ItemSize = keyof typeof ITEM_SIZES;
export const ITEM_SIZE_KEYS = Object.keys(ITEM_SIZES) as ItemSize[];

export type ItemBg = 'light' | 'dark';
export type IdleSlot = (typeof IDLE_GEAR_SLOTS)[number];

/** Số phẩm chất (q0–q5, `ITEM_SYS.qualities`). */
export const QUALITIES: readonly Quality[] = ITEM_SYS.qualities.map((q) => q.id as Quality);
/** Số cảnh giới có Đồ Phổ (cột của lưới). */
export const BP_REALMS: readonly number[] = [...new Set(IDLE_BLUEPRINTS.map((b) => b.realm))].sort((a, b) => a - b);

const G = GLOSSARY as unknown as { realms: string[]; idle: { blueprints: Record<string, string> } };
export const realmLabel = (r: number): string => G.realms[r] ?? String(r);

export const bpById = (id: string): IdleBlueprintDef | undefined => IDLE_BLUEPRINTS.find((b) => b.id === id);
/** Đồ Phổ của một ô ở một cảnh giới (một ô lưới). */
export const bpAt = (slot: string, realm: number): IdleBlueprintDef | undefined => IDLE_BLUEPRINTS.find((b) => b.slot === slot && b.realm === realm);

/** Id icon atlas của mọi món trang bị idle (= id Đồ Phổ, ô `icons-idle`), theo thứ tự ô × cảnh giới. */
export function gearIconIds(): string[] {
  const out: string[] = [];
  for (const slot of IDLE_GEAR_SLOTS) for (const r of BP_REALMS) if (bpAt(slot, r)) out.push(bpAt(slot, r)!.id);
  return out;
}

/** Khoảng khí giai (ilvl) của một Đồ Phổ: từ cấp đầu cảnh giới của nó tới trước cảnh giới kế (icon `gearIconId` mới khớp Đồ Phổ). */
export function ilvlRange(bp: Pick<IdleBlueprintDef, 'realm'>): { min: number; max: number } {
  const min = realmStartLevel(bp.realm);
  const next = IDLE_REALM_START[bp.realm + 1];
  return { min, max: next !== undefined ? next - 1 : MAX_LEVEL };
}

/** Phẩm của thẻ: số cố định, hoặc `seed` = phẩm rút từ phân phối rèn thật với hạt giống. */
export type ItemQ = Quality | 'seed';

export interface ItemView {
  /** Id Đồ Phổ (mẫu). */
  bp: string;
  q: ItemQ;
  ilvl: number;
  /** Cấp Đồ Phổ (1..maxLevel). */
  bpLv: number;
  seed: number;
  /** Bộ trang bị đang xem ('' = không). */
  set: string;
  /** Số món của bộ đang mặc (0..số món của bộ). */
  pieces: number;
  size: ItemSize;
  bg: ItemBg;
  /** Lọc lưới: một ô hay mọi ô; một phẩm hay mọi phẩm. */
  slot: IdleSlot | 'all';
  qf: Quality | 'all';
}

const firstBp = IDLE_BLUEPRINTS[0]!;
export const defaultView = (): ItemView => ({
  bp: firstBp.id,
  q: 0,
  ilvl: ilvlRange(firstBp).min,
  bpLv: 1,
  seed: 738421,
  set: '',
  pieces: 0,
  size: 'l',
  bg: 'light',
  slot: 'all',
  qf: 'all',
});

/** Phẩm thật của thẻ (giải `seed`). */
export function cardQuality(v: Pick<ItemView, 'bp' | 'q' | 'bpLv' | 'seed'>): Quality {
  if (v.q !== 'seed') return v.q;
  const bp = bpById(v.bp);
  return bp ? pickForgeQuality(bp, v.bpLv, makeRng(v.seed >>> 0)) : 0;
}

/** Món trang bị (mô hình `GearItem` của idle) mà thẻ đang xem; người mặc cùng cấp với khí giai. */
export function cardItem(v: ItemView): GearItem {
  const bp = bpById(v.bp) ?? firstBp;
  return { slot: bp.slot, q: cardQuality(v), ilvl: v.ilvl, bp: v.bpLv };
}

/** Chỉ số của thẻ (công thức thật `itemPoints`, chỉ đọc) + icon khớp mẫu hay không. */
export function cardStats(v: ItemView): { atk: number; def: number; hp: number; mp: number; icon: string; iconOk: boolean } {
  const it = cardItem(v);
  const icon = gearIconId(it.slot, it.ilvl);
  return { ...itemPoints(it, it.ilvl), icon, iconOk: icon === v.bp };
}

/** Tỉ lệ từng phẩm khi rèn ở cấp Đồ Phổ đang xem (`forgeQualityOdds`). */
export function cardOdds(v: Pick<ItemView, 'bp' | 'bpLv'>): number[] {
  const bp = bpById(v.bp);
  return bp ? forgeQualityOdds(bp, v.bpLv) : [];
}

// ---- bộ trang bị ----

/** 0,035 → "3,5" (cùng cách ghi với tooltip bộ cũ). */
export const pctText = (v: number): string => String(Math.round(v * 1000) / 10).replace('.', ',');

type SetTier = SetDef['tiers'][number];
type SetLine = NonNullable<SetTier['lines']>[number];

function lineText(l: SetLine): string {
  const p = l.p === undefined ? '' : l.id === 'skill_dmg' ? t(`skill.${l.p}.name`) : t(`ui.element.${l.p}`);
  return t(`ui.affix.${l.id}`, { v: pctText(l.v), p });
}

/** Nội dung một bậc bộ: dòng chỉ số và/hoặc hiệu ứng combat, đã định dạng (giữ cách ghi của tooltip bộ: giây/mét không đổi sang %). */
export function tierText(tier: SetTier): string {
  const parts = (tier.lines ?? []).map(lineText);
  if (tier.fx) {
    const v = tier.fx === 'crit_slow' ? String(tier.v ?? 0) : tier.fx === 'dich_son' ? String(tier.v ?? 0).replace('.', ',') : pctText(tier.v ?? 0);
    const w = tier.fx === 'hoanh_kiem' ? String(tier.w ?? 0) : pctText(tier.w ?? 0);
    parts.push(t(`set.fx.${tier.fx}`, { v, w }));
  }
  return parts.join('; ');
}

export const setById = (id: string): SetDef | undefined => SETS.find((s) => s.id === id);

/** Các bậc của bộ với `n` món đang mặc: mốc thật (`tiers[].n`), bậc nào đã kích hoạt (`setStatuses`). */
export function setTiers(id: string, n: number): { n: number; text: string; on: boolean }[] {
  const set = setById(id);
  if (!set) return [];
  const worn = set.pieces.slice(0, Math.max(0, Math.min(n, set.pieces.length)));
  const active = new Set(setStatuses([set], worn)[0]?.active.map((x) => x.n) ?? []);
  return set.tiers.map((tr) => ({ n: tr.n, text: tierText(tr), on: active.has(tr.n) }));
}

// ---- trạng thái xem + đồng bộ với lựa chọn của Thư viện ----

const clampInt = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, Math.round(v)));

/** Chuẩn hóa: mẫu phải có, khí giai trong cảnh giới của mẫu, cấp Đồ Phổ trong 1..maxLevel, số món trong bộ. */
export function normView(v: ItemView): ItemView {
  const bp = bpById(v.bp) ?? firstBp;
  const r = ilvlRange(bp);
  const set = setById(v.set);
  return {
    ...v,
    bp: bp.id,
    q: v.q === 'seed' || QUALITIES.includes(v.q) ? v.q : 0,
    ilvl: clampInt(v.ilvl, r.min, r.max),
    bpLv: clampInt(v.bpLv, 1, bp.maxLevel),
    seed: clampInt(v.seed, 0, 0x7fffffff),
    set: set ? set.id : '',
    pieces: set ? clampInt(v.pieces, 0, set.pieces.length) : 0,
  };
}

/** Áp một lựa chọn của Thư viện lên trạng thái xem: Đồ Phổ → mẫu (khí giai về đầu cảnh giới), `q<n>` → phẩm, bộ → bộ (đủ món của mốc cao nhất). */
export function viewForSel(v: ItemView, s: DvSel | null): ItemView {
  if (!s || s.kind !== 'item') return v;
  const bp = bpById(s.id);
  if (bp) return bp.id === v.bp ? v : normView({ ...v, bp: bp.id, ilvl: ilvlRange(bp).min });
  const q = QUALITIES.find((x) => qualityId(x) === s.id);
  if (q !== undefined) return { ...v, q };
  const set = setById(s.id);
  if (set) return { ...v, set: set.id, pieces: Math.max(...set.tiers.map((x) => x.n)) };
  return v;
}

/** Trạng thái xem của mô-đun Vật phẩm (một bản cho cả trang): lưới và Thanh tra cùng đọc/ghi; theo `dvSelection` khi chọn món ở Thư viện. */
export class ItemBench {
  private v: ItemView;
  private readonly subs = new Set<() => void>();
  private off: (() => void) | null = null;
  constructor(v: ItemView = defaultView()) {
    this.v = normView(v);
  }
  get = (): ItemView => this.v;
  on = (f: () => void): (() => void) => {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  };
  set(p: Partial<ItemView>): void {
    const n = normView({ ...this.v, ...p });
    if (JSON.stringify(n) === JSON.stringify(this.v)) return;
    this.v = n;
    for (const f of this.subs) f();
  }
  /** Theo dõi lựa chọn (áp lựa chọn hiện có ngay). Gọi lại nhiều lần không gắn trùng. */
  follow(sel: typeof dvSelection = dvSelection): void {
    if (this.off) return;
    this.set(viewForSel(this.v, sel.get()));
    this.off = sel.on((s) => this.set(viewForSel(this.v, s)));
  }
}

let bench: ItemBench | null = null;
/** Bản chung của trang (lưới + Thanh tra), đã theo `dvSelection`. */
export function itemBench(): ItemBench {
  if (!bench) {
    bench = new ItemBench();
    bench.follow();
  }
  return bench;
}
