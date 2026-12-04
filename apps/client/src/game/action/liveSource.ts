// Nguồn cue của trận SỐNG (chế độ chơi tay): chạy `ActionSim` bước cố định 30 Hz bằng bộ tích lũy theo giờ thật, hit-stop khi MÌNH đánh trúng
// (thang `STAGE_HOLD_MS`: 45 / 60 / 90 ms), và phơi ra đúng mặt `CueSource` mà `StagePresenter` đọc (thực thể kiểu `StageEnt`, cue kiểu `Cue`).
// Cue `tele` (vạch cảnh báo của quái) không thuộc `Cue` của presenter: tách ra `takeTeles()` để sân khấu vẽ bằng vùng báo có sẵn.
// Kết quả trận do client mô phỏng (ngoại lệ có chủ đích của chế độ chơi tay); server chỉ cấp thưởng có giới hạn (PR3/PR8).
import { ACTION_DT, ActionSim, HEV_AIM, HordeSim, isHordePlan, type ActionCue, type ActionEnt, type ActionInput, type ActionPlan, type ActionSimOpts, type HordePlan } from '@dtl/shared';
import type { CueSource } from '../idle/cueSource';
import { CORPSE_SEC, type Cue, type StageEnt } from '../idle/replay';
import { STAGE_HOLD_MS, stageHitTr } from '../idle/hitTierMap';
import { lerpPose, type RenderPose } from './renderLerp';

/** Trần số bước mỗi khung (khung giật dài không bắt mô phỏng chạy bù quá 0,27 s). */
export const MAX_STEPS_PER_FRAME = 8;

/** Mốc giây mô phỏng (`sim.time` sau bước) của bước phát ra cue: gắn lên cue `tele` / `swing` để lớp hình hẹn đúng khung sát thương (#C47). */
export interface CueAt {
  at?: number;
}

export type TeleCue = Extract<ActionCue, { k: 'tele' }> & CueAt;

/** Cue `cast` nhắm vào quái lính của Biển Quái (`target` = −1): kèm điểm ngắm (m, thế giới) để lớp trình bày hướng VFX. */
export interface CastAim {
  ax?: number;
  az?: number;
}

/** Gắn điểm ngắm (sự kiện `HEV_AIM` cuối của bước) vào các cue `cast` nhắm quái lính của bước đó. */
export function tagCastAim(cues: readonly ActionCue[], sim: HordeSim): void {
  const ev = sim.events;
  let at = -1;
  for (let i = ev.n - 1; i >= 0; i--) {
    if (ev.kind[i] === HEV_AIM) {
      at = i;
      break;
    }
  }
  if (at < 0) return;
  for (const c of cues) {
    if (c.k !== 'cast' || c.target >= 0) continue;
    (c as CastAim).ax = ev.x[at]!;
    (c as CastAim).az = ev.z[at]!;
  }
}

/**
 * Hit-stop (giây thật) mà một loạt cue gây ra: chỉ đòn MÌNH (idx `me`) đánh trúng, lấy cấp nặng nhất (không cộng dồn), theo thang `STAGE_HOLD_MS`
 * (#C31): đòn hạ quái lính 60 ms, chỉ chiêu cuối (`ult`) / đòn hạ Ải Chủ (`boss`) 90 ms.
 */
export function hitStopOf(cues: readonly ActionCue[], me = 0, ult: (skill: string) => boolean = () => false, boss: (idx: number) => boolean = () => false): number {
  let ms = 0;
  for (const c of cues) {
    if (c.k !== 'hit' || c.src !== me || c.dst === me) continue;
    const tr = stageHitTr(c.tier, { ult: !!c.skill && ult(c.skill), bossKill: c.kill && boss(c.dst) });
    ms = Math.max(ms, STAGE_HOLD_MS[tr]);
  }
  return ms / 1000;
}

/** Id chiêu tối thượng của kế hoạch (như `matchOf` của sân khấu). */
function ultSkillsOf(plan: ActionPlan): Set<string> {
  const s = new Set<string>();
  if (plan.build.ult) s.add(plan.build.ult.skill);
  for (const k of plan.build.skills) if (k.ult) s.add(k.id);
  return s;
}

/** `ActionEnt` → `StageEnt` (tại chỗ): presenter đọc x/z/yaw/hp/alive/visible; `moving` để 0 vì ở đây nghĩa là "đang bước vào sân" (ẩn thanh máu). */
function syncEnt(d: StageEnt, s: ActionEnt): void {
  d.hp = s.hp;
  d.mhp = s.hpMax;
  d.alive = s.alive;
  d.x = s.x;
  d.z = s.z;
  d.yaw = s.yaw;
  d.stunned = s.stunned;
  d.wave = s.wave;
  d.home.x = s.x;
  d.home.z = s.z;
}

/**
 * Gộp tại chỗ mọi cú cắn của quái lính lên người chơi trong MỘT khung (cue `hit` có `src` < 0) thành một cue: cả chục con cắn cùng lúc chỉ hiện một số
 * sát thương và một lần chớp trúng đòn (tổng sát thương giữ nguyên; máu do mô phỏng quyết định, đây chỉ là trình bày).
 */
export function foldBites(cues: Cue[], me = 0): void {
  let first: Extract<Cue, { k: 'hit' }> | null = null;
  let w = 0;
  for (const c of cues) {
    if (c.k === 'hit' && c.src < 0 && c.dst === me) {
      if (first) {
        first.v += c.v;
        if (c.crit) first.crit = true;
        if (c.tier > first.tier) first.tier = c.tier;
        continue;
      }
      first = c;
    }
    cues[w++] = c;
  }
  cues.length = w;
}

/** `fillHorde` nhân số quái lính của mỗi lượt lên chừng này: bộ chiêu vùng (H4) hạ 40–60 con/giây, không nhân thì sân cạn sau 15–20 giây đo. */
export const FILL_MUL = 12;

/** Công cụ đo (`?hordeFill=<n>`): mọi quái lính sinh ngay từ giây 0, trần sống = n và tổng quái × `FILL_MUL`, nên sân luôn đủ n con suốt lượt đo. */
export function fillHorde(plan: HordePlan, n: number): HordePlan {
  if (!(n > 0) || plan.horde.types.length === 0) return plan;
  const h = plan.horde;
  return { ...plan, horde: { ...h, aliveMax: n, total: h.total * FILL_MUL, tides: h.tides.map((t) => ({ ...t, fromSec: 0, toSec: 0, count: t.count * FILL_MUL })) } };
}

export class LiveSource implements CueSource {
  readonly sim: ActionSim;
  /** Mô phỏng Biển Quái (null ở trận chơi tay thường): cùng đối tượng với `sim`. */
  readonly horde: HordeSim | null;
  /** Gọi sau MỖI bước mô phỏng Biển Quái (sự kiện quái lính của bước đó còn trong `horde.events`). */
  onHordeStep: ((sim: HordeSim) => void) | null = null;
  readonly ents: StageEnt[] = [];
  /** Giây trận đã trình bày (không tính hit-stop). */
  time = 0;
  /** Số bước mô phỏng đã chạy. */
  steps = 0;
  private acc = 0;
  private freeze = 0;
  /** Vị trí mỗi thực thể TRƯỚC bước mô phỏng gần nhất (nội suy hình, `renderPose`); chỉ số = idx thực thể. */
  private readonly prevX: number[] = [];
  private readonly prevZ: number[] = [];
  private teles: TeleCue[] = [];
  private readonly ults: Set<string>;
  private readonly isUlt = (skill: string): boolean => this.ults.has(skill);
  private readonly isBoss = (idx: number): boolean => !!this.sim.ents[idx]?.boss;

  /** `input()` được gọi đúng một lần MỖI BƯỚC mô phỏng (ô chiêu bấm tay chỉ đi vào bước đầu tiên sau khi bấm). */
  constructor(
    readonly plan: ActionPlan,
    private readonly input: () => ActionInput,
    opts: ActionSimOpts = {},
  ) {
    this.horde = isHordePlan(plan) ? new HordeSim(plan, opts) : null;
    this.sim = this.horde ?? new ActionSim(plan, opts);
    this.ults = ultSkillsOf(plan);
    this.sync(0);
  }

  ent(i: number): StageEnt | undefined {
    return this.ents[i];
  }
  get ended(): boolean {
    return this.sim.ended;
  }
  get winner(): string {
    return this.sim.winner;
  }
  get wave(): number {
    return this.sim.wave;
  }
  get waveCount(): number {
    return this.sim.waveCount;
  }
  resource(i: number): number {
    return this.sim.resource(i);
  }
  hasResource(i: number): boolean {
    return this.sim.hasResource(i);
  }
  markStacks(i: number, id: string): number {
    return this.sim.markStacks(i, id);
  }
  /** Đang khựng hit-stop (giây còn lại). */
  get stopLeft(): number {
    return this.freeze;
  }

  /**
   * Đồng hồ trình bày của trận (giây mô phỏng, liên tục giữa hai bước 30 Hz): `sim.time` + phần tích lũy chưa thành bước. Đứng yên khi khựng đòn
   * (`freeze`); bước gây khựng bỏ phần tích lũy nên có thể LÙI tối đa một bước (người đọc lấy hiệu dương). Một bước mô phỏng chạy đúng ở khung mà
   * đồng hồ này vượt mốc của nó, nên vạch báo / động tác chạy theo đồng hồ này nổ / chạm cùng khung với sát thương (#C47).
   */
  get clock(): number {
    return this.sim.time + this.acc;
  }

  /** Vạch cảnh báo phát ra từ lần `advance` trước (lấy rồi xóa). */
  takeTeles(): TeleCue[] {
    const t = this.teles;
    this.teles = [];
    return t;
  }

  advance(dtReal: number): Cue[] {
    let dt = Math.max(0, Math.min(dtReal, 0.25));
    const out: Cue[] = [];
    if (this.freeze > 0) {
      const used = Math.min(this.freeze, dt);
      this.freeze -= used;
      dt -= used;
    }
    if (!this.sim.ended) {
      this.acc += dt;
      let n = 0;
      while (this.acc >= ACTION_DT && n < MAX_STEPS_PER_FRAME && !this.sim.ended) {
        this.acc -= ACTION_DT;
        n++;
        this.steps++;
        this.snapPrev();
        const cues = this.sim.step(ACTION_DT, this.input());
        if (this.horde) {
          tagCastAim(cues, this.horde);
          this.onHordeStep?.(this.horde);
        }
        const at = this.sim.time;
        for (const c of cues) {
          if (c.k === 'tele') {
            (c as CueAt).at = at;
            this.teles.push(c);
          } else {
            if (c.k === 'swing') (c as CueAt).at = at;
            out.push(c as Cue);
          }
        }
        const stop = hitStopOf(cues, 0, this.isUlt, this.isBoss);
        if (stop > 0) {
          // khựng từ khung sau: bỏ phần thời gian còn tích lũy để cú trúng đứng hình thật
          this.freeze = Math.max(this.freeze, stop);
          this.acc = 0;
          break;
        }
      }
      if (n >= MAX_STEPS_PER_FRAME) this.acc = 0;
      if (this.horde) foldBites(out);
      this.time = this.sim.time;
    }
    this.sync(dtReal);
    return out;
  }

  /** Phần bước mô phỏng đã tích lũy (0..1): nội suy hình giữa vị trí trước và sau bước cuối. Khựng / trận giữ thì đứng nguyên. */
  get alpha(): number {
    const a = this.acc / ACTION_DT;
    return a > 0 ? (a < 1 ? a : 1) : 0;
  }

  /**
   * Tư thế VẼ của thực thể `i` (vòng #C51): nội suy giữa vị trí trước và sau bước cuối theo `alpha` (trễ đúng một bước, 33 ms), nhảy thẳng khi bước
   * đó dịch chuyển ≥ `SNAP_DIST`; tốc độ = tốc độ mô phỏng của bước cuối. Chỉ trình bày: VFX / sát thương vẫn theo vị trí mô phỏng. Không cấp phát.
   */
  renderPose(i: number, out: RenderPose): boolean {
    const s = this.sim.ents[i];
    if (!s) return false;
    const px = this.prevX[i];
    const pz = this.prevZ[i];
    if (px === undefined || pz === undefined) lerpPose(out, s.x, s.z, s.x, s.z, s.yaw, 1, ACTION_DT);
    else lerpPose(out, px, pz, s.x, s.z, s.yaw, this.alpha, ACTION_DT);
    return true;
  }

  /** Ghi vị trí mọi thực thể trước một bước mô phỏng (mảng giữ lại, chỉ nối thêm khi thực thể mới sinh). */
  private snapPrev(): void {
    const src = this.sim.ents;
    for (let i = 0; i < src.length; i++) {
      const s = src[i]!;
      this.prevX[i] = s.x;
      this.prevZ[i] = s.z;
    }
  }

  /** Chép trạng thái mô phỏng sang `StageEnt` (thêm thực thể mới sinh), đếm giây xác và ẩn xác quái sau `CORPSE_SEC`. */
  private sync(dtReal: number): void {
    const src = this.sim.ents;
    for (let i = this.ents.length; i < src.length; i++) {
      const s = src[i]!;
      this.ents.push({
        idx: s.idx,
        side: s.team === 0 ? 'A' : 'B',
        id: s.id,
        boss: s.boss,
        hp: s.hp,
        mhp: s.hpMax,
        alive: s.alive,
        x: s.x,
        z: s.z,
        yaw: s.yaw,
        moving: 0,
        visible: s.visible,
        lunge: 0,
        stunned: s.stunned,
        deadFor: s.alive ? -1 : 0,
        home: { x: s.x, z: s.z },
        wave: s.wave,
      });
    }
    const dt = Math.max(0, Math.min(dtReal, 0.25));
    for (let i = 0; i < src.length; i++) {
      const s = src[i]!;
      const d = this.ents[i]!;
      syncEnt(d, s);
      if (s.alive) d.deadFor = -1;
      else d.deadFor = d.deadFor < 0 ? 0 : d.deadFor + dt;
      // xác quái tan sau CORPSE_SEC (giữ `view.monsters` gọn khi bầy đông); phe ta luôn hiện
      d.visible = s.visible && (s.alive || s.team === 0 || d.deadFor <= CORPSE_SEC);
    }
  }
}
