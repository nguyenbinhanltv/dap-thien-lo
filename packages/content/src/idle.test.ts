import { describe, expect, it } from 'vitest';
import { idleDataErrors, type IdleCtx, type IdleData } from '@dtl/shared';
import { GLOSSARY, METHOD_SKILLS, MONSTERS, PATHS, SKILLS } from './index';
import { IDLE_DATA } from './idle';

const keys = (o: Record<string, string>) => new Set(Object.keys(o));
const ctx: IdleCtx = {
  monsterIds: new Set(MONSTERS.map((m) => m.id)),
  skillIds: new Set([...SKILLS, ...METHOD_SKILLS].map((s) => s.id)),
  pathIds: new Set(PATHS.map((p) => p.id)),
  names: { ores: keys(GLOSSARY.idle.ores), blueprints: keys(GLOSSARY.idle.blueprints), stages: keys(GLOSSARY.idle.stages), bosses: keys(GLOSSARY.idle.bosses) },
};
const clone = (): IdleData => structuredClone(IDLE_DATA);

describe('idle: dữ liệu mẫu', () => {
  it('sạch lỗi', () => {
    expect(idleDataErrors(IDLE_DATA, ctx)).toEqual([]);
  });

  it('bắt khoáng thạch sai realm với Đồ Phổ', () => {
    const d = clone();
    d.blueprints[0]!.ore = 'kt_huyen_thiet';
    expect(idleDataErrors(d, ctx).join('\n')).toContain('thuộc realm 1');
  });

  it('bắt Ải thiếu Ải Chủ ở tầng cuối và tầng bội số 10', () => {
    const d = clone();
    d.stages[1]!.bosses = ['ac_kiem_khoi'];
    expect(idleDataErrors(d, ctx).join('\n')).toContain('tầng 10 (bội số 10) chưa có Ải Chủ');
    const d2 = clone();
    d2.stages[0]!.bosses = [];
    expect(idleDataErrors(d2, ctx).join('\n')).toContain('tầng cuối 20 chưa có Ải Chủ');
  });

  it('bắt tham chiếu hỏng: quái, chiêu, phần thưởng, requires', () => {
    const d = clone();
    d.stages[0]!.waves[0]!.groups[0]!.enemy = 'mon_khong_co';
    d.tactics[0]!.rules[0]!.skill = 'skl_khong_co';
    d.stages[0]!.reward.ores = { kt_khong_co: [1, 2] };
    d.stages[0]!.requires = 'ai_khong_co';
    const t = idleDataErrors(d, ctx).join('\n');
    for (const s of ['mon_khong_co', 'skl_khong_co', 'kt_khong_co', 'ai_khong_co']) expect(t).toContain(s);
  });

  it('bắt Ải Chủ: enrage ngoài khoảng, Đột Phá không ở bội số 10, cơ chế thiếu mốc', () => {
    const d = clone();
    d.bosses[0]!.enrageSec = 10;
    d.bosses[1]!.tier = 5;
    d.bosses[1]!.breakthrough = true;
    d.bosses[2]!.mechanics = [{ kind: 'heal', value: 0.1 }];
    const t = idleDataErrors(d, ctx).join('\n');
    expect(t).toContain('enrageSec');
    expect(t).toContain('Đột Phá phải ở tầng bội số 10');
    expect(t).toContain('cần atHpFrac hoặc atSec');
  });

  it('bắt Pháp Lệnh: khe trùng, điều kiện thiếu tham số', () => {
    const d = clone();
    d.tactics[0]!.rules[1]!.slot = 0;
    d.tactics[0]!.rules[2]!.when = { kind: 'mark_has' };
    d.tactics[1]!.rules[0]!.when = { kind: 'hp_below', n: 2 };
    const t = idleDataErrors(d, ctx).join('\n');
    expect(t).toContain('khe 0 trùng');
    expect(t).toContain('mark_has cần mark');
    expect(t).toContain('hp_below cần n');
  });

  it('bắt Đồ Phổ: levelShards sai độ dài, trọng số phẩm chất sai', () => {
    const d = clone();
    d.blueprints[0]!.levelShards = [1];
    d.blueprints[1]!.qualityWeights = [0, 0, 0, 0, 0, 0];
    const t = idleDataErrors(d, ctx).join('\n');
    expect(t).toContain('levelShards phải có');
    expect(t).toContain('qualityWeights');
  });

  it('thiếu tên glossary bị báo', () => {
    const d = clone();
    d.ores.push({ id: 'kt_moi', realm: 2, tier: 3, value: 30 });
    expect(idleDataErrors(d, ctx).join('\n')).toContain('kt_moi: thiếu tên trong glossary.idle');
  });
});
