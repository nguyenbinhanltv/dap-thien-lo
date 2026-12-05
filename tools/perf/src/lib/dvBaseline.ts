// Mốc số đo của bộ hồi quy Diễn Võ Trường (DV2-6a, `pnpm shots dienvo --suite`): phần thuần (dựng mốc từ số đo đã gom, so hai mốc, bảng markdown),
// không đụng trình duyệt nên có test (dvBaseline.test.ts, dữ liệu tổng hợp). Mốc là JSON NGOÀI repo (mặc định `D:\claude-tmp\dv2-baseline\<renderer>.json`).
// Luật "lùi": giá trị hiện tại TỆ HƠN mốc quá ngưỡng `REGRESS_TOL` (cao hơn = tệ hơn với mọi chỉ số ở đây). Ngưỡng chọn rộng hơn dao động giữa hai lượt chạy
// liền nhau trên cùng máy (đo 05/12, xem docs/handbook/dien-vo-truong.md mục "Bộ hồi quy"); CPU phụ thuộc máy nên ngưỡng CPU rộng.

/** Một dòng Chạy tất cả chiêu (phần mốc giữ). */
export interface SkillMark {
  /** % điểm ảnh luma ≥ 235 / ≥ 250 ở đỉnh. */
  l235: number;
  l250: number;
  /** Draw call đỉnh và ngay trước khi phát. */
  draw: number;
  draw0: number;
  /** Pool `KF`: ô bận đỉnh, job bận đỉnh, số lần bị từ chối chỗ. */
  busy: number;
  jobs: number;
  drops: number;
}

/** Một mục Chạy tất cả quái: lệch khung trúng lớn nhất (|ms|, null = không đo được) + cờ. */
export interface MonMark {
  skew: number | null;
  flags: string[];
}

/** Một kịch bản phòng di chuyển: trôi chân (max R/L, tỉ lệ), độ đổ (max tới/lùi, °), ngực − mục tiêu khi chém chạy (tb, °; NaN = không có khung chém). */
export interface LocoMark {
  slip: number;
  lean: number;
  chest: number;
}

/** Draw/CPU của sân khấu chơi tay (cùng cách đo `pnpm shots idlestage --mode action`). */
export interface IdleMark {
  frames: number;
  drawP95: number;
  drawMax: number;
  cpuAvg: number;
  cpuP95: number;
}

export interface DvBaseline {
  v: 1;
  renderer: string;
  /** Giờ ghi (ISO) + commit của cây đang chạy + ghi chú tùy ý. */
  at: string;
  commit: string;
  note: string;
  /** Bản ngắn hay đủ của bộ (bảng chiêu luôn đủ trong shots; ghi để biết hai mốc có cùng điều kiện). */
  full: boolean;
  skills: Record<string, SkillMark>;
  /** Kiểm khớp #C80 (Lôi Đình Kiếm Ý 5) đọc bằng bộ đọc của phòng tập; null = không chạy. */
  c80: { l250: number; l235: number } | null;
  mons: Record<string, MonMark>;
  /** Mục tràn khung camera game. */
  monOver: { horde: string[]; action: string[] };
  loco: Record<string, LocoMark>;
  idle: IdleMark | null;
}

/**
 * Ngưỡng "lùi" (giá trị hiện tại − mốc > ngưỡng). Đơn vị theo chỉ số:
 * chói ≥ 250 / ≥ 235: điểm % + phần tỉ lệ theo mốc (`*Rel`: chiêu chói nhiều dao động lớn giữa các lượt; đo 05–06/12 sáu lượt `--suite` WebGPU:
 * Vạn Kiếm Quy Tông ≥ 250 19,9–26,5 %, Mai Hoa Phong Ấn ≥ 235 77,0–86,3 %; chiêu ít chói phần lớn lệch < 0,2 điểm nhưng Trận Kiếm Vũ ≥ 235 có một
 * lượt 4,28 so với 1,55–1,64 ở năm lượt kia, nên ≥ 235 tuyệt đối 3 điểm; ảnh đỉnh là max của các mẫu nên nhạy với khung lẻ);
 * draw: draw call (dao động ≤ 2); drops: lần; lệch khung trúng: ms; trôi chân: tỉ lệ; đổ/ngực: độ (hai mục này tất định, dao động ~0);
 * CPU: ms (CPU p95 sân khấu chơi tay 3,4–5,4 ms giữa các lượt, ngân sách 8 ms).
 */
export const REGRESS_TOL = {
  l250: 0.3,
  l250Rel: 0.4,
  l235: 3,
  l235Rel: 0.2,
  draw: 6,
  drops: 0,
  c80l250: 0.15,
  c80l235: 1,
  skewMs: 25,
  slip: 0.03,
  leanDeg: 1.5,
  chestDeg: 3,
  idleDraw: 10,
  idleCpuMs: 2.5,
} as const;
export type RegressTol = { [K in keyof typeof REGRESS_TOL]: number };

export type RegressGroup = 'skill' | 'c80' | 'mon' | 'loco' | 'idle';
export type RegressKind = 'regress' | 'better' | 'new' | 'gone';

export interface RegressRow {
  group: RegressGroup;
  /** id timeline / quái / kịch bản; '' cho chỉ số một dòng (c80, idle). */
  key: string;
  metric: string;
  base: number | string | null;
  cur: number | string | null;
  /** cur − base (null khi không so được). */
  delta: number | null;
  tol: number | null;
  kind: RegressKind;
}

export interface RegressReport {
  rows: RegressRow[];
  regress: number;
  better: number;
  added: number;
  gone: number;
  /** Hai mốc khác điều kiện (renderer / bản ngắn-đủ): vẫn so nhưng ghi chú. */
  notes: string[];
}

const fin = (v: number | null | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

/** So một chỉ số "cao hơn = tệ hơn": trả dòng khi lùi quá ngưỡng hoặc tốt lên quá ngưỡng, không thì null. */
function cmp(group: RegressGroup, key: string, metric: string, base: number | null | undefined, cur: number | null | undefined, tol: number): RegressRow | null {
  if (!fin(base) || !fin(cur)) return null;
  const delta = cur - base;
  if (delta > tol) return { group, key, metric, base, cur, delta, tol, kind: 'regress' };
  // "tốt lên" chỉ ghi khi đổi rõ (quá ngưỡng về phía tốt), để bảng không đầy dao động
  if (tol > 0 && delta < -tol) return { group, key, metric, base, cur, delta, tol, kind: 'better' };
  return null;
}

const r3 = (v: number): number => Math.round(v * 1000) / 1000;

/** Ngưỡng tuyệt đối + phần tỉ lệ theo giá trị mốc (mốc không phải số thì chỉ phần tuyệt đối). */
export function relTol(abs: number, rel: number, base: number | null | undefined): number {
  return r3(abs + (fin(base) ? rel * Math.max(0, base) : 0));
}

/** So mốc `base` với lần chạy `cur`. Mục chỉ có ở một bên ghi `new` / `gone` (không tính là lùi). */
export function compareBaseline(base: DvBaseline, cur: DvBaseline, tol: RegressTol = REGRESS_TOL): RegressReport {
  const rows: RegressRow[] = [];
  const push = (x: RegressRow | null): void => void (x && rows.push(x));
  const notes: string[] = [];
  if (base.renderer !== cur.renderer) notes.push(`renderer khác: mốc ${base.renderer}, lần này ${cur.renderer}`);
  if (base.full !== cur.full) notes.push(`mốc chạy bản ${base.full ? 'đủ' : 'ngắn'}, lần này bản ${cur.full ? 'đủ' : 'ngắn'}`);
  const presence = (group: RegressGroup, b: Record<string, unknown>, c: Record<string, unknown>): string[] => {
    const both: string[] = [];
    for (const k of Object.keys(c)) if (k in b) both.push(k);
    else rows.push({ group, key: k, metric: 'mục', base: null, cur: 'có', delta: null, tol: null, kind: 'new' });
    for (const k of Object.keys(b)) if (!(k in c)) rows.push({ group, key: k, metric: 'mục', base: 'có', cur: null, delta: null, tol: null, kind: 'gone' });
    return both.sort();
  };
  for (const k of presence('skill', base.skills, cur.skills)) {
    const b = base.skills[k]!;
    const c = cur.skills[k]!;
    push(cmp('skill', k, 'chói ≥250 %', b.l250, c.l250, relTol(tol.l250, tol.l250Rel, b.l250)));
    push(cmp('skill', k, 'chói ≥235 %', b.l235, c.l235, relTol(tol.l235, tol.l235Rel, b.l235)));
    push(cmp('skill', k, 'draw đỉnh', b.draw, c.draw, tol.draw));
    push(cmp('skill', k, 'pool bỏ ô', b.drops, c.drops, tol.drops));
  }
  if (base.c80 && cur.c80) {
    push(cmp('c80', '', 'chói ≥250 %', base.c80.l250, cur.c80.l250, tol.c80l250));
    push(cmp('c80', '', 'chói ≥235 %', base.c80.l235, cur.c80.l235, tol.c80l235));
  }
  for (const k of presence('mon', base.mons, cur.mons)) {
    const b = base.mons[k]!;
    const c = cur.mons[k]!;
    push(cmp('mon', k, 'lệch khung trúng ms', b.skew, c.skew, tol.skewMs));
    for (const f of c.flags) if (!b.flags.includes(f)) rows.push({ group: 'mon', key: k, metric: `cờ ${f}`, base: '–', cur: f, delta: null, tol: null, kind: 'regress' });
    for (const f of b.flags) if (!c.flags.includes(f)) rows.push({ group: 'mon', key: k, metric: `cờ ${f}`, base: f, cur: '–', delta: null, tol: null, kind: 'better' });
  }
  for (const cam of ['horde', 'action'] as const) {
    const was = new Set(base.monOver[cam]);
    for (const id of cur.monOver[cam]) if (!was.has(id)) rows.push({ group: 'mon', key: id, metric: `tràn khung ${cam}`, base: '–', cur: 'tràn', delta: null, tol: null, kind: 'regress' });
  }
  for (const k of presence('loco', base.loco, cur.loco)) {
    const b = base.loco[k]!;
    const c = cur.loco[k]!;
    push(cmp('loco', k, 'trôi chân', b.slip, c.slip, tol.slip));
    push(cmp('loco', k, 'độ đổ °', b.lean, c.lean, tol.leanDeg));
    push(cmp('loco', k, 'ngực − mục tiêu °', b.chest, c.chest, tol.chestDeg));
  }
  if (base.idle && cur.idle) {
    push(cmp('idle', '', 'draw p95', base.idle.drawP95, cur.idle.drawP95, tol.idleDraw));
    push(cmp('idle', '', 'CPU p95 ms', base.idle.cpuP95, cur.idle.cpuP95, tol.idleCpuMs));
  }
  for (const x of rows) {
    if (typeof x.base === 'number') x.base = r3(x.base);
    if (typeof x.cur === 'number') x.cur = r3(x.cur);
    if (x.delta !== null) x.delta = r3(x.delta);
  }
  const n = (k: RegressKind): number => rows.filter((x) => x.kind === k).length;
  return { rows, regress: n('regress'), better: n('better'), added: n('new'), gone: n('gone'), notes };
}

const GROUP_MD: Record<RegressGroup, string> = { skill: 'Chiêu', c80: '#C80', mon: 'Quái', loco: 'Di chuyển', idle: 'Sân khấu chơi tay' };
const KIND_MD: Record<RegressKind, string> = { regress: 'LÙI', better: 'tốt lên', new: 'mới', gone: 'mất' };
const cell = (v: number | string | null): string => (v === null ? '–' : String(v));
const sign = (v: number | null): string => (v === null ? '–' : `${v > 0 ? '+' : ''}${v}`);

/** Bảng markdown của lần so (report.md + `<renderer>-baseline.md`). */
export function regressMarkdown(rep: RegressReport, o: { baseFile: string; base: Pick<DvBaseline, 'at' | 'commit'>; tol?: RegressTol }): string {
  const tol = o.tol ?? REGRESS_TOL;
  const head = [
    `So với mốc \`${o.baseFile}\` (ghi ${o.base.at}, commit ${o.base.commit || '?'}): **${rep.regress} lùi**, ${rep.better} tốt lên, ${rep.added} mục mới, ${rep.gone} mục mất.`,
    ...rep.notes.map((x) => `- Lưu ý: ${x}`),
    '',
    `Ngưỡng lùi (hiện tại − mốc >): chói ≥250 +${tol.l250} điểm % + ${Math.round(tol.l250Rel * 100)}% mốc, ≥235 +${tol.l235} điểm % + ${Math.round(tol.l235Rel * 100)}% mốc, draw đỉnh chiêu +${tol.draw}, pool bỏ ô +${tol.drops}; #C80 ≥250 +${tol.c80l250} / ≥235 +${tol.c80l235} điểm %; lệch khung trúng +${tol.skewMs} ms, cờ quái mới, mục tràn khung mới; trôi chân +${tol.slip}, độ đổ +${tol.leanDeg}°, ngực +${tol.chestDeg}°; sân khấu chơi tay draw p95 +${tol.idleDraw}, CPU p95 +${tol.idleCpuMs} ms.`,
    '',
  ];
  if (!rep.rows.length) return [...head, 'Không có dòng nào lệch quá ngưỡng.', ''].join('\n');
  const order: RegressKind[] = ['regress', 'better', 'new', 'gone'];
  const rows = [...rep.rows].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  return [
    ...head,
    '| Kết luận | Nhóm | Mục | Chỉ số | Mốc | Lần này | Chênh | Ngưỡng |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map((x) => `| ${KIND_MD[x.kind]} | ${GROUP_MD[x.group]} | ${x.key || '–'} | ${x.metric} | ${cell(x.base)} | ${cell(x.cur)} | ${sign(x.delta)} | ${x.tol === null ? '–' : x.tol} |`),
    '',
  ].join('\n');
}

/** Đọc mốc từ chuỗi JSON (sai phiên bản / hỏng → null). */
export function parseBaseline(text: string): DvBaseline | null {
  try {
    const b = JSON.parse(text) as Partial<DvBaseline>;
    if (b.v !== 1 || typeof b.renderer !== 'string' || !b.skills || !b.mons || !b.loco || !b.monOver) return null;
    return b as DvBaseline;
  } catch {
    return null;
  }
}

/** Mốc của một kịch bản phòng di chuyển từ digest (`GaitDigest` của client). */
export function locoMark(d: Record<string, number>): LocoMark {
  const mx = (a: number | undefined, b: number | undefined): number => {
    const xs = [a, b].filter(fin);
    return xs.length ? Math.max(...xs) : NaN;
  };
  return { slip: mx(d.slipR, d.slipL), lean: mx(d.leanFwd, d.leanBack), chest: fin(d.chestRun) ? d.chestRun : NaN };
}

/** Lệch khung trúng lớn nhất (|ms|) của một mục quái qua các đòn; null khi không đòn nào đo được lệch. */
export function monSkew(atk: Record<string, { skew: number | null } | undefined>): number | null {
  let m: number | null = null;
  for (const a of Object.values(atk)) if (a && a.skew !== null && Number.isFinite(a.skew)) m = Math.max(m ?? 0, Math.abs(a.skew));
  return m;
}

/** Bách phân vị p (0..1) của mảng đã sắp xếp tăng dần. */
export const pctOf = (sorted: readonly number[], p: number): number => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;

/** Draw/CPU của các khung đo ([ms, draw, tam giác] mỗi khung) như `pnpm shots idlestage --mode action`. */
export function idleMark(f: readonly (readonly number[])[]): IdleMark {
  const cpu = f.map((x) => x[0]!).sort((a, b) => a - b);
  const draws = f.map((x) => x[1]!).sort((a, b) => a - b);
  return {
    frames: cpu.length,
    drawP95: pctOf(draws, 0.95),
    drawMax: draws[draws.length - 1] ?? 0,
    cpuAvg: +(cpu.reduce((a, b) => a + b, 0) / Math.max(1, cpu.length)).toFixed(2),
    cpuP95: +pctOf(cpu, 0.95).toFixed(2),
  };
}
