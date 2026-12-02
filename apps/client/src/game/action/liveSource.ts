// Nguồn cue của trận SỐNG (chế độ chơi tay): chạy `ActionSim` bước cố định 30 Hz bằng bộ tích lũy theo giờ thật, hit-stop khi MÌNH đánh trúng
// (45 / 110 ms như trình phát nhật ký), và phơi ra đúng mặt `CueSource` mà `StagePresenter` đọc (thực thể kiểu `StageEnt`, cue kiểu `Cue`).
// Cue `tele` (vạch cảnh báo của quái) không thuộc `Cue` của presenter: tách ra `takeTeles()` để sân khấu vẽ bằng vùng báo có sẵn.
// Kết quả trận do client mô phỏng (ngoại lệ có chủ đích của chế độ chơi tay); server chỉ cấp thưởng có giới hạn (PR3/PR8).
import { ACTION_DT, ActionSim, type ActionCue, type ActionEnt, type ActionInput, type ActionPlan, type ActionSimOpts } from '@dtl/shared';
import type { CueSource } from '../idle/cueSource';
import { CORPSE_SEC, HITSTOP_MS, type Cue, type StageEnt } from '../idle/replay';

/** Trần số bước mỗi khung (khung giật dài không bắt mô phỏng chạy bù quá 0,27 s). */
export const MAX_STEPS_PER_FRAME = 8;

export type TeleCue = Extract<ActionCue, { k: 'tele' }>;

/** Hit-stop (giây thật) mà một loạt cue gây ra: chỉ đòn MÌNH (idx `me`) đánh trúng, lấy bậc nặng nhất (không cộng dồn). */
export function hitStopOf(cues: readonly ActionCue[], me = 0): number {
  let ms = 0;
  for (const c of cues) if (c.k === 'hit' && c.src === me && c.dst !== me) ms = Math.max(ms, HITSTOP_MS[c.tier]);
  return ms / 1000;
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

export class LiveSource implements CueSource {
  readonly sim: ActionSim;
  readonly ents: StageEnt[] = [];
  /** Giây trận đã trình bày (không tính hit-stop). */
  time = 0;
  /** Số bước mô phỏng đã chạy. */
  steps = 0;
  private acc = 0;
  private freeze = 0;
  private teles: TeleCue[] = [];

  /** `input()` được gọi đúng một lần MỖI BƯỚC mô phỏng (ô chiêu bấm tay chỉ đi vào bước đầu tiên sau khi bấm). */
  constructor(
    readonly plan: ActionPlan,
    private readonly input: () => ActionInput,
    opts: ActionSimOpts = {},
  ) {
    this.sim = new ActionSim(plan, opts);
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
        const cues = this.sim.step(ACTION_DT, this.input());
        for (const c of cues) {
          if (c.k === 'tele') this.teles.push(c);
          else out.push(c as Cue);
        }
        const stop = hitStopOf(cues);
        if (stop > 0) {
          // khựng từ khung sau: bỏ phần thời gian còn tích lũy để cú trúng đứng hình thật
          this.freeze = Math.max(this.freeze, stop);
          this.acc = 0;
          break;
        }
      }
      if (n >= MAX_STEPS_PER_FRAME) this.acc = 0;
      this.time = this.sim.time;
    }
    this.sync(dtReal);
    return out;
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
