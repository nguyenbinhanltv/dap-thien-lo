// Phần thuần của việc chọn LOD cho bầy quái (không import three, test node chạy được).

/** Mức LOD có thật gần `want` nhất trong danh sách mức của asset. */
export function pickLod(levels: readonly number[], want: number): number {
  let best = levels[0] ?? 0;
  for (const l of levels) if (Math.abs(l - want) < Math.abs(best - want)) best = l;
  return best;
}

/** Mức LOD của bầy Biển Quái theo preset: thấp/di động hoặc sân trên ~400 con dùng lưới thô nhất (2), còn lại 1. */
export function hordeLod(low: boolean, aliveMax: number): number {
  return low || aliveMax > 400 ? 2 : 1;
}
