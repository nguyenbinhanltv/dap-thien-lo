// Đọc dòng log của bot idle (`apps/bot-client/src/idle.ts`): KB/s nhận mỗi bot và p95 nhịp bơm idle phía server.

/** Lấy KB/s mỗi bot và p95 nhịp bơm từ các dòng báo cáo mỗi 10 s (`… bơm p95=1.2ms max=3ms | RSS … | 4.5 KB/s/bot`). */
export function parseBotLines(lines: string[]): { kbps: number[]; tick: number[] } {
  const kbps: number[] = [];
  const tick: number[] = [];
  for (const l of lines) {
    const k = /([0-9.]+) KB\/s\/bot/.exec(l);
    if (k) kbps.push(Number(k[1]));
    const t = /bơm p95=([0-9.]+)ms/.exec(l);
    if (t) tick.push(Number(t[1]));
  }
  return { kbps, tick };
}
