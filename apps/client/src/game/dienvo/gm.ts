// Lệnh GM idle cho phòng tập (DV-8). Server quyết định mọi thứ: client chỉ gửi ý định `idle.gm` (`window.__idleGm`, do `ui/idle/remote.ts` gắn khi `/dienvo?gm=1`),
// server kiểm `IDLE_DEV_GM` (tắt ở production), kiểm tham số và ghi sổ cái kind `gm`. Không có đường nào khác ghi vào nhân vật.
import { IDLE_GM_CMDS, type IdleGmCmd } from '@dtl/shared';

export { IDLE_GM_CMDS, type IdleGmCmd };

/** Loại tham số `id` của từng lệnh: danh sách chọn (`ore`/`stage`/`boss`), ô nhập tự do (`text`), hoặc không cần. */
export type GmIdKind = 'ore' | 'stage' | 'boss' | 'text' | null;

export interface GmCmdDef {
  cmd: IdleGmCmd;
  /** Khoảng hợp lệ của `n` (server kiểm lại; đây chỉ để chặn nhập sai ở UI). */
  min: number;
  max: number;
  def: number;
  id: GmIdKind;
  /** `id` bắt buộc? */
  idRequired: boolean;
}

export const GM_CMDS: readonly GmCmdDef[] = [
  { cmd: 'level', min: 1, max: 47, def: 30, id: null, idRequired: false },
  { cmd: 'gold', min: 1, max: 1_000_000_000, def: 10000, id: null, idRequired: false },
  { cmd: 'ore', min: 1, max: 1_000_000, def: 100, id: 'ore', idRequired: true },
  { cmd: 'stage', min: 1, max: 200, def: 10, id: 'stage', idRequired: true },
  { cmd: 'boss', min: 0, max: 0, def: 0, id: 'boss', idRequired: true },
  { cmd: 'tower', min: 0, max: 300, def: 20, id: null, idRequired: false },
  { cmd: 'herb', min: 1, max: 100000, def: 20, id: 'text', idRequired: false },
  { cmd: 'shard', min: 1, max: 100000, def: 5, id: 'text', idRequired: true },
  { cmd: 'tinvat', min: 1, max: 100000, def: 5, id: null, idRequired: false },
  { cmd: 'pvp', min: 0, max: 100000, def: 1200, id: null, idRequired: false },
  { cmd: 'friend', min: 0, max: 0, def: 0, id: 'text', idRequired: true },
];

/** Mọi lệnh khai ở đây phải có ở giao thức (test giữ hai danh sách khớp nhau). */
export const GM_CMD_NAMES: readonly IdleGmCmd[] = GM_CMDS.map((c) => c.cmd);

export type GmResult = { ok: true } | { ok: false; err: string };
type GmFn = (cmd: string, n?: number, id?: string) => Promise<{ ok?: boolean; err?: string }>;

/** Có kênh GM không (chỉ khi nối server thật với `/dienvo?gm=1`). */
export const gmAvailable = (): boolean => typeof (window as unknown as { __idleGm?: GmFn }).__idleGm === 'function';

/** Kiểm tham số theo bảng; trả mã lỗi i18n-able hoặc null nếu hợp lệ. */
export function gmValidate(def: GmCmdDef, n: number, id: string): 'n_range' | 'id_required' | null {
  if (!Number.isInteger(n) || n < def.min || n > def.max) return 'n_range';
  if (def.idRequired && !id.trim()) return 'id_required';
  return null;
}

export async function gmSend(def: GmCmdDef, n: number, id: string): Promise<GmResult> {
  const fn = (window as unknown as { __idleGm?: GmFn }).__idleGm;
  if (!fn) return { ok: false, err: 'no_channel' };
  const bad = gmValidate(def, n, id);
  if (bad) return { ok: false, err: bad };
  try {
    const r = await fn(def.cmd, n, id.trim() || undefined);
    return r.ok ? { ok: true } : { ok: false, err: r.err ?? 'internal' };
  } catch (e) {
    return { ok: false, err: e instanceof Error ? e.message : String(e) };
  }
}
