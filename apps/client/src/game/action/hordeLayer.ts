// Lớp đọc trận + đấu trường của Biển Quái (H3, `?play=horde`, docs/handbook/horde.md mục H3). `ActionStage` nạp lười file này cùng lúc với lớp vẽ bầy
// (`hordeView.ts`), nên chế độ chơi tay mặc định không tải và không đổi gì.
//  - Đấu trường: `HordeArena` (bãi giấy trống + rặng trúc/đá quanh mép), ẩn phòng `dien_vo_v2` trong lúc Biển Quái chạy.
//  - Người chơi luôn nhận ra được giữa 300 quái lính: vòng mực + kim tuyến dưới chân vẽ TRÊN bầy (`CrowdMarks`, một draw call) và vùng "nhường chỗ"
//    quanh người chơi (`CROWD_FOCUS`: quái lính ở gần ngả màu giấy; một uniform, không tốn gì theo từng con).
//  - Vạch báo của tinh anh / Ải Chủ nổi trên bầy: vòng đỏ vẽ đè lên quái lính (vùng báo sẵn có của engine nằm sát đất nên bị bầy che) và vòng đỏ
//    đứt khúc dưới chân con đang ra đòn. Đỏ/cam chỉ ở hai dấu này (HPL2).
// Chỉ là hình: không đổi mô phỏng, không gửi gì lên server.
import type { ActionSim } from '@dtl/shared';
import { FLAGS } from '../../base/flags';
import { groundAt } from '../../base/levelCtx';
import { CROWD_FOCUS } from '../../render/crowd/crowdMesh';
import { CrowdMarks, MARK_PLAYER, MARK_TELE, MARK_WARN } from '../../render/crowd/crowdMarks';
import { THUYMAC } from '../../render/style/thuymac/env';
import type { Game } from '../engine';
import { HordeArena } from './hordeArena';
import type { TeleCue } from './liveSource';

export const HORDE_READ = {
  /** Nửa cạnh tấm vòng dưới chân người chơi (m): vòng kim tuyến ở 0,9 × = 1,7 m, đủ rộng để không cắt qua thân người chơi trên màn hình. */
  ring: 1.9,
  /** Vùng nhường chỗ: bán kính (m) và mức ngả giấy của quái lính ở sát người chơi. */
  focusR: 3.4,
  focusK: 0.55,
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
  boss: boolean;
}

export interface HordeLayerStats {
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

  constructor(
    eng: Game,
    arena: { cx: number; cz: number; half: number },
    low: boolean,
  ) {
    this.arena = new HordeArena(eng, arena, low);
    // màu đỏ cảnh báo chuẩn HPL2 (#FF1F3D); mép loang ngả cam
    this.marks = new CrowdMarks({ capacity: 1 + HORDE_READ.teles * 2, ink: THUYMAC.ink, gold: FLAGS.thuymac ? '#C9AE55' : '#D9B64A', danger: '#FF1F3D', dangerHot: '#FF7A2E' });
    eng.scene.add(this.marks.mesh);
  }

  /** Trận mới trên cùng bãi: bỏ vạch báo của trận trước. */
  reset(): void {
    this.teles.length = 0;
  }

  /** Vạch báo vừa phát (cùng cue với vùng báo sát đất của engine). */
  tele(t: TeleCue, boss: boolean): void {
    if (this.teles.length >= HORDE_READ.teles) this.teles.shift();
    this.teles.push({ x: t.x, z: t.z, r: t.r, sec: Math.max(0.05, t.sec), t: 0, src: t.src, boss });
  }

  /** Mỗi khung (giây thật; `simDt` = 0 khi trận đang giữ/đứng hình thì vạch báo không chạy tiếp). */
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
      // vòng dưới chân: nhấc nhẹ khỏi đất (không kiểm độ sâu nên chỉ để khỏi lệch khi camera tự do nhìn ngang)
      M.set(n++, MARK_PLAYER, me.x, gy + 0.08, me.z, R.ring, 0, alive ? 1 : 0.35, 1.7);
    } else {
      CROWD_FOCUS.value.w = 0;
    }
    const T = this.teles;
    let w = 0;
    for (let i = 0; i < T.length; i++) {
      const t = T[i]!;
      t.t += simDt;
      if (t.t >= t.sec + R.teleTail) continue;
      T[w++] = t;
      const k = Math.min(1, t.t / t.sec);
      const fade = t.t > t.sec ? 1 - (t.t - t.sec) / R.teleTail : Math.min(1, t.t * 8);
      const gy = groundAt(t.x, t.z);
      M.set(n++, MARK_TELE, t.x, gy + 0.1, t.z, t.r * 1.018, k, fade, t.src);
      // vòng đỏ dưới chân con ra đòn (một dấu mỗi con; chỉ trong lúc còn báo)
      const e = t.t < t.sec ? sim.ent(t.src) : undefined;
      let dup = false;
      for (let j = 0; j < w - 1 && !dup; j++) dup = T[j]!.src === t.src && T[j]!.t < T[j]!.sec;
      if (e?.alive && !dup) {
        M.set(n++, MARK_WARN, e.x, groundAt(e.x, e.z) + 0.1, e.z, e.r * R.warnMul + R.warnPad, Math.min(1, t.t * 8), 1, t.src * 1.3);
      }
    }
    T.length = w;
    M.count = n;
    M.commit(this.time);
  }

  stats(): HordeLayerStats {
    return { draws: this.arena.draws + (this.marks.count > 0 ? 1 : 0), triangles: this.arena.triangles + this.marks.count * 2, marks: this.marks.count, teles: this.teles.length };
  }

  dispose(): void {
    CROWD_FOCUS.value.w = 0;
    this.marks.dispose();
    this.arena.dispose();
  }
}
