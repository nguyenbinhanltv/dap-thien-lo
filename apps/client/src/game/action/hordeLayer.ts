// Lớp đọc trận + đấu trường của Biển Quái (H3, `?play=horde`, docs/handbook/horde.md mục H3). `ActionStage` nạp lười file này cùng lúc với lớp vẽ bầy
// (`hordeView.ts`), nên chế độ chơi tay mặc định không tải và không đổi gì.
//  - Đấu trường: `HordeArena` (bãi giấy trống + rặng trúc/đá quanh mép), ẩn phòng `dien_vo_v2` trong lúc Biển Quái chạy.
//  - Người chơi luôn nhận ra được giữa 300 quái lính: vòng mực + kim tuyến dưới chân vẽ TRÊN bầy (`CrowdMarks`, một draw call) và vùng "nhường chỗ"
//    quanh người chơi (`CROWD_FOCUS`: quái lính ở gần thành bóng mực nhạt phẳng vân, #C49; một uniform, không tốn gì theo từng con), và quái lính
//    đứng sát phía camera bị đục dither quanh thân người chơi (`CROWD_SEE`, #C68: camera 57° làm con đứng trước đè lên dáng người chơi).
//  - Vạch báo của tinh anh / Ải Chủ nổi trên bầy: vòng đỏ vẽ đè lên quái lính (vòng báo sẵn có của engine nằm sát đất nên bị bầy che; ở Biển Quái
//    lớp này thay nó, chạy theo đồng hồ mô phỏng) và vòng đỏ đứt khúc dưới chân con đang ra đòn. Đỏ/cam chỉ ở hai dấu này (HPL2).
// Chỉ là hình: không đổi mô phỏng, không gửi gì lên server.
import type { ActionSim } from '@dtl/shared';
import { groundAt } from '../../base/levelCtx';
import { CROWD_FOCUS, CROWD_SEE, crowdSeeStep } from '../../render/crowd/crowdMesh';
import { CrowdMarks, MARK_PLAYER, MARK_TELE, MARK_WARN } from '../../render/crowd/crowdMarks';
import { THUYMAC } from '../../render/style/thuymac/env';
import { HPL2_RED } from '../../render/style/thuymac/vfxPalette';
import type { Game } from '../engine';
import { HordeArena } from './hordeArena';
import type { TeleCue } from './liveSource';

export const HORDE_READ = {
  /** Nửa cạnh tấm vòng dưới chân người chơi (m): vòng kim tuyến ở 0,9 × = 1,7 m, đủ rộng để không cắt qua thân người chơi trên màn hình. */
  ring: 1.9,
  /** Vùng nhường chỗ: bán kính (m) và mức ngả về màn mực nhạt (`CROWD_FOCUS_WASH`) của quái lính ở sát người chơi. */
  focusR: 3.4,
  focusK: 0.7,
  /** Nhìn xuyên bầy (#C68): điểm giữa thân người chơi cao hơn mặt đất bao nhiêu (m). */
  seeY: 0.85,
  /** Vạch báo còn nán lại sau khi nổ (giây) rồi tắt. */
  teleTail: 0.14,
  /** Trần số vạch báo cùng lúc (3–5 tinh anh + Ải Chủ; dư để không rớt). */
  teles: 24,
  /** Vòng dưới chân con đang ra đòn: nửa cạnh tấm = bán kính thân × `warnMul` + `warnPad` (m). */
  warnMul: 1.7,
  warnPad: 0.9,
} as const;

interface Tele {
  x: number;
  z: number;
  r: number;
  sec: number;
  t: number;
  src: number;
  /** Tiến độ lúc đòn bị hủy (con ra đòn chết trước khi nổ); −1 = còn hiệu lực. */
  cut: number;
}

export interface HordeLayerStats {
  ready: boolean;
  draws: number;
  triangles: number;
  marks: number;
  teles: number;
}

export class HordeLayer {
  readonly arena: HordeArena;
  readonly marks: CrowdMarks;
  private readonly teles: Tele[] = [];
  private time = 0;
  /** Độ mạnh nhìn xuyên bầy hiện tại (làm mượt `CROWD_SEE_FADE`). */
  private see = 0;

  constructor(
    eng: Game,
    private readonly at: { cx: number; cz: number; half: number },
    private readonly low: boolean,
  ) {
    this.marks = new CrowdMarks({ capacity: 1 + HORDE_READ.teles * 2, ink: THUYMAC.ink, gold: THUYMAC.gold, danger: HPL2_RED });
    // dấu đọc trận được biên dịch trước cùng mặt giấy của bãi (đường nạp), rồi mới vào cảnh
    this.arena = new HordeArena(eng, at, low, this.marks.mesh);
  }

  /** Bãi + dấu đã vào cảnh (kể cả khi thiếu rặng vật cảnh): `ActionStage` giữ trận tới lúc này để không đánh trên sân cũ rồi đổi nền giữa chừng. */
  get ready(): boolean {
    return this.arena.ready;
  }

  /** Trận mới dùng lại được lớp này không (cùng bãi, cùng mức chất lượng). */
  fits(at: { cx: number; cz: number; half: number }, low: boolean): boolean {
    return low === this.low && at.cx === this.at.cx && at.cz === this.at.cz && at.half === this.at.half;
  }

  /** Trận mới trên cùng bãi: bỏ vạch báo của trận trước. */
  reset(): void {
    this.teles.length = 0;
  }

  /** Độ mạnh nhìn xuyên bầy hiện tại (công cụ đo). */
  get seeLevel(): number {
    return this.see;
  }

  /** Vạch báo vừa phát. Lớp này là vạch báo DUY NHẤT của trận Biển Quái (vòng sát đất của engine bị bầy che nên `ActionStage` không vẽ nó nữa). */
  tele(t: TeleCue): void {
    if (this.teles.length >= HORDE_READ.teles) this.teles.shift();
    this.teles.push({ x: t.x, z: t.z, r: t.r, sec: Math.max(0.05, t.sec), t: 0, src: t.src, cut: -1 });
  }

  /**
   * Mỗi khung (giây thật). `simDt`: thời gian mô phỏng vừa trôi (0 khi trận giữ / khựng đòn: vạch báo đứng theo đòn thật; trận đã xong thì nơi gọi
   * truyền giây thật để vạch còn dở tắt nốt, không đứng hình dưới banner kết quả).
   */
  update(dt: number, simDt: number, sim: ActionSim, me: { x: number; z: number } | undefined): void {
    this.time += dt;
    this.arena.hideRoom();
    const M = this.marks;
    const R = HORDE_READ;
    let n = 0;
    const meSim = sim.ent(0);
    const alive = !!meSim?.alive;
    if (me) {
      const gy = groundAt(me.x, me.z);
      CROWD_FOCUS.value.set(me.x, me.z, R.focusR, alive ? R.focusK : 0);
      this.see = crowdSeeStep(this.see, alive ? 1 : 0, dt);
      CROWD_SEE.value.set(me.x, gy + R.seeY, me.z, this.see);
      // vòng dưới chân: nhấc nhẹ khỏi đất (không kiểm độ sâu nên chỉ để khỏi lệch khi camera tự do nhìn ngang)
      M.set(n++, MARK_PLAYER, me.x, gy + 0.08, me.z, R.ring, 0, alive ? 1 : 0.35, 1.7);
    } else {
      CROWD_FOCUS.value.w = 0;
      this.see = crowdSeeStep(this.see, 0, dt);
      CROWD_SEE.value.w = this.see;
    }
    const T = this.teles;
    let w = 0;
    for (let i = 0; i < T.length; i++) {
      const t = T[i]!;
      t.t += simDt;
      const e = sim.ent(t.src);
      // con ra đòn chết trước khi nổ: mô phỏng hủy đòn, vạch tắt ngay ở tiến độ đang có (không loang tiếp tới 100% cho một đòn không tới)
      if (t.cut < 0 && t.t < t.sec && !e?.alive) {
        t.cut = t.t / t.sec;
        t.sec = t.t;
      }
      if (t.t >= t.sec + R.teleTail) continue;
      T[w++] = t;
      const k = t.cut >= 0 ? t.cut : Math.min(1, t.t / t.sec);
      const fade = t.t > t.sec ? 1 - (t.t - t.sec) / R.teleTail : Math.min(1, t.t * 8);
      // vạch chồng lên vạch đang sống (cả tốp tinh anh cùng nhắm chỗ người chơi): mờ theo số vạch chồng như `hazardStack` của engine
      let over = 0;
      let dup = false;
      for (let j = 0; j < w - 1; j++) {
        const o = T[j]!;
        if (Math.hypot(o.x - t.x, o.z - t.z) < Math.max(o.r, t.r)) over++;
        if (o.src === t.src && o.t < o.sec) dup = true;
      }
      const dim = over === 0 ? 1 : Math.max(0.35, 1 / Math.sqrt(1 + over));
      M.set(n++, MARK_TELE, t.x, groundAt(t.x, t.z) + 0.1, t.z, t.r * 1.018, k, fade * dim, t.src);
      // vòng đỏ dưới chân con ra đòn (một dấu mỗi con; chỉ trong lúc còn báo)
      if (e?.alive && t.t < t.sec && !dup) M.set(n++, MARK_WARN, e.x, groundAt(e.x, e.z) + 0.1, e.z, e.r * R.warnMul + R.warnPad, Math.min(1, t.t * 8), 1, t.src * 1.3);
    }
    T.length = w;
    M.count = n;
    M.commit(this.time);
  }

  stats(): HordeLayerStats {
    return { ready: this.ready, draws: this.arena.draws + (this.marks.count > 0 ? 1 : 0), triangles: this.arena.triangles + this.marks.count * 2, marks: this.marks.count, teles: this.teles.length };
  }

  dispose(): void {
    CROWD_FOCUS.value.w = 0;
    CROWD_SEE.value.w = 0;
    this.arena.dispose();
    this.marks.dispose();
  }
}
