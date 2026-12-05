import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ITEM_SYS, SETS, t } from '@dtl/content';
import { IDLE_BLUEPRINTS } from '@dtl/content/idle';
import { IDLE_GEAR_SLOTS, gearIconId, itemPoints, makeRng, pickForgeQuality, realmStartLevel } from '@dtl/shared';
import {
  BP_REALMS,
  ITEM_SIZES,
  ItemBench,
  QUALITIES,
  bpById,
  cardItem,
  cardQuality,
  cardStats,
  defaultView,
  gearIconIds,
  ilvlRange,
  normView,
  setTiers,
  tierText,
  viewForSel,
} from './items';
import { dvSelection } from './selection';

/** Manifest atlas icon thật (json trong repo; tấm webp ở R2). */
const ATLAS = JSON.parse(fs.readFileSync(new URL('../../../public/assets/ui/icons.json', import.meta.url), 'utf8')) as { icons: Record<string, { s: string }> };

describe('Vật phẩm (DV2-5a): lưới icon trang bị', () => {
  it('đủ icon: 8 ô × 9 cảnh giới = 72 Đồ Phổ, mỗi id có ô trong tấm `idle` của icons.json (không thiếu)', () => {
    const ids = gearIconIds();
    expect(IDLE_GEAR_SLOTS.length).toBe(8);
    expect(BP_REALMS).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect(ids).toHaveLength(IDLE_BLUEPRINTS.length);
    expect(ids).toHaveLength(72);
    expect(new Set(ids).size).toBe(72);
    const missing = ids.filter((id) => ATLAS.icons[id]?.s !== 'idle');
    expect(missing).toEqual([]);
    // tấm `idle` không có ô thừa ngoài Đồ Phổ
    expect(Object.entries(ATLAS.icons).filter(([, c]) => c.s === 'idle').length).toBe(72);
  });
  it('icon của món ở khí giai đầu cảnh giới = đúng Đồ Phổ (`gearIconId`), khoảng khí giai không chồng nhau', () => {
    for (const b of IDLE_BLUEPRINTS) {
      const r = ilvlRange(b);
      expect(r.min).toBe(realmStartLevel(b.realm));
      expect(gearIconId(b.slot, r.min)).toBe(b.id);
      expect(gearIconId(b.slot, r.max)).toBe(b.id);
    }
  });
  it('ba cỡ = cỡ thật của GearIcon trong UI idle (34 / 40 / 48 px); sáu phẩm chất', () => {
    expect(ITEM_SIZES).toEqual({ s: 34, m: 40, l: 48 });
    expect(QUALITIES).toEqual(ITEM_SYS.qualities.map((q) => q.id));
    expect(QUALITIES).toHaveLength(6);
  });
});

describe('Vật phẩm: thẻ món đồ', () => {
  it('chỉ số = itemPoints thật (người mặc cùng cấp với khí giai), phẩm cao hơn thì mạnh hơn', () => {
    const v = normView({ ...defaultView(), bp: 'dp_weapon_r2', q: 3, ilvl: 22, bpLv: 2 });
    const it = cardItem(v);
    expect(it).toEqual({ slot: 'weapon', q: 3, ilvl: 22, bp: 2 });
    const s = cardStats(v);
    expect({ atk: s.atk, def: s.def, hp: s.hp, mp: s.mp }).toEqual(itemPoints(ITEM_SYS, it, 22));
    expect(s.icon).toBe('dp_weapon_r2');
    expect(s.iconOk).toBe(true);
    expect(s.atk).toBeGreaterThan(cardStats({ ...v, q: 0 }).atk);
  });
  it('phẩm "rèn theo hạt giống" = pickForgeQuality với makeRng(seed), xác định', () => {
    const bp = bpById('dp_robe_r1')!;
    for (const seed of [1, 42, 738421, 99999]) {
      const v = { ...defaultView(), bp: bp.id, q: 'seed' as const, bpLv: 3, seed };
      expect(cardQuality(v)).toBe(pickForgeQuality(bp, 3, makeRng(seed)));
      expect(cardQuality(v)).toBe(cardQuality(v));
    }
  });
  it('chuẩn hóa: khí giai kẹp trong cảnh giới của mẫu, cấp Đồ Phổ trong 1..maxLevel, mẫu lạ về mẫu đầu', () => {
    const v = normView({ ...defaultView(), bp: 'dp_ring_r1', ilvl: 99, bpLv: 40 });
    expect(v.ilvl).toBe(ilvlRange(bpById('dp_ring_r1')!).max);
    expect(v.bpLv).toBe(bpById('dp_ring_r1')!.maxLevel);
    expect(normView({ ...defaultView(), bp: 'khong_co' }).bp).toBe(IDLE_BLUEPRINTS[0]!.id);
  });
});

describe('Vật phẩm: bộ trang bị theo mốc thật của sets.json', () => {
  it('mốc lấy từ dữ liệu (không giả định 2/4/6): bậc bật đúng theo số món', () => {
    for (const s of SETS) {
      const top = Math.max(...s.tiers.map((x) => x.n));
      expect(setTiers(s.id, 0).every((x) => !x.on)).toBe(true);
      expect(setTiers(s.id, top).every((x) => x.on)).toBe(true);
      expect(setTiers(s.id, 0).map((x) => x.n)).toEqual(s.tiers.map((x) => x.n));
    }
    // Hàn Giao Lân: 3 món, mốc 2 và 3
    const hg = setTiers('set_han_giao', 2);
    expect(hg.map((x) => [x.n, x.on])).toEqual([
      [2, true],
      [3, false],
    ]);
  });
  it('chữ của bậc: dòng chỉ số (ui.affix.*) và hiệu ứng (set.fx.*) đã định dạng, không còn {v}', () => {
    const lk = SETS.find((s) => s.id === 'set_lac_kiem')!;
    expect(tierText(lk.tiers[0]!)).toBe(t('ui.affix.atk_pct', { v: '5', p: '' }));
    expect(tierText(lk.tiers[1]!)).toBe(t('set.fx.phi_kiem_extra', { v: '20', w: '0' }));
    for (const s of SETS) for (const tr of s.tiers) expect(tierText(tr)).not.toMatch(/\{[vwp]\}|^set\.fx|^ui\.affix/);
  });
});

describe('Vật phẩm: đồng bộ với lựa chọn của Thư viện', () => {
  it('Đồ Phổ → mẫu (khí giai về đầu cảnh giới), q<n> → phẩm, bộ → bộ đủ món mốc cao nhất; loại khác giữ nguyên', () => {
    const v0 = defaultView();
    const a = viewForSel(v0, { kind: 'item', id: 'dp_boots_r4' });
    expect([a.bp, a.ilvl]).toEqual(['dp_boots_r4', realmStartLevel(4)]);
    expect(viewForSel(v0, { kind: 'item', id: 'q4' }).q).toBe(4);
    const s = viewForSel(v0, { kind: 'item', id: 'set_liet_mach' });
    expect([s.set, s.pieces]).toEqual(['set_liet_mach', 4]);
    expect(viewForSel(v0, { kind: 'skill', id: 'x' })).toBe(v0);
  });
  it('ItemBench theo dvSelection hai chiều: chọn ở Thư viện → thẻ đổi mẫu; báo thay đổi một lần', () => {
    dvSelection.set(null);
    const b = new ItemBench();
    b.follow();
    let n = 0;
    b.on(() => n++);
    dvSelection.set({ kind: 'item', id: 'dp_jade_r3' });
    expect(b.get().bp).toBe('dp_jade_r3');
    expect(n).toBe(1);
    dvSelection.set({ kind: 'item', id: 'dp_jade_r3' });
    expect(n).toBe(1);
    b.set({ size: 's', bg: 'dark' });
    expect([b.get().size, b.get().bg]).toEqual(['s', 'dark']);
    dvSelection.set(null);
  });
});
