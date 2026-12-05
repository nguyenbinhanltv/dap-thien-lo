// Trình phát clip nhiều model của Diễn Võ Trường (DV2-2a, mô-đun Nhân vật): soi CẢ BA model nhân vật v4 đứng cạnh nhau trên sân đo
// (Kiếm tu nam, Kiếm tu nữ, Lâm Thồn; bản low-poly mặc định, `?chr=hi` bản thường — `v4KeyOf` của tripoV4.ts) cùng chạy MỘT clip,
// đồng bộ một playhead theo Thanh thời gian (dt của devTick đã nhân Dừng/Bước/tốc độ), Lặp, phát ngược, tua tới mốc, hòa sang clip B.
// Model dựng riêng bằng `TripoV4Players` (cùng đường nạp với người chơi, KHÔNG đi qua EntityManager), mỗi khung gọi `update` như game
// (máy trạng thái + các lớp sau mixer chạy nguyên), còn mixer bị ép qua cổng `labAnim` (móc `pre`): action của clip A/B đứng yên ở đúng
// mốc playhead, mọi action khác của game tạm tắt. Lớp xử lý sau mixer/vẽ xương là DV2-2b. Chỉ phòng tập dev; không đổi game.
import * as THREE from 'three/webgpu';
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
/** Hiện cả ba hay một model. */
export type LabShow = 'all' | LabModel;
/** Model của hướng tu sở hữu clip (Lâm Thồn = Tuyệt Thức Kiếm Tu). */
export const modelOfPath = (p: string | undefined): LabModel => (p === 'tuyet_thuc' ? 'lt' : 'm');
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

interface Slot {
  g: LabModel;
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

export interface LabModelState {
  g: LabModel;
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

export interface LabState {
  active: boolean;
  show: LabShow;
  clip: string;
  blend: LabBlend | null;
  dir: 1 | -1;
  loop: boolean;
  /** Playhead (giây trên trục) và độ dài trục. */
  t: number;
  dur: number;
  models: LabModelState[];
}

/** Mốc của một model: clip A (từ 0) và clip B (đã dời theo mốc bắt đầu hòa). */
export interface LabMarks {
  g: LabModel;
  a: ClipMark[];
  b: ClipMark[];
}

/** Dựng model của hàng: null khi asset còn đang nạp (hỏi lại khung sau). */
export type LabMaker = (g: LabModel) => CharacterView | null;

/** Dựng bằng `TripoV4Players` (cùng đường nạp/khuôn với người chơi), kiếm Long Uyên theo kiểu "của mình" như nhân vật của người chơi. */
export function v4Maker(): { make: LabMaker; dispose(): void } {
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

export class ClipLab {
  active = false;
  show: LabShow = 'all';
  /** Clip A (tên trong thư viện clip của model). */
  clip = '';
  /** Model của hướng tu sở hữu clip (hiện khi chọn một model mà chưa chỉ định). */
  owner: LabModel = 'm';
  blend: LabBlend | null = null;
  /** Chiều phát: 1 xuôi, -1 ngược (playhead do phòng tập tự đẩy nên phát ngược đúng từng khung, không phụ thuộc mixer). */
  dir: 1 | -1 = 1;
  loop = true;
  /** Playhead (giây trên trục). */
  t = 0;
  /** Bên ngoài gán: giữ playhead ở chỗ vừa tua (viewer: Dừng Transport). */
  onSeek: (() => void) | null = null;
  private readonly slots = new Map<LabModel, Slot>();
  private maker: { make: LabMaker; dispose(): void } | null = null;
  private readonly marksCache = new Map<string, ClipMark[]>();
  private anchor = { x: 0, y: 0, z: 0, yaw: 0, rx: 1, rz: 0 };
  private readonly subs = new Set<() => void>();

  constructor(
    private readonly scene: THREE.Object3D,
    private readonly makeMaker: () => { make: LabMaker; dispose(): void } = v4Maker,
  ) {}

  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }

  private emit(): void {
    for (const f of this.subs) f();
  }

  /** Model đang hiện theo lựa chọn 1/3. */
  visible(): LabModel[] {
    return this.show === 'all' ? [...LAB_MODELS] : [this.show];
  }

  /** Bật hàng soi với clip `clip` của hướng tu `owner` (giữ model đã dựng, playhead về 0). */
  start(clip: string, owner: LabModel = 'm'): void {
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

  setShow(s: LabShow): void {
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
      const dur = s?.a?.dur ?? clipsOf(v4KeyOf(g))[this.clip]?.duration ?? 0;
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
      d = Math.max(d, s?.b?.dur ?? clipsOf(v4KeyOf(g))[b.clip]?.duration ?? 0);
    }
    return d || 1;
  }

  /** Độ dài trục (giây). */
  duration(): number {
    const b = this.blend;
    return headDur(this.durA(), b ? { at: b.at, dur: b.dur, durB: this.durB() } : null);
  }

  /** Mỗi khung (sau `ents.update`, `dt` của phòng tập): dựng model còn thiếu, đẩy playhead, ép mốc clip, cập nhật model. */
  tick(dt: number): void {
    if (!this.active) return;
    const vis = this.visible();
    for (const s of this.slots.values()) if (s.view) s.view.root.visible = vis.includes(s.g);
    const total = this.duration();
    this.t = wrapHead(this.t + this.dir * dt, total, this.loop);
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
  views(): { g: LabModel; view: CharacterView }[] {
    if (!this.active) return [];
    const out: { g: LabModel; view: CharacterView }[] = [];
    for (const g of this.visible()) {
      const v = this.slots.get(g)?.view;
      if (v) out.push({ g, view: v });
    }
    return out;
  }

  /** Ô của model `g`, dựng model nếu asset đã nạp. */
  private slot(g: LabModel): Slot | null {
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

  private mkBound(port: LabAnimPort, name: string, g: LabModel): Bound | null {
    const src = port.clips.get(name);
    if (!src) return null;
    const clip = src.clone();
    const action = port.mixer.clipAction(clip);
    action.setLoop(THREE.LoopRepeat, Infinity);
    action.play();
    action.paused = true;
    const loop = clipsOf(v4KeyOf(g))[name]?.loop ?? /idle|run|walk|loop|meditate|fly/i.test(name);
    return { name, action, clip, dur: src.duration, loop };
  }

  private freeBound(port: LabAnimPort, b: Bound | null): void {
    if (!b) return;
    b.action.stop();
    port.mixer.uncacheClip(b.clip);
  }

  /** Gắn action của clip A/B (đổi clip thì thả action cũ), cài móc ép mốc. */
  private bind(s: Slot): void {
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
  private times(s: Slot): void {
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
  private enforce(s: Slot): void {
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

  private unhook(s: Slot): void {
    if (s.port) s.port.hook.pre = null;
    for (const a of s.muted) a.enabled = true;
    s.muted.clear();
  }

  private dropSlot(s: Slot): void {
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
  private inferMarks(s: Slot, b: Bound): ClipMark[] {
    const out = dataMarks(clipsOf(v4KeyOf(s.g))[b.name], b.dur);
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
  marks(): LabMarks[] {
    const at = this.blend?.at ?? 0;
    return this.visible().map((g) => {
      const s = this.slots.get(g);
      const a = s?.a ? (this.marksCache.get(`${g}:${s.a.name}`) ?? []) : [];
      const b = s?.b ? (this.marksCache.get(`${g}:${s.b.name}`) ?? []).map((m) => ({ ...m, t: m.t + at })) : [];
      return { g, a, b };
    });
  }

  /** Tua tới mốc thứ `i` loại `kind` (theo thứ tự thời gian, gộp mọi model đang hiện hoặc chỉ model `g`); trả mốc trục hoặc -1. */
  seekMark(kind: ClipMark['kind'] = 'hit', i = 0, g?: LabModel): number {
    const ts = this.marks()
      .filter((m) => !g || m.g === g)
      .flatMap((m) => [...m.a, ...m.b])
      .filter((m) => m.kind === kind)
      .map((m) => m.t)
      .sort((a, b) => a - b);
    const t = ts[i];
    return t === undefined ? -1 : this.seek(t);
  }

  state(): LabState {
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
  positionOf(g: LabModel): THREE.Vector3 | null {
    const v = this.slots.get(g)?.view;
    return v ? v.root.getWorldPosition(new THREE.Vector3()) : null;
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
 * mốc đó (± 1 khung 1/30 s). Trả lý do hỏng ('' = qua).
 */
export async function labCheck(lab: ClipLab, o: { select(clip: string): Promise<void>; sleep(ms: number): Promise<void> }): Promise<string> {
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
  return off.length ? `seek:${off.map((m) => `${m.g}=${m.tA.toFixed(3)}`).join(',')}` : '';
}
