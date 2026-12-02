import { MAX_LEVEL, majorRealmOf } from '@dtl/shared';

/** Một mốc đại cảnh giới trên "đạo lộ" núi của trang Tu Luyện (concept ns02). */
export interface RealmNode {
  /** Chỉ số đại cảnh giới (`majorRealmOf`). */
  major: number;
  /** Cấp đầu tiên của đại cảnh giới. */
  level: number;
  x: number;
  y: number;
  state: 'done' | 'now' | 'next';
}

/** Cấp đầu tiên của mỗi đại cảnh giới, theo thứ tự (quét 1..MAX_LEVEL bằng `majorRealmOf`, không chép ngưỡng). */
export function realmStarts(): number[] {
  const out: number[] = [];
  let prev = -1;
  for (let lv = 1; lv <= MAX_LEVEL; lv++) {
    const m = majorRealmOf(lv);
    if (m !== prev) out.push(lv);
    prev = m;
  }
  return out;
}

/**
 * Đường mòn leo núi uốn khúc từ chân trái lên đỉnh phải trong khung `w×h`, mỗi đại cảnh giới một mốc; mốc hiện tại `now`, đã qua `done`.
 * Trả mốc + chuỗi `d` (đường cong bậc hai đi qua trung điểm các mốc) cho SVG.
 */
export function realmPath(level: number, w = 240, h = 120): { nodes: RealmNode[]; d: string } {
  const starts = realmStarts();
  const cur = majorRealmOf(level);
  const n = starts.length;
  const nodes = starts.map((lv, i): RealmNode => {
    const t = n > 1 ? i / (n - 1) : 0;
    const swing = (i % 2 === 0 ? -1 : 1) * w * 0.06;
    const m = majorRealmOf(lv);
    return {
      major: m,
      level: lv,
      x: Math.round((w * (0.12 + 0.76 * t) + swing) * 10) / 10,
      y: Math.round((h - 10 - t * (h - 28) + (i % 2 === 0 ? 0 : -h * 0.04)) * 10) / 10,
      state: m < cur ? 'done' : m === cur ? 'now' : 'next',
    };
  });
  let d = '';
  if (nodes.length > 0) {
    d = `M${nodes[0]!.x} ${nodes[0]!.y}`;
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1]!;
      const b = nodes[i]!;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      d += ` Q${a.x} ${my} ${mx} ${my} T${b.x} ${b.y}`;
    }
  }
  return { nodes, d };
}
