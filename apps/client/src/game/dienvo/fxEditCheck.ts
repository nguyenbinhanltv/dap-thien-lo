// Bước "Sự kiện FX" của Kiểm toàn bộ (DV2-3b): chọn một sự kiện có Cường độ của timeline mẫu → đổi cường độ → runner phát lại (lặp đoạn) với giá trị mới
// → Ctrl+Z về đúng giá trị gốc (không còn thay đổi chưa lưu) → "Lưu thử" (nội dung như file trên đĩa: cổng dev trả `unchanged`, KHÔNG ghi gì).
// Ảnh khác nhau trước/sau + ghi thật rồi hoàn lại file nằm ở `pnpm shots dienvo` (đọc pixel WebGPU trong trang không ổn định). Phụ thuộc tiêm để test.
import { FX_TIMELINE } from '@dtl/content';
import type { FxTimeline } from '@dtl/shared';
import type { DvFxEdit } from './fxEdit';
import { roleField } from './fxEditData';

/** Timeline mẫu cho bước kiểm/shots: timeline đầu (theo Thư viện) có sự kiện `mesh` với `alpha` số (cường độ thấy được trên ảnh); chọn sự kiện có cỡ (`scale`/`scaleTo`) × thời lượng lớn nhất. */
export function fxEditSample(list: readonly { skill: string; owner: string; id: string }[], get: (id: string) => FxTimeline | undefined = (id) => FX_TIMELINE.get(id)): { skill: string; owner: string; id: string; idx: number } | null {
  for (const it of list) {
    const tl = get(it.id);
    if (!tl) continue;
    let best = -1;
    let size = -1;
    tl.events.forEach((ev, i) => {
      const o = ev as { type: string; alpha?: unknown; scale?: unknown; scaleTo?: unknown; dur?: unknown; tier?: number };
      if (o.type !== 'mesh' || typeof o.alpha !== 'number' || (o.tier ?? 0) > 0 || !roleField(ev, 'intensity')) return;
      // cỡ lớn nhất × thời lượng: hình to và sống lâu thì đổi Cường độ thấy rõ trên ảnh (chớp nổ 0,1 s gần như không thấy)
      const sc = Math.max(typeof o.scale === 'number' ? o.scale : 1, typeof o.scaleTo === 'number' ? o.scaleTo : 0);
      const s = sc * (typeof o.dur === 'number' ? o.dur : 0.3);
      if (s > size) {
        size = s;
        best = i;
      }
    });
    if (best >= 0) return { ...it, idx: best };
  }
  return null;
}

export interface FxEditCheckDeps {
  edit: DvFxEdit;
  /** Mở chiêu ở Soi chế độ Phát FX và phát timeline `id`; true khi bàn thử đang phát đúng timeline. */
  open(skill: string, owner: string, id: string): Promise<boolean>;
  /** Số sự kiện runner đã phát từ lần phát gần nhất. */
  played(): number;
  /** Nhấn Ctrl+Z thật (qua bộ nghe phím của vỏ). */
  pressUndo(): void;
  wait(ms: number): Promise<void>;
}

export interface FxEditCheckResult {
  ok: boolean;
  why: string[];
  id: string;
  idx: number;
  key: string;
}

/** Chạy bước kiểm; luôn trả trạng thái về như cũ (bỏ lặp đoạn, bỏ chọn, hoàn lại mọi sửa chưa lưu của timeline mẫu). */
export async function fxEditCheck(d: FxEditCheckDeps, list: readonly { skill: string; owner: string; id: string }[]): Promise<FxEditCheckResult> {
  const why: string[] = [];
  const s = fxEditSample(list);
  if (!s) return { ok: false, why: ['không có timeline mẫu'], id: '', idx: -1, key: '' };
  const fe = d.edit;
  const key = 'alpha';
  try {
    if (!(await d.open(s.skill, s.owner, s.id)) || fe.tlId !== s.id) return { ok: false, why: [`không mở được ${s.id}`], id: s.id, idx: s.idx, key };
    fe.select(s.idx);
    if (fe.sel !== s.idx) why.push('select');
    const v0 = fe.get(s.idx, key) as number;
    const v1 = v0 > 0.5 ? 0.1 : 0.9;
    if (!(await fe.set(s.idx, key, v1))) why.push('set');
    fe.commit();
    if (FX_TIMELINE.get(s.id)?.events[s.idx] && (FX_TIMELINE.get(s.id)!.events[s.idx] as { alpha?: number }).alpha !== v1) why.push('live');
    if (fe.changes() < 1) why.push('dirty');
    // lặp đoạn quanh sự kiện: runner phát lại với giá trị mới
    fe.preview(true);
    await d.wait(900);
    if (d.played() < 1) why.push('loop');
    d.pressUndo();
    await d.wait(250);
    if (fe.get(s.idx, key) !== v0) why.push('undo');
    if (fe.changes() !== 0) why.push('undo-dirty');
    // Chỉ "lưu thử" khi đã về đúng gốc: nếu hoàn tác hỏng mà vẫn lưu thì giá trị đã sửa bị ghi vào file FX thật (finally `revert()` không cứu được).
    if (fe.changes() === 0 && fe.get(s.idx, key) === v0) {
      const r = await fe.save();
      if (!r.ok || !r.unchanged) why.push(`save:${r.err ?? 'đã ghi'}`);
    } else why.push('save:bỏ qua (chưa về gốc)');
  } finally {
    fe.preview(false);
    fe.revert();
    fe.select(-1);
  }
  return { ok: why.length === 0, why, id: s.id, idx: s.idx, key };
}
