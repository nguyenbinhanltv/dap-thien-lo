// Lớp xử lý sau mixer của nhân vật (DV2-2b): bật/tắt từng lớp (núm `anim.layers` của sổ núm, có hoàn tác), đọc trọng số đang áp mỗi khung của
// nhân vật đang soi (hàng soi clip hoặc nhân vật của trận: Phát lại / Chơi tay / Biển Quái), và ép "dựng lại tư thế" khi đổi núm `anim.*` lúc Dừng.
// Cổng thật ở game/character/animLayers.ts (`ANIM_LAYERS`); lớp này chỉ là bảng điều khiển của phòng tập. `__dienvo.layers`.
import * as THREE from 'three/webgpu';
import type { Game } from '../engine';
import type { CharacterView, LabAnimPort } from '../character/view';
import { ANIM_LAYER_IDS, ANIM_LAYERS, LAYER_UNIT, emptyLayerRead, type AnimLayerId, type LayerRead } from '../character/animLayers';
import type { TuneRegistry } from '../../base/tune';
import type { ClipLab, LabModel } from './clipLab';
import type { UndoStack } from './undo';

/** Nhân vật để đọc trọng số: `me` = nhân vật của trận; `m`/`f`/`lt` = model của hàng soi clip. */
export type LayerWho = 'me' | LabModel;

/** Một nhóm núm (và có thể chỉ vài khóa) mở khi bấm hàng của lớp. */
export interface KnobFocus {
  group: string;
  keys?: readonly string[];
}

/** Lớp → núm của nó (Thanh tra lọc mục Núm theo danh sách này). Lớp không có núm: rỗng. */
export const LAYER_KNOBS: Readonly<Record<AnimLayerId, readonly KnobFocus[]>> = {
  ground: [],
  footPin: [{ group: 'anim.footPin', keys: ['liftOn', 'liftOff', 'maxShift', 'shiftFade', 'swing', 'release', 'minSpeed', 'maxTurn', 'maxSlant', 'jump'] }],
  hipDrop: [{ group: 'anim.footPin', keys: ['reach', 'dropMax', 'dropRate', 'dropOut'] }],
  twist: [],
  spring: [{ group: 'anim.spring' }, { group: 'anim.springKt' }, { group: 'anim.springLt' }],
  body: [{ group: 'anim.ult' }, { group: 'anim.lunge' }],
  lean: [{ group: 'anim.body' }],
  chest: [{ group: 'anim.chest' }],
};

export interface LayerRow {
  id: AnimLayerId;
  on: boolean;
  /** Trọng số đang áp (0..1) và độ lớn (đơn vị `unit`) ở khung gần nhất của nhân vật đang soi. */
  w: number;
  v: number;
  unit: string;
  knobs: readonly KnobFocus[];
}

const GROUP = 'anim.layers';

export class DvLayers {
  /** Nhân vật đọc trọng số; null = tự chọn (model đầu của hàng soi khi đang soi clip, không thì nhân vật của trận). */
  who: LayerWho | null = null;
  private readonly read = emptyLayerRead();
  private readonly ports = new WeakMap<CharacterView, LabAnimPort | null>();
  private readonly unsub: () => void;

  constructor(
    private readonly eng: Pick<Game, 'ents' | 'sid'>,
    private readonly lab: () => ClipLab | null,
    private readonly reg: TuneRegistry | null,
    private readonly undo: UndoStack | null = null,
  ) {
    // đổi núm `anim.*` (kể cả bật/tắt lớp) lúc Dừng: dựng lại tư thế ở đúng mốc để thấy hình đổi ngay
    this.unsub = reg ? reg.on((g) => (g.startsWith('anim.') ? this.repose() : undefined)) : () => undefined;
  }

  private port(v: CharacterView | null | undefined): LabAnimPort | null {
    if (!v) return null;
    let p = this.ports.get(v);
    if (p === undefined) {
      p = v.labAnim?.() ?? null;
      this.ports.set(v, p);
    }
    return p;
  }

  /** Mọi nhân vật có lớp xử lý: nhân vật của trận + model đang hiện của hàng soi. */
  views(): { who: LayerWho; view: CharacterView }[] {
    const out: { who: LayerWho; view: CharacterView }[] = [];
    const lab = this.lab();
    for (const r of lab?.views() ?? []) out.push({ who: r.g, view: r.view });
    const me = this.eng.ents.players.get(this.eng.sid)?.model;
    if (me) out.push({ who: 'me', view: me });
    return out;
  }

  /** Nhân vật đang soi (theo `who`, không thì tự chọn). */
  subject(): { who: LayerWho; view: CharacterView } | null {
    const all = this.views();
    if (this.who) return all.find((r) => r.who === this.who) ?? null;
    return all.find((r) => r.who !== 'me' && r.view.root.visible) ?? all.find((r) => r.who === 'me') ?? null;
  }

  /** Bảng các lớp theo thứ tự áp: bật/tắt + trọng số đang áp của nhân vật đang soi. */
  list(): LayerRow[] {
    const w = this.weights();
    return ANIM_LAYER_IDS.map((id) => ({ id, on: ANIM_LAYERS[id], w: w[id].w, v: w[id].v, unit: LAYER_UNIT[id], knobs: LAYER_KNOBS[id] }));
  }

  /** Trọng số đang áp của từng lớp (`who` bỏ trống = nhân vật đang soi); nhân vật không có rig người: mọi lớp 0. */
  weights(who?: LayerWho): LayerRead {
    const r = who ? (this.views().find((x) => x.who === who) ?? null) : this.subject();
    const p = this.port(r?.view);
    if (p?.layers) return p.layers(this.read);
    for (const id of ANIM_LAYER_IDS) this.read[id].w = this.read[id].v = 0;
    return this.read;
  }

  isOn(id: AnimLayerId): boolean {
    return ANIM_LAYERS[id];
  }

  /** Bật/tắt một lớp (qua sổ núm, ghi một bước hoàn tác). false nếu không có sổ núm (ngoài phòng tập). */
  set(id: AnimLayerId, on: boolean): boolean {
    const reg = this.reg;
    if (!reg) return false;
    const from = reg.get(GROUP, id);
    reg.set(GROUP, id, on);
    if (from !== on) {
      this.undo?.seal();
      this.undo?.change(`${GROUP}/${id}`, from, on, (x) => reg.set(GROUP, id, x));
      this.undo?.seal();
    }
    return true;
  }

  on(id: AnimLayerId): boolean {
    return this.set(id, true);
  }

  off(id: AnimLayerId): boolean {
    return this.set(id, false);
  }

  /** Bật lại mọi lớp (một bước hoàn tác mỗi lớp đã tắt). */
  allOn(): void {
    for (const id of ANIM_LAYER_IDS) if (!ANIM_LAYERS[id]) this.set(id, true);
  }

  /** Khung kế: mọi nhân vật chạy lại mixer + lớp sau mixer ở đúng mốc hiện tại (thấy hình đổi ngay cả lúc Dừng). */
  repose(): void {
    for (const r of this.views()) {
      const p = this.port(r.view);
      if (p) p.hook.repose = true;
    }
    for (const m of this.eng.ents.monsters.values()) {
      const p = this.port(m.model);
      if (p) p.hook.repose = true;
    }
  }

  /** Vị trí thế giới mọi xương của nhân vật (cho bước kiểm: so khung bật/tắt lớp). Rỗng nếu không có rig. */
  snapshot(who?: LayerWho): Float32Array {
    const r = who ? (this.views().find((x) => x.who === who) ?? null) : this.subject();
    const p = this.port(r?.view);
    if (!p) return new Float32Array(0);
    const bones: THREE.Object3D[] = [];
    p.rig.traverse((b) => {
      if ((b as THREE.Bone).isBone) bones.push(b);
    });
    p.space?.updateWorldMatrix(true, false);
    const out = new Float32Array(bones.length * 3);
    const v = new THREE.Vector3();
    bones.forEach((b, i) => {
      v.setFromMatrixPosition(b.matrixWorld);
      if (p.space) v.applyMatrix4(p.space.matrixWorld);
      out[i * 3] = v.x;
      out[i * 3 + 1] = v.y;
      out[i * 3 + 2] = v.z;
    });
    return out;
  }

  dispose(): void {
    this.unsub();
  }
}

/** Độ lệch lớn nhất (m) giữa hai ảnh chụp xương cùng model (khác độ dài: Infinity). */
export function poseDiff(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length || !a.length) return Infinity;
  let m = 0;
  for (let i = 0; i < a.length; i += 3) m = Math.max(m, Math.hypot(a[i]! - b[i]!, a[i + 1]! - b[i + 1]!, a[i + 2]! - b[i + 2]!));
  return m;
}

/**
 * Ngưỡng bước kiểm (m): tắt lớp phải dời ít nhất một xương ≥ `LAYER_DIFF_MIN`; bật lại phải về trong `LAYER_BACK_MAX` + 2 × độ trôi lúc Dừng
 * (playhead vẫn nhích theo dt rất nhỏ của vòng khung, `clipLab.ts`; đo bằng hai ảnh chụp cách nhau cùng số khung, không bật/tắt gì).
 */
export const LAYER_DIFF_MIN = 0.002;
/** Độ dời tối thiểu khi tắt lớp (m): lớp đo bằng cm (bám đất, khóa chân, hạ hông) mà đang dời ít (ví dụ chân ghim gần đúng chỗ clip đặt) chỉ cần dời nửa số đọc. */
export function layerDiffMin(unit: string, v: number): number {
  return unit === 'cm' ? Math.min(LAYER_DIFF_MIN, 0.005 * Math.abs(v)) : LAYER_DIFF_MIN;
}
export const LAYER_BACK_MAX = 0.0005;
/** Số khung chờ sau mỗi lần bật/tắt (lớp đổi ngay ở khung kế; chờ thêm một khung cho chắc). */
export const LAYER_WAIT_FRAMES = 2;
/** Lớp coi là đang áp (bước kiểm chỉ tắt thử lớp đang áp). */
export const LAYER_ACTIVE_W = 0.02;
/** Clip của bước kiểm (chạy tại chỗ: chân clip lùi về sau nên khóa chân trụ ghim được). */
export const LAYER_CHECK_CLIP = 'run';

export interface LayerCheckOpts {
  sleep(ms: number): Promise<void>;
  /** Chờ đúng `n` khung vẽ (requestAnimationFrame). */
  frames(n: number): Promise<void>;
  /** Soi clip + hiện một model + bật "Chạy tại chỗ" (bên gọi dựng). */
  prepare(): Promise<boolean>;
  /** Dừng / chạy Thanh thời gian. */
  pause(on: boolean): void;
  /** Lớp vẽ kiểm tra: bật hết rồi đếm đoạn vẽ; trả số đoạn (0 = hỏng). */
  draw?(): Promise<number>;
}

/** Một lần thử: chụp → tắt lớp → chụp → bật lại → chụp → chờ cùng số khung → chụp (độ trôi). Trả độ lệch khi tắt, khi bật lại và ngưỡng về. */
export async function layerFlip(L: DvLayers, id: AnimLayerId, frames: (n: number) => Promise<void>): Promise<{ off: number; back: number; drift: number; limit: number }> {
  const base = L.snapshot();
  L.off(id);
  await frames(LAYER_WAIT_FRAMES);
  const offPose = L.snapshot();
  L.on(id);
  await frames(LAYER_WAIT_FRAMES);
  const back = L.snapshot();
  await frames(LAYER_WAIT_FRAMES);
  const drift = poseDiff(back, L.snapshot());
  return { off: poseDiff(base, offPose), back: poseDiff(base, back), drift, limit: LAYER_BACK_MAX + 2 * drift };
}

/**
 * Bước "Lớp xử lý" của Kiểm toàn bộ: hàng soi chạy tại chỗ, Dừng; mỗi lớp đang áp: tắt → khung xương phải đổi; bật lại → về như cũ (trong sai số trôi lúc Dừng).
 * Cần ít nhất 3 lớp đang áp để bài kiểm có nghĩa. Trả lý do hỏng ('' = qua) + danh sách lớp đã thử.
 */
export async function layersCheck(L: DvLayers, o: LayerCheckOpts): Promise<{ err: string; tried: AnimLayerId[] }> {
  const tried: AnimLayerId[] = [];
  if (!(await o.prepare())) return { err: 'prepare', tried };
  L.allOn();
  await o.sleep(1200);
  o.pause(true);
  await o.sleep(200);
  const w = L.weights();
  const act = ANIM_LAYER_IDS.filter((id) => w[id].w > LAYER_ACTIVE_W);
  const need = Object.fromEntries(act.map((id) => [id, layerDiffMin(LAYER_UNIT[id], w[id].v)]));
  const bad: string[] = [];
  try {
    for (const id of act) {
      const r = await layerFlip(L, id, o.frames);
      tried.push(id);
      if (!(r.off >= need[id]!)) bad.push(`${id}:same(${r.off.toFixed(4)})`);
      else if (!(r.back <= r.limit)) bad.push(`${id}:back(${r.back.toFixed(4)}>${r.limit.toFixed(4)})`);
    }
  } finally {
    L.allOn();
  }
  if (act.length < 3) bad.push(`active:${act.join(',') || '-'}`);
  if (o.draw && !((await o.draw()) > 0)) bad.push('draw');
  o.pause(false);
  return { err: bad.join(' '), tried };
}
