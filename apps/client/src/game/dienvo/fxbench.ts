// Phát lẻ FX của Diễn Võ Trường (DV2-3a, mô-đun Chiêu): phát MỘT timeline FX thẳng qua `FxRunner` (không trận, không mô phỏng) với người ra chiêu
// (nhân vật đang đứng ở Soi) và 1/3/5/30 hình nộm dựng sẵn (xếp hàng/vòng cung, khoảng cách chỉnh được), tự lặp theo Transport (Dừng/Bước/tốc độ đi qua
// `eng.timeScale`/`stepLeft` như mọi VFX). Kèm biến trạng thái XEM đặt tay (Kiếm Ý, Kiếm Ấn, cấp chiêu, `fxq`, phong cách kiếm, xem như của người khác),
// làm nóng shader khi mở chiêu (biên dịch trước vật liệu của timeline, không để lần ra chiêu đầu khựng), kênh đo FX cho bộ đo và "Chạy hết" (mọi timeline của
// Kiếm tu + Lâm Thồn lấy từ Thư viện). Chỉ phòng tập dev; không đổi logic chiêu của game, không gửi gì lên server, không đổi `packages/shared`.
//
// Biến trạng thái đi qua đúng đường game đang đọc:
//   - Kiếm Ý / Kiếm Ấn: `FxRunnerEnv.kiemOf` (timeline `__kiem` → `KiemCtx.kiemY/marks`): Phát FX trả thẳng; Trận mô phỏng thì `eng.fxKiem` (sân khấu ghi theo
//     mô phỏng lúc cast) được bọc bằng bản ghim khi bật "Ghim cho Trận mô phỏng".
//   - Cấp chiêu: `FxMsg.lv` (chỉ hình cũ của `methodFx.ts` đọc, `levelScale` 1–5; timeline FX không đọc): Trận mô phỏng bọc `eng.onFx` để gắn `lv` vào FX của mình.
//   - `fxq`: `setFxQuality` của fxSettings (bậc `fxTierFor`), không ghi đè Cài đặt đã lưu (trả lại localStorage ngay sau khi đặt).
//   - Phong cách kiếm: `setLongUyenStyle` + `setKiemSwordStyle` (như `bindLongUyenStyle`), không ghi Thiết Lập.
//   - Của người khác: `mine = false` khi phát (hạ một bậc chất lượng, không rung/chớp/khựng, luật thứ bậc `fxHierarchy`); chỉ ở Phát FX.
import * as THREE from 'three/webgpu';
import { FX_TIMELINE, SKILL } from '@dtl/content';
import { fxEventsFor, fxTierFor, skillTiming, type FxMsg, type FxQuality, type FxTimeline } from '@dtl/shared';
import { FLAGS } from '../../base/flags';
import { logger } from '../../base/log';
import { groundAt } from '../../base/levelCtx';
import { PARTICLES } from '../../render/vfx/particles';
import { kiemFxIfAny, setKiemSwordStyle } from '../../render/vfx/kiemFx';
import { LONG_UYEN_STYLE_KEYS, getLongUyenStyle, setLongUyenStyle, type LongUyenStyleKey } from '../../render/weapons/longUyen/sword';
import type { Game } from '../engine';
import { FxRunner, type FxCaster, type FxRunnerEnv, type FxTarget } from '../fx/fxTimeline';
import { fxQuality, setFxQuality } from '../fx/fxSettings';
import { AOE_KIEM } from '../idle/stagePresenter';
import { timelineIdsOf } from './layers';
import type { DvLibrary } from './library';
import type { DvTrack, DvTrackRow, DvViewer } from './viewer';
import type { DvFxMeter } from './fxMeter';
import { fxFlags, type FxFlag, type FxMeasure } from './fxMeterData';
import type { AtkKind } from './monAttack';
import type { StrikeResult } from './monStrike';
import { eventRows } from './fxEditData';
import { dummyGeometry, dummyMaterial } from './woodDummy';

export * from './fxbenchData';
import { DV_FX_COUNTS, FX_DIST_RANGE, FX_LOOP_GAP, FX_STATE_RANGE, type FxBenchMode, type FxBenchOpts, type FxLayout, type FxRunRow, type FxView } from './fxbenchData';
export const DV_SWORD_STYLES: readonly LongUyenStyleKey[] = LONG_UYEN_STYLE_KEYS;
/** Khoảng cách giữa hai hình nộm cạnh nhau, giữa hai hàng (m), số hình nộm tối đa mỗi hàng/vòng. */
const GAP = 1.6;
const PER_RANK = 10;
/** Sid riêng của bàn thử (không trùng người chơi/quái): env của bàn trả mọi tra cứu, nên không cần là sid thật. */
/** Số bước tối đa khi tua nhanh tới đầu đoạn xem trước (`fireAt`). */
const FF_MAX_STEPS = 30;
/** Số lượt của runner đặt lại trước mỗi `fireAt` (DV2-6a): mọi lần tua cùng hạt (decal cùng góc/vân) → hai ảnh cùng mốc giống nhau. */
const FIRE_AT_SERIAL = 0;
/** Dọn hình còn sống trước mỗi `fireAt`: bơm VFX `FLUSH_SEC` giây (dài hơn vết cháy/nứt 2,4–2,6 s), bước `FLUSH_STEP`. */
const FLUSH_SEC = 4;
const FLUSH_STEP = 0.25;
const SID = '~dvfx';
const log = logger('dvfx');


/** Timeline game đang phát cho chiêu `skill` (khớp `SkillFx.handle`): `__kiem` trước, rồi `__aaa` nếu bật cờ, rồi bản chính; không có thì timeline đầu của chiêu. */
export function playedTimeline(skill: string, aaa = FLAGS.fxAaa): string | undefined {
  if (FX_TIMELINE.has(`${skill}__kiem`)) return `${skill}__kiem`;
  if (aaa && FX_TIMELINE.has(`${skill}__aaa`)) return `${skill}__aaa`;
  if (FX_TIMELINE.has(skill)) return skill;
  return timelineIdsOf(skill)[0];
}

/** Vị trí hình nộm (chân, mặt sàn) quanh người ra chiêu ở (`o.x`, `o.z`) nhìn theo `o.yaw`: hàng ngang vuông góc hướng nhìn, hoặc vòng cung tâm ở người ra chiêu; quá 10 con thì thêm hàng/vòng lùi sau 1,6 m. */
export function benchTargets(n: number, layout: FxLayout, dist: number, o: { x: number; z: number; yaw: number }): { x: number; z: number }[] {
  const fx = Math.sin(o.yaw);
  const fz = Math.cos(o.yaw);
  const rx = Math.cos(o.yaw);
  const rz = -Math.sin(o.yaw);
  const out: { x: number; z: number }[] = [];
  const count = Math.max(1, Math.floor(n));
  for (let i = 0; i < count; i++) {
    const rank = Math.floor(i / PER_RANK);
    const inRank = Math.min(PER_RANK, count - rank * PER_RANK);
    const j = i - rank * PER_RANK;
    const off = j - (inRank - 1) / 2;
    const d = dist + rank * GAP;
    if (layout === 'arc') {
      // cung đều theo cung tròn bán kính d, cách nhau ~GAP m, không quá 150°
      const step = Math.min(GAP / d, (150 * Math.PI) / 180 / Math.max(1, inRank - 1));
      const a = o.yaw + off * step;
      out.push({ x: o.x + Math.sin(a) * d, z: o.z + Math.cos(a) * d });
    } else out.push({ x: o.x + fx * d + rx * off * GAP, z: o.z + fz * d + rz * off * GAP });
  }
  return out;
}


/** Cách phát một timeline (khớp đường game): chiêu có timing thật và không phải `__kiem`/`trigger: fx` → `start` (mốc trúng theo `skillTiming`); còn lại → `startAt` (mốc 0). */
export interface FxPlan {
  id: string;
  tl: FxTimeline;
  /** Dùng `FxRunner.start` (có `SkillDef`, nhiều mốc trúng); false = `startAt`. */
  start: boolean;
  hitAt: number[];
  rows: DvTrackRow[];
  /** Độ dài (giây) tới khi sự kiện cuối tắt. */
  dur: number;
}

/** Kế hoạch phát (thuần dữ liệu, test được): mốc từng sự kiện theo đúng luật của runner (`eventRows`, như `scheduleEvents`), ở bậc chất lượng `tier`. */
export function fxPlan(id: string, tier: 0 | 1 | 2 = 2): FxPlan | null {
  const tl = FX_TIMELINE.get(id);
  if (!tl) return null;
  const def = SKILL.get(tl.skill);
  const start = !!def && !id.endsWith('__kiem') && tl.trigger !== 'fx';
  const hitAt = start ? [...skillTiming(def!).hitAt] : [0];
  // DV2-3b: một hàng MỖI SỰ KIỆN (chỉ số trong `events` = con trỏ JSON), mốc theo đúng luật của runner nhưng không qua bộ lọc lớp (mắt/solo không làm mất
  // hàng); sự kiện bậc chất lượng cao hơn vẫn có hàng (mờ, không thanh)
  const evs = fxEventsFor(tl, -1);
  const rows: DvTrackRow[] = eventRows(evs, hitAt, tier).map((r) => ({ key: r.key, label: r.label, t0: r.t0, dur: r.dur, tone: r.tone, type: r.type, idx: r.idx, segs: r.segs, skip: r.skip }));
  const live = rows.filter((r) => !r.skip);
  // sự kiện `kiem` chỉ là cú gọi kịch bản của bộ VFX Kiếm tu (hình tự chạy ~1–2,6 s sau đó): cho thanh của nó dài tới hết kịch bản
  const kiemTail = live.some((r) => r.type === 'kiem') ? 2.6 : 0;
  const dur = Math.max(0.5, kiemTail, ...live.flatMap((r) => (r.segs ?? []).map((g) => g.t0 + g.dur)));
  return { id, tl, start, hitAt, rows, dur };
}

/** Mọi timeline của Kiếm tu + Lâm Thồn trong Thư viện (mô-đun Chiêu, `item.fx`), theo thứ tự cây; `quick` = chỉ timeline game phát của chiêu đầu có FX mỗi hướng tu. */
export function fxCatalog(lib: Pick<DvLibrary, 'skill'>, quick = false): { skill: string; owner: string; id: string }[] {
  const out: { skill: string; owner: string; id: string }[] = [];
  for (const g of lib.skill) {
    let took = false;
    for (const it of g.items) {
      if (!it.fx?.length || (quick && took)) continue;
      const ids = quick ? [playedTimeline(it.id) ?? it.fx[0]!] : it.fx;
      for (const id of ids) out.push({ skill: it.id, owner: it.owner ?? '', id });
      took = true;
    }
  }
  return out;
}


type NodeLike = { isNode?: boolean; isOutputTextureNode?: boolean; getChildren?(): Iterable<NodeLike> };
const viewportMats = new WeakMap<THREE.Material, boolean>();

/**
 * Vật liệu đọc lại khung hình (`viewportSharedTexture`/`viewportTexture`, cờ `isOutputTextureNode`), ví dụ cửa sổ khúc xạ của Liệt Không (`lietKhongFx.ts`):
 * `compileAsync` gọi `updateBefore` của node đó (chép khung) ngoài lượt vẽ → Dawn báo "RenderPassEncoder was already ended". Làm nóng bỏ qua các vật này
 * (chúng biên dịch ở lần vẽ thật như trước). Duyệt đồ thị node một lần mỗi vật liệu (có tập đã thăm: đồ thị TSL dùng chung node).
 */
export function readsViewport(m: THREE.Material): boolean {
  const hit = viewportMats.get(m);
  if (hit !== undefined) return hit;
  let v = false;
  const seen = new Set<NodeLike>();
  const stack: NodeLike[] = [];
  for (const k of Object.keys(m)) {
    const n = (m as unknown as Record<string, NodeLike | null | undefined>)[k];
    if (n && typeof n === 'object' && n.isNode) stack.push(n);
  }
  while (stack.length) {
    const n = stack.pop()!;
    if (seen.has(n)) continue;
    seen.add(n);
    if (n.isOutputTextureNode) {
      v = true;
      break;
    }
    for (const c of n.getChildren?.() ?? []) if (c && !seen.has(c)) stack.push(c);
  }
  viewportMats.set(m, v);
  return v;
}

/** `compileScene` của post nhưng tạm ẩn vật đọc lại khung hình (chỉ trong phần đồng bộ: duyệt cảnh + gửi lệnh biên dịch), xong hiện lại ngay. */
async function compileSkippingViewport(eng: Game): Promise<void> {
  const hid: THREE.Object3D[] = [];
  eng.scene.traverseVisible((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    if (!m) return;
    if (Array.isArray(m) ? m.some(readsViewport) : readsViewport(m)) hid.push(o);
  });
  for (const o of hid) o.visible = false;
  let done: Promise<void>;
  try {
    done = eng.post!.compileScene();
  } finally {
    for (const o of hid) o.visible = true;
  }
  await done;
}


/** Màu gỗ cũ (tuyến tính, nâu xám; không đỏ/cam vì đỏ chỉ cho vạch báo của địch). */
const MAX_DUMMIES = Math.max(...DV_FX_COUNTS);
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3(1, 1, 1);
const _p = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);

/** Bọc `eng.fxKiem` (Map sid → Kiếm Ấn/Kiếm Ý lúc cast): khi ghim thì mọi tra cứu trả giá trị ghim (đường `kiemOf` của engine đọc `fxKiem.get`). */
class PinnedKiem extends Map<string, { marks: number; kiemY: number }> {
  pin: { marks: number; kiemY: number } | null = null;
  override get(k: string): { marks: number; kiemY: number } | undefined {
    return this.pin ?? super.get(k);
  }
}

export interface FxBenchDeps {
  /** Chọn chiêu như Thư viện (sân sang Soi) rồi chờ Soi dựng xong. */
  open(skill: string, owner: string): Promise<void>;
  /** Lấy rồi xóa lỗi console gom được (errlog.ts). */
  takeErrors(): string[];
  /** Bước khung của Transport (tua playhead). */
  step(frames: number): void;
  /** Đổi chế độ Soi của chiêu (Phát FX ↔ Trận mô phỏng) và dựng lại cảnh; thiếu thì chỉ đổi cờ. */
  mode?(m: FxBenchMode): void;
}

/**
 * Bàn thử FX. Mount tạo một lần cho sân khấu phát lại; Soi (viewer.ts) gọi `open(skill)` khi chiêu đang Soi ở chế độ Phát FX, `close()` khi rời.
 * Mỗi khung (`tick`, từ chuỗi devTick, dt đã nhân tốc độ/Dừng/Bước) bơm runner riêng, đặt hình nộm, đếm đỉnh pool, lặp lại khi hết.
 */
export class DvFxBench {
  mode: FxBenchMode = savedMode();
  opts: FxBenchOpts = { count: 1, layout: 'row', dist: 5 };
  readonly view: FxView;
  /** Timeline đang chọn để phát (id), chiêu + chủ đang mở. */
  tlId = '';
  skill = '';
  owner = '';
  /** Đang hiện (Soi chiêu ở chế độ Phát FX, hoặc đang Chạy hết). */
  active = false;
  loop = true;
  /** Giây kể từ lần phát gần nhất (theo dt của phòng tập). */
  elapsed = 0;
  plan: FxPlan | null = null;
  /** Lần làm nóng gần nhất: timeline, ms, lúc xong (`performance.now()`); `null` = chưa làm. */
  lastWarm: { id: string; ms: number; at: number } | null = null;
  /** Đỉnh của lần phát hiện tại. */
  readonly peak = { draw: 0, mesh: 0, particles: 0, kiem: 0 };
  /** Bảng Chạy hết gần nhất. */
  report: FxRunRow[] = [];
  running = false;
  /** DV2-3c: bộ đọc điểm ảnh/pool (mount gắn sau khi có ô sân), Thư viện (cho `sweep`), Soi (đòn quái ở mô-đun Chiêu). */
  meter: DvFxMeter | null = null;
  lib: Pick<DvLibrary, 'skill'> | null = null;
  viewer: DvViewer | null = null;
  /** Đang đo một lần phát (`measure`/`measureStrike`): không tự lặp. */
  measuring = false;
  /** Lần đo gần nhất (timeline hoặc đòn quái). */
  lastMeasure: FxMeasureRun | null = null;
  /** Đoạn lặp xem trước (DV2-3b, quanh sự kiện chọn): hết `b` thì phát lại và tua nhanh tới `a`; null = phát cả timeline. */
  span: { a: number; b: number } | null = null;
  readonly runner: FxRunner;
  /** Đang tua nhanh tới đầu đoạn: env của bàn thử nuốt rung/chớp/khựng/âm của phần bỏ qua. */
  private ff = false;
  private readonly warmed = new Set<string>();
  private readonly subs = new Set<() => void>();
  private readonly dummies: THREE.InstancedMesh;
  private readonly actor: FxCaster = { x: 0, y: 0, z: 0, yaw: 0, model: {} };
  private tgt: FxTarget | null = null;
  private area: { x: number; z: number; r: number } | null = null;
  private atKey = '';
  private fired = false;
  private placed = '';
  private readonly kiem: PinnedKiem;
  private readonly prevKiem: Map<string, { marks: number; kiemY: number }>;
  private readonly prevQ: FxQuality;
  private readonly prevStyle: LongUyenStyleKey;
  private readonly onFxWas: Game['onFx'] | null = null;
  private logSeen = 0;

  constructor(
    private readonly eng: Game,
    private readonly deps: FxBenchDeps,
  ) {
    this.prevQ = fxQuality();
    this.prevStyle = getLongUyenStyle();
    this.view = { kiemY: 0, marks: 0, lv: 1, fxq: this.prevQ, style: this.prevStyle, others: false, pinSim: false };
    const base = (eng.skillFx as unknown as { runner: { env: FxRunnerEnv } } | null)?.runner.env;
    if (!base) throw new Error('dvfx: engine chưa có SkillFx');
    // phần tua nhanh của "Xem trước đoạn" không được rung/chớp/khựng/kêu (chỉ phần đoạn đang xem mới tác động màn hình)
    const quiet = <A extends unknown[]>(f: (...a: A) => void) => (...a: A): void => {
      if (!this.ff) f(...a);
    };
    this.runner = new FxRunner(eng.vfx, {
      ...base,
      shake: quiet(base.shake.bind(base)),
      flash: quiet(base.flash.bind(base)),
      impact: quiet(base.impact.bind(base)),
      camPull: quiet(base.camPull.bind(base)),
      camFov: quiet(base.camFov.bind(base)),
      slowmo: quiet(base.slowmo.bind(base)),
      vignette: quiet(base.vignette.bind(base)),
      hitStopOn: () => !this.ff && base.hitStopOn(),
      targetOf: () => this.tgt,
      areaOf: () => this.area,
      kiemOf: () => ({ marks: this.view.marks, kiemY: this.view.kiemY }),
      aimYawOf: () => this.actor.yaw,
      originOf: () => null,
      variantOf: () => undefined,
      hostile: () => false,
      // âm theo sid thật của mình (bàn thử dùng sid riêng): `?mute=1` vẫn tắt hết
      sound: (id, gain, _sid) => {
        if (!this.ff) base.sound(id, gain, eng.sid);
      },
      soundRate: (id, gain, _sid, rate) => {
        if (!this.ff) base.soundRate(id, gain, eng.sid, rate);
      },
    });
    // Kiếm Ý/Kiếm Ấn ghim cho Trận mô phỏng: bọc map của engine (giữ dữ liệu đã có)
    this.prevKiem = eng.fxKiem;
    this.kiem = new PinnedKiem(eng.fxKiem);
    eng.fxKiem = this.kiem;
    // cấp chiêu cho Trận mô phỏng: gắn `lv` vào FX của mình (đường `FxMsg.lv` → `methodFx.levelScale`)
    const own = Object.prototype.hasOwnProperty.call(eng, 'onFx');
    this.onFxWas = own ? eng.onFx : null;
    const orig = eng.onFx.bind(eng);
    eng.onFx = (m: FxMsg, held?: boolean) => orig(this.view.pinSim && this.view.lv > 1 && m.src === eng.sid ? { ...m, lv: this.view.lv } : m, held);
    // hình nộm gỗ của Soi (DV2-V, woodDummy.ts): cùng lưới + vật liệu, ở đây là một InstancedMesh (30 bia = 1 draw + bóng)
    this.dummies = new THREE.InstancedMesh(dummyGeometry(), dummyMaterial(), MAX_DUMMIES);
    this.dummies.name = 'dv-fx-dummies';
    this.dummies.castShadow = true;
    this.dummies.count = MAX_DUMMIES;
    for (let i = 0; i < MAX_DUMMIES; i++) this.dummies.setMatrixAt(i, _zero);
    this.dummies.visible = false;
    this.dummies.frustumCulled = false;
    eng.scene.add(this.dummies);
  }

  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }

  emit(): void {
    for (const f of this.subs) f();
  }

  /** Mở chiêu ở Phát FX: chọn timeline game phát, làm nóng, phát. Soi gọi sau khi dựng trận đứng yên (chỉ người ra chiêu). */
  async open(skill: string, owner: string): Promise<void> {
    this.skill = skill;
    this.owner = owner;
    this.active = true;
    this.placed = '';
    await this.play(this.idFor(skill));
  }

  /** Timeline sẽ phát khi mở chiêu `skill`: timeline đang chọn nếu thuộc chiêu đó, không thì bản game phát. */
  idFor(skill: string): string {
    return this.tlId && (this.tlId === skill || this.tlId.startsWith(`${skill}__`)) && FX_TIMELINE.has(this.tlId) ? this.tlId : (playedTimeline(skill) ?? '');
  }

  close(): void {
    this.active = false;
    this.fired = false;
    this.span = null;
    this.runner.dispose();
    this.dummies.visible = false;
    this.tgt = null;
    this.area = null;
    this.emit();
  }

  /** Timeline của chiêu đang mở (bản game phát đầu tiên). */
  timelines(): string[] {
    const ids = this.skill ? timelineIdsOf(this.skill) : [];
    const main = playedTimeline(this.skill);
    return main ? [main, ...ids.filter((x) => x !== main)] : ids;
  }

  /** Phát timeline `id` (làm nóng nếu chưa); id rỗng = timeline đang chọn. Trả false nếu không có. */
  async play(id = this.tlId): Promise<boolean> {
    const tier = fxTierFor(fxQuality(), !this.view.others);
    const plan = fxPlan(id, tier);
    if (id !== this.tlId) this.span = null;
    this.tlId = id;
    this.plan = plan;
    this.emit();
    if (!plan) return false;
    await this.warm(id);
    this.fire();
    return true;
  }

  /** `fxCatalog` qua bàn thử (UI import không kéo fxbench.ts vào gói test node). */
  catalog(lib: Pick<DvLibrary, 'skill'>, quick = false): { skill: string; owner: string; id: string }[] {
    return fxCatalog(lib, quick);
  }

  /** Mở đúng timeline `id` của chiêu `skill` ở chế độ Phát FX (bước kiểm Sự kiện FX, `__dienvo.fxEdit`); true khi bàn thử đang phát nó. */
  async openTimeline(skill: string, owner: string, id: string): Promise<boolean> {
    if (this.mode !== 'fx') this.setMode('fx');
    this.tlId = id;
    await this.deps.open(skill, owner);
    return (await this.play(id)) && this.active && this.tlId === id;
  }

  /** Trả chế độ Soi chiêu về `m` như cuối Chạy hết (Trận mô phỏng thì dựng lại cảnh). */
  restoreMode(m: FxBenchMode): void {
    if (this.deps.mode && m !== 'fx') this.deps.mode(m);
    else this.setMode(m);
  }

  /** Phát lại từ đầu (Transport Phát lại / Lặp). */
  fire(): void {
    const p = this.plan;
    if (!p) return;
    this.syncActor();
    this.place();
    const mine = !this.view.others;
    if (this.atKey) this.runner.drop(this.atKey);
    this.runner.drop(SID);
    const def = SKILL.get(p.tl.skill);
    const cam = this.eng.camera.position;
    const dist = Math.hypot(this.actor.x - cam.x, this.actor.z - cam.z);
    this.logSeen = this.runner.log.length ? this.runner.log[this.runner.log.length - 1]!.real : 0;
    if (p.start && def) this.runner.start(SID, this.actor, def, p.tl, { kind: 'windup', skill: def.id, index: 0, combo: -1, t: 0, kb: false }, mine, dist, def.method);
    else this.atKey = this.runner.startAt(p.tl, { actor: this.actor, palette: def?.method ?? p.tl.palette ?? '', tgt: this.tgt, area: this.area ?? undefined, aimYaw: this.actor.yaw, mine, soundSid: this.eng.sid, lookupSid: SID });
    this.elapsed = 0;
    this.fired = true;
    this.peak.draw = this.peak.mesh = this.peak.particles = this.peak.kiem = 0;
  }

  /**
   * Phát lại rồi tua nhanh tới giây `t0` trong CÙNG khung (bơm runner + VFX từng bước 1/60 s, như làm nóng): hình của đoạn trước `t0` đã ra và già đúng tuổi,
   * playhead đứng ở `t0`. Rung/chớp/khựng/âm của phần bỏ qua bị nuốt (`ff`). Dùng cho "Xem trước đoạn".
   * Trần `FF_MAX_STEPS` bước: đoạn đầu dài thì bước thô hơn 1/60 s (sự kiện vẫn phát đủ, hạt già gần đúng) để khung tua không vọt hàng chục ms mỗi vòng lặp.
   */
  fireAt(t0: number): void {
    const step = Math.max(1 / 60, t0 / FF_MAX_STEPS);
    this.ff = true;
    try {
      // Dọn hình còn sống của lượt trước (DV2-6a): đang Dừng thì chúng không già đi, lượt tua mới chồng lên → hai ảnh cùng mốc khác nhau (vòng gợn đậm
      // gấp đôi, vết cháy cũ). Hình trước `t0` của lượt này được dựng lại đúng tuổi ở vòng dưới nên bỏ hết là đúng.
      this.runner.drop(SID);
      if (this.atKey) this.runner.drop(this.atKey);
      for (let f = 0; f < FLUSH_SEC; f += FLUSH_STEP) this.eng.vfx.update(FLUSH_STEP, 1);
      // cùng hạt mỗi lần tua: không thì góc + vân xói của decal (`c.seed` theo số lượt) đổi mỗi vòng lặp
      this.runner.setSerial(FIRE_AT_SERIAL);
      this.fire();
      let t = 0;
      for (; t + 1e-6 < t0; t += step) {
        this.runner.update(step, 1);
        this.eng.vfx.update(step, 1);
      }
      this.elapsed = t;
    } finally {
      this.ff = false;
    }
  }

  /** Phát lại để áp ngay một thay đổi (mắt/solo): đang lặp đoạn thì từ đầu đoạn. */
  refire(): void {
    if (!this.active || !this.plan) return;
    if (this.span) this.fireAt(this.span.a);
    else this.fire();
  }

  /** Tính lại kế hoạch (mốc/hàng track) của timeline đang phát sau khi dữ liệu đổi (sửa sống, hoàn tác); lần phát đang chạy giữ bản cũ tới vòng kế. */
  replan(): void {
    if (!this.tlId) return;
    this.plan = fxPlan(this.tlId, fxTierFor(fxQuality(), !this.view.others));
    this.emit();
  }

  /** Đặt/bỏ đoạn lặp xem trước; `restart` thì phát ngay từ đầu đoạn. */
  setSpan(span: { a: number; b: number } | null, restart = true): void {
    this.span = span;
    if (restart && span && this.active && this.plan) this.fireAt(span.a);
    this.emit();
  }

  /** Số sự kiện runner đã phát từ lần `fire` gần nhất (nhật ký dev của runner). */
  playedEvents(): number {
    let n = 0;
    for (const l of this.runner.log) if (l.real >= this.logSeen) n++;
    return n;
  }

  /** Kéo playhead tới `t` giây: phát lại rồi Bước tới đó (dừng ở đó). */
  scrub(t: number): void {
    this.fire();
    const n = Math.round(t * 60);
    if (n > 0) this.deps.step(n);
  }

  /** Thanh thời gian của bàn thử: mỗi sự kiện của timeline đang phát (mốc thật của runner), playhead = giây từ lần phát. */
  track(): DvTrack {
    const p = this.plan;
    return { kind: 'skill', dur: p?.dur ?? 1, t: Math.min(p?.dur ?? 1, this.elapsed), rows: p?.rows ?? [], active: '', scrub: !!p, edit: !!p, span: this.span };
  }

  /** Đặt biến trạng thái xem; áp ngay (fxq, phong cách) hoặc ở lần phát kế (Kiếm Ý/Ấn, người khác, cấp chiêu). */
  setView<K extends keyof FxView>(k: K, v: FxView[K]): void {
    this.view[k] = v;
    if (k === 'fxq') applyQuality(v as FxQuality);
    if (k === 'style') {
      setLongUyenStyle(v as LongUyenStyleKey);
      setKiemSwordStyle(v as LongUyenStyleKey);
    }
    this.kiem.pin = this.view.pinSim ? { marks: this.view.marks, kiemY: this.view.kiemY } : null;
    if (k === 'others' || k === 'fxq') this.plan = fxPlan(this.tlId, fxTierFor(fxQuality(), !this.view.others));
    this.emit();
  }

  setOpts(o: Partial<FxBenchOpts>): void {
    Object.assign(this.opts, o);
    this.opts.dist = Math.max(FX_DIST_RANGE[0], Math.min(FX_DIST_RANGE[1], this.opts.dist));
    this.placed = '';
    this.place();
    this.emit();
  }

  setMode(m: FxBenchMode): void {
    if (this.mode === m) return;
    this.mode = m;
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {
      /* chặn bộ nhớ: chỉ mất phần nhớ */
    }
    this.emit();
  }

  /** Vị trí/hướng người ra chiêu theo model đang vẽ của mình (Soi: đứng yên). */
  private syncActor(): void {
    const me = this.eng.ents.players.get(this.eng.sid);
    if (!me) return;
    this.actor.x = me.x;
    this.actor.y = me.y;
    this.actor.z = me.z;
    this.actor.yaw = me.yaw;
    this.actor.model = me.model;
  }

  /** Đặt hình nộm + mục tiêu chính (con gần giữa nhất) + vùng (chiêu diện rộng của bộ Kiếm tu: tâm cụm, r 10 như sân khấu). */
  private place(): void {
    const a = this.actor;
    const key = `${a.x.toFixed(2)},${a.z.toFixed(2)},${a.yaw.toFixed(3)},${this.opts.count},${this.opts.layout},${this.opts.dist}`;
    if (key === this.placed) return;
    this.placed = key;
    const pts = benchTargets(this.opts.count, this.opts.layout, this.opts.dist, a);
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i]!;
      _p.set(pt.x, groundAt(pt.x, pt.z), pt.z);
      _q.setFromAxisAngle(UP, Math.atan2(a.x - pt.x, a.z - pt.z));
      this.dummies.setMatrixAt(i, _m.compose(_p, _q, _s));
    }
    // số instance giữ cố định = MAX_DUMMIES: InstanceNode (WebGPU/WebGL2) cấp bộ đệm ma trận theo `count` LÚC DỰNG vật liệu, đổi `count` sau đó thì
    // instance thứ 2 trở đi đọc ngoài bộ đệm (chỉ thấy một bia). Bia không dùng: ma trận tỉ lệ 0 (đỉnh suy biến, không vẽ điểm ảnh nào).
    for (let i = pts.length; i < MAX_DUMMIES; i++) this.dummies.setMatrixAt(i, _zero);
    this.dummies.instanceMatrix.needsUpdate = true;
    // mục tiêu chính: hình nộm hàng đầu ở giữa
    const first = pts.slice(0, Math.min(PER_RANK, pts.length));
    const main = first[Math.floor((first.length - 1) / 2)]!;
    this.tgt = { x: main.x, y: groundAt(main.x, main.z), z: main.z, chest: 1.15 };
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cz = pts.reduce((s, p) => s + p.z, 0) / pts.length;
    this.area = AOE_KIEM.has(this.skill) ? { x: cx, z: cz, r: 10 } : null;
  }

  /** Mỗi khung (dt đã nhân tốc độ phòng tập): bơm runner, giữ hình nộm, đếm đỉnh, lặp. */
  tick(dt: number): void {
    if (!this.active) return;
    this.syncActor();
    this.place();
    this.dummies.visible = true;
    this.runner.update(dt, this.eng.presentationScale(performance.now()));
    if (!this.fired) return;
    this.elapsed += dt;
    const pk = this.peak;
    pk.draw = Math.max(pk.draw, this.eng.lastRender.drawCalls);
    pk.mesh = Math.max(pk.mesh, this.eng.vfx.pool.live);
    pk.particles = Math.max(pk.particles, PARTICLES.aliveCount().total);
    pk.kiem = Math.max(pk.kiem, kiemLive());
    const p = this.plan;
    const sp = this.span;
    if (p && sp && !this.running && !this.measuring) {
      if (this.elapsed >= sp.b) this.fireAt(sp.a);
    } else if (p && this.loop && !this.running && !this.measuring && this.elapsed >= p.dur + FX_LOOP_GAP) this.fire();
  }

  /**
   * Làm nóng shader của timeline `id` (một lần mỗi phiên): phát thử ở chỗ bàn thử trong lúc khung bị chặn (`eng.compiling`), bước thời gian bằng tay qua
   * hết timeline và biên dịch cảnh (`PostPipeline.compileScene` = `renderer.compileAsync`, tắt frustum culling) mỗi 0,25 s để mọi lưới/vật liệu vừa xuất hiện
   * (bộ Kiếm tu dựng lười, sprite, decal...) có pipeline trước lần phát thật. Không rung/chớp/âm. Trả số ms (0 nếu đã nóng hoặc không làm được).
   */
  async warm(id: string): Promise<number> {
    const eng = this.eng;
    const tl = FX_TIMELINE.get(id);
    if (!tl || this.warmed.has(id) || !eng.post) return 0;
    this.warmed.add(id);
    const t0 = performance.now();
    const plan = fxPlan(id, fxTierFor(fxQuality(), true))!;
    const base = (eng.skillFx as unknown as { runner: { env: FxRunnerEnv } }).runner.env;
    const nop = (): void => {};
    const r = new FxRunner(eng.vfx, {
      ...base,
      targetOf: () => this.tgt,
      areaOf: () => this.area,
      kiemOf: () => ({ marks: FX_STATE_RANGE.marks[1], kiemY: FX_STATE_RANGE.kiemY[1] }),
      aimYawOf: () => this.actor.yaw,
      originOf: () => null,
      variantOf: () => undefined,
      hostile: () => false,
      shake: nop,
      flash: nop,
      impact: nop,
      camPull: nop,
      camFov: nop,
      slowmo: nop,
      vignette: nop,
      sound: nop,
      soundRate: nop,
      hitStopOn: () => false,
    });
    this.syncActor();
    this.place();
    const actor: FxCaster = { x: this.actor.x, y: this.actor.y, z: this.actor.z, yaw: this.actor.yaw, model: {} };
    const def = SKILL.get(tl.skill);
    eng.compiling++;
    try {
      if (plan.start && def) r.start('~dvwarm', actor, def, tl, { kind: 'windup', skill: def.id, index: 0, combo: -1, t: 0, kb: false }, true, 0, def.method);
      else r.startAt(tl, { actor, palette: def?.method ?? tl.palette ?? '', tgt: this.tgt, area: this.area ?? undefined, aimYaw: actor.yaw, mine: true });
      const step = 1 / 20;
      const end = plan.dur + 0.6;
      let next = 0;
      for (let t = 0; t <= end; t += step) {
        r.update(step);
        eng.vfx.update(step, 1);
        if (t >= next) {
          next = t + 0.25;
          await compileSkippingViewport(eng);
        }
      }
    } catch (e) {
      // lỗi biên dịch không chặn bàn thử: lần phát thật vẫn chạy (khựng như cũ) và lỗi hiện ở console
      log.warn('làm nóng shader hỏng', id, e);
    } finally {
      r.dispose();
      const kf = kiemFxIfAny();
      kf?.tickerStopAll();
      kf?.clear();
      eng.compiling--;
    }
    const at = performance.now();
    const ms = at - t0;
    this.lastWarm = { id, ms, at };
    this.emit();
    return ms;
  }

  /** Làm nóng timeline của chiêu TRƯỚC khi Soi dựng trận (Phát FX: timeline sẽ phát; Trận mô phỏng: bản game phát). */
  warmSkill(skill: string): Promise<number> {
    // vùng (chiêu diện rộng) theo chiêu: làm nóng đúng nhánh hình mà lần phát thật sẽ đi
    this.skill = skill;
    this.placed = '';
    const id = this.mode === 'fx' ? this.idFor(skill) : playedTimeline(skill);
    return id ? this.warm(id) : Promise.resolve(0);
  }

  /**
   * Chạy hết: phát lần lượt mọi timeline của Kiếm tu + Lâm Thồn (Thư viện, `fxCatalog`), mỗi timeline một lần ở chế độ Phát FX, chờ hết rồi ghi một dòng
   * (phát được, lỗi console, đỉnh draw/pool). `quick` = bản rút gọn (Kiểm toàn bộ). Xong thì trả chế độ/Lặp như trước.
   */
  async runAll(lib: Pick<DvLibrary, 'skill'>, o: { quick?: boolean; ids?: readonly string[] } = {}): Promise<FxRunRow[]> {
    if (this.running) return this.report;
    this.running = true;
    const was = { mode: this.mode, loop: this.loop };
    const rows: FxRunRow[] = [];
    this.setMode('fx');
    this.emit();
    try {
      const list = fxCatalog(lib, !!o.quick).filter((x) => !o.ids || o.ids.includes(x.id));
      let open = '';
      for (const it of list) {
        this.deps.takeErrors();
        let played = false;
        let m: FxMeasure | null = null;
        const w0 = this.lastWarm;
        try {
          if (open !== `${it.owner}:${it.skill}`) {
            // chọn chiêu như Thư viện (Soi dựng trận đứng yên rồi mở bàn thử với đúng timeline này)
            this.tlId = it.id;
            await this.deps.open(it.skill, it.owner);
            open = `${it.owner}:${it.skill}`;
          }
          // luôn phát lại đúng timeline của dòng (chọn lại cùng chiêu thì Soi không dựng lại); đã nóng thì không làm nóng lại
          if (!(await this.play(it.id))) throw new Error(`không có timeline ${it.id}`);
          // DV2-3c: đo theo thời gian suốt lần phát (chói, pool KF, draw/tam giác, ảnh ở khoảnh khắc chói nhất)
          const end = this.meter?.begin(() => this.elapsed, { thumb: true });
          try {
            await this.until(() => !!this.plan && this.elapsed >= this.plan.dur, (this.plan?.dur ?? 3) * 1000 + 8000);
          } finally {
            m = end?.() ?? null;
          }
          played = this.playedEvents() > 0;
        } catch (e) {
          log.error('không phát được', it.id, e);
        }
        const warmMs = this.lastWarm && this.lastWarm !== w0 && this.lastWarm.id === it.id ? this.lastWarm.ms : 0;
        rows.push({ id: it.id, skill: it.skill, owner: it.owner, played, errors: this.deps.takeErrors(), draw: this.peak.draw, mesh: this.peak.mesh, particles: this.peak.particles, kiem: this.peak.kiem, warmMs, ...measureCols(m, !!this.meter) });
        this.report = [...rows];
        this.emit();
      }
    } finally {
      this.running = false;
      this.loop = was.loop;
      this.restoreMode(was.mode);
      this.emit();
    }
    return rows;
  }

  /** Chạy hết với Thư viện của phòng tập (`__dienvo.fx.sweep({ quick })`); rỗng nếu chưa gắn Thư viện. */
  sweep(o: { quick?: boolean; ids?: readonly string[] } = {}): Promise<FxRunRow[]> {
    return this.lib ? this.runAll(this.lib, o) : Promise.resolve([]);
  }

  /**
   * DV2-3c: phát timeline `id` (mặc định timeline đang chọn) MỘT lần ở Phát FX và đo theo thời gian tới khi sự kiện cuối tắt: % điểm chói ≥ 235/≥ 250 của ô sân,
   * pool `KF`, draw/tam giác (đỉnh từng khung), ảnh thu nhỏ ở mẫu chói nhất. null khi không phát được, đang Chạy hết hoặc chưa có bộ đọc.
   */
  async measure(id = this.tlId, o: { everyMs?: number; thumb?: boolean } = {}): Promise<FxMeasureRun | null> {
    const meter = this.meter;
    if (!meter || this.running || this.measuring) return null;
    this.measuring = true;
    this.emit();
    try {
      if (!(await this.play(id))) return null;
      const end = meter.begin(() => this.elapsed, o);
      let r: FxMeasure;
      try {
        await this.until(() => !!this.plan && this.elapsed >= this.plan.dur, (this.plan?.dur ?? 3) * 1000 + 8000);
      } finally {
        r = end();
      }
      this.lastMeasure = { id, kind: 'fx', ...r, flags: fxFlags(r.peak, r.samples.length), strike: null };
      return this.lastMeasure;
    } finally {
      this.measuring = false;
      this.emit();
    }
  }

  /**
   * DV2-3c: đòn quái ở mô-đun Chiêu. Quái/Ải Chủ đang soi tung đòn `kind` lên hình nộm qua đúng nút "Đánh" của mô-đun Quái (monStrike.ts: vạch báo `vfx.hazard`
   * của sân khấu chơi tay + viền nét đứt vùng sát thương THẬT dò bằng mô phỏng), đo như `measure` tới khi đòn xong. null khi Soi không có quái.
   */
  async measureStrike(kind?: AtkKind, o: { timeout?: number } = {}): Promise<FxMeasureRun | null> {
    const v = this.viewer;
    const s = v?.monStrike;
    const meter = this.meter;
    if (!v || !s || !meter || this.running || this.measuring) return null;
    this.measuring = true;
    this.emit();
    try {
      if (!(await v.fireStrike(kind))) return null;
      const end = meter.begin(() => s.t, {});
      let r: FxMeasure;
      const t0 = performance.now();
      try {
        while (s.running && performance.now() - t0 < (o.timeout ?? 8000)) await new Promise((res) => window.setTimeout(res, 50));
      } finally {
        r = end();
      }
      const res = s.result && s.result.dmg >= 0 ? { ...s.result } : null;
      this.lastMeasure = { id: `${v.monBench?.id ?? '?'}:${s.kind}`, kind: 'strike', ...r, flags: fxFlags(r.peak, r.samples.length), strike: res };
      return this.lastMeasure;
    } finally {
      this.measuring = false;
      this.emit();
    }
  }

  /** Chờ điều kiện (theo khung thật), tối đa `ms`. */
  private async until(f: () => boolean, ms: number): Promise<void> {
    const t0 = performance.now();
    while (!f() && performance.now() - t0 < ms) await new Promise((r) => window.setTimeout(r, 50));
  }

  dispose(): void {
    this.close();
    this.dummies.removeFromParent();
    this.dummies.geometry.dispose();
    (this.dummies.material as THREE.Material).dispose();
    this.dummies.dispose();
    this.eng.fxKiem = this.prevKiem;
    for (const [k, v] of this.kiem) this.prevKiem.set(k, v);
    if (this.onFxWas) this.eng.onFx = this.onFxWas;
    else delete (this.eng as { onFx?: unknown }).onFx;
    if (fxQuality() !== this.prevQ) applyQuality(this.prevQ);
    if (getLongUyenStyle() !== this.prevStyle) {
      setLongUyenStyle(this.prevStyle);
      setKiemSwordStyle(this.prevStyle);
    }
    this.subs.clear();
  }
}

const MODE_KEY = 'dtl.dienvo.fx.mode';
/** Chế độ Soi chiêu đã nhớ (mặc định Trận mô phỏng như DV2-0c). */
export function savedMode(): FxBenchMode {
  try {
    return localStorage.getItem(MODE_KEY) === 'fx' ? 'fx' : 'sim';
  } catch {
    return 'sim';
  }
}

/** Đặt chất lượng FX cho phiên xem mà không ghi đè Cài đặt đã lưu (fxSettings ghi localStorage: trả lại giá trị cũ ngay). */
function applyQuality(q: FxQuality): void {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem('dtl.fxQuality');
  } catch {
    /* không đọc được: vẫn đặt */
  }
  setFxQuality(q);
  try {
    if (saved === null) localStorage.removeItem('dtl.fxQuality');
    else localStorage.setItem('dtl.fxQuality', saved);
  } catch {
    /* chặn bộ nhớ */
  }
}

/** Một lần đo của bàn thử: timeline (`fx`) hoặc đòn quái (`strike`, kèm kết quả nút Đánh). */
export type FxMeasureRun = FxMeasure & { id: string; kind: 'fx' | 'strike'; flags: FxFlag[]; strike: StrikeResult | null };

/** Cột đo của một dòng Chạy hết (DV2-3c); không có bộ đọc thì để trống (không cờ "không đọc được"). */
function measureCols(m: FxMeasure | null, hasMeter: boolean): Pick<FxRunRow, 'l235' | 'l250' | 'b235' | 'b250' | 'at' | 'busy' | 'jobs' | 'drops' | 'tris' | 'draw0' | 'samples' | 'thumb' | 'flags'> {
  const p = m?.peak;
  return {
    l235: p?.l235 ?? 0,
    l250: p?.l250 ?? 0,
    b235: p?.b235 ?? 0,
    b250: p?.b250 ?? 0,
    at: p?.at ?? 0,
    busy: p?.busy ?? 0,
    jobs: p?.jobs ?? 0,
    drops: p?.drops ?? 0,
    tris: p?.tris ?? 0,
    draw0: p?.draw0 ?? 0,
    samples: m?.samples.length ?? 0,
    thumb: m?.thumb ?? '',
    flags: m ? fxFlags(m.peak, m.samples.length) : hasMeter ? ['noread'] : [],
  };
}

/** Tổng instance đang vẽ của bộ VFX Kiếm tu (0 nếu chưa dựng). */
function kiemLive(): number {
  const s = kiemFxIfAny()?.stats();
  return s ? s.swords + s.trails + s.ribbons + s.rings + s.sparks + s.arrays + s.slashes + s.planes + s.giants : 0;
}

/** Kênh đo FX cho bộ đo (probe.ts): lưới FX trong pool, hạt còn sống, instance bộ Kiếm tu, lượt phát của bàn thử. Trả hàm gỡ. */
export function attachFxChannels(p: { channel(name: string, read: (dt: number) => number, unit?: string): () => void }, eng: Game, bench: DvFxBench | null): () => void {
  const offs = [
    p.channel('fx.mesh', () => eng.vfx?.pool.live ?? 0),
    p.channel('fx.particles', () => PARTICLES.aliveCount().total),
    p.channel('fx.kiem', () => kiemLive()),
    ...(bench ? [p.channel('fx.casts', () => bench.runner.liveCount())] : []),
  ];
  return () => {
    for (const o of offs) o();
  };
}
