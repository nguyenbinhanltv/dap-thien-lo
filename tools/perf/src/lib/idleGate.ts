// Cổng hiệu năng sân khấu idle (quality-plan Q4): phần thuần, không đụng trình duyệt nên có test.
// Đầu vào là một dòng đo của `pnpm shots idlestage --perf 1` và, nếu có, dòng baseline cùng cảnh.
// Luật:
//  - CHẶN trên SỐ ĐẾM không phụ thuộc máy: draw call, tam giác, số texture (vượt ngân sách, hoặc tệ hơn baseline quá `tol`
//    cộng một khoảng tuyệt đối nhỏ để dao động vài hạt/vài quái giữa hai lượt không chặn oan).
//  - CPU p95 của `Game.frame()` chỉ chặn khi vượt ngân sách tuyệt đối (8 ms); tệ hơn baseline quá 50% thì CẢNH BÁO (ms phụ thuộc máy).
//  - Heap JS chỉ ghi và cảnh báo (dao động theo GC).
//  - Baseline khác backend, viewport hoặc style thì CHẶN thay vì so chéo (số đếm khác thật giữa WebGPU và WebGL2).

export interface IdlePerfRow {
  scenario: string;
  speed: number;
  renderer: string;
  viewport: string;
  /** Giá trị `?style=` lúc đo (`thuymac` = mặc định người chơi thấy). */
  style: string;
  frames: number;
  cpuAvgMs: number;
  cpuP95Ms: number;
  cpuMaxMs: number;
  drawMax: number;
  trisMax: number;
  textures: number;
  geometries: number;
  heapMB: number | null;
}

export interface IdleBaseline {
  version: 1;
  /** Nguồn gốc: commit của `main` lúc đo, máy đo. */
  note: string;
  rows: IdlePerfRow[];
}

/** Ngân sách desktop của sân khấu idle (CLAUDE.md "Ngân sách hiệu năng"). */
export const IDLE_BUDGET = { draw: 300, tris: 2_000_000, cpuP95Ms: 8 } as const;

/** Khoảng tuyệt đối cộng thêm vào dung sai tương đối. */
const SLACK = { draw: 4, tris: 20_000, textures: 3 } as const;

export const rowKey = (r: Pick<IdlePerfRow, 'scenario' | 'speed'>): string => `${r.scenario}@x${r.speed}`;

export function findBaseline(b: IdleBaseline | null | undefined, row: IdlePerfRow): IdlePerfRow | undefined {
  return b?.rows.find((x) => rowKey(x) === rowKey(row));
}

export interface IdleGateResult {
  fail: string[];
  warn: string[];
}

export function checkIdlePerf(row: IdlePerfRow, base?: IdlePerfRow, tol = 0.1): IdleGateResult {
  const fail: string[] = [];
  const warn: string[] = [];
  if (row.frames < 60) fail.push(`chỉ đo được ${row.frames} khung: lần đo không hợp lệ`);
  if (row.drawMax > IDLE_BUDGET.draw) fail.push(`draw call ${row.drawMax} vượt ngân sách ${IDLE_BUDGET.draw}`);
  if (row.trisMax > IDLE_BUDGET.tris) fail.push(`tam giác ${row.trisMax} vượt ngân sách ${IDLE_BUDGET.tris}`);
  if (row.cpuP95Ms > IDLE_BUDGET.cpuP95Ms) fail.push(`CPU p95 ${row.cpuP95Ms} ms vượt ngân sách ${IDLE_BUDGET.cpuP95Ms} ms`);
  if (!base) {
    warn.push('không có baseline cho cảnh này: chỉ áp ngân sách');
    return { fail, warn };
  }
  if (base.renderer !== row.renderer || base.viewport !== row.viewport || base.style !== row.style) {
    fail.push(`baseline đo ở ${base.renderer} ${base.viewport} style=${base.style}, lần này ${row.renderer} ${row.viewport} style=${row.style}: không so chéo`);
    return { fail, warn };
  }
  const worse = (name: string, now: number, was: number, slack: number): void => {
    if (now > was * (1 + tol) + slack) fail.push(`${name} ${now} tệ hơn baseline ${was} quá ${Math.round(tol * 100)}%`);
  };
  worse('draw call', row.drawMax, base.drawMax, SLACK.draw);
  worse('tam giác', row.trisMax, base.trisMax, SLACK.tris);
  worse('texture', row.textures, base.textures, SLACK.textures);
  if (row.cpuP95Ms > base.cpuP95Ms * 1.5 + 0.5) warn.push(`CPU p95 ${row.cpuP95Ms} ms so với baseline ${base.cpuP95Ms} ms (phụ thuộc máy, chỉ cảnh báo)`);
  if (row.heapMB !== null && base.heapMB !== null && row.heapMB > base.heapMB * 1.3 + 20) warn.push(`heap JS ${row.heapMB} MB so với baseline ${base.heapMB} MB`);
  return { fail, warn };
}

/** Gộp một dòng đo vào baseline (thay dòng cùng cảnh, giữ các cảnh khác). */
export function mergeBaseline(b: IdleBaseline | null | undefined, row: IdlePerfRow, note: string): IdleBaseline {
  const rows = (b?.rows ?? []).filter((x) => rowKey(x) !== rowKey(row));
  rows.push(row);
  rows.sort((a, c) => rowKey(a).localeCompare(rowKey(c)));
  return { version: 1, note, rows };
}
