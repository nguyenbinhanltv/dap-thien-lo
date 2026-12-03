// Biển Quái: mô phỏng trận bầy quái TỪNG BƯỚC (30 Hz), lớp con của `ActionSim`. Người chơi, tinh anh và Ải Chủ đi nguyên đường thực thể của lớp cha
// (chiêu, Pháp Lệnh, vạch báo, cơ chế Ải Chủ); quái lính nằm trong `MinionField` (mảng phẳng + lưới đều): lao vào người chơi theo tốp, tách nhau,
// chạm là cắn; chiêu của người chơi quét chúng bằng hỏi vùng trên lưới; đòn thường là kiếm bay tự bắn vào quái gần nhất, xuyên vài con.
// Xác định như lớp cha: chỉ PRNG có hạt của kế hoạch, duyệt theo chỉ số. Bước ổn định không cấp phát theo số quái (di chuyển, lưới, cắn, kiếm bay ghi mảng
// phẳng; sự kiện trình bày của quái lính vào `HordeEvents`); cue của thực thể (ra chiêu, trúng đòn lên người chơi/tinh anh) vẫn là đối tượng như lớp cha.
// Trận Biển Quái do client mô phỏng; từ H5 server dựng kế hoạch, kiểm số giết/thời lượng theo lịch sinh và tự tính thưởng như chơi tay.
import { rollHit, rollHitRaw, skillMaxTargets, type HitCtx } from '../../idle/combatCore';
import type { IdleBuild, IdleSkill } from '../../idle/simtypes';
import { ActionSim, clampReach, type ActionAim, type ActionSimEnt } from '../sim';
import { ACTION_AGGRO, ACTION_DT, ACTION_HZ, HORDE_MUL, type ActionCue, type ActionInput, type ActionSimOpts } from '../types';
import { MinionField } from './field';
import {
  HEF_CRIT,
  HEF_KILL,
  HEF_SKILL,
  HEV_AIM,
  HEV_BITE,
  HEV_FX,
  HEV_HIT,
  HEV_SHOT,
  HEV_SHOT_END,
  HEV_SPAWN,
  HFX_CAST,
  HFX_END,
  HFX_HIT,
  HordeEvents,
  SEA_BITE_REACH,
  SEA_BITE_WINDUP_F,
  SEA_CAPACITY,
  SEA_COLLIDE_EVERY,
  SEA_SHOTS,
  SEA_SPAWN_RING,
  SEA_KIT_MAX,
  SEA_TARGET_MUL,
  SEA_ZONES,
  clampHordeShape,
  type HordePlan,
  type HordeShape,
  type HordeSpec,
} from './types';

const s2f = (s: number): number => Math.round(s * ACTION_HZ);
/** Máu "vô hạn" của thực thể đại diện quái lính (phản đòn của người chơi trừ vào đây rồi chuyển sang con vừa cắn). */
const PROXY_HP = 1_000_000_000;
/** Vận tốc bị đánh bật khi trúng đòn mà chưa chết (m/s). */
const KNOCK = 5;
/** Số "địch" tối đa đưa vào điều kiện Pháp Lệnh (`targets_gte` chỉ cần đếm tới vài con). */
const AUTO_FOES_CAP = 16;
const MINION_FOE = { elite: false, boss: false } as const;
/** Chiêu của bộ chiêu bầy ngắm vào tốp quái lính dày nhất, trừ khi tốp đó thưa hơn mức này mà có tinh anh / Ải Chủ trong tầm. */
const KIT_PACK_MIN = 4;
/** Số thực thể địch mỗi lưỡi trăng (`line`) nhớ là đã trúng. */
const ZONE_ENTS = 8;

/** Kiếm bay đang bay (mảng phẳng, `SEA_SHOTS` ô). */
export interface HordeShots {
  readonly alive: Uint8Array;
  readonly x: Float32Array;
  readonly z: Float32Array;
  readonly dx: Float32Array;
  readonly dz: Float32Array;
}

export class HordeSim extends ActionSim {
  readonly spec: HordeSpec;
  readonly field: MinionField;
  /** Sự kiện trình bày của quái lính và kiếm bay ở bước vừa chạy. */
  readonly events = new HordeEvents();
  readonly shots: HordeShots;
  private readonly shotLeft = new Float32Array(SEA_SHOTS);
  private readonly shotPower = new Float32Array(SEA_SHOTS);
  private readonly shotPierce = new Int8Array(SEA_SHOTS);
  private readonly shotId = new Int32Array(SEA_SHOTS);
  private readonly shotFresh = new Uint8Array(SEA_SHOTS);
  /** Thực thể địch mỗi kiếm đã trúng (tối đa 4, −1 = trống). */
  private readonly shotEnts = new Int16Array(SEA_SHOTS * 4);
  private shotSeq = 0;
  private readonly tideDone: Int32Array;
  private readonly biteCdF: Int32Array;
  /** Thực thể đại diện cho từng loại quái lính (không nằm trong `ents`, idx −1): mang chỉ số để dùng chung `rollHit`/`damage`. */
  private readonly proxies: ActionSimEnt[] = [];
  private readonly hitCtx: HitCtx;
  private readonly autoList: { elite: boolean; boss: boolean }[] = [];
  private readonly pt = { x: 0, z: 0 };
  private phase = 0;
  private tidesLeft: number;
  /** Phần lẻ sát thương cắn của quái lính lên người chơi chưa trừ (xem `roll`). */
  private biteCarry = 0;
  /** Bộ chiêu bầy (H4), cùng chỉ số với `spec.kit` (null = mục không hợp lệ) và bảng tra id chiêu → chỉ số. */
  private readonly kit: (HordeShape | null)[] = [];
  private readonly kitOf = new Map<string, number>();
  /** Vùng chiêu kéo dài (mưa kiếm, quỹ đạo, từng lưỡi trăng): mảng phẳng `SEA_ZONES` ô, `zKit` = chỉ số bộ chiêu (−1 = trống). */
  private readonly zKit = new Int8Array(SEA_ZONES).fill(-1);
  private readonly zSkill: (IdleSkill | null)[] = new Array<IdleSkill | null>(SEA_ZONES).fill(null);
  private readonly zX = new Float32Array(SEA_ZONES);
  private readonly zZ = new Float32Array(SEA_ZONES);
  private readonly zDx = new Float32Array(SEA_ZONES);
  private readonly zDz = new Float32Array(SEA_ZONES);
  /** Bước của nhịp kế (lưỡi trăng: bước rời gốc), bước bắt đầu, số nhịp đã chạy (lưỡi trăng: thứ tự lưỡi), quãng còn lại, số quái lính đã trúng. */
  private readonly zNext = new Int32Array(SEA_ZONES);
  private readonly zStart = new Int32Array(SEA_ZONES);
  private readonly zTick = new Int16Array(SEA_ZONES);
  private readonly zLeft = new Float32Array(SEA_ZONES);
  private readonly zHits = new Int16Array(SEA_ZONES);
  private readonly zLive = new Uint8Array(SEA_ZONES);
  private readonly zId = new Int32Array(SEA_ZONES);
  private readonly zEnts = new Int16Array(SEA_ZONES * ZONE_ENTS);
  private zoneN = 0;

  constructor(plan: HordePlan, opts: ActionSimOpts = {}) {
    super(plan, opts);
    const spec = plan.horde;
    this.spec = spec;
    this.field = new MinionField(SEA_CAPACITY, plan.arena);
    this.shots = { alive: new Uint8Array(SEA_SHOTS), x: new Float32Array(SEA_SHOTS), z: new Float32Array(SEA_SHOTS), dx: new Float32Array(SEA_SHOTS), dz: new Float32Array(SEA_SHOTS) };
    this.tideDone = new Int32Array(spec.tides.length);
    this.biteCdF = new Int32Array(spec.types.length);
    // chỉ tính lượt thủy triều hợp lệ (loại có thật, số lượng > 0): tổng quái của trận lấy từ chính các lượt này
    let tides = 0;
    let minions = 0;
    for (const t of spec.tides) {
      if (t.count <= 0 || !spec.types[t.type]) continue;
      tides++;
      minions += Math.floor(t.count);
    }
    this.tidesLeft = tides;
    this.hitCtx = { t: 0, marks: this.marks, enrageMul: 1 };
    spec.types.forEach((t, i) => {
      const en = t.enemy;
      const e = this.mk({ team: 1, id: en.id, level: en.level, hpMax: PROXY_HP, atk: en.atk, def: en.def, ...(en.element ? { elem: en.element } : {}), x: 0, z: 0, r: t.r, size: 'mon' });
      this.ents_.pop();
      e.idx = -1;
      e.visible = false;
      this.proxies.push(e);
      this.biteCdF[i] = Math.max(SEA_BITE_WINDUP_F + 1, s2f(en.attackCd));
    });
    (Array.isArray(spec.kit) ? spec.kit : []).slice(0, SEA_KIT_MAX).forEach((k, i) => {
      const sh = k && typeof k.skill === 'string' && !this.kitOf.has(k.skill) ? clampHordeShape(k.shape) : null;
      this.kit.push(sh);
      if (sh) this.kitOf.set(k.skill, i);
    });
    this.sum.total += minions;
    if (spec.phases.length > 0) this.sum.waveCount = spec.phases.length;
  }

  // ---- đọc ----

  /** Số địch đang sống: thực thể (tinh anh, Ải Chủ, quái triệu tập) + quái lính. */
  override aliveFoes(): number {
    return this.entFoes() + this.field.n;
  }
  /** Hình (đã kẹp) của mục `i` trong bộ chiêu bầy `spec.kit`; null nếu không có / không hợp lệ. Sự kiện `HEV_FX` mang chỉ số này ở `type`. */
  kitShape(i: number): HordeShape | null {
    return this.kit[i] ?? null;
  }
  /** Chỉ số trong bộ chiêu bầy của chiêu `id` (−1 = chiêu đi đường mặc định). */
  kitIndex(id: string): number {
    return this.kitOf.get(id) ?? -1;
  }
  /** Số vùng chiêu kéo dài đang chạy. */
  zones(): number {
    return this.zoneN;
  }
  /** Số quái lính đang sống. */
  minions(): number {
    return this.field.n;
  }
  /** Pha thủy triều hiện tại (từ 1) khi trận có bầy quái lính; không thì đợt của lớp cha. */
  override get wave(): number {
    return this.spec.phases.length > 0 ? this.phase + 1 : super.wave;
  }
  override get waveCount(): number {
    return this.spec.phases.length > 0 ? this.spec.phases.length : super.waveCount;
  }

  // ---- bước ----

  override step(dt: number, inp: ActionInput): ActionCue[] {
    if (!this.sum.ended) this.events.clear();
    return super.step(dt, inp);
  }

  protected override preAct(): void {
    this.runTides();
    this.runShots();
    this.runZones();
  }

  protected override postAct(): void {
    const fl = this.field;
    if (fl.n === 0) return;
    const p = this.player;
    const f = this.f;
    fl.step(ACTION_DT, p.x, p.z, p.r, SEA_BITE_REACH, p.alive);
    const { alive, x, z, rad, touch, biteAt, biteDue, type } = fl;
    // vật cản của sân: so le, mỗi con một lần mỗi SEA_COLLIDE_EVERY bước
    const collide = this.collide;
    if (collide) {
      const pt = this.pt;
      for (let i = f % SEA_COLLIDE_EVERY; i < fl.hi; i += SEA_COLLIDE_EVERY) {
        if (!alive[i]) continue;
        pt.x = x[i]!;
        pt.z = z[i]!;
        collide(pt, rad[i]!);
        if (Number.isFinite(pt.x) && Number.isFinite(pt.z)) {
          x[i] = pt.x;
          z[i] = pt.z;
        }
      }
    }
    // thân tinh anh / Ải Chủ chắn quái lính
    for (const e of this.ents_) if (e.team === 1 && e.alive && e.visible && (e.elite || e.boss)) fl.pushOut(e.x, e.z, e.r);
    // cắn: chạm → vung SEA_BITE_WINDUP_F bước → còn chạm thì trúng
    if (p.alive) {
      for (let i = 0; i < fl.hi; i++) {
        if (!alive[i]) continue;
        const due = biteDue[i]!;
        if (due > 0) {
          if (f < due) continue;
          biteDue[i] = 0;
          if (touch[i] && p.alive) this.bite(i);
          continue;
        }
        if (touch[i] && f >= biteAt[i]!) {
          const ty = type[i]!;
          if (this.proxies[ty]!.atk <= 0) continue;
          biteDue[i] = f + SEA_BITE_WINDUP_F;
          biteAt[i] = f + this.biteCdF[ty]!;
          this.events.push(HEV_BITE, i, ty, 0, 0, x[i]!, z[i]!, 0, 0);
        }
      }
    }
    fl.rebuild();
  }

  protected override fieldCleared(): boolean {
    return this.tidesLeft === 0 && this.field.n === 0;
  }

  // ---- thủy triều ----

  private runTides(): void {
    const spec = this.spec;
    const ph = spec.phases;
    const t = this.f / ACTION_HZ;
    while (this.phase + 1 < ph.length && t >= ph[this.phase + 1]!) {
      this.phase++;
      this.cues.push({ k: 'wave', n: this.phase + 1 });
    }
    if (this.tidesLeft === 0) return;
    const fl = this.field;
    for (let k = 0; k < spec.tides.length; k++) {
      const T = spec.tides[k]!;
      let done = this.tideDone[k]!;
      if (done >= T.count || t < T.fromSec || !spec.types[T.type]) continue;
      const frac = T.toSec > T.fromSec ? Math.min(1, (t - T.fromSec) / (T.toSec - T.fromSec)) : 1;
      const due = Math.floor(T.count * frac);
      const pack = Math.max(1, T.pack);
      while (due - done >= pack || (frac >= 1 && done < T.count)) {
        const m = Math.min(pack, T.count - done, spec.aliveMax - fl.n, fl.capacity - fl.n);
        if (m <= 0) break;
        this.spawnPack(T.type, m);
        done += m;
      }
      this.tideDone[k] = done;
      if (done >= T.count) this.tidesLeft--;
    }
  }

  /** Một tốp `m` quái lính sinh quanh một điểm trên vòng sinh, rồi cả tốp lao vào người chơi. */
  private spawnPack(type: number, m: number): void {
    const T = this.spec.types[type];
    if (!T) return;
    const p = this.player;
    const rng = this.rng;
    const a = rng() * Math.PI * 2;
    const ring = SEA_SPAWN_RING[0] + rng() * (SEA_SPAWN_RING[1] - SEA_SPAWN_RING[0]);
    const c = this.clampArena({ x: p.x + Math.cos(a) * ring, z: p.z + Math.sin(a) * ring }, 1);
    const A = this.plan.arena;
    const lim = A.half - T.r;
    const spread = 0.5 + 0.4 * Math.sqrt(m);
    const fl = this.field;
    for (let k = 0; k < m; k++) {
      const b = rng() * Math.PI * 2;
      const d = Math.sqrt(rng()) * spread;
      const x = Math.min(A.cx + lim, Math.max(A.cx - lim, c.x + Math.cos(b) * d));
      const z = Math.min(A.cz + lim, Math.max(A.cz - lim, c.z + Math.sin(b) * d));
      const spd = T.speed * (0.9 + rng() * 0.2);
      const spin = rng() < 0.5 ? 1 : -1;
      const i = fl.spawn(type, x, z, T.enemy.hp, T.r, spd, Math.atan2(p.x - x, p.z - z), spin);
      if (i < 0) return;
      this.events.push(HEV_SPAWN, i, type, 0, 0, x, z, 0, 0);
    }
  }

  // ---- sát thương lên quái lính ----

  /** Một đòn `power × ATK` của `src` lên quái lính ô `i` (cùng công thức `rollHit`); (dx, dz) = hướng đòn cho trình bày và đánh bật. */
  private hitMinion(src: ActionSimEnt, i: number, power: number, elem: string | undefined, flags: number, dx: number, dz: number, knock = KNOCK): number {
    const fl = this.field;
    if (!fl.alive[i] || power <= 0) return 0;
    const ty = fl.type[i]!;
    this.hitCtx.t = this.f;
    const roll = rollHit(src, this.proxies[ty]!, power, elem, 1, this.hitCtx);
    const hp = fl.hp[i]!;
    const dealt = Math.min(roll.dmg, hp);
    const kill = roll.dmg >= hp;
    this.events.push(HEV_HIT, i, ty, flags | (roll.crit ? HEF_CRIT : 0) | (kill ? HEF_KILL : 0), dealt, fl.x[i]!, fl.z[i]!, dx, dz);
    if (kill) {
      fl.kill(i);
      this.sum.kills++;
    } else {
      fl.hp[i] = hp - dealt;
      fl.kx[i] = fl.kx[i]! + dx * knock;
      fl.kz[i] = fl.kz[i]! + dz * knock;
    }
    return dealt;
  }

  /** Hút máu theo tổng sát thương của một loạt đòn lên quái lính (một cue hồi máu cho cả loạt). */
  private leech(src: ActionSimEnt, dealt: number): void {
    if (src.lifesteal > 0 && dealt > 0) this.heal(src, Math.floor(dealt * src.lifesteal));
  }

  /** Đánh các quái lính trong `field.out[0..n)` từ tâm (cx, cz), tối đa `cap` con gần tâm nhất; con chưa chết bị đánh bật `knock` m/s ra xa tâm. */
  private hitOut(src: ActionSimEnt, n: number, cap: number, cx: number, cz: number, power: number, elem: string | undefined, knock = KNOCK): void {
    const fl = this.field;
    if (n <= 0 || cap <= 0) return;
    if (n > cap) {
      fl.sortOut(n, cx, cz);
      n = cap;
    }
    const { out, x, z } = fl;
    let dealt = 0;
    for (let k = 0; k < n; k++) {
      const j = out[k]!;
      let dx = x[j]! - cx;
      let dz = z[j]! - cz;
      const d = Math.sqrt(dx * dx + dz * dz);
      if (d > 1e-6) {
        dx /= d;
        dz /= d;
      } else {
        dx = 0;
        dz = 1;
      }
      dealt += this.hitMinion(src, j, power, elem, HEF_SKILL, dx, dz, knock);
    }
    this.leech(src, dealt);
  }

  // ---- bộ chiêu vùng của bầy (H4): hình riêng theo `spec.kit`, mọi lần hỏi vùng đi qua lưới của `MinionField` ----

  /**
   * Ngắm cho chiêu trong bộ chiêu bầy: hướng / tâm vùng đặt lên tốp quái lính dày nhất trong tầm của hình (không phải con gần nhất), trừ khi tốp đó thưa
   * mà có tinh anh / Ải Chủ trong tầm. Tâm của `rain` / `drop` chốt ngay lúc ra chiêu (pha báo trước vẽ đúng chỗ sẽ trúng). Phát `HFX_CAST`.
   */
  protected override skillAim(p: ActionSimEnt, sk: IdleSkill, R: number): ActionAim {
    const ki = p.team === 0 ? this.kitOf.get(sk.id) : undefined;
    const sh = ki === undefined ? null : this.kit[ki]!;
    if (ki === undefined || !sh) return this.aimFrom(p, R);
    const fl = this.field;
    const ev = this.events;
    const reach = sh.kind === 'fan' || sh.kind === 'rain' || sh.kind === 'drop' ? sh.range : sh.kind === 'orbit' ? sh.radius + sh.width : sh.len;
    const n0 = ev.n;
    const a = this.aimFrom(p, Math.max(reach, 1));
    // điểm ngắm của lớp cha (con gần nhất) không dùng nữa: bỏ sự kiện `HEV_AIM` nó vừa phát, phát lại bên dưới theo điểm ngắm của hình
    ev.n = n0;
    let pack = 0;
    if (fl.n > 0 && sh.kind !== 'orbit') {
      if (sh.kind === 'fan') pack = fl.dense(p.x, p.z, sh.range * 0.6, sh.range * 0.45);
      else if (sh.kind === 'line') pack = fl.dense(p.x, p.z, sh.len * 0.6, 3);
      else pack = fl.dense(p.x, p.z, sh.range, Math.min(sh.radius, 6));
    }
    const ent = a.target >= 0 ? this.ents_[a.target] : undefined;
    const entIn = !!ent && Math.hypot(ent.x - p.x, ent.z - p.z) <= reach + ent.r;
    if (pack > 0 && !(entIn && pack < KIT_PACK_MIN)) {
      const dx = fl.denseX - p.x;
      const dz = fl.denseZ - p.z;
      const l = Math.hypot(dx, dz);
      if (l > 0.5) {
        a.dx = dx / l;
        a.dz = dz / l;
      }
      a.target = -1;
      a.tx = fl.denseX;
      a.tz = fl.denseZ;
      a.has = true;
      a.tr = 0;
    }
    if (sh.kind === 'rain' || sh.kind === 'drop') {
      // tâm vùng đặt: điểm ngắm kẹp trong tầm; không có gì để ngắm thì đặt trước mặt
      let dx = a.has ? a.tx - p.x : a.dx * Math.min(sh.range, 4);
      let dz = a.has ? a.tz - p.z : a.dz * Math.min(sh.range, 4);
      const l = Math.hypot(dx, dz);
      if (l > sh.range && l > 1e-6) {
        dx *= sh.range / l;
        dz *= sh.range / l;
      }
      const c = this.clampArena({ x: p.x + dx, z: p.z + dz }, 0);
      a.tx = c.x;
      a.tz = c.z;
      a.has = true;
    }
    if (a.target < 0 && a.has) ev.push(HEV_AIM, -1, 0, 0, 0, a.tx, a.tz, a.dx, a.dz);
    const lock = Math.max(1, s2f(sk.lock));
    const wait = Math.min(Math.max(0, s2f(sk.hitAt)), lock) / ACTION_HZ;
    const placed = sh.kind === 'rain' || sh.kind === 'drop';
    ev.push(HEV_FX, -1, ki, HFX_CAST, wait, placed ? a.tx : p.x, placed ? a.tz : p.z, a.dx, a.dz);
    return a;
  }

  /** Chiêu trong bộ chiêu bầy: áp hình riêng lên thực thể địch (tinh anh, Ải Chủ) và quái lính, thay đường `reach` mặc định. */
  protected override skillOverride(src: ActionSimEnt, sk: IdleSkill, aim: ActionAim): boolean {
    const ki = src.team === 0 ? this.kitOf.get(sk.id) : undefined;
    const sh = ki === undefined ? null : this.kit[ki]!;
    if (ki === undefined || !sh) return false;
    const fl = this.field;
    const ev = this.events;
    switch (sh.kind) {
      case 'fan': {
        const cos = Math.cos(sh.arc / 2);
        const ents = this.ents_;
        for (let i = 0, n = ents.length; i < n; i++) {
          const e = ents[i]!;
          if (e.team === src.team || !e.alive || !e.visible) continue;
          const ex = e.x - src.x;
          const ez = e.z - src.z;
          const d = Math.sqrt(ex * ex + ez * ez);
          if (d > sh.range + e.r || (d > 1e-6 && (ex * aim.dx + ez * aim.dz) / d < cos)) continue;
          this.strikeEnt(src, e, sk);
        }
        if (fl.n > 0) this.hitOut(src, fl.fan(src.x, src.z, aim.dx, aim.dz, sh.range, cos), sh.cap, src.x, src.z, sk.power, sk.elem, sh.knock);
        ev.push(HEV_FX, -1, ki, HFX_HIT, 0, src.x, src.z, aim.dx, aim.dz);
        break;
      }
      case 'drop': {
        this.circleEnts(src, sk, aim.tx, aim.tz, sh.radius, 0);
        if (fl.n > 0) this.hitOut(src, fl.circle(aim.tx, aim.tz, sh.radius), sh.cap, aim.tx, aim.tz, sk.power, sk.elem, sh.knock);
        ev.push(HEV_FX, -1, ki, HFX_HIT, 0, aim.tx, aim.tz, aim.dx, aim.dz);
        break;
      }
      case 'rain': {
        const s = sh.ticks > 1 ? this.zoneOpen(ki, sk, aim.tx, aim.tz, aim.dx, aim.dz) : -1;
        this.rainTick(src, sk, sh, ki, s, aim.tx, aim.tz, 0);
        if (s >= 0) {
          this.zTick[s] = 1;
          this.zNext[s] = this.f + Math.max(1, s2f(sh.every));
        }
        break;
      }
      case 'orbit': {
        const s = this.zoneOpen(ki, sk, src.x, src.z, aim.dx, aim.dz);
        this.orbitTick(src, sk, sh, ki, s, 0);
        if (s >= 0) {
          this.zTick[s] = 1;
          this.zNext[s] = this.f + Math.max(1, s2f(sh.every));
        }
        break;
      }
      case 'line': {
        const gap = Math.max(1, s2f(sh.gap));
        for (let w = 0; w < sh.waves; w++) {
          const s = this.zoneOpen(ki, sk, src.x, src.z, aim.dx, aim.dz);
          if (s < 0) {
            // hết ô vùng ngay lưỡi đầu: vẫn đánh MỘT nhịp tức thì trên cả dải (như `rain` / `orbit` còn nhịp đầu), không để chiêu tốn hồi mà không trúng gì
            if (w === 0) this.lineNow(src, sk, sh, ki, aim.dx, aim.dz);
            break;
          }
          this.zTick[s] = w;
          this.zNext[s] = this.f + w * gap;
          this.zLeft[s] = sh.len;
          this.zId[s] = ++this.shotSeq;
          this.zEnts.fill(-1, s * ZONE_ENTS, (s + 1) * ZONE_ENTS);
        }
        break;
      }
    }
    return true;
  }

  /** Thực thể địch chạm vòng tròn: nhịp đầu (`tick` 0) đi nguyên đường chiêu, nhịp sau chỉ sát thương `power × mul`. */
  private circleEnts(src: ActionSimEnt, sk: IdleSkill, cx: number, cz: number, rad: number, tick: number, mul = 1): void {
    const ents = this.ents_;
    for (let i = 0, n = ents.length; i < n; i++) {
      const e = ents[i]!;
      if (e.team === src.team || !e.alive || !e.visible) continue;
      const ex = e.x - cx;
      const ez = e.z - cz;
      const rr = rad + e.r;
      if (ex * ex + ez * ez > rr * rr) continue;
      if (tick === 0) this.strikeEnt(src, e, sk);
      else this.damage(src, e, sk.power * mul, sk.elem, 1, sk);
    }
  }

  private rainTick(src: ActionSimEnt, sk: IdleSkill, sh: Extract<HordeShape, { kind: 'rain' }>, ki: number, slot: number, cx: number, cz: number, tick: number): void {
    const fl = this.field;
    this.circleEnts(src, sk, cx, cz, sh.radius, tick, sh.mul);
    if (fl.n > 0) this.hitOut(src, fl.circle(cx, cz, sh.radius), sh.cap, cx, cz, sk.power * sh.mul, sk.elem);
    this.events.push(HEV_FX, slot, ki, HFX_HIT, tick, cx, cz, slot >= 0 ? this.zDx[slot]! : 0, slot >= 0 ? this.zDz[slot]! : 1);
  }

  /** Một nhịp của quỹ đạo kiếm quanh `src`: cả vành `radius ± width`. Sự kiện mang hướng của thanh kiếm số 0 ở nhịp này (lớp vẽ đồng bộ góc xoay). */
  private orbitTick(src: ActionSimEnt, sk: IdleSkill, sh: Extract<HordeShape, { kind: 'orbit' }>, ki: number, slot: number, tick: number): void {
    const fl = this.field;
    const r0 = sh.radius - sh.width;
    const r1 = sh.radius + sh.width;
    if (tick % sh.entEvery === 0) {
      const ents = this.ents_;
      for (let i = 0, n = ents.length; i < n; i++) {
        const e = ents[i]!;
        if (e.team === src.team || !e.alive || !e.visible) continue;
        const d = Math.hypot(e.x - src.x, e.z - src.z);
        if (d > r1 + e.r || d < r0 - e.r) continue;
        if (tick === 0) this.strikeEnt(src, e, sk);
        else this.damage(src, e, sk.power * sh.mul, sk.elem, 1, sk);
      }
    }
    if (fl.n > 0) this.hitOut(src, fl.ring(src.x, src.z, r0, r1), sh.cap, src.x, src.z, sk.power * sh.mul, sk.elem, sh.knock);
    const a = (slot >= 0 ? Math.atan2(this.zDx[slot]!, this.zDz[slot]!) : src.yaw) + (sh.spin * tick * Math.max(1, s2f(sh.every))) / ACTION_HZ;
    this.events.push(HEV_FX, slot, ki, HFX_HIT, tick, src.x, src.z, Math.sin(a), Math.cos(a));
  }

  /** Mở một vùng kéo dài ở ô trống thấp nhất; −1 nếu hết ô (chiêu chỉ còn nhịp đầu). */
  private zoneOpen(ki: number, sk: IdleSkill, x: number, z: number, dx: number, dz: number): number {
    const zk = this.zKit;
    let s = 0;
    while (s < SEA_ZONES && zk[s]! >= 0) s++;
    if (s >= SEA_ZONES) return -1;
    zk[s] = ki;
    this.zSkill[s] = sk;
    this.zX[s] = x;
    this.zZ[s] = z;
    this.zDx[s] = dx;
    this.zDz[s] = dz;
    this.zStart[s] = this.f;
    this.zNext[s] = this.f;
    this.zTick[s] = 0;
    this.zLeft[s] = 0;
    this.zHits[s] = 0;
    this.zLive[s] = 0;
    this.zoneN++;
    return s;
  }

  private zoneClose(s: number): void {
    const ki = this.zKit[s]!;
    if (ki < 0) return;
    this.events.push(HEV_FX, s, ki, HFX_END, this.zTick[s]!, this.zX[s]!, this.zZ[s]!, this.zDx[s]!, this.zDz[s]!);
    this.zKit[s] = -1;
    this.zSkill[s] = null;
    this.zoneN--;
  }

  /**
   * Các vùng kéo dài tiến một bước (trước khi người chơi hành động): nhịp mưa kiếm, nhịp quỹ đạo, lưỡi trăng bay. Người chơi gục = trận kết thúc ngay
   * trong bước đó (cue `end`), nên vùng đang chạy KHÔNG phát `HFX_END`: lớp vẽ tự dọn khi trận kết thúc.
   */
  private runZones(): void {
    if (this.zoneN === 0) return;
    const p = this.player;
    const f = this.f;
    for (let s = 0; s < SEA_ZONES; s++) {
      const ki = this.zKit[s]!;
      if (ki < 0) continue;
      const sh = this.kit[ki]!;
      const sk = this.zSkill[s]!;
      if (sh.kind === 'rain') {
        if (f < this.zNext[s]!) continue;
        const tick = this.zTick[s]!;
        this.rainTick(p, sk, sh, ki, s, this.zX[s]!, this.zZ[s]!, tick);
        this.zTick[s] = tick + 1;
        this.zNext[s] = f + Math.max(1, s2f(sh.every));
        if (tick + 1 >= sh.ticks) this.zoneClose(s);
      } else if (sh.kind === 'orbit') {
        this.zX[s] = p.x;
        this.zZ[s] = p.z;
        if (f >= this.zStart[s]! + s2f(sh.dur)) {
          this.zoneClose(s);
          continue;
        }
        if (f < this.zNext[s]!) continue;
        const tick = this.zTick[s]!;
        this.orbitTick(p, sk, sh, ki, s, tick);
        this.zTick[s] = tick + 1;
        this.zNext[s] = f + Math.max(1, s2f(sh.every));
      } else if (sh.kind === 'line') {
        if (f < this.zNext[s]!) continue;
        this.lineStep(p, sk, sh, ki, s);
      } else this.zoneClose(s);
    }
  }

  /** Một lưỡi trăng bay một bước: trúng thực thể địch và quái lính trên đoạn vừa bay (mỗi con một lần mỗi lưỡi), xuyên hết; hết tầm thì tắt. */
  /** `line` khi không còn ô vùng: một nhịp tức thì trên cả dải (thực thể đi đường chiêu đầy đủ, quái lính gần gốc trước, trần `cap`). */
  private lineNow(p: ActionSimEnt, sk: IdleSkill, sh: Extract<HordeShape, { kind: 'line' }>, ki: number, dx: number, dz: number): void {
    const fl = this.field;
    this.events.push(HEV_FX, -1, ki, HFX_HIT, 0, p.x, p.z, dx, dz);
    const ents = this.ents_;
    for (let i = 0, n = ents.length; i < n; i++) {
      const e = ents[i]!;
      if (e.team === p.team || !e.alive || !e.visible) continue;
      const rx = e.x - p.x;
      const rz = e.z - p.z;
      const along = rx * dx + rz * dz;
      if (along < -e.r || along > sh.len + e.r || Math.abs(rx * dz - rz * dx) > sh.half + e.r) continue;
      this.strikeEnt(p, e, sk);
    }
    if (fl.n === 0) return;
    const n = fl.line(p.x, p.z, dx, dz, sh.len, sh.half);
    if (n > sh.cap) fl.sortOut(n, p.x, p.z);
    const power = sk.power * sh.mul;
    let dealt = 0;
    for (let k = 0; k < n && k < sh.cap; k++) dealt += this.hitMinion(p, fl.out[k]!, power, sk.elem, HEF_SKILL, dx, dz, sh.knock);
    this.leech(p, dealt);
  }

  private lineStep(p: ActionSimEnt, sk: IdleSkill, sh: Extract<HordeShape, { kind: 'line' }>, ki: number, s: number): void {
    const fl = this.field;
    const x = this.zX[s]!;
    const z = this.zZ[s]!;
    const dx = this.zDx[s]!;
    const dz = this.zDz[s]!;
    const wave = this.zTick[s]!;
    if (!this.zLive[s]) {
      this.zLive[s] = 1;
      this.events.push(HEV_FX, s, ki, HFX_HIT, wave, x, z, dx, dz);
    }
    const len = Math.min(sh.speed / ACTION_HZ, this.zLeft[s]!);
    const b = s * ZONE_ENTS;
    const ents = this.ents_;
    for (let i = 0, n = ents.length; i < n; i++) {
      const e = ents[i]!;
      if (e.team === p.team || !e.alive || !e.visible) continue;
      const rx = e.x - x;
      const rz = e.z - z;
      const along = rx * dx + rz * dz;
      if (along < -e.r || along > len + e.r || Math.abs(rx * dz - rz * dx) > sh.half + e.r) continue;
      let seen = false;
      let free = -1;
      for (let k = 0; k < ZONE_ENTS; k++) {
        const v = this.zEnts[b + k]!;
        if (v === e.idx) seen = true;
        else if (v < 0 && free < 0) free = k;
      }
      // hết chỗ nhớ thì bỏ qua thực thể này (không đánh lặp mỗi bước)
      if (seen || free < 0) continue;
      this.zEnts[b + free] = e.idx;
      if (wave === 0) this.strikeEnt(p, e, sk);
      else this.damage(p, e, sk.power * sh.mul, sk.elem, 1, sk);
    }
    let hits = this.zHits[s]!;
    if (fl.n > 0 && hits < sh.cap) {
      const n = fl.line(x, z, dx, dz, len, sh.half);
      if (n > 1) fl.sortOut(n, x, z);
      const id = this.zId[s]!;
      const power = sk.power * sh.mul;
      let dealt = 0;
      for (let k = 0; k < n && hits < sh.cap; k++) {
        const j = fl.out[k]!;
        if (fl.shot[j] === id) continue;
        fl.shot[j] = id;
        dealt += this.hitMinion(p, j, power, sk.elem, HEF_SKILL, dx, dz, sh.knock);
        hits++;
      }
      this.zHits[s] = hits;
      this.leech(p, dealt);
    }
    const left = this.zLeft[s]! - len;
    this.zLeft[s] = left;
    this.zX[s] = x + dx * len;
    this.zZ[s] = z + dz * len;
    if (left <= 1e-4) this.zoneClose(s);
  }

  protected override skillOnField(src: ActionSimEnt, sk: IdleSkill, aim: ActionAim, entsHit: number): void {
    const fl = this.field;
    if (fl.n === 0 || src.team !== 0) return;
    const R = clampReach(sk.reach?.range, 4);
    const multi = sk.kind === 'aoe' || sk.kind === 'line' || sk.kind === 'dash';
    const cap = skillMaxTargets(sk) * (multi ? SEA_TARGET_MUL : 1) - entsHit;
    if (cap <= 0) return;
    let n: number;
    let cx = src.x;
    let cz = src.z;
    if (sk.kind === 'aoe') {
      const rad = Math.min(10, Math.max(2, sk.reach?.radius ?? 4.5));
      const onTarget = aim.has && R > rad + 1 && Math.hypot(aim.tx - aim.ox, aim.tz - aim.oz) <= R + 1;
      cx = onTarget ? aim.tx : aim.ox;
      cz = onTarget ? aim.tz : aim.oz;
      n = fl.circle(cx, cz, rad);
    } else if (sk.kind === 'line' || sk.kind === 'dash') {
      const len = sk.kind === 'dash' ? Math.hypot(src.x - aim.ox, src.z - aim.oz) + 1.5 : R;
      cx = aim.ox;
      cz = aim.oz;
      n = fl.line(aim.ox, aim.oz, aim.dx, aim.dz, len, sk.kind === 'dash' ? 1.6 : 1.3);
    } else {
      const arc = sk.reach?.arc;
      n = arc !== undefined ? fl.fan(src.x, src.z, aim.dx, aim.dz, R + src.r, Math.cos(arc / 2)) : fl.circle(src.x, src.z, R + src.r);
    }
    this.hitOut(src, n, cap, cx, cz, sk.power, sk.elem);
  }

  protected override circleOnField(src: ActionSimEnt, x: number, z: number, rad: number, power: number, elem: string | undefined, _skill: IdleSkill | undefined, cap: number): void {
    if (this.field.n === 0) return;
    this.hitOut(src, this.field.circle(x, z, rad), Math.max(0, cap) + 5 * (SEA_TARGET_MUL - HORDE_MUL), x, z, power, elem);
  }

  protected override fieldStrike(src: ActionSimEnt, within: number, power: number, elem: string | undefined, _skill: IdleSkill | undefined): boolean {
    const fl = this.field;
    if (fl.n === 0) return false;
    const j = fl.nearest(src.x, src.z, within + src.r);
    if (j < 0) return false;
    const dx = fl.x[j]! - src.x;
    const dz = fl.z[j]! - src.z;
    const d = Math.hypot(dx, dz) || 1;
    this.leech(src, this.hitMinion(src, j, power, elem, HEF_SKILL, dx / d, dz / d));
    return true;
  }

  protected override autoFoes(p: ActionSimEnt): readonly { elite: boolean; boss: boolean }[] {
    const list = this.autoList;
    list.length = 0;
    for (const o of this.ents_) if (o.team !== p.team && o.alive && o.visible && this.gap(p, o) <= ACTION_AGGRO) list.push(o);
    if (list.length < AUTO_FOES_CAP && this.field.n > 0) {
      const m = Math.min(AUTO_FOES_CAP - list.length, this.field.circle(p.x, p.z, ACTION_AGGRO + p.r));
      for (let k = 0; k < m; k++) list.push(MINION_FOE);
    }
    return list;
  }

  /** Ngắm cả quái lính: lấy con gần hơn giữa thực thể địch và quái lính (ưu tiên con trong tầm chiêu). Mục tiêu là quái lính thì `target` = −1 + sự kiện `HEV_AIM`. */
  protected override aimFrom(src: ActionSimEnt, range: number): ActionAim {
    const a = super.aimFrom(src, range);
    const fl = this.field;
    if (src.team !== 0 || fl.n === 0) return a;
    let j = fl.nearest(src.x, src.z, range + src.r);
    if (j < 0) j = fl.nearest(src.x, src.z, ACTION_AGGRO + src.r);
    if (j < 0) return a;
    const md = fl.nearD - src.r;
    const ent = a.target >= 0 ? this.ents_[a.target] : undefined;
    const ed = ent ? this.gap(src, ent) : Number.POSITIVE_INFINITY;
    const minIn = md <= range;
    const entIn = ed <= range;
    if (ent && !(minIn && !entIn) && !(minIn === entIn && md < ed)) return a;
    const tx = fl.x[j]!;
    const tz = fl.z[j]!;
    const l = Math.hypot(tx - src.x, tz - src.z);
    if (l > 1e-6) {
      a.dx = (tx - src.x) / l;
      a.dz = (tz - src.z) / l;
    }
    a.target = -1;
    a.tx = tx;
    a.tz = tz;
    a.has = true;
    a.tr = fl.rad[j]!;
    this.events.push(HEV_AIM, j, fl.type[j]!, 0, 0, tx, tz, a.dx, a.dz);
    return a;
  }

  // ---- cắn ----

  /**
   * Cú cắn của quái lính (nguồn là thực thể đại diện, idx −1) không có sàn 1 sát thương như `rollHit`: phần lẻ cộng dồn vào `biteCarry`, cú cắn
   * chưa đủ 1 điểm thì sượt qua (0, không cue). Ở Ải đầu cú cắn chỉ 0,7–0,8 điểm; sàn 1 cộng với chục con cắn cùng lúc làm nhân vật cấp 1–3 gục khi đứng yên (rủi ro H1).
   */
  protected override roll(src: ActionSimEnt, dst: ActionSimEnt, power: number, elem: string | undefined, extraMul: number, ctx: HitCtx): { dmg: number; crit: boolean } {
    if (src.idx !== -1) return super.roll(src, dst, power, elem, extraMul, ctx);
    const r = rollHitRaw(src, dst, power, elem, extraMul, ctx);
    this.biteCarry += Math.max(0, r.raw);
    const dmg = Math.floor(this.biteCarry);
    this.biteCarry -= dmg;
    return { dmg, crit: r.crit };
  }

  private bite(i: number): void {
    const fl = this.field;
    const p = this.player;
    const proxy = this.proxies[fl.type[i]!]!;
    proxy.hp = PROXY_HP;
    proxy.x = fl.x[i]!;
    proxy.z = fl.z[i]!;
    const n0 = this.cues.length;
    this.damage(proxy, p, 1, undefined, 1);
    const back = PROXY_HP - proxy.hp;
    if (back > 0) {
      // phản đòn của người chơi: bỏ cue trỏ vào thực thể đại diện, trừ máu con vừa cắn
      for (let k = this.cues.length - 1; k >= n0; k--) {
        const c = this.cues[k]!;
        if (c.k === 'hit' && c.dst === -1) this.cues.splice(k, 1);
      }
      proxy.hp = PROXY_HP;
      const hp = fl.hp[i]!;
      const dealt = Math.min(back, hp);
      const kill = back >= hp;
      const dx = fl.x[i]! - p.x;
      const dz = fl.z[i]! - p.z;
      const d = Math.hypot(dx, dz) || 1;
      this.events.push(HEV_HIT, i, fl.type[i]!, kill ? HEF_KILL : 0, dealt, fl.x[i]!, fl.z[i]!, dx / d, dz / d);
      if (kill) {
        fl.kill(i);
        this.sum.kills++;
      } else fl.hp[i] = hp - dealt;
    }
  }

  // ---- đòn thường: kiếm bay tự bắn ----

  protected override basicAttack(p: ActionSimEnt): void {
    const f = this.f;
    const b = p.build as IdleBuild;
    if (f < p.busyUntil || f < p.nextBasicAt || b.basic.length === 0) return;
    const S = this.spec.sword;
    const fl = this.field;
    const e = this.nearestFoe(p, S.range);
    const j = fl.n > 0 ? fl.nearest(p.x, p.z, S.range + p.r) : -1;
    if (!e && j < 0) return;
    let tx: number;
    let tz: number;
    if (e && (j < 0 || this.gap(p, e) <= fl.nearD - p.r)) {
      tx = e.x;
      tz = e.z;
    } else {
      tx = fl.x[j]!;
      tz = fl.z[j]!;
    }
    const sh = this.shots;
    let s = 0;
    while (s < SEA_SHOTS && sh.alive[s]) s++;
    if (s >= SEA_SHOTS) return;
    const hit = b.basic[p.basicIdx % b.basic.length] as (typeof b.basic)[number];
    p.basicIdx++;
    p.nextBasicAt = f + Math.max(1, s2f(hit.lock));
    let dx = tx - p.x;
    let dz = tz - p.z;
    const l = Math.hypot(dx, dz);
    if (l > 1e-6) {
      dx /= l;
      dz /= l;
    } else {
      dx = Math.sin(p.yaw);
      dz = Math.cos(p.yaw);
    }
    if (!p.moving) p.yaw = Math.atan2(dx, dz);
    sh.alive[s] = 1;
    sh.x[s] = p.x;
    sh.z[s] = p.z;
    sh.dx[s] = dx;
    sh.dz[s] = dz;
    this.shotLeft[s] = S.range + 2;
    this.shotPower[s] = hit.power;
    // tối đa 4: mỗi kiếm nhớ 4 thực thể đã trúng
    this.shotPierce[s] = Math.max(1, Math.min(4, Math.floor(S.pierce)));
    this.shotId[s] = ++this.shotSeq;
    this.shotFresh[s] = 1;
    this.shotEnts.fill(-1, s * 4, s * 4 + 4);
    this.events.push(HEV_SHOT, s, 0, 0, 0, p.x, p.z, dx, dz);
  }

  /** Kiếm bay tiến một bước: trúng thực thể địch và quái lính trên đoạn vừa bay (mỗi con một lần), hết lượt xuyên hoặc hết tầm thì mất. */
  private runShots(): void {
    const sh = this.shots;
    const p = this.player;
    const S = this.spec.sword;
    const fl = this.field;
    const stepLen = S.speed / ACTION_HZ;
    for (let s = 0; s < SEA_SHOTS; s++) {
      if (!sh.alive[s]) continue;
      const x = sh.x[s]!;
      const z = sh.z[s]!;
      const dx = sh.dx[s]!;
      const dz = sh.dz[s]!;
      const len = Math.min(stepLen, this.shotLeft[s]!);
      const power = this.shotPower[s]!;
      let pierce = this.shotPierce[s]!;
      let hitAny = false;
      let dealt = 0;
      for (const e of this.ents_) {
        if (pierce <= 0) break;
        if (e.team !== 1 || !e.alive || !e.visible) continue;
        const rx = e.x - x;
        const rz = e.z - z;
        const along = rx * dx + rz * dz;
        if (along < -e.r || along > len + e.r || Math.abs(rx * dz - rz * dx) > S.half + e.r) continue;
        const b4 = s * 4;
        let seen = false;
        let free = -1;
        for (let k = 0; k < 4; k++) {
          const v = this.shotEnts[b4 + k]!;
          if (v === e.idx) seen = true;
          else if (v < 0 && free < 0) free = k;
        }
        if (seen) continue;
        if (free >= 0) this.shotEnts[b4 + free] = e.idx;
        this.damage(p, e, power, undefined, 1);
        pierce--;
        hitAny = true;
      }
      if (pierce > 0 && fl.n > 0) {
        const n = fl.line(x, z, dx, dz, len, S.half);
        if (n > 1) fl.sortOut(n, x, z);
        const id = this.shotId[s]!;
        for (let k = 0; k < n && pierce > 0; k++) {
          const j = fl.out[k]!;
          if (fl.shot[j] === id) continue;
          fl.shot[j] = id;
          dealt += this.hitMinion(p, j, power, undefined, 0, dx, dz);
          pierce--;
          hitAny = true;
        }
      }
      this.leech(p, dealt);
      if (hitAny && this.shotFresh[s]) {
        // như đòn thường của lớp cha: tích nội tại và Kiếm Ý một lần mỗi phát bắn
        this.shotFresh[s] = 0;
        this.satTick(p, 'damage');
        const r = p.build?.resource;
        if (r) this.resSet(p, p.resV + r.gainBasic, true);
      }
      this.shotPierce[s] = pierce;
      const left = this.shotLeft[s]! - len;
      this.shotLeft[s] = left;
      sh.x[s] = x + dx * len;
      sh.z[s] = z + dz * len;
      if (pierce <= 0 || left <= 1e-4) {
        sh.alive[s] = 0;
        this.events.push(HEV_SHOT_END, s, 0, 0, 0, sh.x[s]!, sh.z[s]!, dx, dz);
      }
    }
  }
}
