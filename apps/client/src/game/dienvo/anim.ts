// Xưởng animation của phòng tập (DV-6): liệt kê clip của nhân vật mình / quái đang trên sân, phát lại, tua từng khung, dừng ở mốc.
// Làm việc qua cổng `labAnim()` của model (mixer + móc `pre` trước mỗi `mixer.update`); chỉ là lớp hình, không đổi game.
// Ý tưởng lấy từ animWorkshop.ts cũ (`git show 39e79d18^:apps/client/src/game/debug/animWorkshop.ts`), bỏ phần đo trượt chân/nhật ký blend.
import * as THREE from 'three/webgpu';
import type { Game } from '../engine';
import type { CharacterView, LabAnimPort } from '../character/view';
import { ClipTour } from './clipTour';
import { ClipLab, type LabBlend, type LabMarks, type LabModel, type LabShow, type LabState } from './clipLab';
import type { MarkKind } from './clipMarks';
import { dvSelection } from './selection';

export type AnimSubject = 'me' | 'foe';
export interface AnimClip {
  name: string;
  dur: number;
}
export interface AnimHold {
  name: string;
  t: number;
  dur: number;
  playing: boolean;
}

/** Một bước ◀ ▶ khi tua (giây): một khung của clip 30 khung/giây. */
export const SCRUB_STEP = 1 / 30;
/** Các mốc dừng nhanh (tỉ lệ độ dài clip). */
export const MARKS = [0, 0.25, 0.5, 0.75, 1] as const;

/** Kẹp mốc tua vào [0, dur]. */
export const clampT = (t: number, dur: number): number => Math.max(0, Math.min(dur, t));

type MixerInternals = { _actions?: THREE.AnimationAction[] };
const actionsOf = (m: THREE.AnimationMixer): THREE.AnimationAction[] => (m as unknown as MixerInternals)._actions ?? [];

export class AnimBench {
  subject: AnimSubject = 'me';
  private port: LabAnimPort | null = null;
  private model: CharacterView | null = null;
  private held: { action: THREE.AnimationAction; clip: THREE.AnimationClip; name: string; playing: boolean } | null = null;
  private muted = new Set<THREE.AnimationAction>();
  private labInst: ClipLab | null = null;
  private tourInst: ClipTour | null = null;

  constructor(private readonly eng: Game) {}

  // ---- DV2-2a: trình phát clip nhiều model (Soi clip; clipLab.ts). Cho agent: `__dienvo.anim.pickClip('base_run')`, `.models('all')`, `.seekMark('hit')`… ----

  /** Hàng soi ba model (dựng lười; viewer bật khi Soi một clip). */
  get lab(): ClipLab {
    return (this.labInst ??= new ClipLab(this.eng.scene));
  }

  /** "Phát lần lượt" của danh mục clip (mô-đun Nhân vật): soi lần lượt mọi clip của một nhân vật trên hàng soi. */
  get tour(): ClipTour {
    return (this.tourInst ??= new ClipTour());
  }

  /** Soi clip `clip` của hướng tu `owner` (như bấm clip ở Thư viện: sân sang Soi). */
  pickClip(clip: string, owner = 'kiem_tu'): void {
    dvSelection.set({ kind: 'clip', id: clip, owner });
  }

  /** Hiện cả ba model (`'all'`) hay một (`'m'` Kiếm tu nam, `'f'` Kiếm tu nữ, `'lt'` Lâm Thồn); không truyền = đọc. */
  models(show?: LabShow): LabShow {
    if (show) this.lab.setShow(show);
    return this.lab.show;
  }

  /** Hòa sang clip B: `{ clip, dur, at }` (giây); null = bỏ hòa. Trả thông số sau khi kẹp. */
  blend(b: LabBlend | null): LabBlend | null {
    this.lab.setBlend(b);
    return this.lab.blend;
  }

  /** Tua playhead (giây trên trục) và Dừng ở đó. */
  seek(t: number): number {
    return this.lab.seek(t);
  }

  /** Phát ngược (true) / xuôi. */
  reverse(on = true): void {
    this.lab.setDir(on ? -1 : 1);
  }

  /** Mốc TRÚNG (dữ liệu) và CHẠM ĐẤT (suy từ xương chân) của từng model đang hiện. */
  marks(): LabMarks[] {
    return this.lab.marks();
  }

  /** Tua tới mốc thứ `i` loại `kind` (gộp các model, hoặc riêng model `g`); -1 nếu không có. */
  seekMark(kind: MarkKind = 'hit', i = 0, g?: LabModel): number {
    return this.lab.seekMark(kind, i, g);
  }

  /** Trạng thái hàng soi: model nào đã nạp, mốc từng clip, trọng số hòa. */
  lineup(): LabState {
    return this.lab.state();
  }

  /** Model của đối tượng đang chọn (null nếu chưa có hoặc là model khối không có xương). */
  private pick(): CharacterView | null {
    if (this.subject === 'me') return this.eng.ents.players.get(this.eng.sid)?.model ?? null;
    for (const m of this.eng.ents.monsters.values()) return m.model;
    return null;
  }

  private bind(): LabAnimPort | null {
    const m = this.pick();
    if (m !== this.model) {
      this.release();
      this.model = m;
      this.port = m?.labAnim?.() ?? null;
    }
    return this.port;
  }

  setSubject(s: AnimSubject): void {
    if (s === this.subject) return;
    this.release();
    this.subject = s;
    this.model = null;
    this.port = null;
  }

  /** Vị trí thế giới của model đang soi (để máy quay lại gần). */
  position(): { x: number; y: number; z: number } | null {
    this.bind();
    if (!this.model) return null;
    const v = new THREE.Vector3();
    this.model.root.getWorldPosition(v);
    return { x: v.x, y: v.y, z: v.z };
  }

  /** Có model có xương để soi không. */
  get ok(): boolean {
    return !!this.bind();
  }

  clips(): AnimClip[] {
    const p = this.bind();
    return [...(p?.clips.values() ?? [])].map((c) => ({ name: c.name, dur: c.duration })).sort((a, b) => a.name.localeCompare(b.name));
  }

  /** Ép model đứng ở giây `t` của clip `name` (tua); `playing` = phát lặp. Mọi clip khác của game tạm tắt. false nếu không có clip. */
  hold(name: string, t = 0, playing = false): boolean {
    const p = this.bind();
    const src = p?.clips.get(name);
    if (!p || !src) return false;
    if (this.held?.name !== name) {
      this.release();
      const clip = src.clone();
      const action = p.mixer.clipAction(clip);
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.setEffectiveWeight(1);
      action.play();
      this.held = { action, clip, name, playing };
      p.hook.pre = () => this.enforce();
    }
    const h = this.held!;
    h.playing = playing;
    h.action.paused = !playing;
    h.action.time = clampT(t, src.duration);
    return true;
  }

  /** Dịch mốc tua `frames` khung (âm = lùi), dừng phát. */
  nudge(frames: number): boolean {
    const h = this.held;
    return !!h && this.hold(h.name, h.action.time + frames * SCRUB_STEP, false);
  }

  /** Dừng ở mốc `frac` (0..1) độ dài clip. */
  mark(frac: number): boolean {
    const h = this.held;
    return !!h && this.hold(h.name, h.clip.duration * frac, false);
  }

  /** Đang giữ clip nào (và mốc hiện tại). */
  state(): AnimHold | null {
    const h = this.held;
    return h ? { name: h.name, t: h.action.time, dur: h.clip.duration, playing: h.playing } : null;
  }

  /** Cho game diễn clip bằng đường thật (có chuyển clip, tốc độ) rồi về nền; thả clip đang ép. */
  play(name: string, rate = 1): boolean {
    this.release();
    this.bind();
    return !!this.model?.playClip?.(name, rate);
  }

  private enforce(): void {
    const h = this.held;
    const p = this.port;
    if (!h || !p) return;
    for (const a of actionsOf(p.mixer)) {
      if (a === h.action) continue;
      if (a.enabled) {
        a.enabled = false;
        this.muted.add(a);
      }
    }
    h.action.enabled = true;
    h.action.paused = !h.playing;
  }

  /** Thả: bỏ móc, bật lại các action game đã bị tắt. */
  release(): void {
    const h = this.held;
    const p = this.port;
    this.held = null;
    if (p) p.hook.pre = null;
    for (const a of this.muted) a.enabled = true;
    this.muted.clear();
    if (h && p) {
      h.action.stop();
      p.mixer.uncacheClip(h.clip);
    }
  }

  dispose(): void {
    this.release();
    this.tourInst?.stop();
    this.tourInst = null;
    this.labInst?.dispose();
    this.labInst = null;
  }
}
