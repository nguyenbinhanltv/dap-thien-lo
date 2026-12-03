// pnpm idle:balance — chạy hàng loạt trận có hạt, in bảng cân bằng.
//   Tham số: --paths=kiem_tu,tuyet_thuc --n=40 --q=2 --plus=0 --stage=ai_nk_3 --tiers=1,5,10 --level=<cấp> --lc
// Với mỗi Ải/Tầng và mỗi hướng tu in tỉ lệ thắng, thời gian trận, HP còn lại, DPS/EHP/LC của build tham chiếu.
//   --action: chế độ chơi tay (ActionSim + autopilot, n mặc định 8) so với cày idle: thắng, giây, % quái hạ, thưởng/giờ (src/idleActionBalance.ts).
//   --horde: Biển Quái (HordeSim, đứng yên / tự lái / thả diều) (src/idleHordeBalance.ts).
import { IDLE_ENEMY_SCALE, type Quality } from '@dtl/shared';
import { IDLE_STAGES } from './idle';
import { bossRun, refBuild, stageBattle, type RefGear } from './idleBuild';

const arg = (k: string, d: string): string => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const paths = arg('paths', 'kiem_tu,tuyet_thuc').split(',');
const N = Number(arg('n', '40'));
const gear: RefGear = { q: Number(arg('q', '2')) as Quality, plus: Number(arg('plus', '0')), bpLevel: Number(arg('bp', '1')) };
const onlyStage = arg('stage', '');
const tiers = arg('tiers', '1,5,10').split(',').map(Number);
const fixedLevel = arg('level', '');
IDLE_ENEMY_SCALE.hp = Number(arg('hp', String(IDLE_ENEMY_SCALE.hp)));
IDLE_ENEMY_SCALE.atk = Number(arg('atk', String(IDLE_ENEMY_SCALE.atk)));

export { winRate, requiredScale, scaleBuild, dpsRef, lcOf, type RunStat } from './idleMeasure';
import { winRate, requiredScale, lcOf } from './idleMeasure';
import { actionRuns, idleCycle, rewardPerHour } from './idleActionBalance';
import { hordeMain } from './idleHordeBalance';

const isMain = process.argv[1]?.endsWith('idleBalance.ts');
if (isMain && process.argv.includes('--horde')) {
  hordeMain(arg, (k) => process.argv.includes(`--${k}`), gear);
} else if (isMain && process.argv.includes('--action')) {
  const n = Number(arg('n', '8'));
  const pct = (x: number): string => `${(x * 100).toFixed(0).padStart(3)}%`;
  console.log(`idle:balance --action — n=${n}, trang bị q=${gear.q} +${gear.plus} bp=${gear.bpLevel}; thưởng/giờ quy ra số trận cày idle thắng`);
  for (const p of paths) {
    console.log(`
== ${p}`);
    console.log('Ải        Tầng lvNV | chơi tay: thắng  giây  chu kỳ  hạ%   HP%  trận/h | idle: thắng chu kỳ | thưởng/h tay  idle  tỉ lệ');
    for (const st of IDLE_STAGES) {
      if (onlyStage && st.id !== onlyStage) continue;
      for (const t of tiers) {
        if (t > st.tiers) continue;
        const lvMon = st.enemyLevel + st.levelPerTier * (t - 1);
        const lv = fixedLevel ? Number(fixedLevel) : Math.max(1, Math.round(lvMon));
        const b = refBuild(p, lv, gear);
        const a = actionRuns(b, st.id, t, n, `${p}:${st.id}:${t}`);
        const idle = idleCycle(b, st.id, t, n, `${p}:${st.id}:${t}`);
        const rw = rewardPerHour(a, idle);
        console.log(
          `${st.id.padEnd(9)} ${String(t).padStart(3)}  ${String(lv).padStart(4)} |          ${pct(a.win)} ${a.sec.toFixed(0).padStart(5)} ${a.cycle.toFixed(0).padStart(6)}  ${pct(a.killFrac)} ${pct(a.hp)} ${rw.runsPerHour.toFixed(0).padStart(6)} |      ${pct(idle.win)} ${idle.cycle.toFixed(0).padStart(5)} |  ${rw.action.toFixed(0).padStart(10)} ${rw.idle.toFixed(0).padStart(5)} ${(rw.idle > 0 ? rw.action / rw.idle : 0).toFixed(2).padStart(6)}`,
        );
      }
    }
  }
} else if (isMain) {
  const pct = (x: number): string => (Number.isNaN(x) ? '  -  ' : `${(x * 100).toFixed(0).padStart(3)}%`);
  console.log(`idle:balance — n=${N}, trang bị q=${gear.q} +${gear.plus} bp=${gear.bpLevel}`);
  for (const p of paths) {
    console.log(`\n== ${p}`);
    console.log('Ải        Tầng lvQuái  lvNV  LC     DPS    EHP    thắng  giây  HP%   | LCrec  tỉ lệ | ẢiChủ: LCrec tỉ lệ');
    for (const st of IDLE_STAGES) {
      if (onlyStage && st.id !== onlyStage) continue;
      for (const t of tiers) {
        if (t > st.tiers) continue;
        const lvMon = st.enemyLevel + st.levelPerTier * (t - 1);
        const lvPlayer = fixedLevel ? Number(fixedLevel) : Math.max(1, Math.round(lvMon));
        const b = refBuild(p, lvPlayer, gear);
        const s = winRate((seed) => { const r = stageBattle(b, st.id, t, seed); return { winner: r.winner, seconds: r.seconds, hpFrac: r.stats.hpFracA }; }, N, `${p}:${st.id}:${t}`);
        const l = lcOf(b);
        const rs = requiredScale(b, (bb, seed) => stageBattle(bb, st.id, t, seed).winner, `${p}:rs:${st.id}:${t}`);
        let boss = '';
        if (st.bosses.length && t === st.tiers) {
          const bs = requiredScale(b, (bb, seed) => bossRun(bb, st.id, t, seed)?.winner ?? null, `${p}:rb:${st.id}`);
          boss = `${(l.lc * bs).toFixed(0).padStart(6)} ${bs.toFixed(2).padStart(5)}`;
        }
        console.log(
          `${st.id.padEnd(9)} ${String(t).padStart(3)}  ${lvMon.toFixed(1).padStart(5)} ${String(lvPlayer).padStart(4)}  ${l.lc.toFixed(0).padStart(5)} ${l.dps.toFixed(0).padStart(6)} ${l.ehp.toFixed(0).padStart(6)}  ${pct(s.win)}  ${s.sec.toFixed(0).padStart(4)}  ${pct(s.hp)}   | ${(l.lc * rs).toFixed(0).padStart(6)} ${rs.toFixed(2).padStart(5)} | ${boss}`,
        );
      }
    }
  }
}
