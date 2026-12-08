// Sân khấu trận idle (P3): chụp ảnh trận đang phát trên Đài Thí Luyện (`?room=v2&game=idle`) + đo draw call/tam giác.
//   pnpm shots idlestage --out <thư mục> [--boss 1] [--secs 40] [--speed 1|2|4] [--query style=goc|thuymac (mặc định thuymac)] [--view 720p|1080p|390|360]
//   Chế độ chơi tay (mặc định của game): --mode action [--boss 1] [--query touch=1] [--every 4] (tự lái `__action.autopilot`, ảnh định kỳ + perf-action.json;
//   trận thử cục bộ Kiếm tu cấp 8 Ải 1 Tầng 1, Ải Chủ: cấp 12 Tầng 10). Mặc định --mode replay = phát lại (`play=idle`).
//   --server 1 (cùng --mode action hoặc --query play=horde): trận THẬT qua server dev (DB tạm, nhân vật mới cấp 1, `idle.action.start/finish`), ghi
//   `__action.report()` mỗi mốc (có token không, dòng "Chơi thử" còn hiện không, thưởng) vào perf-action.json `reports` (H7: kiểm HUD tắt "Chơi thử").
//   Cổng hiệu năng (Q4): --perf 1 [--baseline tools/perf/baselines/idle/stage-webgpu-720p.json] [--make-baseline <file> --note "main <sha>"]
// Chụp theo mốc: đầu mỗi đợt, khi camera cận cảnh (Ải Chủ/chiêu cuối), và định kỳ. Luôn tắt tiếng. Số ms đo bằng `roomperf` (cần perf.lock).
import { env, opt, num } from '../lib/env';
import { gm, info, skipCutscene, waitInGame, waitLevel } from '../lib/game';
import type { Scenario } from '../lib/scenario';
import { sheet, snap, writeJson } from '../lib/shot';
import { checkIdlePerf, findBaseline, mergeBaseline, type IdleBaseline, type IdlePerfRow } from '../lib/idleGate';
import type { Page } from 'playwright';
import { installSyncProbe, syncRows, syncSummary } from '../lib/syncProbe';
import fs from 'node:fs';
import path from 'node:path';

interface IdleDbg {
  status(): { wave: number; time: number; speed: number; ended: boolean; winner: string; hp: number; mhp: number; closing: boolean };
  setSpeed(s: number): void;
  skip(): void;
}

/**
 * Số đo khung camera chơi tay (#C35): chiếu người chơi / quái sống / Ải Chủ qua camera thật, so với mép trên cụm HUD dưới (thanh chiêu, cần ảo, dock).
 * `meY` = ngực người chơi (cao 1 m) tính từ mép trên khung (0..1); `hudTop` = mép trên HUD dưới; `under` = quái sống nằm trong khung nhưng dưới mép HUD
 * (bị thanh chiêu che); `off` = quái sống ngoài khung; `boss` = chân / đỉnh (4 m) Ải Chủ; `head` = đỉnh THẬT của model Ải Chủ (`height` của model đã nạp
 * + độ bay lơ lửng; < 0 = tràn mép trên khung, khung boss `camera/bossFrame.ts`), `dist` = khoảng cách camera (m).
 */
type FrameStat = { meY: number; hudTop: number; foes: number; under: number; off: number; boss: { feet: number; top: number; head: number } | null; dist: number };
function frameStat(pg: Page): Promise<FrameStat> {
  return pg.evaluate(() => {
    const g = window.__game as unknown as {
      camera: { matrixWorldInverse: { elements: number[] }; projectionMatrix: { elements: number[] } };
      ents?: { monsters: Map<string, { model: { height: number; root: { position: { y: number } } } }> };
    };
    const st = (window as unknown as { __action: { stage: { pose: { ty: number; dist: number }; camera(): { ty: number }; src: { ents: { idx: number; side: string; alive: boolean; x: number; z: number; boss?: boolean }[] } } } })
      .__action.stage;
    // mặt sân không ở y = 0 (địa hình): độ cao mặt đất tại tâm nhìn = `camera().ty` − độ cao điểm nhìn của tư thế
    const gy = st.camera().ty - st.pose.ty;
    const v = g.camera.matrixWorldInverse.elements;
    const p = g.camera.projectionMatrix.elements;
    // điểm cần chiếu (x, y, z) liền nhau: [0] ngực người chơi, rồi mỗi quái sống thân (0,6 m) + chân + đỉnh 4 m; chiếu trong vòng lặp phẳng
    // (không khai báo hàm con: tsx/esbuild bọc hàm có tên bằng `__name`, không tồn tại trong trang)
    const ents = st.src.ents;
    const me = ents[0]!;
    const pts: number[] = [me.x, gy + 1, me.z];
    const live: { boss: boolean }[] = [];
    for (const e of ents) {
      if (e.side !== 'B' || !e.alive) continue;
      live.push({ boss: !!e.boss });
      // đỉnh thật: gốc model (đã gồm bay lơ lửng) + chiều cao model; chưa có lớp hình thì 4 m
      const mv = e.boss ? g.ents?.monsters.get(`i${e.idx}`)?.model : undefined;
      const head = mv ? mv.root.position.y + mv.height : gy + 4;
      pts.push(e.x, gy + 0.6, e.z, e.x, gy, e.z, e.x, gy + 4, e.z, e.x, head, e.z);
    }
    const sx: number[] = [];
    const sy: number[] = [];
    for (let i = 0; i < pts.length; i += 3) {
      const x = pts[i]!;
      const y = pts[i + 1]!;
      const z = pts[i + 2]!;
      const cx = v[0]! * x + v[4]! * y + v[8]! * z + v[12]!;
      const cy = v[1]! * x + v[5]! * y + v[9]! * z + v[13]!;
      const cz = v[2]! * x + v[6]! * y + v[10]! * z + v[14]!;
      const w = p[3]! * cx + p[7]! * cy + p[11]! * cz + p[15]!;
      sx.push(((p[0]! * cx + p[4]! * cy + p[8]! * cz + p[12]!) / w + 1) / 2);
      sy.push((1 - (p[1]! * cx + p[5]! * cy + p[9]! * cz + p[13]!) / w) / 2);
    }
    let hudTop = 1;
    for (const sel of ['.act-bottom', '.act-stick', '.idle-dock']) {
      const el = document.querySelector(sel);
      if (el) hudTop = Math.min(hudTop, el.getBoundingClientRect().top / innerHeight);
    }
    let under = 0;
    let off = 0;
    let boss: { feet: number; top: number; head: number } | null = null;
    for (let k = 0; k < live.length; k++) {
      const j = 1 + k * 4;
      const x = sx[j]!;
      const y = sy[j]!;
      if (live[k]!.boss) boss = { feet: +sy[j + 1]!.toFixed(3), top: +sy[j + 2]!.toFixed(3), head: +sy[j + 3]!.toFixed(3) };
      if (x < 0 || x > 1 || y < 0 || y > 1) off++;
      else if (y > hudTop) under++;
    }
    return { meY: +sy[0]!.toFixed(3), hudTop: +hudTop.toFixed(3), foes: live.length, under, off, boss, dist: +st.pose.dist.toFixed(2) };
  });
}

export default {
  name: 'idlestage',
  desc: 'Sân khấu trận idle: ảnh theo mốc (đợt mới, cận cảnh, định kỳ) + draw call/tam giác',
  usage: '[--mode replay|action] [--server 1] [--sync 1] [--syncstop 0.25,0.5|none] [--impacts json] [--every 4] [--gender m|f] [--alias 1] [--zoom 0.5,1,1.3] [--playclip cue_win|move_dodge|ult_van_kiem] [--burst N] [--perf 1] [--boss 1] [--windup N] [--secs 40] [--speed 1|2|4] [--query style=goc|thuymac (mặc định thuymac)] [--view 720p|1080p|390|360]',
  async run(r) {
    const view = opt('--view', '720p');
    const [w, h] = view === '1080p' ? [1920, 1080] : view === '390' ? [390, 844] : view === '360' ? [360, 800] : [1280, 720];
    const boss = opt('--boss', '0') === '1';
    const secs = num('--secs', 40);
    const q: Record<string, string | number> = { quiet: 1, room: 'v2', game: 'idle' };
    if (boss) q.boss = 1;
    const userQ = opt('--query', '');
    // `--mode action` (hoặc `play=action` trong --query): chơi tay tự lái; còn lại phát lại với `play=idle` tường minh (chơi tay là mặc định của game)
    // `--query play=horde`: Biển Quái trong vỏ game thật (HUD H6), cùng đường tự lái của chế độ chơi tay
    const hordeMode = /(?:^|&)play=horde(?:&|$)/.test(userQ);
    const actionMode = hordeMode || opt('--mode', 'replay') === 'action' || /(?:^|&)play=action(?:&|$)/.test(userQ);
    // `--server 1`: trận thật qua server dev (token, thưởng); không thì trận thử cục bộ
    const serverRun = actionMode && opt('--server', '0') === '1';
    if (serverRun) q.play = hordeMode ? 'horde' : 'action';
    else if (actionMode) {
      // trận thử cục bộ xác định (`?idle=mock` + tham số thử: không cần server, không thưởng)
      Object.assign(q, { idle: 'mock', play: hordeMode ? 'horde' : 'action' });
      for (const [k, v] of Object.entries({ path: 'kiem_tu', level: boss ? 12 : 8, stage: 'ai_nk_1', tier: boss ? 10 : 1, seed: 1 })) if (!new RegExp(`(?:^|&)${k}=`).test(userQ)) q[k] = v;
    } else if (!/(?:^|&)play=/.test(userQ)) q.play = 'idle';
    // Mọi chế độ (chụp, chơi tay, đo `--perf`): mặc định đo đúng thứ người chơi thấy (Thủy Mặc, #C41). Hình gốc phải ghi tường minh
    // `--query style=goc` (không đặt gì thì `gameUrl` chung của tools/perf mới tự thêm `style=goc`).
    const perfStyle = /(?:^|&)style=([^&]+)/.exec(opt('--query', ''))?.[1] ?? 'thuymac';
    if (!/(?:^|&)style=/.test(opt('--query', ''))) q.style = perfStyle;
    const { page: pg } = await r.open({ name: 'IdleStage', quality: 'high', viewport: [w, h], query: q, extra: opt('--query', ''), seenIntro: true, ...(opt('--gender', '') ? { look: { g: opt('--gender', '') } } : {}) });
    await waitInGame(pg);
    await skipCutscene(pg, 20);
    await gm(pg, 'dvt v2');
    await waitLevel(pg, 'dien_vo_v2');
    const floor = opt('--floor', 'thuymac');
    if (!(await pg.evaluate((f) => window.__game!.labFloor(f), floor))) throw new Error(`không đặt được nền ${floor}`);
    await gm(pg, 'god on', 1500);
    if (actionMode) {
      // Chế độ chơi tay (`?play=action`, PR6): tự lái `__action.autopilot(true)`, chụp định kỳ, ghi draw call/tam giác/CPU `Game.frame()` (số ms thô, không giữ perf.lock)
      await pg.waitForFunction(() => !!(window as unknown as { __action?: unknown }).__action, undefined, { timeout: 60_000 }).catch(async (e) => {
        const d = await pg.evaluate(() => {
          const g = window.__game as unknown as { idle: { mode?: string } | null; idleLoading: boolean; shownLevel: string };
          return { url: location.search, idle: g.idle?.mode ?? null, loading: g.idleLoading, level: g.shownLevel };
        });
        console.log('[action] chưa có __action:', JSON.stringify(d), r.errors.slice(0, 10));
        throw e;
      });
      await pg.evaluate(() => {
        (window as unknown as { __action: { autopilot(on: boolean): void } }).__action.autopilot(true);
        const g = window.__game as unknown as Record<string, any>;
        const P = { f: [] as number[][] };
        (window as unknown as { __ap: typeof P }).__ap = P;
        const frame = g.frame;
        g.frame = function (this: unknown) {
          const t0 = performance.now();
          frame.call(g);
          P.f.push([performance.now() - t0, g.renderer.info.render.drawCalls ?? g.renderer.info.render.calls, g.renderer.info.render.triangles]);
        };
      });
      // `--sync 1` (#C47): đo lệch vạch nổ / khung chạm động tác của Ải Chủ + tinh anh so với khung sát thương của mô phỏng; `--syncstop 0.25,0.5`
      // ép khựng 90 ms ở các mốc đó (giây mô phỏng sau vạch báo), `--syncstop none` không ép; `--impacts '{"id":{"attack":0.4}}'` khung chạm clip đòn thường
      const syncOn = num('--sync', 0) > 0;
      if (syncOn) {
        const ss = opt('--syncstop', '0.25,0.5');
        await installSyncProbe(pg, { stops: ss === 'none' ? [] : ss.split(',').map(Number), stopSec: 0.09, impacts: JSON.parse(opt('--impacts', '{}')) as Record<string, Record<string, number>> });
      }
      const ast = () => pg.evaluate(() => {
        const s = (window as unknown as { __action: { state(): Record<string, unknown> } }).__action.state();
        return { wave: s.wave, kills: s.kills, total: s.total, alive: s.alive, ended: s.ended, winner: s.winner, hp: Math.round((s.me as { hp: number }).hp) };
      });
      // tóm tắt trận (`__action.report()`) + dòng "Chơi thử, chưa nhận thưởng" còn trên HUD không
      const rep = () =>
        pg.evaluate(() => {
          const a = (window as unknown as { __action: { report?(): Record<string, unknown> } }).__action;
          return { ...(a.report?.() ?? {}), previewLabel: !!document.querySelector('.act-preview') };
        });
      const reports: Record<string, unknown>[] = [];
      if (serverRun)
        // bắt mọi trận vừa xong (mỗi 250 ms): kết quả + thưởng server + nhãn "Chơi thử" lúc đó (vòng server mở trận kế ngay sau thưởng)
        await pg.evaluate(() => {
          const w = window as unknown as { __action: { report?(): Record<string, unknown> }; __runEnds: Record<string, unknown>[] };
          w.__runEnds = [];
          let last = '';
          window.setInterval(() => {
            const x = w.__action.report?.();
            if (!x || !x.ended) return;
            const key = `${String(x.sec)}|${x.reward === undefined ? '' : 'r'}|${String(x.settling)}`;
            if (key === last) return;
            last = key;
            w.__runEnds.push({ ...x, previewLabel: !!document.querySelector('.act-preview') });
          }, 250);
        });
      let n = 0;
      const frames: FrameStat[] = [];
      const t0 = Date.now();
      while (Date.now() - t0 < secs * 1000) {
        await pg.waitForTimeout(num('--every', 4) * 1000);
        await snap(pg, r.out, `action-${String(++n).padStart(2, '0')}.png`);
        const fs1 = await frameStat(pg);
        frames.push(fs1);
        console.log('[action]', n, JSON.stringify(await ast()), JSON.stringify(fs1));
        if (serverRun) {
          const x = await rep();
          reports.push({ t: Math.round((Date.now() - t0) / 1000), ...x });
          console.log('[report]', JSON.stringify(x));
        }
      }
      // `--windup N` (#C41): chụp thêm tối đa N khung lúc Ải Chủ đang gồng đòn (vòng nhìn xuyên đã co, `__action.see().r` < 0,7)
      type See = { w: number; r: number; wind: number };
      const seeOf = () => pg.evaluate(() => (window as unknown as { __action: { see?(): See } }).__action.see?.() ?? null);
      const windups: (See | null)[] = [];
      for (let k = 0; k < num('--windup', 0); k++) {
        const ok = await pg
          .waitForFunction(() => {
            const s = (window as unknown as { __action: { see?(): See } }).__action.see?.();
            return !!s && s.w > 0.5 && s.r < 0.7;
          }, undefined, { timeout: 20_000, polling: 16 })
          .then(() => true)
          .catch(() => false);
        if (!ok) break;
        await snap(pg, r.out, `windup-${String(k + 1).padStart(2, '0')}.png`);
        windups.push(await seeOf());
        console.log('[windup]', k + 1, JSON.stringify(windups[windups.length - 1]));
        await pg.waitForTimeout(1200);
      }
      const f = await pg.evaluate(() => (window as unknown as { __ap: { f: number[][] } }).__ap.f);
      const cpu = f.map((x) => x[0]!).sort((a, b) => a - b);
      const draws = f.map((x) => x[1]!).sort((a, b) => a - b);
      const i = await info(pg);
      const row = {
        renderer: String(i.backend).toLowerCase(),
        viewport: `${w}x${h}`,
        frames: cpu.length,
        cpuAvgMs: +(cpu.reduce((a, b) => a + b, 0) / Math.max(1, cpu.length)).toFixed(2),
        cpuP95Ms: +(cpu[Math.floor(cpu.length * 0.95)] ?? 0).toFixed(2),
        drawP95: draws[Math.floor(draws.length * 0.95)] ?? 0,
        drawMax: draws[draws.length - 1] ?? 0,
        trisMax: Math.max(0, ...f.map((x) => x[2]!)),
        textures: i.textures,
        state: await ast(),
        // khung camera (#C35): ngực người chơi / mép HUD trung bình, tổng quái sống bị HUD che / ngoài khung qua các mốc chụp
        framing: {
          meY: +(frames.reduce((a, x) => a + x.meY, 0) / Math.max(1, frames.length)).toFixed(3),
          hudTop: +(frames.reduce((a, x) => a + x.hudTop, 0) / Math.max(1, frames.length)).toFixed(3),
          foes: frames.reduce((a, x) => a + x.foes, 0),
          under: frames.reduce((a, x) => a + x.under, 0),
          off: frames.reduce((a, x) => a + x.off, 0),
          boss: frames.filter((x) => x.boss).map((x) => x.boss),
          // khoảng cách camera (m) ở mỗi mốc chụp (khung boss lùi xa khi Ải Chủ cao)
          dist: frames.map((x) => x.dist),
        },
        ...(windups.length ? { windups } : {}),
        ...(syncOn ? await syncRows(pg).then((rows) => ({ sync: { summary: syncSummary(rows), rows } })) : {}),
        ...(serverRun ? { reports, runEnds: await pg.evaluate(() => (window as unknown as { __runEnds: unknown[] }).__runEnds) } : {}),
        // Biển Quái: số đo lớp nhịp (loạt, khựng, tiếng), lớp vẽ bầy và số lần HUD vẽ lại bằng React
        ...(hordeMode
          ? await pg.evaluate(() => {
              const a = (window as unknown as { __action: { feel?(): unknown; horde?(): unknown; state(): { minions?: number } } }).__action;
              return { minions: a.state().minions ?? 0, feel: a.feel?.() ?? null, horde: a.horde?.() ?? null, hudRenders: (window as unknown as { __hordeHudRenders?: number }).__hordeHudRenders ?? 0 };
            })
          : {}),
      };
      writeJson(r.out, 'perf-action.json', row);
      console.log('[idlestage action]', JSON.stringify(row));
      return;
    }
    await pg.waitForFunction(() => !!(window as unknown as { __idle?: unknown }).__idle, undefined, { timeout: 60_000 });
    if (opt('--alias', '0') === '1') {
      // Kiểm điểm gọi VFX mới khi timeline của -350 chưa có: gán tạm tên mới → timeline cũ để thấy lúc bật/tắt (không đổi dữ liệu thật)
      const reg = '/@fs/' + path.resolve(process.cwd(), '../../packages/content/src/fxRegistry.ts').split(path.sep).join('/').replace(/^\//, '');
      await pg.evaluate(async (u) => {
        const m = (await import(/* @vite-ignore */ u)) as { FX_TIMELINE: Map<string, any>; MON_FX: Map<string, any> };
        for (const [to, from] of [['fx_mech_summon', 'mon_idle_summon'], ['fx_mech_buff_purge', 'mon_idle_purge'], ['fx_mech_enrage', 'mon_idle_enrage'], ['fx_mech_shield', 'mon_idle_shield'], ['fx_mech_heal', 'mon_idle_heal'], ['fx_stance_kiem_tu', 'mon_idle_stance'], ['fx_stance_co_tu', 'mon_idle_stance'], ['fx_summon_co_trieu', 'mon_idle_summon_tick'], ['fx_formation_khon_tran', 'mon_idle_formation_tick']] as const) {
          const t = m.FX_TIMELINE.get(from) ?? m.MON_FX.get(from);
          if (t) m.MON_FX.set(to, { ...t, skill: to });
        }
        m.FX_TIMELINE.set('fx_basic_kiem_tu', { ...(m.FX_TIMELINE.get('fx_hit_lieu') ?? m.FX_TIMELINE.get('fx_hit_cut')), skill: 'fx_basic_kiem_tu' });
      }, reg);
    }
    const sp = Number(opt('--speed', '1'));
    await pg.evaluate((s) => (window as unknown as { __idle: IdleDbg }).__idle.setSpeed(s), sp);
    const st = () => pg.evaluate(() => (window as unknown as { __idle: IdleDbg }).__idle.status());
    if (opt('--dump', '0') === '1') {
      await pg.waitForTimeout(6000);
      const d = await pg.evaluate(() => {
        const g = window.__game as unknown as Record<string, any>;
        const id = (window as unknown as { __idle: any }).__idle;
        return {
          cam: g.camera.position.toArray(),
          fov: g.camera.fov,
          pose: id.pose,
          ents: id.player.ents.map((e: any) => [e.idx, e.id, e.visible, Math.round(e.x), Math.round(e.z), e.alive]),
          vis: [...g.ents.monsters.keys()],
          players: [...g.ents.players.keys()],
          rp: g.renderPos.toArray(),
          isoApplied: g.iso?.applied,
          fist: [...g.ents.players.values()].map((v: any) => [typeof v.model?.perform, v.model?.perform?.('the_quyen', { skill: 'the_quyen' })]),
          ink: { count: g.ents.inkHulls?.count ?? null, has: [...g.ents.monsters.values()].map((m: any) => [m.model?.def?.id, g.ents.inkHulls?.has(m.model?.root) ?? null, (() => { let sk = 0; m.model?.root?.traverse((o: any) => { if (o.isSkinnedMesh) sk++; }); return sk; })()]) },
        };
      });
      console.log('[dump]', JSON.stringify(d));
    }
    const pick = opt('--pick', '');
    if (pick) {
      // chọn hướng tu ở màn chọn lần đầu (server thật), rồi chờ trận của hướng đó lên sân khấu
      await pg.click(`[data-testid="idle-path-${pick}"]`);
      await pg.click('[data-testid="idle-path-go"]');
      await pg.waitForTimeout(12_000);
    }
    if (opt('--arena', '0') === '1') {
      // Luận Đạo với server thật (đặt IDLE_PVP_MIN_LEVEL=1 cho dev): mở tab, khiêu chiến đối thủ đầu, chụp ảnh sân khấu hai lượt
      await pg.getByRole('tab', { name: /Luận Đạo/ }).click();
      await pg.waitForTimeout(2500);
      await pg.locator('[data-testid="arena-opponents"] button').first().click();
      for (let i = 0; i < 14; i++) {
        await pg.waitForTimeout(2200);
        await snap(pg, r.out, `pvp-${String(i).padStart(2, '0')}.png`);
      }
      return;
    }
    // Nhân vật mới: màn chọn hướng tu che sân khấu. `--picker 1` chụp nó; rồi bấm chọn (Kiếm tu mặc định) để vào sân khấu.
    {
      const go = pg.locator('[data-testid="idle-path-go"]');
      if (await go.isVisible({ timeout: 4000 }).catch(() => false)) {
        if (opt('--picker', '0') === '1') {
          await pg.waitForTimeout(500);
          await snap(pg, r.out, 'path-picker.png');
        }
        await go.click();
        await pg.waitForTimeout(5000);
      }
    }
    if (opt('--mockstage', '')) {
      // Trận thử của một Ải cụ thể (xem quái thường hoặc Ải Chủ): --mockstage ai_nk_1 [--mockboss 1] [--mocktier 10] [--lv 30]
      await pg.evaluate(
        async ([stage, boss, tier, lv]) => {
          const mp = '/src/game/idle/mock.ts';
          const mock = (await import(/* @vite-ignore */ mp)) as { mockRun(o: unknown): Promise<unknown> };
          (window as unknown as { __idle: { start(r: unknown): void } }).__idle.start(await mock.mockRun({ stage, boss: boss === '1', tier: tier ? Number(tier) : undefined, level: Number(lv), seed: 3 }));
        },
        [opt('--mockstage', ''), opt('--mockboss', '0'), opt('--mocktier', ''), opt('--lv', '30')],
      );
    }
    if (opt('--mockpath', '')) {
      // Trận thử theo hướng tu (vd. tuyet_thuc): thấy hiện thân/trận/tư thế (`--lv` cấp mẫu)
      await pg.evaluate(
        async ([path, lv]) => {
          const mp = '/src/game/idle/mock.ts';
          const mock = (await import(/* @vite-ignore */ mp)) as { mockRun(o: unknown): Promise<unknown> };
          (window as unknown as { __idle: { start(r: unknown): void } }).__idle.start(await mock.mockRun({ path, level: Number(lv), seed: 3 }));
        },
        [opt('--mockpath', ''), opt('--lv', '24')],
      );
    }
    if (opt('--pvp', '0') === '1') {
      // Luận Đạo thử (hai lượt đổi bên): nạp trận mock rồi đưa lên sân khấu ngay tại thời điểm này
      await pg.evaluate(async () => {
        const mp = '/src/game/idle/mock.ts';
        const fp = '/src/game/idle/feed.ts';
        const mock = (await import(/* @vite-ignore */ mp)) as { mockPvp(): Promise<unknown> };
        const feed = (await import(/* @vite-ignore */ fp)) as { runsFromPvp(m: unknown): unknown };
        (window as unknown as { __idle: { startPvp(r: unknown): void } }).__idle.startPvp(feed.runsFromPvp(await mock.mockPvp()));
      });
    }
    if (opt('--mech', '0') === '1') {
      // Dấu hiệu cơ chế Ải Chủ (mechFx.ts): kích từng loại tại boss (xóa khiên: tại mình) rồi chụp 0,3 s sau; dùng với --boss 1
      await pg.waitForTimeout(6000);
      console.log('[mech] ents', JSON.stringify(await pg.evaluate(() => (window as unknown as { __idle: { player: { ents: { idx: number; side: string; boss: boolean; alive: boolean; visible: boolean }[] } } }).__idle.player.ents.map((e) => [e.idx, e.side, e.boss, e.alive, e.visible]))));
      for (const kind of ['summon', 'buff_purge', 'enrage_dmg', 'shield', 'heal']) {
        await pg.evaluate((k) => {
          const d = (window as unknown as { __idle: { mechFx(k: string, i: number): void; player: { ents: { idx: number; side: string; visible: boolean; boss: boolean; alive: boolean }[] } } }).__idle;
          d.mechFx(k, (d.player.ents.find((e) => e.boss && e.alive) ?? d.player.ents.find((e) => e.side === 'B' && e.alive && e.visible))?.idx ?? -1);
        }, kind);
        await pg.waitForTimeout(350);
        await snap(pg, r.out, `mech-${kind}.png`);
        await pg.waitForTimeout(2500);
      }
    }
    if (opt('--playclip', '')) {
      // Phát tay một clip của thư viện v4 lên nhân vật của mình (xem `SkinnedCharacter.playClip`) và chụp 6 khung 0,25 s
      await pg.waitForTimeout(5000);
      const ok = await pg.evaluate((n) => {
        const g = window.__game as unknown as Record<string, any>;
        return g.ents.players.get(g.sid)?.model?.playClip?.(n) ?? null;
      }, opt('--playclip', ''));
      console.log('[playclip]', opt('--playclip', ''), ok);
      for (let i = 0; i < 6; i++) {
        await pg.waitForTimeout(250);
        await snap(pg, r.out, `clip-${i}.jpg`);
      }
      return;
    }
    if (opt('--zoom', '')) {
      // Zoom người chơi (stageZoom.ts): đặt từng mức, chờ trượt xong rồi chụp; in khoảng cách/tâm camera để so.
      await pg.waitForTimeout(num('--after', 4) * 1000);
      for (const z of opt('--zoom', '').split(',').map(Number)) {
        const d = await pg.evaluate((zz) => {
          const id = (window as unknown as { __idle: { director: { setZoom(z: number, i?: boolean): void; zoom: number }; pose: { dist: number; tx: number; tz: number } } }).__idle;
          id.director.setZoom(zz, true);
          return id.director.zoom;
        }, z);
        await pg.waitForTimeout(400);
        const p = await pg.evaluate(() => (window as unknown as { __idle: { pose: { dist: number; tx: number; tz: number } } }).__idle.pose);
        console.log('[zoom]', d, JSON.stringify({ dist: +p.dist.toFixed(2), tx: +p.tx.toFixed(2), tz: +p.tz.toFixed(2) }));
        await snap(pg, r.out, `zoom-${d}.png`);
      }
      return;
    }
    if (num('--burst', 0) > 0) {
      // Chuỗi khung liên tiếp (~0,18 s/khung) + trạng thái clip của mình/vận tốc: kiểm đi/chạy/đánh/lùi thay vì dịch chỗ. `--after` giây chờ trước khi chụp.
      await pg.waitForTimeout(num('--after', 5) * 1000);
      const frames: Buffer[] = [];
      const rows: string[] = [];
      for (let i = 0; i < num('--burst', 0); i++) {
        const d = await pg.evaluate(() => {
          const g = window.__game as unknown as Record<string, any>;
          const id = (window as unknown as { __idle: any }).__idle;
          const me = g.ents.players.get(g.sid);
          const a = id.player.ent(id.meIdx);
          return { st: me?.model?.state ?? null, sp: +(g.speed ?? 0).toFixed(2), x: +a.x.toFixed(2), z: +a.z.toFixed(2), lunge: a.lunge, foes: id.player.foesAlive().length, t: +id.player.time.toFixed(2) };
        });
        rows.push(`${i}: ${JSON.stringify(d)}`);
        frames.push(await snap(pg, r.out, `burst-${String(i).padStart(2, '0')}.jpg`));
        await pg.waitForTimeout(120);
      }
      console.log(['[burst]', ...rows].join('\n'));
      await sheet(pg.context(), `${r.out}/burst-sheet.jpg`, [{ label: 'burst', cells: frames.map((f, i) => ({ img: f, caption: rows[i]!.slice(0, 60) })) }], { cell: 320, ratio: 0.5625 });
      return;
    }
    if (opt('--trace', '0') === '1') {
      // nhật ký nhãn trận/đợt/thời gian mỗi giây (xem Luận Đạo: lượt, đổi trận)
      for (let i = 0; i < secs; i++) {
        const t = await pg.evaluate(() => {
          const d = (window as unknown as { __idle: { run: { label: string; pvp?: { round: number } }; status(): { time: number; wave: number; ended: boolean } } }).__idle;
          const g = window.__game as unknown as { idle: unknown };
          return { label: d.run.label, round: d.run.pvp?.round ?? null, same: g.idle === d, ...d.status() };
        });
        console.log('[trace]', i, JSON.stringify(t));
        await pg.waitForTimeout(1000);
      }
    }
    if (opt('--perf', '0') === '1') {
      // Đo CPU `Game.frame()` + draw call/tam giác suốt trận (cần perf.lock: không ai chạy Chromium khác).
      const lock = 'D:/claude-tmp/locks/perf.lock';
      if (fs.existsSync(lock)) throw new Error('perf.lock đang có: chờ lượt đo khác xong');
      fs.writeFileSync(lock, `idlestage ${new Date().toISOString()}`);
      try {
        await pg.evaluate(() => {
          const g = window.__game as unknown as Record<string, any>;
          const P = { rec: true, f: [] as number[][] };
          (window as unknown as { __ip: typeof P }).__ip = P;
          const frame = g.frame;
          g.frame = function (this: unknown) {
            const t0 = performance.now();
            frame.call(g);
            const dt = performance.now() - t0;
            if (P.rec) P.f.push([dt, g.renderer.info.render.drawCalls ?? g.renderer.info.render.calls, g.renderer.info.render.triangles]);
          };
        });
        await pg.waitForTimeout(secs * 1000);
        const f = await pg.evaluate(() => (window as unknown as { __ip: { f: number[][] } }).__ip.f);
        const cpu = f.map((x) => x[0]!).sort((a, b) => a - b);
        const avg = cpu.reduce((a, b) => a + b, 0) / Math.max(1, cpu.length);
        const mem = await pg.evaluate(() => {
          const i = window.__game!.info();
          const m = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
          return { backend: String(i.backend).toLowerCase(), textures: i.textures, geometries: i.geometries, heapMB: m ? Math.round(m.usedJSHeapSize / 1048576) : null };
        });
        const row: IdlePerfRow & { status: unknown; budget: unknown } = {
          scenario: boss ? 'boss' : 'thi-luyen',
          speed: sp,
          // backend trang THẬT SỰ dùng (lùi WebGL2 im lặng không được so với dòng WebGPU), không phải backend đã yêu cầu
          renderer: mem.backend,
          viewport: `${w}x${h}`,
          style: perfStyle,
          textures: mem.textures,
          geometries: mem.geometries,
          heapMB: mem.heapMB,
          frames: cpu.length,
          cpuAvgMs: +avg.toFixed(2),
          cpuP95Ms: +(cpu[Math.floor(cpu.length * 0.95)] ?? 0).toFixed(2),
          cpuMaxMs: +(cpu[cpu.length - 1] ?? 0).toFixed(2),
          drawMax: Math.max(...f.map((x) => x[1]!)),
          trisMax: Math.max(...f.map((x) => x[2]!)),
          status: await st(),
          budget: { draw: 300, tris: 2_000_000, cpuMs: 8 },
        };
        writeJson(r.out, `perf-${row.scenario}-x${sp}.json`, row);
        console.log('[idlestage perf]', JSON.stringify(row));
        // Cổng (Q4): `--baseline <file>` so với baseline và CHẶN khi tệ hơn (luật ở lib/idleGate.ts); `--make-baseline <file>` ghi/gộp dòng này.
        const { status: _st, budget: _bg, ...bare } = row;
        const readBase = (f: string): IdleBaseline | null => (fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, 'utf8')) as IdleBaseline) : null);
        const mk = opt('--make-baseline', '');
        if (mk) {
          const f = path.resolve(env('INIT_CWD', process.cwd()), mk);
          fs.mkdirSync(path.dirname(f), { recursive: true });
          fs.writeFileSync(f, JSON.stringify(mergeBaseline(readBase(f), bare, opt('--note', '')), null, 2) + '\n');
          console.log('[idlestage gate] đã ghi baseline', f);
        }
        const bl = opt('--baseline', '');
        if (bl) {
          const f = path.resolve(env('INIT_CWD', process.cwd()), bl);
          // file baseline được chỉ rõ mà không có (gõ sai, sai thư mục): chặn, không cho qua với một dòng cảnh báo
          if (!fs.existsSync(f)) throw new Error(`cổng hiệu năng idle: không thấy baseline ${f}`);
          const g = checkIdlePerf(bare, findBaseline(readBase(f), bare));
          for (const m of g.warn) console.log('[idlestage gate] CẢNH BÁO:', m);
          for (const m of g.fail) console.log('[idlestage gate] CHẶN:', m);
          if (g.fail.length) throw new Error(`cổng hiệu năng idle: ${g.fail.length} mục chặn`);
          console.log('[idlestage gate] ĐẠT');
        }
      } finally {
        fs.rmSync(lock, { force: true });
      }
      return;
    }
    let lastWave = -1;
    let wasClosing = false;
    let n = 0;
    let lastShot = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < secs * 1000) {
      const s = await st();
      const now = Date.now();
      let why = '';
      if (s.wave !== lastWave) why = `dot${s.wave}`;
      else if (s.closing && !wasClosing) why = 'can-canh';
      else if (now - lastShot > 5000) why = 't';
      lastWave = s.wave;
      wasClosing = s.closing;
      if (why && n < 40) {
        await snap(pg, r.out, `${String(++n).padStart(2, '0')}-${why}.png`, { wait: why === 'can-canh' ? 450 : 150 });
        lastShot = Date.now();
      }
      await pg.waitForTimeout(250);
    }
    const i = await info(pg);
    console.log(`[idlestage] ${n} ảnh; draw ${i.drawCalls}, tam giác ${i.triangles}, texture ${i.textures}; trận: ${JSON.stringify(await st())}`);
  },
} satisfies Scenario;
