// pnpm idle:report --out=<file.md> — bảng số tổng hợp cho cổng G2 (đường cong, thời gian qua Ải, Ải Chủ, LC theo cấp, nhịp theo hồ sơ).
import fs from 'node:fs';
import { hashSeed, type Quality } from '@dtl/shared';
import { IDLE_BOSSES, IDLE_STAGES } from './idle';
import { lcOf, requiredScale, winRate } from './idleMeasure';
import { bossRun, refBuild, stageBattle } from './idleBuild';
import { MILESTONE_LEVELS, PROFILES, simulateProfile } from './idleProgress';

const arg = (k: string, d: string): string => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const out = arg('out', '');
const days = Number(arg('days', '40'));
const PATHS = ['kiem_tu', 'the_tu', 'dan_su', 'loi_tu', 'dao_tu', 'hon_tu', 'co_tu', 'co_than', 'cam_che_su'];
const L: string[] = [];
const p = (s = ''): void => void L.push(s);
const row = (...c: (string | number)[]): void => p(`| ${c.join(' | ')} |`);
const f0 = (x: number): string => (Number.isFinite(x) ? x.toFixed(0) : '∞');
const f1 = (x: number): string => (Number.isFinite(x) ? x.toFixed(1) : '∞');
const f2 = (x: number): string => (Number.isFinite(x) ? x.toFixed(2) : '∞');

p('# Đạp Thiên Lộ idle — Bảng số P2 (cổng G2)');
p();
p('Sinh bởi `pnpm idle:report`. Mô phỏng xác định (hạt cố định); mọi số là **khởi điểm** để người dùng duyệt đường cong, chưa phải cân bằng cuối. Mô hình tiến độ xem `packages/content/src/idleProgress.ts`.');
p();
p('## 1. Nhịp theo hồ sơ người chơi (mục tiêu idle-design mục 12)');
p();
p('Hồ sơ: **chăm** = 4 lần đăng nhập/ngày (5+5+30+5 phút), **vừa** = 2 lần (5+20 phút), **lười** = 1 lần (5 phút). Offline 100% hiệu suất, trần 8 giờ mỗi lần đăng nhập. Mốc: ngày thực (từ lúc tạo nhân vật) và số giờ chủ động tích lũy.');
p();
for (const path of PATHS) {
  p(`### Hướng tu ${path}`);
  p();
  row('Hồ sơ', ...MILESTONE_LEVELS.map((l) => `cấp ${l}`), 'chặn bởi (LC có / khuyến nghị)');
  row('---', ...MILESTONE_LEVELS.map(() => '---'), '---');
  for (const prof of Object.keys(PROFILES)) {
    const r = simulateProfile(prof, { days, path, seed: 1 });
    const cells = MILESTONE_LEVELS.map((l) => {
      const m = r.milestones.find((x) => x.level === l);
      return m ? `${f1(m.day)} ngày / ${f1(m.activeHours)} giờ` : '—';
    });
    row(prof, ...cells, r.blocker ? `${r.blocker.boss} (${f0(r.blocker.lc)} / ${f0(r.blocker.lcRec)})` : '—');
  }
  p();
}
p(`(${days} ngày mô phỏng; \`—\` = chưa tới trong thời gian đó. Cấp 15 và 19 bị chặn tới khi qua Ải Chủ Đột Phá \`ac_nk_7\`, \`ac_tc_2\`.)`);
p();

p('## 2. Lực chiến (LC) theo cấp — build tham chiếu');
p();
p('Trang bị đồng đều cả 8 ô: Phàm (q0), Huyền (q2), Thiên (q4), ilvl = cấp, chưa cường hóa/Kinh Mạch. DPS đo 30 s vào bù nhìn, EHP = HP / (1 − giáp).');
p();
for (const path of PATHS) {
  p(`### ${path}`);
  p();
  row('Cấp', 'q0 LC', 'q2 LC', 'q4 LC', 'q2 DPS', 'q2 EHP');
  row('---', '---', '---', '---', '---', '---');
  for (const lv of [1, 3, 5, 8, 10, 13, 15, 16, 18, 19, 20, 22, 23]) {
    const l = (q: Quality) => lcOf(refBuild(path, lv, { q, plus: 0 }));
    const a = l(0);
    const b = l(2);
    const c = l(4);
    row(lv, f0(a.lc), f0(b.lc), f0(c.lc), f0(b.dps), f0(b.ehp));
  }
  p();
}

p('## 3. Thời gian qua Ải và LC khuyến nghị (build tham chiếu q2, cấp ≈ cấp quái)');
p();
p('Giây/trận gồm cả 5 đợt (chưa tính 3 s tải). LC khuyến nghị = LC nhỏ nhất của build (cùng hình dạng) thắng được; tỉ lệ = LC khuyến nghị / LC tham chiếu (≤ 1 = tham chiếu q2 thắng).');
p();
for (const path of PATHS) {
  p(`### ${path}`);
  p();
  row('Ải', 'Tầng', 'cấp quái', 'cấp NV', 'giây/trận', 'HP còn %', 'LC ref', 'LC khuyến nghị', 'tỉ lệ', 'Ải Chủ: LC khuyến nghị', 'tỉ lệ', 'thắng Ải Chủ (q2)');
  row(...Array(12).fill('---'));
  for (const st of IDLE_STAGES) {
    for (const t of [1, 5, 10]) {
      const lvMon = st.enemyLevel + st.levelPerTier * (t - 1);
      const lv = Math.max(1, Math.round(lvMon));
      const b = refBuild(path, lv, { q: 2, plus: 0 });
      const s = winRate((seed) => { const r = stageBattle(b, st.id, t, seed); return { winner: r.winner, seconds: r.seconds, hpFrac: r.stats.hpFracA }; }, 10, `${path}:${st.id}:${t}`);
      const lc = lcOf(b).lc;
      const rs = requiredScale(b, (bb, seed) => stageBattle(bb, st.id, t, seed).winner, `rs:${path}:${st.id}:${t}`);
      let bossLc = '';
      let bossRatio = '';
      let bossWin = '';
      if (t === 10) {
        const bo = IDLE_BOSSES.find((x) => x.stage === st.id);
        if (bo) {
          const bs = requiredScale(b, (bb, seed) => bossRun(bb, st.id, bo.tier, seed)?.winner ?? null, `rb:${path}:${st.id}`);
          bossLc = f0(lc * bs);
          bossRatio = f2(bs);
          let w = 0;
          for (let i = 0; i < 10; i++) if (bossRun(b, st.id, bo.tier, hashSeed('bw', path, st.id, i))?.winner === 'A') w++;
          bossWin = `${w * 10}%`;
        }
      }
      row(st.id, t, f1(lvMon), lv, f0(s.sec), f0(s.hp * 100), f0(lc), f0(lc * rs), f2(rs), bossLc, bossRatio, bossWin);
    }
  }
  p();
}

p('## 4. Phần thưởng mỗi trận (Tầng 1)');
p();
row('Ải', 'Tu Vi', 'Linh Thạch', 'Khoáng', 'Ải Chủ: lần đầu Tu Vi', 'Đột Phá');
row('---', '---', '---', '---', '---', '---');
for (const st of IDLE_STAGES) {
  const bo = IDLE_BOSSES.find((x) => x.stage === st.id);
  row(st.id, f0(st.reward.tuVi ?? 0), f0(st.reward.linhThach ?? 0), Object.entries(st.reward.ores ?? {}).map(([k, v]) => `${k} ${v[0]}–${v[1]}`).join(', '), f0(bo?.firstClear.tuVi ?? 0), bo?.breakthrough ? 'có' : '');
}
p();
p('## 5. Giả định và hạn chế');
p();
p('- Trận gần như xác định nên **tỉ lệ thắng là hàm bậc thang theo sức mạnh**; đại lượng cân bằng là LC khuyến nghị (mục 3), không phải % thắng.');
p('- Mô hình tiến độ chưa có: cường hóa, ngọc, bộ trang bị, Bế Quan, Tháp, PvP; Kinh Mạch tiêu Linh Thạch dư; rèn tự động vào ô yếu nhất; trang bị rơi từ trận chưa mô hình.');
p('- Quái dùng số game cũ nhân `IDLE_ENEMY_SCALE` (HP × 0,3, ATK × 0,15); chiêu `stance/formation/summon/buff/revive` và tài nguyên công pháp chưa mô phỏng.');
p('- Hệ số Tu Vi/trận chia theo cảnh giới (`TU_VI_DIV_BY_REALM` trong `idleGen.ts`: 500 / 1900 / 2600) để khớp nhịp; chỉnh ở đó rồi chạy `pnpm idle:gen`.');

const text = L.join('\n') + '\n';
if (out) fs.writeFileSync(out, text);
else console.log(text);
