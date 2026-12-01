// Bật/tắt từng lớp VFX của một timeline (DV-9): dùng sẵn `FX_LAYER_OFF` (chỉ số sự kiện trong `events`) và `FX_SCREEN_OFF` (mọi sự kiện lên màn hình/camera/thời gian)
// của `fxTimeline.ts` mà `scheduleEvents` đã đọc. Tắt/bật có hiệu lực từ lần phát kế tiếp (bấm Phát lại ở nhóm Thời gian).
import { FX_TIMELINE } from '@dtl/content';
import { FX_LAYER_OFF, FX_SCREEN_OFF, setFxLayerScope } from '../fx/fxTimeline';

export interface LayerRow {
  idx: number;
  type: string;
  /** Mốc (giây) của sự kiện trong timeline. */
  t: number;
}

/** Mọi timeline của chiêu: `<chiêu>`, `<chiêu>__<họ>` (vd. `__kiem`), kèm bản `__aaa` (mặc định của game); bản `__aaa` xếp trước. */
export function timelineIdsOf(skillId: string): string[] {
  const ids = [...FX_TIMELINE.keys()].filter((id) => id === skillId || id.startsWith(`${skillId}__`));
  return ids.sort((a, b) => Number(b.endsWith('__aaa')) - Number(a.endsWith('__aaa')) || a.localeCompare(b));
}

export function layersOf(timelineId: string): LayerRow[] {
  const tl = FX_TIMELINE.get(timelineId);
  return (tl?.events ?? []).map((e, idx) => ({ idx, type: (e as { type: string }).type, t: (e as { t?: number }).t ?? 0 }));
}

export const isLayerOff = (idx: number): boolean => FX_LAYER_OFF.has(idx);
export const isScreenOff = (): boolean => FX_LAYER_OFF.has(FX_SCREEN_OFF);

export function setLayerOff(idx: number, off: boolean): void {
  if (off) FX_LAYER_OFF.add(idx);
  else FX_LAYER_OFF.delete(idx);
}

export const setScreenOff = (off: boolean): void => setLayerOff(FX_SCREEN_OFF, off);

/** Chỉ timeline `timelineId` bị lọc lớp (null = bỏ phạm vi). Gọi trước khi tắt lớp để đòn khác/quái/boss không mất lớp theo. */
export function scopeLayers(timelineId: string | null): void {
  setFxLayerScope(timelineId ? (FX_TIMELINE.get(timelineId) ?? null) : null);
}

/** Bật lại mọi lớp và bỏ phạm vi. */
export function clearLayers(): void {
  FX_LAYER_OFF.clear();
  setFxLayerScope(null);
}
