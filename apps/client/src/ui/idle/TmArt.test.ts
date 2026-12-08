import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { IDLE_DATA } from './model';
import { chestArtId, modelArtId, pathArtId, playerPortraitId, pvpTierArtId, realmBadgeId, skillArtId } from './TmArt';

const ROOT = join(__dirname, '..', '..', '..', '..', '..');
const sheets = JSON.parse(readFileSync(join(ROOT, 'tools', 'icons', 'tm-sheets.json'), 'utf8')) as { tm: string[]; por: string[] };
const icons = (JSON.parse(readFileSync(join(ROOT, 'apps', 'client', 'public', 'assets', 'ui', 'icons.json'), 'utf8')) as { icons: Record<string, { s: string }> }).icons;
const has = (id: string, sheet: 'tm' | 'por'): boolean => sheets[sheet].includes(id) && icons[id]?.s === sheet;

describe('TmArt: mọi id hiển thị có ô trong tấm Thủy Mặc', () => {
  it('huy hiệu cảnh giới theo cấp (kẹp ở Dương Thực)', () => {
    expect(realmBadgeId(1)).toBe('realm_ngung_khi');
    for (let lv = 1; lv <= 300; lv += 7) expect(has(realmBadgeId(lv), 'tm'), String(lv)).toBe(true);
  });
  it('chiêu Thủy Mặc có khóa tm_*, chiêu khác không', () => {
    expect(skillArtId('skl_van_kiem_quy_tong')).toBe('tm_skl_van_kiem_quy_tong');
    expect(skillArtId('skl_kiem_anh_bo')).toBeUndefined();
    // ô của bộ chiêu Tuyệt Thức Quyết (gỡ 08/12) còn trong atlas đã dựng (không dựng lại nhị phân) nhưng không chiêu nào trỏ tới
    const GONE = new Set(['tm_skl_ho_phong_hoan_vu', 'tm_skl_ngung_than_an', 'tm_skl_mai_hoa_phong_an', 'tm_skl_co_chi_tran_the']);
    for (const id of sheets.tm.filter((x) => x.startsWith('tm_skl_'))) expect(skillArtId(id.slice(3))).toBe(GONE.has(id) ? undefined : id);
  });
  it('Hướng Tu, Đạo Vị, rương, chân dung người chơi', () => {
    expect(has(pathArtId('kiem_tu'), 'tm')).toBe(true);
    for (const m of [undefined, 'kiem_tu', 'lam_thon']) {
      expect(has(modelArtId(m), 'tm')).toBe(true);
      expect(has(playerPortraitId(m), 'por')).toBe(true);
    }
    expect(modelArtId('lam_thon')).not.toBe(modelArtId(undefined));
    expect(playerPortraitId('lam_thon')).not.toBe(playerPortraitId('kiem_tu'));
    for (const t of ['so', 'trung', 'cao', 'dai_thanh', 'tong_su']) expect(has(pvpTierArtId(t), 'tm')).toBe(true);
    for (const n of [0, 1, 2, 3, 9]) expect(has(chestArtId(n), 'tm')).toBe(true);
  });
  it('mọi Ải Chủ (quái `enemy`) và mọi Khoáng có tranh', () => {
    for (const b of IDLE_DATA.bosses) expect(has(b.enemy, 'por'), b.id).toBe(true);
    for (const o of IDLE_DATA.ores) expect(has(o.id, 'tm'), o.id).toBe(true);
  });
});
