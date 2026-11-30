// Tông Môn Ải Chủ / Nhật Ải Chủ (P7-5): dựng trận boss tuần theo cảnh giới của người đánh + công cụ cân bằng `pnpm idle:sect`.
// v1 dùng lại mô hình/cơ chế Ải Chủ hiện có (Ải Chủ Đột Phá của cảnh giới), nhân máu theo bảng `SECT_BOSS_HP` để điểm = % máu boss mỗi lượt.
import fs from 'node:fs';
import { IDLE_PATHS, SECT_BOSS_HP, SECT_F_REF, SECT_MAX_SEC, realmOfLevel, simulateBattle, type IdleBattleResult, type IdleBuild, type IdleSideB, type Quality } from '@dtl/shared';
import { IDLE_BOSSES, IDLE_STAGES } from './idle';
import { bossBattle, IDLE_MARK_RULES, refBuild } from './idleBuild';

/** Ải Chủ Đột Phá của cảnh giới (không có thì Ải Chủ cuối của cảnh giới). */
function realmBoss(realm: number): { stage: string; tier: number } | null {
  const inRealm = IDLE_BOSSES.filter((b) => IDLE_STAGES.find((s) => s.id === b.stage)?.realm === realm);
  const b = inRealm.find((x) => x.breakthrough) ?? inRealm[inRealm.length - 1];
  return b ? { stage: b.stage, tier: b.tier } : null;
}

/** Boss dựng theo cấp người đánh; `hp` = máu thật dùng để tính % (SECT_BOSS_HP của cảnh giới, hoặc `hpOverride` khi đo). */
export function sectBattle(level: number, hpOverride?: number): { sideB: IdleSideB; hp: number } | null {
  const realm = realmOfLevel(level);
  const rb = realmBoss(realm);
  const bb = rb && bossBattle(rb.stage, rb.tier);
  const g = bb?.waves[0]?.groups[0];
  if (!bb || !g) return null;
  const hp = Math.max(1, Math.round(hpOverride ?? SECT_BOSS_HP[realm] ?? SECT_BOSS_HP[SECT_BOSS_HP.length - 1] ?? 1));
  const en = { ...g.enemy, hp };
  return { sideB: { waves: [{ groups: [{ ...g, enemy: en }] }], boss: bb.boss }, hp };
}

export function runSect(build: IdleBuild, level: number, seed: number, hpOverride?: number, noEvents = false): { result: IdleBattleResult; hp: number; f: number } | null {
  const b = sectBattle(level, hpOverride);
  if (!b) return null;
  const result = simulateBattle({ seed, sideA: build, sideB: b.sideB, marks: IDLE_MARK_RULES, maxSec: SECT_MAX_SEC, ...(noEvents ? { noEvents: true } : {}) });
  return { result, hp: b.hp, f: Math.min(1, result.stats.dmgDealtA / b.hp) };
}

const arg = (k: string, d: string): string => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;

// pnpm idle:sect — f_ref theo cảnh giới (sát thương gây một lượt / máu boss) với build tham chiếu; in bảng `SECT_BOSS_HP` đề xuất để f_ref = SECT_F_REF.
if (process.argv[1]?.endsWith('idleSect.ts')) {
  const levels = arg('levels', '16,20,24,28,32,36,40,44,47').split(',').map(Number);
  const gearQ = (level: number): Quality => Math.min(4, Math.floor(level / 12)) as Quality;
  const out: { level: number; realm: number; dmg: number; f: number; suggest: number }[] = [];
  console.log(`idle:sect — máu boss hiện tại theo cảnh giới, f_ref mục tiêu ${SECT_F_REF}`);
  for (const level of levels) {
    let dmg = 0;
    let n = 0;
    for (const path of IDLE_PATHS) {
      const b = refBuild(path, level, { q: gearQ(level), plus: 0, bpLevel: Math.max(1, Math.floor(level / 6)) });
      const r = runSect(b, level, 1, 1e15, true);
      if (r) {
        dmg += r.result.stats.dmgDealtA;
        n++;
      }
    }
    const avg = dmg / Math.max(1, n);
    const realm = realmOfLevel(level);
    const hp = sectBattle(level)?.hp ?? 1;
    out.push({ level, realm, dmg: avg, f: avg / hp, suggest: Math.round(avg / SECT_F_REF) });
    console.log(`cấp ${String(level).padStart(2)} cảnh giới ${realm}: sát thương TB 9 hướng ${Math.round(avg)} / máu ${hp} → f = ${(avg / hp).toFixed(4)}; máu đề xuất ${Math.round(avg / SECT_F_REF)}`);
  }
  const jf = arg('json', '');
  if (jf) fs.writeFileSync(jf, JSON.stringify(out, null, 1));
}
