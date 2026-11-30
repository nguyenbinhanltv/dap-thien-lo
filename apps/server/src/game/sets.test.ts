import { beforeAll, describe, expect, it } from 'vitest';
import { FORGE, ITEM, SETS } from '@dtl/content';

process.env.DB_FILE = ':memory:';

type Ch = InstanceType<typeof import('./character').Character>;
let Character: typeof import('./character').Character;

beforeAll(async () => {
  ({ Character } = await import('./character'));
});

let seq = 0;
function setup() {
  const acc = 950_000 + ++seq;
  const c: Ch = Character.create(acc, 'St' + acc, null, 'kim' as never);
  const count = (id: string) => c.inv.reduce((s, x) => s + (x && x.id === id ? x.n : 0), 0);
  return { c, count };
}

describe('dữ liệu bộ', () => {
  it('mười chín bộ, mỗi món trỏ đúng bộ, công thức chế bậc 1 chỉ ra món của bộ Lạc Kiếm', () => {
    expect(SETS.map((s) => s.id)).toEqual([
      'set_lac_kiem',
      'set_huyen_giap',
      'set_dan_tam',
      'set_han_giao',
      'set_liet_mach',
      'set_dia_giap',
      'set_phuc_mach',
      'set_kinh_quang',
      'set_van_kinh',
      'set_luu_ly',
      'set_tinh_khuyet',
      'set_co_thanh',
      'set_than_tang',
      'set_tran_khich',
      'set_tan_thiet',
      'set_tinh_dan_bao',
      'set_vo_danh_kiem',
      'set_dong_dinh',
      'set_gioi_tri_dan',
    ]);
    for (const s of SETS) for (const pid of s.pieces) expect(ITEM.get(pid)?.set).toBe(s.id);
    for (const f of FORGE.filter((x) => x.id.startsWith('frg_lk_'))) expect(ITEM.get(f.output)?.set).toBe('set_lac_kiem');
  });

});

describe('mặc bộ', () => {
  it('mặc 1 món chưa có thưởng, 2 món có chỉ số, đủ 4 món bật hiệu ứng Phi Kiếm', () => {
    const t = setup();
    t.c.level = 13;
    const set = SETS.find((s) => s.id === 'set_lac_kiem')!;
    const wear = (ids: string[]) => {
      t.c.tx('wear', null, (d) => {
        d.equip = {};
        for (const id of ids) d.addRolled(id, 12, 2);
        for (const id of ids) {
          const i = d.inv.findIndex((s) => s?.id === id);
          d.equip[ITEM.get(id)!.kind as 'robe'] = d.inv[i]!;
          d.inv[i] = null;
        }
        return true;
      });
      t.c.recalc();
    };
    wear(set.pieces.slice(0, 1));
    expect(t.c.stats.setFx.phiKiemExtra).toBe(0);
    wear(set.pieces.slice(0, 2));
    expect(t.c.stats.sets[0].n).toBe(2);
    expect(t.c.stats.setFx.phiKiemExtra).toBe(0);
    wear(set.pieces);
    expect(t.c.stats.setFx.phiKiemExtra).toBe(0.2);
  });
});
