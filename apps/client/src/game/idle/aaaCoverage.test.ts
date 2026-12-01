// Bản VFX "AAA" (`?fxq=aaa`, mặc định TẮT, chờ người dùng duyệt): mọi chiêu Pháp Lệnh của game idle phải có timeline `<id>__aaa` đã đăng ký,
// để khi duyệt là bật được cho cả 10 hướng tu một lần. File sinh bằng `node tools/vfx-forge/aaa-pilot.mjs --all` (không sửa tay).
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

const eventsOf = (id: string): Ev[] => (FX_TIMELINE.get(id) as { events: Ev[] } | undefined)?.events ?? [];

describe('phủ VFX AAA (sau cờ ?fxq=aaa) cho game idle', () => {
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
      const want = base.some((e) => e.at === 'target') ? 'target' : base.some((e) => e.at === 'area') ? 'area' : 'self';
      // dư âm (vết mực) phải ở điểm neo; không lớp nào sau mốc trúng (t ≥ 0) được đặt ở người ra chiêu khi chiêu rơi nơi khác
      for (const e of added.filter((x) => x.type === 'decal')) expect(e.at, id + ': dư âm').toBe(want);
      if (want !== 'self') expect(added.filter((e) => (e.t ?? 0) >= 0 && e.at === 'self').length, id + ': lớp va chạm ở người ra chiêu').toBe(0);
    }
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
