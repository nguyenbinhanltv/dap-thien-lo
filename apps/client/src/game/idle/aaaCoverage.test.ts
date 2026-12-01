// Bản VFX "AAA" (MẶC ĐỊNH BẬT từ 01/12, `?fxq=0` lùi): mọi chiêu Pháp Lệnh của game idle phải có timeline `<id>__aaa` đã đăng ký,
// không thì chiêu đó lặng lẽ rơi về bản `__sh` và lệch nhịp với các chiêu khác. File sinh bằng `node tools/vfx-forge/aaa-pilot.mjs --all` (không sửa tay).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FX_TIMELINE } from '@dtl/content';

const ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));

interface Ev {
  type: string;
  at?: string;
  t?: number;
  ms?: number;
  shape?: string;
}

function idleSkills(): string[] {
  const out = new Set<string>();
  const tactics = JSON.parse(readFileSync(`${ROOT}packages/content/data/idle/tactics.json`, 'utf8')) as { ult?: { skill: string }; rules: { skill: string }[] }[];
  for (const t of tactics) {
    if (t.ult) out.add(t.ult.skill);
    for (const r of t.rules) out.add(r.skill);
  }
  return [...out].sort();
}

/** Chiêu thí điểm của -369 (công thức cũ, đang chờ người dùng duyệt nên giữ nguyên từng byte): luôn có khung va chạm dù hình đặt quanh mình. */
const PILOT_STRIKE = new Set(['skl_thien_kiem_vu']);
/** 5 chiêu thí điểm (công thức cũ của -369, giữ nguyên chờ duyệt): không áp các luật neo mới. */
const PILOT = new Set(['skl_kiem_khi_tram', 'skl_phi_kiem_truy_hon', 'skl_thien_kiem_vu', 'skl_loi_an_kich', 'skl_phich_lich']);

/** Cùng luật với `aheadOf` của trình sinh: từ mốc trúng trở đi có ≥ 3 sự kiện ở `ahead`, hoặc chúng chiếm ≥ 30% số sự kiện neo self/ahead. */
function aheadStrike(base: Ev[]): boolean {
  const live = base.filter((e) => (e.t ?? 0) >= -0.05 && (e.at === 'ahead' || e.at === 'self'));
  const n = live.filter((e) => e.at === 'ahead').length;
  return n > 0 && (n >= 3 || n >= live.length * 0.3);
}

const eventsOf = (id: string): Ev[] => (FX_TIMELINE.get(id) as { events: Ev[] } | undefined)?.events ?? [];

describe('phủ VFX AAA (mặc định, ?fxq=0 lùi) cho game idle', () => {
  const skills = idleSkills();

  it('mọi chiêu Pháp Lệnh có timeline __aaa đã đăng ký', () => {
    expect(skills.length).toBeGreaterThanOrEqual(49);
    for (const id of skills) expect(FX_TIMELINE.has(id + '__aaa'), id).toBe(true);
  });

  it('bản __aaa chỉ THÊM lớp lên bản đang dùng (__sh nếu có, không thì bản gốc): không bỏ sự kiện nào', () => {
    for (const id of skills) {
      const base = eventsOf(FX_TIMELINE.has(id + '__sh') ? id + '__sh' : id);
      const aaa = eventsOf(id + '__aaa');
      expect(aaa.length, id).toBeGreaterThan(base.length);
      // có pha tụ lực neo tay (sự kiện trước mốc trúng đặt ở người ra chiêu) và dư âm trên đất
      expect(aaa.some((e) => (e.t ?? 0) < 0 && e.at === 'self'), id + ': tụ lực').toBe(true);
      expect(aaa.some((e) => e.type === 'decal'), id + ': dư âm').toBe(true);
    }
  });

  it('lớp va chạm/dư âm thêm vào nằm đúng nơi chiêu rơi: mục tiêu → vùng → quanh mình (theo bản gốc), tụ lực luôn ở người ra chiêu', () => {
    for (const id of skills) {
      if (PILOT_STRIKE.has(id)) continue;
      const base = eventsOf(FX_TIMELINE.has(id + '__sh') ? id + '__sh' : id);
      const added = eventsOf(id + '__aaa').slice(base.length + (base.some((e) => e.at === 'target') && !base.some((e) => e.type === 'impact') ? 1 : 0));
      const want = base.some((e) => e.at === 'target') ? 'ground' : base.some((e) => e.at === 'area') ? 'area' : aheadStrike(base) ? 'ahead' : 'self';
      // dư âm (vết mực) phải ở điểm neo; không lớp nào sau mốc trúng (t ≥ 0) được đặt ở người ra chiêu khi chiêu rơi nơi khác
      // vết mực luôn bị `decal()` ép sát đất nên neo `target` (công thức kiếm dùng chung với bản thí điểm) cũng là chân mục tiêu
      for (const e of added.filter((x) => x.type === 'decal')) expect(want === 'ground' ? ['ground', 'target'] : [want], id + ': dư âm').toContain(e.at);
      if (want !== 'self') expect(added.filter((e) => (e.t ?? 0) >= 0 && e.at === 'self').length, id + ': lớp va chạm ở người ra chiêu').toBe(0);
    }
  });

  it('hình nằm đất/mọc từ đất của lớp thêm vào nằm SÁT ĐẤT (neo ground/area, hoặc self trừ chiều cao ngực), không lơ lửng ngang ngực', () => {
    const GROUND = new Set(['crack_radial', 'rune_ring2', 'lotus_bloom', 'shock_cone', 'rock_spire', 'seal_block', 'rift_line', 'blade_stuck']);
    for (const id of skills) {
      if (PILOT.has(id)) continue;
      const base = eventsOf(FX_TIMELINE.has(id + '__sh') ? id + '__sh' : id);
      const added = eventsOf(id + '__aaa').slice(base.length) as (Ev & { offset?: number[] })[];
      for (const e of added) {
        if (e.type !== 'mesh' || !GROUND.has(e.shape ?? '') || (e.t ?? 0) < -0.05) continue;
        const y = e.offset?.[1] ?? 0;
        if (e.at === 'self' || e.at === 'ahead') expect(y, `${id}: ${e.shape} ở ${e.at}`).toBeLessThan(-0.9);
        else {
          expect(['ground', 'area'], `${id}: ${e.shape} neo ${e.at}`).toContain(e.at);
          expect(Math.abs(y), `${id}: ${e.shape}`).toBeLessThan(0.3);
        }
      }
    }
  });

  it('lớp thêm vào bay tới `ahead` phải đặt move.ahead = 1,2 (bằng khoảng mặc định của điểm xuất phát), không thì mảnh văng phóng ~7 m ra trước', () => {
    let seen = 0;
    for (const id of skills) {
      const base = eventsOf(FX_TIMELINE.has(id + '__sh') ? id + '__sh' : id);
      const added = eventsOf(id + '__aaa').slice(base.length) as (Ev & { move?: { to?: string; ahead?: number } })[];
      for (const e of added) {
        if (e.move?.to !== 'ahead') continue;
        seen++;
        expect(e.move.ahead, `${id}: ${e.shape}`).toBe(1.2);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('khựng không vượt trần 80 ms; chiêu theo vùng và chiêu quanh mình không được thêm khung va chạm', () => {
    for (const id of skills) {
      const base = eventsOf(FX_TIMELINE.has(id + '__sh') ? id + '__sh' : id);
      const aaa = eventsOf(id + '__aaa');
      const onTarget = base.some((e) => e.at === 'target');
      if (onTarget) for (const e of aaa) if (e.type === 'hitstop') expect(e.ms, id).toBeLessThanOrEqual(80);
      if (!onTarget && !PILOT_STRIKE.has(id)) expect(aaa.filter((e) => e.type === 'impact').length, id).toBe(base.filter((e) => e.type === 'impact').length);
    }
  });
});
