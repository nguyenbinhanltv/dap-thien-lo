// Đo khớp nhịp vạch báo / động tác quái với khung sát thương của `ActionSim` trong trang (chế độ chơi tay, #C47; `pnpm shots idlestage --mode action --sync N`).
// Chỉ đọc + bọc hàm của bản dev (`window.__action.stage`, `window.__game`), không cần mã đo trong game, nên đo được cả bản trước lẫn bản sau một thay đổi.
//  - mốc sát thương: khung mà `sim.time` vượt `at + sec` (`at` = giây mô phỏng sau bước phát cue `tele` / `swing`; đặc chiêu 0,8 s, đòn thường 0,3 s);
//  - mốc vạch nổ: khung mà mục VFX của vạch báo (`vfx.hazard`) kết thúc;
//  - mốc động tác: khung mà clip đang phát của quái vượt khung chạm (`shot.impact`, thiếu thì bảng `impacts[id][clip]`).
// `stops` (giây mô phỏng sau `at`, mỗi mốc khựng 90 ms như khựng đòn nặng nhất `STAGE_HOLD_MS`): ép khựng đòn trong cửa sổ vạch báo để đo độ trôi.
import type { Page } from 'playwright';

export interface SyncRow {
  kind: 'tele' | 'swing';
  id: string;
  boss: boolean;
  elite: boolean;
  /** Số lần ép khựng trong cửa sổ, tổng ms khựng. */
  stops: number;
  frozenMs: number;
  /** Lệch (ms, + = muộn hơn sát thương) của vạch nổ / khung chạm động tác so với khung sát thương; null = không thấy. */
  ringMs: number | null;
  animMs: number | null;
  clip: string | null;
}

export interface SyncOpts {
  /** Mốc ép khựng (giây mô phỏng sau cue `tele`); rỗng = không ép. */
  stops: number[];
  stopSec: number;
  /** Khung chạm clip đòn thường (giây ở 1×) theo id quái khi `shot.impact` không có (bản trước). */
  impacts: Record<string, Record<string, number>>;
}

export async function installSyncProbe(pg: Page, o: SyncOpts): Promise<void> {
  await pg.evaluate((o) => {
    /* eslint-disable @typescript-eslint/no-explicit-any */
    const w = window as any;
    const g = w.__game;
    const A = w.__action;
    interface Rec {
      kind: 'tele' | 'swing';
      src: number;
      id: string;
      boss: boolean;
      elite: boolean;
      at: number;
      sec: number;
      born: number;
      dmgT: number | null;
      ringT: number | null;
      animT: number | null;
      clip: string | null;
      ring: boolean;
      stops: number;
      prevAct: any;
      prevT: number;
      simSrc: any;
    }
    // không khai báo hàm có tên trong `evaluate` (tsx chèn `__name`, trang không có): gán hàm vào thuộc tính
    const P = { now: performance.now(), pend: [] as Rec[], rows: [] as unknown[], src: null as any, wrap: null as unknown as (src: any) => void };
    w.__sync = P;
    P.wrap = function (src: any): void {
      P.src = src;
      P.pend.length = 0;
      const sim = src.sim;
      const step = sim.step.bind(sim);
      sim.step = (dt: number, inp: unknown) => {
        const cues = step(dt, inp);
        const at = sim.time;
        for (const c of cues) {
          const k = c.k === 'tele' ? 'tele' : c.k === 'swing' ? 'swing' : null;
          if (!k) continue;
          const e = sim.ents[c.src];
          if (!e || e.team === 0 || !(e.boss || e.elite)) continue;
          P.pend.push({ kind: k, src: c.src, id: e.id, boss: !!e.boss, elite: !!e.elite, at, sec: k === 'tele' ? c.sec : 0.3, born: P.now, dmgT: null, ringT: null, animT: null, clip: null, ring: false, stops: 0, prevAct: null, prevT: 0, simSrc: src });
        }
        return cues;
      };
    };
    const vfx = g.vfx;
    const hz = vfx.hazard;
    vfx.hazard = function (...args: unknown[]) {
      const r = hz.apply(this, args);
      const it = vfx.items[vfx.items.length - 1];
      const rec = P.pend.find((x) => x.kind === 'tele' && !x.ring);
      if (rec && it) {
        rec.ring = true;
        const end = it.end;
        it.end = () => {
          rec.ringT = P.now;
          end();
        };
      }
      return r;
    };
    const fr = g.frame;
    g.frame = function (this: unknown) {
      P.now = performance.now();
      fr.call(g);
      const st = A.stage;
      const src = st?.src;
      if (!src) return;
      if (src !== P.src) P.wrap(src);
      const t = src.sim.time;
      for (let i = P.pend.length - 1; i >= 0; i--) {
        const r = P.pend[i]!;
        if (r.dmgT === null && t >= r.at + r.sec - 1e-6) r.dmgT = P.now;
        if (r.kind === 'tele' && r.stops < o.stops.length && t >= r.at + o.stops[r.stops]! - 1e-6) {
          src.freeze = Math.max(src.freeze, o.stopSec);
          src.acc = 0;
          r.stops++;
        }
        const model = g.ents.monsters.get(st.pres.monId(r.src))?.model;
        const sh = model?.shot;
        if (r.animT === null && sh?.action) {
          const name = sh.action.getClip().name;
          const imp = sh.impact ?? o.impacts[model.def?.id]?.[name];
          const at = sh.action.time;
          if (imp !== undefined && sh.action === r.prevAct && r.prevT < imp && at >= imp) {
            r.animT = P.now;
            r.clip = name;
          }
          r.prevAct = sh.action;
          r.prevT = at;
        }
        const done = r.dmgT !== null && (r.kind === 'swing' || r.ringT !== null) && r.animT !== null;
        if (done || P.now - r.born > 4000) {
          P.pend.splice(i, 1);
          if (r.dmgT === null) continue;
          P.rows.push({
            kind: r.kind,
            id: r.id,
            boss: r.boss,
            elite: r.elite,
            stops: r.stops,
            frozenMs: Math.round(r.stops * o.stopSec * 1000),
            ringMs: r.kind === 'tele' && r.ringT !== null ? Math.round(r.ringT - r.dmgT) : null,
            animMs: r.animT !== null ? Math.round(r.animT - r.dmgT) : null,
            clip: r.clip,
          });
        }
      }
    };
  }, o);
}

export function syncRows(pg: Page): Promise<SyncRow[]> {
  return pg.evaluate(() => ((window as unknown as { __sync?: { rows: SyncRow[] } }).__sync?.rows ?? []) as SyncRow[]);
}

/** Tóm tắt theo (loại, id): số mẫu, trung vị / lớn nhất |lệch| của vạch và động tác. */
export function syncSummary(rows: readonly SyncRow[]): Record<string, { n: number; ringMed: number | null; ringMax: number | null; animMed: number | null; animMax: number | null; clips: string[] }> {
  const out: Record<string, { n: number; ringMed: number | null; ringMax: number | null; animMed: number | null; animMax: number | null; clips: string[] }> = {};
  const med = (a: number[]): number | null => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)]! : null);
  const mx = (a: number[]): number | null => (a.length ? a.reduce((m, x) => (Math.abs(x) > Math.abs(m) ? x : m), 0) : null);
  const groups = new Map<string, SyncRow[]>();
  for (const r of rows) {
    const k = `${r.kind}:${r.id}${r.stops ? `:stop${r.frozenMs}` : ''}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  }
  for (const [k, rs] of groups) {
    const ring = rs.map((r) => r.ringMs).filter((x): x is number => x !== null);
    const anim = rs.map((r) => r.animMs).filter((x): x is number => x !== null);
    out[k] = { n: rs.length, ringMed: med(ring), ringMax: mx(ring), animMed: med(anim), animMax: mx(anim), clips: [...new Set(rs.map((r) => r.clip ?? '-'))] };
  }
  return out;
}
