// Bộ chỉnh sự kiện FX của Diễn Võ Trường (DV2-3b, mô-đun Chiêu, Soi chiêu ở chế độ Phát FX): track của Thanh thời gian = MỖI SỰ KIỆN THẬT của timeline
// đang phát (chỉ số trong `events` = con trỏ JSON `/events/<i>`). Mắt = tắt/bật sự kiện, Solo = chỉ phát sự kiện đó (cả hai qua `FX_LAYER_OFF` của runner,
// phạm vi đúng timeline này: đòn khác/quái không mất lớp), khóa = chặn sửa. Chọn một sự kiện → Thanh tra hiện tham số thật đọc từ JSON; sửa (ô số, kéo thân
// thanh = dời mốc, kéo mép = đổi thời lượng, hít khung 1/60 s) đi qua JSON sống (`liveData.patch`: vá dữ liệu đang chạy như sửa file tay, giữ chặn
// `safePtr`/`Object.hasOwn`/không tạo khóa mới) và ngăn hoàn tác chung; runner dùng giá trị mới ở lần lặp kế. "Lưu vào JSON" qua cổng dev có sẵn.
// Chỉ phòng tập dev; không đổi `packages/shared`, không gửi gì lên server.
import { FX_TIMELINE } from '@dtl/content';
import { validateFxTimeline, type FxEvent, type FxTimeline } from '@dtl/shared';
import { FX_LAYER_OFF, FX_SCREEN_OFF, setFxLayerScope } from '../fx/fxTimeline';
import type { LiveData } from './liveData';
import type { UndoStack } from './undo';
import { coerceField, durKey, evDur, evPtr, fieldsOf, fxPath, snapFrame, T_RANGE, type EvFieldSpec } from './fxEditData';
import { fxEditSample } from './fxEditCheck';

export type EvVal = number | boolean | string | readonly [number, number, number];

/** Phần của bàn thử FX mà bộ chỉnh cần (tách để test không cần renderer). */
export interface FxEditHost {
  /** Timeline đang phát ở bàn thử ('' khi chưa có). */
  readonly tlId: string;
  /** Bàn thử đang hiện (Soi chiêu ở Phát FX). */
  readonly active: boolean;
  /** Tính lại mốc/hàng track sau khi dữ liệu đổi. */
  replan(): void;
  /** Lặp đoạn [a, b] giây (null = phát cả timeline như cũ); `restart` = phát ngay từ đầu đoạn. */
  setSpan(span: { a: number; b: number } | null, restart?: boolean): void;
  /** Phát lại ngay (áp sửa mà không chờ hết vòng). */
  fire(): void;
  /** Đoạn xem trước quanh sự kiện `idx` theo mốc thật của kế hoạch đang phát. */
  spanFor(idx: number): { a: number; b: number } | null;
}

/** Một sự kiện để liệt kê (agent/Kiểm): chỉ số, loại, mốc, thời lượng, trạng thái. */
export interface FxEditRow {
  idx: number;
  type: string;
  t: number;
  dur: number;
  off: boolean;
  solo: boolean;
  lock: boolean;
}

export class DvFxEdit {
  /** Timeline đang gắn (theo bàn thử). */
  tlId = '';
  /** Sự kiện đang chọn (-1 = chưa chọn). */
  sel = -1;
  /** Chỉ phát sự kiện này (-1 = tắt solo). */
  solo = -1;
  /** Tắt mọi hiệu ứng lên màn hình/camera/thời gian (rung, chớp, khựng…; nút ở góc track). */
  screenOff = false;
  readonly off = new Set<number>();
  readonly lock = new Set<number>();
  /** Đang lặp đoạn quanh sự kiện chọn. */
  previewOn = false;
  /** Đổi mỗi khi trạng thái hiển thị đổi (Thanh thời gian so để vẽ lại). */
  ver = 0;
  /** Lỗi gần nhất của một lần sửa/lưu (hiện ở Thanh tra), '' nếu không. */
  err = '';
  private readonly subs = new Set<() => void>();
  private readonly offLive: () => void;

  constructor(
    private readonly live: LiveData,
    private readonly undo: UndoStack,
    private readonly host: FxEditHost,
  ) {
    // file đổi (sửa sống, hoàn tác, hoàn lại, file đổi trên đĩa): tính lại track của bàn thử
    this.offLive = live.on(() => {
      if (this.tlId) this.host.replan();
      // sự kiện vừa dời/đổi thời lượng: đoạn lặp theo mốc mới từ vòng kế (không phát lại giữa lúc kéo)
      if (this.previewOn) this.host.setSpan(this.host.spanFor(this.sel), false);
      this.bump();
    });
  }

  on(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }

  private bump(): void {
    this.ver++;
    for (const f of this.subs) f();
  }

  get path(): string {
    return this.tlId ? fxPath(this.tlId) : '';
  }

  timeline(): FxTimeline | undefined {
    return this.tlId ? FX_TIMELINE.get(this.tlId) : undefined;
  }

  event(idx = this.sel): FxEvent | undefined {
    return this.timeline()?.events[idx];
  }

  /** Bàn thử đổi timeline (hoặc đóng: ''): bỏ chọn, bật lại mọi lớp, thôi lặp đoạn. Gọi lại cùng id thì không làm gì. */
  bind(tlId: string): void {
    if (tlId === this.tlId) return;
    this.tlId = tlId;
    this.sel = -1;
    this.solo = -1;
    this.screenOff = false;
    this.off.clear();
    this.lock.clear();
    this.previewOn = false;
    this.err = '';
    this.host.setSpan(null);
    this.applyLayers();
    this.bump();
  }

  /** Ghi tập tắt lớp của runner (`FX_LAYER_OFF`, phạm vi timeline này). Áp từ lần phát kế. */
  private applyLayers(): void {
    FX_LAYER_OFF.clear();
    const tl = this.timeline();
    if (!tl) {
      setFxLayerScope(null);
      return;
    }
    // Solo chỉ đánh dấu chỉ số < `events.length`: đúng vì bàn thử phát với `combo: -1`, không biến thể (fxbench `fire`). Khi xem trước có combo/biến thể
    // (sự kiện nối thêm sau `events`), phải mở rộng cả phần nối thêm, nếu không chúng lọt qua Solo.
    if (this.solo >= 0) for (let i = 0; i < tl.events.length; i++) i !== this.solo && FX_LAYER_OFF.add(i);
    else for (const i of this.off) FX_LAYER_OFF.add(i);
    if (this.screenOff) FX_LAYER_OFF.add(FX_SCREEN_OFF);
    setFxLayerScope(FX_LAYER_OFF.size ? tl : null);
  }

  /** Sự kiện `idx` đang phát không (mắt + solo). */
  shown(idx: number): boolean {
    return this.solo >= 0 ? idx === this.solo : !this.off.has(idx);
  }

  /** Mắt: tắt/bật sự kiện; áp ngay bằng phát lại. */
  eye(idx: number, on = !this.off.has(idx)): void {
    if (on) this.off.add(idx);
    else this.off.delete(idx);
    this.applyLayers();
    this.host.fire();
    this.bump();
  }

  /** Solo: chỉ phát sự kiện `idx` (gọi lại = tắt solo). */
  soloToggle(idx: number): void {
    this.solo = this.solo === idx ? -1 : idx;
    this.applyLayers();
    this.host.fire();
    this.bump();
  }

  setScreenOff(on: boolean): void {
    this.screenOff = on;
    this.applyLayers();
    this.host.fire();
    this.bump();
  }

  /** Khóa: sự kiện khóa không sửa/kéo được (chỉ trạng thái của bảng, không ghi file). */
  lockToggle(idx: number): void {
    if (this.lock.has(idx)) this.lock.delete(idx);
    else this.lock.add(idx);
    this.bump();
  }

  /** Chọn sự kiện (viền kim trên track, Thanh tra hiện tham số). -1 = bỏ chọn. Đang lặp đoạn thì đoạn theo sự kiện mới. */
  select(idx: number): void {
    const tl = this.timeline();
    this.sel = tl && idx >= 0 && idx < tl.events.length ? idx : -1;
    if (this.previewOn) this.preview(this.sel >= 0);
    this.bump();
  }

  /** Lặp đoạn quanh sự kiện chọn (concept "Xem trước 0,80–1,60 s"); đoạn do bàn thử tính theo mốc thật (`spanFor`). */
  preview(on: boolean): void {
    const span = on && this.sel >= 0 ? this.host.spanFor(this.sel) : null;
    this.previewOn = !!span;
    this.host.setSpan(span);
    this.bump();
  }

  fields(idx = this.sel): EvFieldSpec[] {
    const ev = this.event(idx);
    return ev ? fieldsOf(ev) : [];
  }

  get(idx: number, key: string): EvVal | undefined {
    const ev = this.event(idx) as unknown as Record<string, EvVal> | undefined;
    return ev && Object.hasOwn(ev, key) ? ev[key] : undefined;
  }

  /** Giá trị của trường trong file trên đĩa (lần đọc/lưu gần nhất), để biết trường đã đổi chưa. undefined = chưa đọc file. */
  diskValue(idx: number, key: string): EvVal | undefined {
    const d = this.path ? this.live.doc(this.path) : undefined;
    const ev = (d?.orig as { events?: Record<string, EvVal>[] } | undefined)?.events?.[idx];
    return ev && Object.hasOwn(ev, key) ? ev[key] : undefined;
  }

  dirty(idx: number, key: string): boolean {
    const a = this.get(idx, key);
    const b = this.diskValue(idx, key);
    return b !== undefined && JSON.stringify(a) !== JSON.stringify(b);
  }

  /** Số thay đổi chưa lưu của timeline. */
  changes(): number {
    return this.path && this.live.doc(this.path) ? this.live.patches(this.path).length : 0;
  }

  /** Ghi nhiều trường của MỘT sự kiện qua JSON sống (một lần vá). Sai đường/kiểu bị bỏ, lý do vào `err`. */
  private async write(path: string, idx: number, vals: readonly (readonly [string, EvVal])[]): Promise<boolean> {
    const skipped = await this.live.patch(
      path,
      vals.map(([k, v]) => [evPtr(idx, k), v] as const),
    );
    this.err = skipped.join('; ');
    this.bump();
    return !skipped.length;
  }

  /**
   * Sửa trường `key` của sự kiện `idx` (kẹp theo biên của trường; khóa thì bỏ). Một bước hoàn tác, các lần sửa liên tục cùng trường gộp (kéo thanh
   * trượt). `from` (tùy chọn) = giá trị gốc của cử chỉ (kéo track: giá trị lúc nhấn chuột). Trả false nếu không sửa được.
   */
  async set(idx: number, key: string, v: EvVal, from?: EvVal): Promise<boolean> {
    return this.setMany(idx, [[key, v]], key, from === undefined ? undefined : [[key, from]]);
  }

  /** Như `set` cho nhiều trường cùng lúc (kéo mép trái = mốc + thời lượng): một bước hoàn tác khóa `gesture`. */
  async setMany(idx: number, pairs: readonly (readonly [string, EvVal])[], gesture: string, from?: readonly (readonly [string, EvVal])[]): Promise<boolean> {
    const tlId = this.tlId;
    const path = this.path;
    if (!path || this.lock.has(idx)) return false;
    const specs = this.fields(idx);
    const next: [string, EvVal][] = [];
    for (const [k, v] of pairs) {
      const f = specs.find((s) => s.key === k);
      const c = f ? coerceField(f, v) : null;
      if (c === null) {
        this.err = `${k}: ${JSON.stringify(v)}`;
        this.bump();
        return false;
      }
      next.push([k, c]);
    }
    const prev: [string, EvVal][] = next.map(([k]) => [k, from?.find((x) => x[0] === k)?.[1] ?? this.get(idx, k)!]);
    const ok = await this.write(path, idx, next);
    if (!ok) return false;
    // giá trị so sánh gộp của ngăn hoàn tác: mảng phẳng (giống nhau = bỏ bước rỗng khi kéo đi rồi về chỗ cũ)
    const flat = (xs: readonly (readonly [string, EvVal])[]): string[] => xs.map(([k, v]) => `${k}=${JSON.stringify(v)}`);
    this.undo.change(`fx:${tlId}#${idx}/${gesture}`, flat(prev), flat(next), (vals: string[]) => {
      const back = vals.map((s): [string, EvVal] => {
        const i = s.indexOf('=');
        return [s.slice(0, i), JSON.parse(s.slice(i + 1)) as EvVal];
      });
      void this.write(path, idx, back);
    });
    return true;
  }

  /** Kết thúc một cử chỉ (thả chuột, Enter): bước hoàn tác không gộp thêm. */
  commit(): void {
    this.undo.seal();
  }

  /**
   * Kéo thanh sự kiện: `mode` = `move` (thân: dời mốc), `end` (mép phải: thời lượng), `start` (mép trái: dời mốc, giữ điểm tắt). `orig` = mốc + thời lượng
   * (giây) lúc nhấn chuột, `dt` = độ dời (giây, chưa hít). Hít khung 1/60 s, kẹp biên; sự kiện không có thời lượng chỉ dời được.
   */
  async drag(idx: number, mode: 'move' | 'start' | 'end', orig: { t: number; dur: number }, dt: number): Promise<boolean> {
    const ev = this.event(idx);
    if (!ev || this.lock.has(idx)) return false;
    const d = snapFrame(dt);
    const dk = durKey(ev);
    const clampT = (x: number): number => Math.min(T_RANGE[1], Math.max(T_RANGE[0], x));
    const toDur = (sec: number): number => (dk ? Math.min(dk.max, Math.max(dk.min, sec)) / dk.toSec : 0);
    if (mode === 'move' || !dk) return this.set(idx, 't', clampT(orig.t + d), orig.t);
    if (mode === 'end') return this.set(idx, dk.key, toDur(orig.dur + d), orig.dur / dk.toSec);
    // mép trái: điểm tắt đứng yên → thời lượng bù phần mốc dời (kẹp theo cả hai biên)
    const t = clampT(orig.t + Math.min(d, orig.dur - dk.min));
    const dur = toDur(orig.dur - (t - orig.t));
    return this.setMany(
      idx,
      [
        ['t', t],
        [dk.key, dur],
      ],
      'edge',
      [
        ['t', orig.t],
        [dk.key, orig.dur / dk.toSec],
      ],
    );
  }

  /** Mốc (`t`) + thời lượng (giây) hiện tại của sự kiện, để bắt đầu một lần kéo. */
  span(idx: number): { t: number; dur: number } {
    const ev = this.event(idx);
    return { t: ev?.t ?? 0, dur: ev ? evDur(ev) : 0.1 };
  }

  /** Ghi timeline đang sửa xuống file (cổng dev `/__dienvo/json`; nội dung như cũ thì không ghi). */
  async save(): Promise<{ ok: boolean; err?: string; unchanged?: boolean }> {
    if (!this.path) return { ok: false, err: 'chưa có timeline' };
    // Luật xuyên sự kiện (tổng hạt, tầng…) không kẹp được theo từng trường: timeline vi phạm thì không ghi xuống file.
    const tl = this.timeline();
    const warn = tl ? validateFxTimeline(tl, () => true) : [];
    if (warn.length) {
      this.err = warn[0]!;
      this.bump();
      return { ok: false, err: warn[0]! };
    }
    await this.live.load(this.path);
    const r = await this.live.save(this.path);
    this.err = r.ok ? '' : (r.err ?? '');
    this.bump();
    return r;
  }

  /** Bỏ mọi sửa chưa lưu của timeline (về bản trên đĩa). */
  revert(): void {
    if (this.path) this.live.revert(this.path);
  }

  /** Mẫu cho bước Kiểm/shots/agent: timeline đầu của `list` có sự kiện `mesh` với `alpha` số (+ chỉ số sự kiện đó). */
  sample(list: readonly { skill: string; owner: string; id: string }[]): { skill: string; owner: string; id: string; idx: number } | null {
    return fxEditSample(list);
  }

  /** Danh sách sự kiện (agent/Kiểm). */
  list(): FxEditRow[] {
    return (this.timeline()?.events ?? []).map((ev, idx) => ({ idx, type: ev.type, t: ev.t, dur: evDur(ev), off: !this.shown(idx), solo: this.solo === idx, lock: this.lock.has(idx) }));
  }

  dispose(): void {
    this.bind('');
    this.offLive();
    this.subs.clear();
  }
}
