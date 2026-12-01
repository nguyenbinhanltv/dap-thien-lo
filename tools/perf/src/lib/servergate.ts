// Phần thuần của cổng server (`pnpm perf:server`) cho game idle: gom mẫu `/health` (nhịp bơm idle, CPU, RSS), đọc độ trễ phản hồi của bot, áp ngưỡng, dựng bảng Markdown.

/** Một lần hỏi `/health` (đã rút gọn từ `idle` + `proc`). */
export interface HealthPoll {
  sessions: number;
  farming: number;
  battles: number;
  avgBattleMs: number;
  /** Nhịp bơm của hub idle (`idle.pump`): `n` mẫu, p95 và lớn nhất (ms) của thời gian một nhịp. */
  pumpN: number;
  pumpP95: number;
  pumpMax: number;
  cpuPct: number;
  rssMB: number;
}

export interface PollStats {
  samples: number;
  sessionsMax: number;
  farmingMax: number;
  /** Số trận chính thức server chạy trong cửa sổ đo (hiệu giữa mẫu cuối và mẫu đầu). */
  battlesDelta: number;
  avgBattleMs: number;
  pumpP95Median: number;
  pumpP95Max: number;
  pumpMax: number;
  cpuMedian: number;
  cpuMax: number;
  rssMax: number;
}

/** Một dòng báo cáo độ trễ của bot: `<loại tin>  n=…  p50 … ms  p95 … ms  max … ms`. */
export interface LatencyRow {
  type: string;
  n: number;
  p50: number;
  p95: number;
  max: number;
}

export interface ServerGateLimits {
  /** Trần p95 (ms) của một nhịp bơm idle (cả mô phỏng trong ngân sách 8 ms lẫn gửi cho mọi client; mặc định 25). */
  tickMs: number;
  /** Số bot tối thiểu phải vào được (thường = số bot yêu cầu). */
  minBots: number;
  /** Trần CPU trung vị (%) của tiến trình server. */
  cpuPct: number;
  /** Trần RSS (MB). */
  rssMb: number;
  /** Trần p95 độ trễ phản hồi (ms) của mọi loại tin bot gửi. */
  latencyMs: number;
}

export interface ServerGateInput {
  botsWanted: number;
  botsJoined: number;
  poll: PollStats | null;
  latency: LatencyRow[];
  /** Số dòng log bot có `refId` (gói state bị cắt, xem `viewSerializer.ts`). */
  refIdLines: number;
  /** `null` = không chạy đối soát sổ cái. */
  ledgerOk: boolean | null;
  ledgerSummary: string;
  kbpsPerBotP95: number | null;
}

export interface GateCheck {
  name: string;
  value: string;
  limit: string;
  ok: boolean;
}

const median = (a: number[]): number => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
const r2 = (x: number): number => Number(x.toFixed(2));

/** Gom các lần hỏi `/health`; bỏ mẫu lúc hub chưa có ai (bơm trống nên p95 vô nghĩa). Trả null nếu không có mẫu nào. */
export function pollStats(polls: HealthPoll[]): PollStats | null {
  const live = polls.filter((p) => p.sessions > 0);
  if (!live.length) return null;
  const pump = live.filter((p) => p.pumpN > 0);
  const first = live[0]!;
  const last = live[live.length - 1]!;
  return {
    samples: live.length,
    sessionsMax: Math.max(...live.map((p) => p.sessions)),
    farmingMax: Math.max(...live.map((p) => p.farming)),
    battlesDelta: Math.max(0, last.battles - first.battles),
    avgBattleMs: r2(last.avgBattleMs),
    pumpP95Median: r2(median(pump.map((p) => p.pumpP95))),
    pumpP95Max: pump.length ? Math.max(...pump.map((p) => p.pumpP95)) : 0,
    pumpMax: pump.length ? Math.max(...pump.map((p) => p.pumpMax)) : 0,
    cpuMedian: r2(median(live.map((p) => p.cpuPct))),
    cpuMax: Math.max(...live.map((p) => p.cpuPct)),
    rssMax: Math.max(...live.map((p) => p.rssMB)),
  };
}

/** Đọc bảng "Độ trễ phản hồi" bot in ra khi thoát (`apps/bot-client/src/idle.ts`). */
export function parseLatency(lines: string[]): LatencyRow[] {
  const out: LatencyRow[] = [];
  for (const l of lines) {
    const m = /^(\S+)\s+n=\s*(\d+)\s+p50\s+(\d+) ms\s+p95\s+(\d+) ms\s+max\s+(\d+) ms/.exec(l.trim());
    if (m) out.push({ type: m[1]!, n: Number(m[2]), p50: Number(m[3]), p95: Number(m[4]), max: Number(m[5]) });
  }
  return out;
}

export function evaluate(inp: ServerGateInput, lim: ServerGateLimits): { ok: boolean; checks: GateCheck[] } {
  const checks: GateCheck[] = [];
  checks.push({ name: 'Bot vào được', value: `${inp.botsJoined}/${inp.botsWanted}`, limit: `≥ ${lim.minBots}`, ok: inp.botsJoined >= lim.minBots });
  const p = inp.poll;
  if (!p) {
    checks.push({ name: 'Mẫu `/health`', value: '0', limit: '≥ 1 lần hỏi có phiên idle', ok: false });
  } else {
    checks.push({ name: `Trận server chạy (${p.sessionsMax} phiên, ${p.farmingMax} đang cày)`, value: `${p.battlesDelta} trận, ${p.avgBattleMs} ms/trận`, limit: '≥ 1 trận', ok: p.battlesDelta >= 1 });
    checks.push({
      name: 'Nhịp bơm idle p95',
      value: `lớn nhất ${p.pumpP95Max} ms, giữa ${p.pumpP95Median} ms (nhịp dài nhất ${p.pumpMax} ms, ${p.samples} mẫu)`,
      limit: `≤ ${lim.tickMs} ms`,
      ok: p.pumpP95Max <= lim.tickMs,
    });
    checks.push({ name: 'CPU tiến trình server (trung vị)', value: `${p.cpuMedian}% (lớn nhất ${p.cpuMax}%)`, limit: `≤ ${lim.cpuPct}%`, ok: p.cpuMedian <= lim.cpuPct });
    checks.push({ name: 'RSS server', value: `${p.rssMax} MB`, limit: `≤ ${lim.rssMb} MB`, ok: p.rssMax <= lim.rssMb });
  }
  const worst = [...inp.latency].sort((a, b) => b.p95 - a.p95)[0];
  if (worst) checks.push({ name: `Độ trễ phản hồi p95 (xấu nhất: \`${worst.type}\`, n=${worst.n})`, value: `${worst.p95} ms`, limit: `≤ ${lim.latencyMs} ms`, ok: worst.p95 <= lim.latencyMs });
  else checks.push({ name: 'Độ trễ phản hồi của bot', value: 'không đọc được', limit: 'có bảng độ trễ', ok: false });
  checks.push({ name: 'Dòng `refId` (gói state hỏng)', value: String(inp.refIdLines), limit: '0', ok: inp.refIdLines === 0 });
  if (inp.ledgerOk !== null) checks.push({ name: 'Sổ cái (`ledger:check`)', value: inp.ledgerSummary, limit: 'khớp', ok: inp.ledgerOk });
  return { ok: checks.every((c) => c.ok), checks };
}

export function gateMarkdown(inp: ServerGateInput, checks: GateCheck[], ok: boolean, note: string): string {
  const rows = checks.map((c) => `| ${c.name} | ${c.value} | ${c.limit} | ${c.ok ? 'đạt' : '**KHÔNG ĐẠT**'} |`);
  const lat = inp.latency.map((r) => `| \`${r.type}\` | ${r.n} | ${r.p50} | ${r.p95} | ${r.max} |`);
  return [
    `### Cổng server (idle): ${ok ? 'ĐẠT' : 'KHÔNG ĐẠT'}`,
    '',
    note,
    '',
    '| Kiểm | Đo được | Ngưỡng | Kết quả |',
    '|---|---|---|---|',
    ...rows,
    '',
    inp.kbpsPerBotP95 === null ? '' : `Băng thông nhận p95: ${inp.kbpsPerBotP95} KB/s mỗi bot (chỉ ghi lại, không chặn).`,
    '',
    ...(lat.length ? ['| Loại tin | n | p50 ms | p95 ms | max ms |', '|---|---|---|---|---|', ...lat, ''] : []),
  ].join('\n');
}
