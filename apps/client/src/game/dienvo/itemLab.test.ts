import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { IDLE_BLUEPRINTS } from '@dtl/content/idle';
import { refBuild } from '@dtl/content/idle-build';
import { dpsRef, lcOf } from '@dtl/content/idle-measure';
import { forgeCost, forgeQualityOdds, makeRng, pickForgeQuality, type GearItem } from '@dtl/shared';
import {
  LabBench,
  defaultLab,
  defaultModel,
  dummyDuel,
  duelPair,
  effModel,
  forgeSim,
  holdRender,
  modelGear,
  normModel,
  trend,
  tryBuilds,
  tryPower,
  tryStats,
  type TryModel,
} from './itemLab';

/**
 * Số in ra bởi `pnpm idle:balance` cho CÙNG build (5/12/2026), cột LC · DPS · EHP:
 *   pnpm idle:balance --paths=kiem_tu --stage=ai_nk_3 --tiers=1 --level=24 --q=2 --plus=0 --bp=1 --n=1   → 13439   1468  19688
 *   pnpm idle:balance --paths=tuyet_thuc --stage=ai_nk_3 --tiers=1 --level=36 --q=3 --plus=2 --bp=2 --n=1 → 77706   6204 155721
 * Đổi công thức/dữ liệu cân bằng thì chạy lại hai lệnh trên và cập nhật bảng này (đó là chủ ý: Mặc thử phải khớp công cụ cân bằng).
 */
const BALANCE: { m: TryModel; lc: number; dps: number; ehp: number }[] = [
  { m: { path: 'kiem_tu', level: 24, follow: false, q: 2, plus: 0, bpLv: 1 }, lc: 13439, dps: 1468, ehp: 19688 },
  { m: { path: 'tuyet_thuc', level: 36, follow: false, q: 3, plus: 2, bpLv: 2 }, lc: 77706, dps: 6204, ehp: 155721 },
];

const bp = (id: string) => IDLE_BLUEPRINTS.find((b) => b.id === id)!;

describe('Mặc thử (DV2-5b): nhân vật mẫu = build tham chiếu của idle:balance', () => {
  it('bộ đồ mẫu = 8 ô cùng phẩm/cường hóa/cấp Đồ Phổ, khí giai = cấp; build trước = refBuild(path, level, RefGear)', () => {
    for (const { m } of BALANCE) {
      const gear = modelGear(m);
      expect(gear).toHaveLength(8);
      for (const g of gear) expect(g).toMatchObject({ q: m.q, ilvl: m.level, bp: m.bpLv, plus: m.plus });
      const { before } = tryBuilds(m, gear[0]!);
      expect(before.stats).toEqual(refBuild(m.path, m.level, { q: m.q, plus: m.plus, bpLevel: m.bpLv }).stats);
    }
  });
  it('DPS / EHP / Lực chiến của build trước khớp đầu ra `pnpm idle:balance` cho cùng build', () => {
    for (const { m, lc, dps, ehp } of BALANCE) {
      const { before, after } = tryBuilds(m, modelGear(m)[0]!);
      const p = tryPower(before, after);
      const row = (k: string) => p.find((r) => r.key === k)!;
      expect(Math.round(row('lc').before)).toBe(lc);
      expect(Math.round(row('dps').before)).toBe(dps);
      expect(Math.round(row('ehp').before)).toBe(ehp);
      // mặc lại đúng món đang mặc: không đổi gì
      for (const r of p) expect(trend(r)).toBe('same');
      for (const r of tryStats(before, after)) expect(r.after).toBe(r.before);
    }
  });
  it('thay vũ khí phẩm cao hơn vào đúng ô: Công kích, DPS, Lực chiến tăng; ô khác giữ nguyên; phẩm thấp hơn thì giảm', () => {
    const m = BALANCE[0]!.m;
    const up: GearItem = { slot: 'weapon', q: 4, ilvl: 24, bp: 1 };
    const r = tryBuilds(m, up);
    expect(r.worn.slot).toBe('weapon');
    const s = tryStats(r.before, r.after);
    expect(trend(s.find((x) => x.key === 'atk')!)).toBe('up');
    const p = tryPower(r.before, r.after);
    expect(trend(p.find((x) => x.key === 'dps')!)).toBe('up');
    expect(trend(p.find((x) => x.key === 'lc')!)).toBe('up');
    const r0 = tryBuilds(m, { slot: 'weapon', q: 0, ilvl: 24, bp: 1 });
    const down = tryStats(r0.before, r0.after);
    expect(trend(down.find((x) => x.key === 'atk')!)).toBe('down');
  });
  it('cấp theo khí giai; chuẩn hóa nhân vật mẫu', () => {
    expect(effModel(defaultModel(), 31).level).toBe(31);
    expect(effModel({ ...defaultModel(), follow: false, level: 12 }, 31).level).toBe(12);
    expect(normModel({ path: 'x' as never, level: 999, follow: true, q: 9 as never, plus: -3, bpLv: 0 })).toEqual({ path: 'kiem_tu', level: 47, follow: true, q: 5, plus: 0, bpLv: 1 });
    expect(defaultModel()).toMatchObject({ q: 2, plus: 0, bpLv: 1 });
  });
});

describe('So DPS: trận Hình nộm 30 s (simulateBattle cục bộ)', () => {
  it('HP vô tận + hạt 1 = đúng DPS tham chiếu (`dpsRef`/`lcOf`), không gục', () => {
    for (const { m } of BALANCE) {
      const b = tryBuilds(m, modelGear(m)[0]!).before;
      const d = dummyDuel(b, 1);
      expect(d.dps).toBe(dpsRef(b));
      expect(d.dps).toBe(lcOf(b).dps);
      expect(d.killSec).toBeNull();
      expect(d.dmg).toBeCloseTo(d.dps * 30, 6);
    }
  });
  it('xác định theo hạt giống; hai trận trước/sau cùng hạt; HP hữu hạn thì báo thời gian giết', () => {
    const m = BALANCE[0]!.m;
    const it: GearItem = { slot: 'weapon', q: 5, ilvl: 24, bp: 3 };
    const a = duelPair(m, it, 77);
    expect(duelPair(m, it, 77)).toEqual(a);
    expect(a.after.dps).toBeGreaterThan(a.before.dps);
    const k = duelPair(m, it, 77, 20_000);
    expect(k.before.killSec).not.toBeNull();
    expect(k.after.killSec!).toBeLessThanOrEqual(k.before.killSec!);
    expect(k.before.killSec!).toBeLessThan(30);
  });
});

describe('Luyện Bảo mô phỏng N lần', () => {
  const b = bp('dp_weapon_r3');
  it('xác định theo hạt giống: cùng hạt → cùng kết quả; đúng chuỗi `pickForgeQuality` + `makeRng`', () => {
    const s = forgeSim(b, 2, 24, 1000, 738421);
    expect(forgeSim(b, 2, 24, 1000, 738421)).toEqual(s);
    const rng = makeRng(738421);
    const counts = new Array(6).fill(0);
    for (let i = 0; i < 1000; i++) counts[pickForgeQuality(b, 2, rng)]++;
    expect(s.counts).toEqual(counts);
    expect(s.counts.reduce((a, c) => a + c, 0)).toBe(1000);
    expect(forgeSim(b, 2, 24, 1000, 1).counts).not.toEqual(s.counts);
  });
  it('10000 lần bám tỉ lệ lý thuyết `forgeQualityOdds` (±2,5 điểm %), chi phí = `forgeCost` × N', () => {
    const s = forgeSim(b, 3, 26, 10000, 42);
    const odds = forgeQualityOdds(b, 3);
    expect(s.odds).toEqual(odds);
    s.counts.forEach((c, q) => expect(Math.abs(c / 10000 - odds[q]!)).toBeLessThan(0.025));
    const c = forgeCost(b, 26);
    expect(s.cost).toEqual(c);
    expect(s.total).toEqual({ ore: c.ore * 10000, linhThach: c.linhThach * 10000 });
    expect(s.seconds).toBe(b.forgeSeconds * 10000);
    // lần đầu ≥ q không giảm theo q; số lần TB cho một món ≥ q không giảm theo q
    for (let q = 1; q < 6; q++) {
      if (s.firstAtLeast[q]) expect(s.firstAtLeast[q]).toBeGreaterThanOrEqual(s.firstAtLeast[q - 1]!);
      expect(s.perAtLeast[q]!).toBeGreaterThanOrEqual(s.perAtLeast[q - 1]!);
    }
    expect(s.perAtLeast[0]).toBe(1);
    expect(s.firstAtLeast[0]).toBe(1);
  });
});

describe('trạng thái xem + dừng vẽ', () => {
  it('LabBench chuẩn hóa và báo đổi; N chỉ 100/1000/10000', () => {
    const lb = new LabBench();
    let n = 0;
    lb.on(() => n++);
    lb.set({ forgeN: 1000 });
    expect(n).toBe(0);
    lb.set({ forgeN: 123 as never });
    expect(lb.get().forgeN).toBe(1000);
    lb.set({ model: { level: 30, follow: false } });
    expect(lb.get().model).toMatchObject({ level: 30, follow: false, path: 'kiem_tu' });
    expect(n).toBe(1);
    expect(defaultLab().preview).toBe(true);
  });
  it('canvas dừng vẽ chỉ khi vỏ mở + mô-đun Vật phẩm + ô xem trước tắt', () => {
    expect(holdRender(true, 'item', false)).toBe(true);
    expect(holdRender(true, 'item', true)).toBe(false);
    expect(holdRender(false, 'item', false)).toBe(false);
    expect(holdRender(true, 'battle', false)).toBe(false);
  });
  it('không lời gọi mạng: logic + UI của DV2-5b không dùng fetch / XHR / WebSocket / room', () => {
    const files = ['./itemLab.ts', '../../ui/dienvo/items/TryOnPanel.tsx', '../../ui/dienvo/items/ItemsLab.tsx', '../../ui/dienvo/items/hooks.ts'];
    for (const f of files) {
      const src = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
      expect(src).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon|\.send\(|colyseus|\bapi\./);
    }
  });
});
