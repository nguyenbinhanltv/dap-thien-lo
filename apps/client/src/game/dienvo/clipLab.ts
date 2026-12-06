// Trình phát clip nhiều model của Diễn Võ Trường (DV2-2a, mô-đun Nhân vật): soi CẢ BA model nhân vật v4 đứng cạnh nhau trên sân đo
// (Kiếm tu nam, Kiếm tu nữ, Lâm Thồn; bản low-poly mặc định, `?chr=hi` bản thường — `v4KeyOf` của tripoV4.ts) cùng chạy MỘT clip,
// đồng bộ một playhead theo Thanh thời gian (dt của devTick đã nhân Dừng/Bước/tốc độ), Lặp, phát ngược, tua tới mốc, hòa sang clip B.
// Model dựng riêng bằng `TripoV4Players` (cùng đường nạp với người chơi, KHÔNG đi qua EntityManager), mỗi khung gọi `update` như game
// (máy trạng thái + các lớp sau mixer chạy nguyên), còn mixer bị ép qua cổng `labAnim` (móc `pre`): action của clip A/B đứng yên ở đúng
// mốc playhead, mọi action khác của game tạm tắt. Lớp xử lý sau mixer/vẽ xương là DV2-2b. Chỉ phòng tập dev; không đổi game.
// DV2-4a: hàng soi không gắn cứng vào ba model v4: `LabRoster` (danh sách model + dữ liệu clip: độ dài, lặp, mốc trúng) và hàm dựng model được tiêm
// vào, nên cùng lớp này phát clip của MỘT con quái (`monLab.ts`: roster `'mon'`, model dựng từ skin quái của game). Mặc định vẫn là ba model v4.
import * as THREE from 'three/webgpu';
import { POSE } from '@dtl/content';
import type { CharacterView, LabAnimPort, AnimState } from '../character/view';
import { TripoV4Players, clipsOf, v4KeyOf } from '../character/tripoV4';
import { boneKey } from '../character/ikpose';
import {
  FOOT_FPS,
  clampBlend,
  blendW,
  clipTime,
  dataMarks,
  footContacts,
  headDur,
  lineupOffset,
  wrapHead,
  type ClipMark,
} from './clipMarks';

/** Model của hàng soi: giới v4 (`m` nam, `f` nữ) và Lâm Thồn (`lt`); khóa thật (low-poly hay không) do `v4KeyOf` quyết. */
export type LabModel = 'm' | 'f' | 'lt';
export const LAB_MODELS: readonly LabModel[] = ['m', 'f', 'lt'];
/** Hiện cả hàng hay một model. */
export type LabShow<K extends string = LabModel> = 'all' | K;

/** Dữ liệu một clip của một model (bỏ trống = chưa biết: độ dài lấy khi model nạp xong, lặp đoán theo tên, không có mốc trúng). */
export interface LabClipMeta {
  duration?: number;
  loop?: boolean;
  /** Mốc trúng (giây trong clip, dữ liệu): một hoặc nhiều. */
  hitAt?: number | readonly number[];
}

/** Danh sách model của hàng soi (thứ tự trái → phải) + dữ liệu clip của từng model. */
export interface LabRoster<K extends string> {
  readonly models: readonly K[];
  meta(g: K, clip: string): LabClipMeta | undefined;
}

/** Ba model nhân vật v4: dữ liệu clip từ `tripoV4Clips.json` (`clipsOf`). */
export const V4_ROSTER: LabRoster<LabModel> = {
  models: LAB_MODELS,
  // pose IK (`pose_<id>`): lặp / mốc trúng theo dữ liệu pose
  meta: (g, c) => clipsOf(v4KeyOf(g))[c] ?? poseMeta(c),
};
function poseMeta(c: string): LabClipMeta | undefined {
  const d = c.startsWith('pose_') ? POSE.get(c.slice(5)) : undefined;
  return d ? { duration: d.duration, loop: !!d.loop, ...(d.hit?.length ? { hitAt: d.hit } : {}) } : undefined;
}
/** Model của hướng tu sở hữu clip (Lâm Thồn = Tuyệt Thức Kiếm Tu; `kiem_tu_nu` = chủ mục clip của Kiếm tu nữ trong danh mục clip). */
export const modelOfPath = (p: string | undefined): LabModel => (p === 'tuyet_thuc' ? 'lt' : p === 'kiem_tu_nu' ? 'f' : 'm');
/** Khoảng cách giữa hai model trong hàng (m). */
export const LINEUP_GAP = 1.2;

const IDLE: AnimState = { speed: 0, flying: false, meditating: false, dead: false, casting: false, airborne: false };

/**
 * "Chạy tại chỗ" (DV2-2b, thử lớp xử lý sau mixer): hàng soi nhận trạng thái chạy thay vì đứng nghỉ, gốc model đứng yên. Clip trên sân vẫn là
 * clip đang soi (bị ép), còn các lớp sau mixer làm như khi chạy thật: khóa chân trụ (chân clip lùi về sau thì ghim), hạ hông, độ đổ khi chạy,
 * vặn ngực về hướng ngắm `twist` (rad) và chỉnh ngực `aimW`. Chỉ phòng tập; không đổi gì của game.
 */
export interface LabDrive {
  /** Tốc độ (m/s) báo cho model. */
  speed: number;
  /** Hướng chạy so với hướng mặt (rad, + = sang trái). */
  moveAngle: number;
  /** Góc vặn ngực (rad) và trọng số chỉnh ngực (0..1), như `setTwist`. */
  twist: number;
  aimW: number;
}
/** Mặc định của "Chạy tại chỗ": chạy hơi chéo (dưới ngưỡng lệch hướng của khóa chân), ngực vặn ~29° về hướng ngắm. */
export const LAB_DRIVE: Readonly<LabDrive> = { speed: 4.5, moveAngle: 0.45, twist: 0.5, aimW: 1 };

type MixerInternals = { _actions?: THREE.AnimationAction[] };
const actionsOf = (m: THREE.AnimationMixer): THREE.AnimationAction[] => (m as unknown as MixerInternals)._actions ?? [];

interface Bound {
  name: string;
  action: THREE.AnimationAction;
  clip: THREE.AnimationClip;
  dur: number;
  loop: boolean;
}

interface Slot<K extends string> {
  g: K;
  view: CharacterView | null;
  port: LabAnimPort | null;
  a: Bound | null;
  b: Bound | null;
  /** Tên clip A/B đã thử gắn ('' = chưa); model không có clip (Lâm Thồn không có `kt_*`) thì `a`/`b` null: game tự diễn idle. */
  aKey: string;
  bKey: string;
  muted: Set<THREE.AnimationAction>;
  /** Mốc trong clip đang ép, tính mỗi khung trước `update`. */
  tA: number;
  tB: number;
  w: number;
}

export interface LabBlend {
  clip: string;
  /** Thời gian hòa (giây). */
  dur: number;
  /** Mốc trên clip A bắt đầu hòa (giây). */
  at: number;
}

export interface LabModelState<K extends string = LabModel> {
  g: K;
  /** Model đã nạp xong. */
  ready: boolean;
  /** Model có clip A / clip B. */
  hasA: boolean;
  hasB: boolean;
  durA: number;
  durB: number;
  tA: number;
  tB: number;
  /** Trọng số clip B (0..1). */
  w: number;
}

export interface LabState<K extends string = LabModel> {
  active: boolean;
  show: LabShow<K>;
  clip: string;
  blend: LabBlend | null;
  dir: 1 | -1;
  loop: boolean;
  /** Playhead (giây trên trục) và độ dài trục. */
  t: number;
  dur: number;
  models: LabModelState<K>[];
}

/** Mốc của một model: clip A (từ 0) và clip B (đã dời theo mốc bắt đầu hòa). */
export interface LabMarks<K extends string = LabModel> {
  g: K;
  a: ClipMark[];
  b: ClipMark[];
}

/** Dựng model của hàng: null khi asset còn đang nạp (hỏi lại khung sau). */
export type LabMaker<K extends string = LabModel> = (g: K) => CharacterView | null;
/** Hàm dựng + nhả tài nguyên (gọi khi hàng tắt). */
export interface LabMakerKit<K extends string = LabModel> {
  make: LabMaker<K>;
  dispose(): void;
}

/** Dựng bằng `TripoV4Players` (cùng đường nạp/khuôn với người chơi), kiếm Long Uyên theo kiểu "của mình" như nhân vật của người chơi. */
export function v4Maker(): LabMakerKit<LabModel> {
  const kits = new TripoV4Players();
  return {
    make: (g) => {
      if (kits.pending(g)) return null;
      const v = kits.create(g);
      (v as (CharacterView & { longUyen?: { setOwn(on: boolean): void } | null }) | null)?.longUyen?.setOwn(true);
      return v;
    },
    dispose: () => kits.dispose(),
  };
}

const _v = new THREE.Vector3();
const _inv = new THREE.Matrix4();

/** Xương theo tên chuẩn hóa (`boneKey`): tên Tripo trước, rồi tên Mixamo. */
function findBone(rig: THREE.Object3D, names: readonly string[]): THREE.Object3D | null {
  let hit: THREE.Object3D | null = null;
  let rank = Infinity;
  rig.traverse((o) => {
    const i = names.indexOf(boneKey(o.name));
    if (i >= 0 && i < rank) {
      hit = o;
      rank = i;
    }
  });
  return hit;
}

export class ClipLab<K extends string = LabModel> {
  active = false;
  show: LabShow<K> = 'all';
  /** Clip A (tên trong thư viện clip của model). */
  clip = '';
  /** Model của hướng tu sở hữu clip (hiện khi chọn một model mà chưa chỉ định). */
  owner: K;
  blend: LabBlend | null = null;
  /** Chiều phát: 1 xuôi, -1 ngược (playhead do phòng tập tự đẩy nên phát ngược đúng từng khung, không phụ thuộc mixer). */
  dir: 1 | -1 = 1;
  loop = true;
  /** Playhead (giây trên trục). */
  t = 0;
  /** Bên ngoài gán: giữ playhead ở chỗ vừa tua (viewer: Dừng Transport). */
  onSeek: (() => void) | null = null;
  private readonly slots = new Map<K, Slot<K>>();
  private maker: LabMakerKit<K> | null = null;
  private readonly marksCache = new Map<string, ClipMark[]>();
  private anchor = { x: 0, y: 0, z: 0, yaw: 0, rx: 1, rz: 0 };
  private readonly subs = new Set<() => void>();

  private readonly makeMaker: () => LabMakerKit<K>;
  private readonly roster: LabRoster<K>;

  /** Mặc định: ba model v4 (`v4Maker`, `V4_ROSTER`); quái truyền roster + hàm dựng riêng (`monLab.ts`). */
  constructor(
    private readonly scene: THREE.Object3D,
    makeMaker?: () => LabMakerKit<K>,
    roster?: LabRoster<K>,
  ) {
    this.makeMaker = makeMaker ?? (v4Maker as unknown as () => LabMakerKit<K>);
    this.roster = roster ?? (V4_ROSTER as unknown as LabRoster<K>);
    this.owner = this.roster.models[0]!;
  }

  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }

  private emit(): void {
    for (const f of this.subs) f();
  }

  /** Model của hàng (thứ tự trái → phải). */
  get models(): readonly K[] {
    return this.roster.models;
  }

  /** Model đang hiện theo lựa chọn 1/3. */
  visible(): K[] {
    return this.show === 'all' ? [...this.roster.models] : [this.show as K];
  }

  /** Bật hàng soi với clip `clip` của hướng tu `owner` (giữ model đã dựng, playhead về 0). */
  start(clip: string, owner: K = this.roster.models[0]!): void {
    this.active = true;
    this.owner = owner;
    if (clip !== this.clip) {
      this.clip = clip;
      if (this.blend?.clip === clip) this.blend = null;
    }
    this.t = this.dir < 0 ? this.duration() : 0;
    this.maker ??= this.makeMaker();
    this.emit();
  }

  /** Tắt: thả mọi action, gỡ và hủy model, nhả asset. */
  stop(): void {
    if (!this.active && !this.slots.size) return;
    this.active = false;
    for (const s of this.slots.values()) this.dropSlot(s);
    this.slots.clear();
    this.maker?.dispose();
    this.maker = null;
    this.emit();
  }

  setShow(s: LabShow<K>): void {
    this.show = s;
    this.emit();
  }

  /** Hòa sang clip B (null = bỏ hòa); mốc/thời gian hòa kẹp theo clip A. */
  setBlend(b: LabBlend | null): void {
    if (!b || !b.clip || b.clip === this.clip) this.blend = null;
    else {
      const c = clampBlend(b, this.durA());
      this.blend = { clip: b.clip, ...c };
    }
    this.t = wrapHead(this.t, this.duration(), true);
    this.emit();
  }

  setDir(d: 1 | -1): void {
    this.dir = d;
    this.emit();
  }

  setLoop(on: boolean): void {
    this.loop = on;
    this.emit();
  }

  /** Về đầu trục (phát ngược: về cuối) mà không Dừng (Phát lại, đổi Lặp). */
  rewind(): void {
    this.t = this.dir < 0 ? this.duration() : 0;
    this.emit();
  }

  /** Tua playhead tới `t` (kẹp vào trục) và giữ ở đó (`onSeek`). */
  seek(t: number): number {
    this.t = Math.max(0, Math.min(this.duration(), t));
    this.onSeek?.();
    this.emit();
    return this.t;
  }

  /** Đặt hàng soi: tâm (x, y, z), hướng mặt `yaw` (như `root.rotation.y` của người chơi), trục "phải" để xếp model cạnh nhau. */
  place(x: number, y: number, z: number, yaw: number, right: { x: number; z: number }): void {
    this.anchor = { x, y, z, yaw, rx: right.x, rz: right.z };
  }

  /** Clip A dài nhất trong các model đang hiện có clip này (chưa nạp: theo dữ liệu clip). */
  durA(): number {
    let d = 0;
    for (const g of this.visible()) {
      const s = this.slots.get(g);
      const dur = s?.a?.dur ?? this.roster.meta(g, this.clip)?.duration ?? 0;
      d = Math.max(d, dur);
    }
    return d || 1;
  }

  private durB(): number {
    const b = this.blend;
    if (!b) return 0;
    let d = 0;
    for (const g of this.visible()) {
      const s = this.slots.get(g);
      d = Math.max(d, s?.b?.dur ?? this.roster.meta(g, b.clip)?.duration ?? 0);
    }
    return d || 1;
  }

  /** Độ dài trục (giây). */
  duration(): number {
    const b = this.blend;
    return headDur(this.durA(), b ? { at: b.at, dur: b.dur, durB: this.durB() } : null);
  }

  /**
   * Mỗi khung (sau `ents.update`, `dt` của phòng tập): dựng model còn thiếu, đẩy playhead, ép mốc clip, cập nhật model. `at` (DV2-4b): đặt playhead
   * đúng mốc này thay vì đẩy theo `dt` (đòn của quái do mô phỏng hẹn nhịp; giữ yên khi đang khựng) — model vẫn `update(dt)` thật (phản ứng trúng đòn).
   */
  tick(dt: number, at?: number): void {
    if (!this.active) return;
    const vis = this.visible();
    for (const s of this.slots.values()) if (s.view) s.view.root.visible = vis.includes(s.g);
    const total = this.duration();
    this.t = at === undefined ? wrapHead(this.t + this.dir * dt, total, this.loop) : Math.max(0, Math.min(total, at));
    const n = vis.length;
    const an = this.anchor;
    vis.forEach((g, i) => {
      const s = this.slot(g);
      if (!s?.view) return;
      const off = lineupOffset(i, n, LINEUP_GAP);
      s.view.root.position.set(an.x + an.rx * off, an.y, an.z + an.rz * off);
      s.view.root.rotation.y = an.yaw;
      this.bind(s);
      this.times(s);
      // suy mốc TRƯỚC `update`: lấy mẫu để lại tư thế cuối clip trên xương, `update` ngay sau đặt lại đúng mốc playhead (không nháy khung)
      if (s.a && !this.marksCache.has(`${g}:${s.a.name}`)) this.marksCache.set(`${g}:${s.a.name}`, this.inferMarks(s, s.a));
      if (s.b && !this.marksCache.has(`${g}:${s.b.name}`)) this.marksCache.set(`${g}:${s.b.name}`, this.inferMarks(s, s.b));
      s.view.setView?.({ dist: 0, inView: true, allowLod0: true, self: true });
      const d = this.drive;
      s.view.setTwist?.(d ? d.twist : 0, d ? d.aimW : 0);
      // Dừng (dt = 0): vẫn cho mixer chạy để mốc vừa tua hiện ngay (mixer chỉ cập nhật khi dt > 0). Lúc Dừng playhead vẫn nhích theo dt rất nhỏ
      // của vòng khung, và PHẢI nhích: `PropertyMixer.apply` của three chỉ ghi xương khi giá trị đổi, playhead đứng yên hẳn thì mixer không ghi lại
      // xương nên các lớp sau mixer cộng dồn lên tư thế khung trước (đo ở DV2-2b: tay lệch ~20 cm mỗi khung).
      s.view.update(Math.max(dt, 1e-4), d ? this.driveState : IDLE);
    });
  }

  /** "Chạy tại chỗ" đang bật (null = đứng nghỉ như clip soi thường). */
  drive: LabDrive | null = null;
  private driveState: AnimState = IDLE;

  /** Bật/tắt "Chạy tại chỗ" (`true` = `LAB_DRIVE`). */
  setDrive(d: LabDrive | boolean | null): void {
    this.drive = d === true ? { ...LAB_DRIVE } : d ? { ...d } : null;
    this.driveState = this.drive ? { ...IDLE, speed: this.drive.speed, moveAngle: this.drive.moveAngle } : IDLE;
    this.emit();
  }

  /** Model đang hiện và đã nạp (lớp xử lý, lớp vẽ kiểm tra). */
  views(): { g: K; view: CharacterView }[] {
    if (!this.active) return [];
    const out: { g: K; view: CharacterView }[] = [];
    for (const g of this.visible()) {
      const v = this.slots.get(g)?.view;
      if (v) out.push({ g, view: v });
    }
    return out;
  }

  /** Ô của model `g`, dựng model nếu asset đã nạp. */
  private slot(g: K): Slot<K> | null {
    let s = this.slots.get(g);
    if (!s) {
      s = { g, view: null, port: null, a: null, b: null, aKey: '', bKey: '', muted: new Set(), tA: 0, tB: 0, w: 0 };
      this.slots.set(g, s);
    }
    if (!s.view && this.maker) {
      const v = this.maker.make(g);
      if (v) {
        s.view = v;
        s.port = v.labAnim?.() ?? null;
        this.scene.add(v.root);
        this.emit();
      }
    }
    return s;
  }

  private mkBound(port: LabAnimPort, name: string, g: K): Bound | null {
    // pose có khung trúng chưa nướng (thư viện pose nướng lười): nướng khi soi
    const src = port.clips.get(name) ?? port.bakePose?.(name);
    if (!src) return null;
    const clip = src.clone();
    const action = port.mixer.clipAction(clip);
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.play();
    action.paused = true;
    const loop = this.roster.meta(g, name)?.loop ?? /idle|run|walk|loop|meditate|fly/i.test(name);
    return { name, action, clip, dur: src.duration, loop };
  }

  private freeBound(port: LabAnimPort, b: Bound | null): void {
    if (!b) return;
    b.action.stop();
    port.mixer.uncacheClip(b.clip);
  }

  /** Gắn action của clip A/B (đổi clip thì thả action cũ), cài móc ép mốc. */
  private bind(s: Slot<K>): void {
    const p = s.port;
    if (!p) return;
    if (s.aKey !== this.clip) {
      this.freeBound(p, s.a);
      s.aKey = this.clip;
      s.a = this.mkBound(p, this.clip, s.g);
    }
    const bn = this.blend?.clip ?? '';
    if (s.bKey !== bn) {
      this.freeBound(p, s.b);
      s.bKey = bn;
      s.b = bn ? this.mkBound(p, bn, s.g) : null;
    }
    if (s.a) p.hook.pre = () => this.enforce(s);
    else this.unhook(s);
  }

  /** Mốc của clip A/B và trọng số hòa ở playhead hiện tại. */
  private times(s: Slot<K>): void {
    const b = this.blend;
    if (!s.a) return;
    s.tA = clipTime(this.t, s.a.dur, s.a.loop);
    if (b && s.b) {
      s.w = blendW(this.t, b);
      // B bắt đầu ở mốc hòa và trục dừng ở cuối B: kẹp, không quấn
      s.tB = clipTime(this.t - b.at, s.b.dur, false);
    } else {
      s.w = 0;
      s.tB = 0;
    }
  }

  /** Móc `pre` (ngay trước `mixer.update`): tắt action của game, action A/B đứng yên ở đúng mốc + trọng số. */
  private enforce(s: Slot<K>): void {
    const p = s.port;
    if (!p || !s.a) return;
    for (const a of actionsOf(p.mixer)) {
      if (a === s.a.action || a === s.b?.action) continue;
      if (a.enabled) {
        a.enabled = false;
        s.muted.add(a);
      }
    }
    const a = s.a.action;
    a.enabled = true;
    a.paused = true;
    a.time = s.tA;
    a.setEffectiveWeight(1 - s.w);
    const b = s.b?.action;
    if (b) {
      b.enabled = s.w > 0;
      b.paused = true;
      b.time = s.tB;
      b.setEffectiveWeight(s.w);
    }
  }

  private unhook(s: Slot<K>): void {
    if (s.port) s.port.hook.pre = null;
    for (const a of s.muted) a.enabled = true;
    s.muted.clear();
  }

  private dropSlot(s: Slot<K>): void {
    this.unhook(s);
    if (s.port) {
      this.freeBound(s.port, s.a);
      this.freeBound(s.port, s.b);
    }
    s.a = s.b = null;
    s.aKey = s.bKey = '';
    if (s.view) {
      s.view.root.removeFromParent();
      s.view.dispose();
    }
    s.view = null;
    s.port = null;
  }

  /**
   * Mốc của clip `b` trên model của ô `s`: TRÚNG từ dữ liệu (`hitAt`), CHẠM ĐẤT suy bằng cách lấy mẫu clip trần (chỉ action này, 30 khung/giây,
   * không qua lớp chân/IK của game) rồi đọc độ cao xương bàn chân trong hệ của rig (`footContacts`). Chạy một lần mỗi (model, clip), trong cùng
   * khung nên không thấy nháy (khung sau móc `pre` đặt lại tư thế).
   */
  private inferMarks(s: Slot<K>, b: Bound): ClipMark[] {
    const out = dataMarks(this.roster.meta(s.g, b.name), b.dur);
    const p = s.port;
    if (!p) return out;
    const feet = { L: findBone(p.rig, ['l_foot', 'leftfoot']), R: findBone(p.rig, ['r_foot', 'rightfoot']) };
    const hips = findBone(p.rig, ['pelvis', 'hips']);
    if (!feet.L || !feet.R || !hips) return out;
    const others = actionsOf(p.mixer).filter((a) => a !== b.action && a.enabled);
    for (const a of others) a.enabled = false;
    const was = { time: b.action.time, w: b.action.getEffectiveWeight(), en: b.action.enabled, paused: b.action.paused };
    b.action.enabled = true;
    b.action.paused = true;
    b.action.setEffectiveWeight(1);
    const n = Math.max(3, Math.round(b.dur * FOOT_FPS) + (b.loop ? 0 : 1));
    const ys = { L: new Array<number>(n), R: new Array<number>(n) };
    let scale = 0;
    try {
      for (let i = 0; i < n; i++) {
        b.action.time = Math.min(b.dur, i / FOOT_FPS);
        p.mixer.update(0);
        p.rig.updateMatrixWorld(true);
        _inv.copy(p.rig.matrixWorld).invert();
        if (i === 0) scale = _v.setFromMatrixPosition(hips.matrixWorld).applyMatrix4(_inv).y;
        ys.L[i] = _v.setFromMatrixPosition(feet.L.matrixWorld).applyMatrix4(_inv).y;
        ys.R[i] = _v.setFromMatrixPosition(feet.R.matrixWorld).applyMatrix4(_inv).y;
      }
    } finally {
      for (const a of others) a.enabled = true;
      b.action.time = was.time;
      b.action.enabled = was.en;
      b.action.paused = was.paused;
      b.action.setEffectiveWeight(was.w);
    }
    for (const side of ['L', 'R'] as const) {
      for (const t of footContacts(ys[side], 1 / FOOT_FPS, { loop: b.loop, scale })) out.push({ kind: 'foot', t, src: 'infer', side });
    }
    return out.sort((x, y) => x.t - y.t);
  }

  /** Mốc của các model đang hiện (đã nạp). B dời theo mốc bắt đầu hòa. */
  marks(): LabMarks<K>[] {
    const at = this.blend?.at ?? 0;
    return this.visible().map((g) => {
      const s = this.slots.get(g);
      const a = s?.a ? (this.marksCache.get(`${g}:${s.a.name}`) ?? []) : [];
      const b = s?.b ? (this.marksCache.get(`${g}:${s.b.name}`) ?? []).map((m) => ({ ...m, t: m.t + at })) : [];
      return { g, a, b };
    });
  }

  /** Tua tới mốc thứ `i` loại `kind` (theo thứ tự thời gian, gộp mọi model đang hiện hoặc chỉ model `g`); trả mốc trục hoặc -1. */
  seekMark(kind: ClipMark['kind'] = 'hit', i = 0, g?: K): number {
    const ts = this.marks()
      .filter((m) => !g || m.g === g)
      .flatMap((m) => [...m.a, ...m.b])
      .filter((m) => m.kind === kind)
      .map((m) => m.t)
      .sort((a, b) => a - b);
    const t = ts[i];
    return t === undefined ? -1 : this.seek(t);
  }

  state(): LabState<K> {
    return {
      active: this.active,
      show: this.show,
      clip: this.clip,
      blend: this.blend,
      dir: this.dir,
      loop: this.loop,
      t: this.t,
      dur: this.duration(),
      models: this.visible().map((g) => {
        const s = this.slots.get(g);
        return {
          g,
          ready: !!s?.view,
          hasA: !!s?.a,
          hasB: !!s?.b,
          durA: s?.a?.dur ?? 0,
          durB: s?.b?.dur ?? 0,
          tA: s?.tA ?? 0,
          tB: s?.tB ?? 0,
          w: s?.w ?? 0,
        };
      }),
    };
  }

  /** Vị trí thế giới của model `g` (camera, kiểm). */
  positionOf(g: K): THREE.Vector3 | null {
    const v = this.slots.get(g)?.view;
    return v ? v.root.getWorldPosition(new THREE.Vector3()) : null;
  }

  /** Model đã dựng của `g` (null khi chưa nạp): đo hộp bao, đọc clip (DV2-4a). */
  viewOf(g: K): CharacterView | null {
    return this.slots.get(g)?.view ?? null;
  }

  /**
   * Clip thật của model `g` (tên = khóa trong thư viện clip của cổng `labAnim` + pose chưa nướng của thư viện pose, độ dài); rỗng khi chưa nạp hoặc
   * model không có xương/clip (model khối).
   */
  clipsOf(g: K): { name: string; dur: number }[] {
    const p = this.slots.get(g)?.port;
    if (!p) return [];
    const out = [...p.clips].map(([name, c]) => ({ name, dur: c.duration }));
    // cả pose chưa nướng của thư viện pose (soi được nhờ `bakePose`)
    const have = new Set(p.clips.keys());
    for (const c of p.poseClips?.() ?? []) if (!have.has(c.name)) out.push(c);
    return out;
  }

  dispose(): void {
    this.stop();
    this.subs.clear();
  }
}

/** Clip mẫu của bước kiểm (có khung trúng trong dữ liệu ở cả ba model). */
export const CHECK_CLIP = 'attack';

/**
 * Bước "Clip ba model" của Kiểm toàn bộ: Soi clip mẫu, hiện cả ba model, chờ nạp (tối đa ~20 s), tua tới mốc trúng đầu → mọi model đứng đúng
 * mốc đó (± 1 khung 1/30 s). Bản đủ (`full`, DV2-6a) thêm `labFeetCheck`. Trả lý do hỏng ('' = qua).
 */
export async function labCheck(lab: ClipLab, o: { select(clip: string): Promise<void>; sleep(ms: number): Promise<void>; full?: boolean }): Promise<string> {
  await o.select(CHECK_CLIP);
  lab.setShow('all');
  for (let i = 0; i < 80 && !lab.state().models.every((m) => m.ready && m.hasA); i++) await o.sleep(250);
  const st0 = lab.state();
  if (st0.models.length !== LAB_MODELS.length || !st0.models.every((m) => m.ready && m.hasA))
    return `models:${st0.models.map((m) => `${m.g}${m.ready ? '+' : '-'}${m.hasA ? 'a' : ''}`).join(',')}`;
  await o.sleep(200);
  const t = lab.seekMark('hit');
  if (t < 0) return 'no-hit';
  await o.sleep(300);
  const off = lab.state().models.filter((m) => Math.abs(m.tA - t) > 1 / 30 + 1e-6);
  if (off.length) return `seek:${off.map((m) => `${m.g}=${m.tA.toFixed(3)}`).join(',')}`;
  return o.full ? labFeetCheck(lab, o) : '';
}

/** Clip chạy của bản đủ (DV2-6a): mốc chạm đất suy từ xương chân phải có ở cả ba model. */
export const FEET_CLIP = 'run';
/** Số mốc chạm đất (suy) tối thiểu mỗi model trên một vòng clip chạy. */
export const FEET_MIN = 2;

/** Bản đủ của bước clip: Soi clip chạy, chờ cả ba model, mỗi model có ≥ `FEET_MIN` mốc chạm đất suy từ xương chân. Trả lý do hỏng ('' = qua). */
export async function labFeetCheck(lab: ClipLab, o: { select(clip: string): Promise<void>; sleep(ms: number): Promise<void> }): Promise<string> {
  await o.select(FEET_CLIP);
  lab.setShow('all');
  for (let i = 0; i < 80 && !lab.state().models.every((m) => m.ready && m.hasA); i++) await o.sleep(250);
  const feet = (): { g: string; n: number }[] => lab.marks().map((m) => ({ g: m.g, n: m.a.filter((x) => x.kind === 'foot' && x.src === 'infer').length }));
  // mốc suy từ xương chân tính khi model đã nạp (một khung sau): chờ thêm tới khi đủ, tối đa ~3 s
  for (let i = 0; i < 12 && feet().some((f) => f.n < FEET_MIN); i++) await o.sleep(250);
  const f = feet();
  return f.length !== LAB_MODELS.length || f.some((x) => x.n < FEET_MIN) ? `feet:${f.map((x) => `${x.g}=${x.n}`).join(',')}` : '';
}
