// Lớp đọc trận + đấu trường của Biển Quái (H3, `?play=horde`, docs/handbook/horde.md mục H3). `ActionStage` nạp lười file này cùng lúc với lớp vẽ bầy
// (`hordeView.ts`), nên chế độ chơi tay mặc định không tải và không đổi gì.
//  - Đấu trường: `HordeArena` (bãi giấy trống + rặng trúc/đá quanh mép), ẩn phòng `dien_vo_v2` trong lúc Biển Quái chạy.
//  - Người chơi luôn nhận ra được giữa 300 quái lính: vòng mực + kim tuyến dưới chân vẽ TRÊN bầy (`CrowdMarks`, một draw call) và vùng "nhường chỗ"
//    quanh người chơi (`CROWD_FOCUS`: quái lính ở gần thành bóng mực nhạt phẳng vân, #C49; một uniform, không tốn gì theo từng con), và quái lính
//    đứng sát phía camera bị đục dither quanh thân người chơi (`CROWD_SEE`, #C68: camera 57° làm con đứng trước đè lên dáng người chơi); bóng
//    chạm đất của con bị đục nhạt theo (#C73). Tinh anh (model có xương) có vòng nhìn xuyên nhỏ riêng (`tmSeeThrough` kênh `'elite'`, #C73):
//    material dùng chung của từng loại tinh anh được gắn lớp + biên dịch trước ngay khi asset sẵn (thường trước khi tinh anh đầu tiên ra sân).
//  - Vạch báo của tinh anh / Ải Chủ nổi trên bầy: vòng đỏ vẽ đè lên quái lính (vòng báo sẵn có của engine nằm sát đất nên bị bầy che; ở Biển Quái
//    lớp này thay nó, chạy theo đồng hồ mô phỏng) và vòng đỏ đứt khúc dưới chân con đang ra đòn. Đỏ/cam chỉ ở hai dấu này (HPL2).
// Chỉ là hình: không đổi mô phỏng, không gửi gì lên server.
import type * as THREE from 'three/webgpu';
import type { ActionSim } from '@dtl/shared';
import { FLAGS } from '../../base/flags';
import { groundAt } from '../../base/levelCtx';
import { CROWD_FOCUS, CROWD_SEE, crowdSeeStep } from '../../render/crowd/crowdMesh';
import { CrowdMarks, MARK_PLAYER, MARK_TELE, MARK_WARN } from '../../render/crowd/crowdMarks';
import { THUYMAC } from '../../render/style/thuymac/env';
import { TM_SEE_PATCHED, tmSeeThrough, tmSeeThroughSet, tmSeeWindMul, tmSeeWindStep } from '../../render/style/thuymac/seeThrough';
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
  /** Nhìn xuyên tinh anh (#C73): hỏi lại asset tinh anh còn đang nạp mỗi bấy nhiêu giây. */
  eliteProbeSec: 0.5,
  /** Trận Biển Quái chờ material tinh anh gắn + biên dịch xong tối đa bấy nhiêu giây (asset tinh anh nạp chậm thì vẫn cho trận chạy). */
  eliteWaitSec: 6,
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
  /** Loại tinh anh của kế hoạch chưa gắn nhìn xuyên (null = chưa đọc kế hoạch) và lúc hỏi lại kế tiếp (giây của lớp). */
  private elitePending: string[] | null = null;
  private eliteNext = 0;
  /** Pha co vòng nhìn xuyên tinh anh lúc có tinh anh đang gồng đặc chiêu (như Ải Chủ #C41). */
  private eliteWind = 0;
  /** Số loại tinh anh đã gắn nhìn xuyên (công cụ đo). */
  private elitePatched = 0;
  /** Loại tinh anh đã xử lý xong (giữ qua các trận: material dùng chung sống cùng engine, không dựng bản tạm lại). */
  private readonly eliteDone = new Set<string>();
  /** Số lượt biên dịch trước material tinh anh còn đang chạy; lúc lớp bắt đầu chờ tinh anh (giây của lớp, −1 = chưa). */
  private eliteWarming = 0;
  private eliteWaitAt = -1;

  constructor(
    private readonly eng: Game,
    private readonly at: { cx: number; cz: number; half: number },
    private readonly low: boolean,
  ) {
    this.marks = new CrowdMarks({ capacity: 1 + HORDE_READ.teles * 2, ink: THUYMAC.ink, gold: THUYMAC.gold, danger: HPL2_RED });
    // dấu đọc trận được biên dịch trước cùng mặt giấy của bãi (đường nạp), rồi mới vào cảnh
    this.arena = new HordeArena(eng, at, low, this.marks.mesh);
  }

  /** Bãi + dấu đã vào cảnh (kể cả khi thiếu rặng vật cảnh): `ActionStage` giữ trận tới lúc này để không đánh trên sân cũ rồi đổi nền giữa chừng. */
  get ready(): boolean {
    return this.arena.ready && this.elitesReady;
  }

  /**
   * Material tinh anh của kế hoạch đã gắn nhìn xuyên + biên dịch xong (hoặc quá `eliteWaitSec`): `ActionStage` giữ trận tới lúc này, nên tinh anh
   * đầu tiên không bao giờ ra sân bằng material vừa đổi (biên dịch đồng bộ = khựng khung). `update` vẫn chạy trong lúc giữ trận.
   */
  private get elitesReady(): boolean {
    if (!FLAGS.thuymac) return true;
    const pend = this.elitePending;
    if (pend && pend.length === 0 && this.eliteWarming === 0) return true;
    return this.eliteWaitAt >= 0 && this.time - this.eliteWaitAt > HORDE_READ.eliteWaitSec;
  }

  /** Trận mới dùng lại được lớp này không (cùng bãi, cùng mức chất lượng). */
  fits(at: { cx: number; cz: number; half: number }, low: boolean): boolean {
    return low === this.low && at.cx === this.at.cx && at.cz === this.at.cz && at.half === this.at.half;
  }

  /** Trận mới trên cùng bãi: bỏ vạch báo của trận trước. */
  reset(): void {
    this.teles.length = 0;
    this.elitePending = null;
    this.eliteWaitAt = -1;
  }

  /** Độ mạnh nhìn xuyên bầy hiện tại (công cụ đo). */
  get seeLevel(): number {
    return this.see;
  }

  /** Số loại tinh anh đã gắn vòng nhìn xuyên (công cụ đo). */
  get eliteSeeTypes(): number {
    return this.elitePatched;
  }

  /**
   * Gắn vòng nhìn xuyên tinh anh (#C73) lên material dùng chung của từng loại tinh anh trong kế hoạch, qua một bản dựng tạm rồi biên dịch trước
   * (lượt biên dịch nhàn rỗi của engine) để tinh anh ra sân không khựng. Asset còn nạp thì hỏi lại sau `eliteProbeSec`; không cấp phát khi đã xong.
   * Material đã gắn (kể cả loại cũng là Ải Chủ: kênh Ải Chủ) giữ nguyên. Ngoài Biển Quái kênh tinh anh có độ mạnh 0 nên không đổi gì.
   */
  private patchElites(sim: ActionSim): void {
    if (!FLAGS.thuymac) return;
    let pend = this.elitePending;
    if (!pend) {
      pend = [];
      for (const w of sim.plan.waves)
        for (const g of w.groups) {
          const id = g.enemy.id;
          if (g.enemy.elite && !g.enemy.boss && !this.eliteDone.has(id) && !pend.includes(id)) pend.push(id);
        }
      this.elitePending = pend;
      this.eliteNext = 0;
      this.eliteWaitAt = this.time;
    }
    if (pend.length === 0 || this.time < this.eliteNext) return;
    this.eliteNext = this.time + HORDE_READ.eliteProbeSec;
    for (let i = pend.length - 1; i >= 0; i--) {
      const probe = this.eng.ents.monsterSkinProbe(pend[i]!);
      if (probe === null) continue;
      this.eliteDone.add(pend[i]!);
      pend.splice(i, 1);
      if (probe === 'none') continue;
      let patched = false;
      probe.root.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        // như `MonsterSkins.warmUp`: mọi LOD hiện trong lượt biên dịch
        mesh.visible = true;
        mesh.frustumCulled = false;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const geo = mesh.geometry;
        if (!geo.boundingBox) geo.computeBoundingBox();
        // hạt nhiễu mép lỗ theo chiều cao thân trong không gian mesh (cùng hệ với `positionLocal` sau skinning)
        const h = geo.boundingBox ? geo.boundingBox.max.y - geo.boundingBox.min.y : 1;
        for (const m of mats) {
          if (!(m as THREE.NodeMaterial).isNodeMaterial || m.userData[TM_SEE_PATCHED]) continue;
          tmSeeThrough(m as THREE.NodeMaterial, h > 0 ? h : 1, 'elite');
          patched = m.userData[TM_SEE_PATCHED] === true || patched;
        }
      });
      if (!patched) {
        probe.dispose();
        continue;
      }
      this.elitePatched++;
      this.eliteWarming++;
      void this.eng.warmObject(probe.root).finally(() => {
        this.eliteWarming--;
        probe.dispose();
      });
    }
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
      tmSeeThroughSet(me.x, gy + R.seeY, me.z, this.see, tmSeeWindMul(this.eliteWind), 'elite');
      // vòng dưới chân: nhấc nhẹ khỏi đất (không kiểm độ sâu nên chỉ để khỏi lệch khi camera tự do nhìn ngang)
      M.set(n++, MARK_PLAYER, me.x, gy + 0.08, me.z, R.ring, 0, alive ? 1 : 0.35, 1.7);
    } else {
      CROWD_FOCUS.value.w = 0;
      this.see = crowdSeeStep(this.see, 0, dt);
      CROWD_SEE.value.w = this.see;
      tmSeeThroughSet(0, 0, 0, 0, 1, 'elite');
    }
    this.patchElites(sim);
    let wind = false;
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
      // tinh anh đang gồng đặc chiêu: vòng nhìn xuyên tinh anh co lại (thân đang báo đòn đọc được, như Ải Chủ #C41)
      if (t.t < t.sec && e?.alive && e.elite && !e.boss) wind = true;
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
    this.eliteWind = tmSeeWindStep(this.eliteWind, wind, dt);
    M.count = n;
    M.commit(this.time);
  }

  stats(): HordeLayerStats {
    return { ready: this.ready, draws: this.arena.draws + (this.marks.count > 0 ? 1 : 0), triangles: this.arena.triangles + this.marks.count * 2, marks: this.marks.count, teles: this.teles.length };
  }

  dispose(): void {
    CROWD_FOCUS.value.w = 0;
    CROWD_SEE.value.w = 0;
    tmSeeThroughSet(0, 0, 0, 0, 1, 'elite');
    this.arena.dispose();
    this.marks.dispose();
  }
}
