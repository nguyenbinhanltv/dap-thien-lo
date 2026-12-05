// Nút "Đánh" của mô-đun Quái (DV2-4b): quái đang soi tung đòn đang chọn lên hình nộm gỗ, trên `ActionSim` CỤC BỘ (monAttack.ts, chỉ phòng tập).
//   - vạch báo: đúng lời gọi `vfx.hazard` của sân khấu chơi tay (màu cảnh báo đỏ/cam của địch, chỉ có ở đặc chiêu: cue `tele`);
//   - vùng sát thương THẬT (dò bằng mô phỏng): viền nét đứt màu ngà đè lên vạch báo (`DashZone`);
//   - động tác: clip + nhịp như sân khấu hẹn (`gameClipPlan`), ép lên hàng soi quái (`MonBench.tick(…, drive)`);
//   - ba mốc (giây sau cue ra đòn): (a) khung trúng của clip, (b) khung sát thương của sim, (c) vạch báo kín (đo thật: lúc vùng báo của engine nổ).
// Đồng hồ = dt của phòng tập (Dừng / Bước / tốc độ áp như mọi thứ khác). Không gửi gì lên server, không đổi packages/shared.
import * as THREE from 'three/webgpu';
import { ACTION_HZ, type ActionPlan, type IdleBuild, type MonsterDef } from '@dtl/shared';
import { t as tr } from '@dtl/content';
import type { Game } from '../engine';
import { HitReact } from '../combat/hitreact';
import { foeMoveDelay } from '../action/bossWind';
import { markVfxMask } from '../../render/post';
import { AtkSim, atkPlan, clipTimeAt, clsOf, gameClipPlan, labEnemy, probeZone, type AtkKind, type AtkZone, type ClipPlan, type FoeCls } from './monAttack';
import type { MonBench, MonDrive } from './monLab';
import type { DvMark, DvTrackRow } from './viewer';

/** Viền vùng sát thương: ngà (không đỏ/cam: đỏ chỉ là vạch báo). */
const IVORY = new THREE.Color(0.97, 0.94, 0.86);
/** Nét đứt: dài / hở (m) và bề rộng nét theo bán kính. */
const DASH = 0.42;
const GAP = 0.26;
/** Cao hơn sàn: trên pháp trận của vạch báo (+0,22 m) để nét không chìm. */
const LIFT = 0.26;

/** Hình nét đứt của một vùng (vòng tròn hoặc quạt) trong hệ của vùng: tâm ở gốc, hướng chính diện +z. Thuần, test được. */
export function dashRing(r: number, arc: number, width: number): Float32Array {
  const out: number[] = [];
  const quad = (ax: number, az: number, bx: number, bz: number): void => {
    // dải nằm ngang từ a tới b, rộng `width`
    const dx = bx - ax;
    const dz = bz - az;
    const l = Math.hypot(dx, dz) || 1;
    const nx = (-dz / l) * width * 0.5;
    const nz = (dx / l) * width * 0.5;
    out.push(ax - nx, 0, az - nz, bx - nx, 0, bz - nz, bx + nx, 0, bz + nz, ax - nx, 0, az - nz, bx + nx, 0, bz + nz, ax + nx, 0, az + nz);
  };
  const full = arc >= Math.PI * 2 - 1e-6;
  const a0 = full ? 0 : -arc / 2;
  const len = r * (full ? Math.PI * 2 : arc);
  const n = Math.max(full ? 8 : 2, Math.round(len / (DASH + GAP)));
  const per = (full ? Math.PI * 2 : arc) / n;
  const on = per * (DASH / (DASH + GAP));
  for (let i = 0; i < n; i++) {
    const s = a0 + i * per;
    const seg = Math.max(2, Math.ceil(on * r * 4));
    for (let k = 0; k < seg; k++) {
      const u0 = s + (on * k) / seg;
      const u1 = s + (on * (k + 1)) / seg;
      quad(Math.sin(u0) * r, Math.cos(u0) * r, Math.sin(u1) * r, Math.cos(u1) * r);
    }
  }
  if (!full) {
    // hai cạnh quạt cũng nét đứt
    for (const side of [a0, a0 + arc]) {
      const dx = Math.sin(side);
      const dz = Math.cos(side);
      for (let d = 0; d < r; d += DASH + GAP) quad(dx * d, dz * d, dx * Math.min(r, d + DASH), dz * Math.min(r, d + DASH));
    }
  }
  return new Float32Array(out);
}

/** Viền nét đứt của vùng sát thương thật (một lưới, một draw). */
export class DashZone {
  readonly mesh: THREE.Mesh;
  private key = '';

  constructor() {
    const m = new THREE.MeshBasicNodeMaterial({ color: IVORY, transparent: true, opacity: 0.96, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
    markVfxMask(m); // Họa Cảnh: Kuwahara không nhòe nét
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), m);
    this.mesh.renderOrder = 6;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.name = 'dvAtkZone';
  }

  /** Đặt vùng: tâm thế giới, bán kính, góc mở, hướng chính diện (yaw như `rotation.y`). */
  set(x: number, y: number, z: number, r: number, arc: number, yaw: number): void {
    const key = `${r.toFixed(3)}:${arc.toFixed(3)}`;
    if (key !== this.key) {
      this.key = key;
      const w = Math.min(0.14, Math.max(0.05, r * 0.016));
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(dashRing(r, arc, w), 3));
      this.mesh.geometry.dispose();
      this.mesh.geometry = g;
    }
    this.mesh.position.set(x, y + LIFT, z);
    this.mesh.rotation.y = yaw;
    this.mesh.visible = true;
  }

  hide(): void {
    this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/** Ba mốc của một lần đánh (giây sau cue ra đòn) và độ lệch (ms). */
export interface StrikeResult {
  kind: AtkKind;
  cls: FoeCls;
  /** (a) khung trúng của clip như sân khấu hẹn; null = clip không có mốc trúng trong dữ liệu. */
  hit: number | null;
  /** (b) khung sát thương của sim (−1 = chưa tới / trượt). */
  dmg: number;
  /** (c) vạch báo kín, đo ở engine (lúc vùng báo nổ); null = đòn không có vạch. */
  tele: number | null;
  /** (c) theo lý thuyết: thời gian vạch của cue. */
  teleSec: number | null;
  teleR: number | null;
  clip: ClipPlan | null;
  zone: AtkZone | null;
  /** Lệch (ms): a − b, c − b. */
  skewHit: number | null;
  skewTele: number | null;
}

/** Trạng thái đang đánh (cho Thanh tra / agent). */
export interface StrikeState {
  running: boolean;
  kind: AtkKind;
  /** Giây kể từ cue ra đòn (âm = chưa ra). */
  t: number;
  result: StrikeResult | null;
  can: Record<AtkKind, boolean>;
  error: string;
}

const msOf = (s: number): number => Math.round(s * 1000);
const STEP = 1 / ACTION_HZ;
/** Giữ cảnh sau khung sát thương bao lâu rồi về idle (giây phòng tập). */
const HOLD_AFTER = 1.1;

/** Góc (rad) hình nộm đứng chếch khỏi trục camera → quái khi đánh (về bên trái; bóng người 1,75 m đứng bên phải bệ). */
export const STRIKE_SIDE = 0.75;
/** Hình nộm hiện bao lâu khi bấm thử cảm giác trúng đòn lên hình nộm mà không đánh (giây phòng tập). */
const DUMMY_SHOW = 2.5;

/** Hướng (đơn vị) của yaw kiểu `rotation.y`: nhìn về (sin, cos). */
const fwd = (yaw: number): { x: number; z: number } => ({ x: Math.sin(yaw), z: Math.cos(yaw) });

/**
 * Bộ "Đánh" của quái đang soi: một `AtkSim` mỗi lần bấm, mốc đo, vạch báo của engine, viền vùng thật, hình nộm có phản ứng trúng đòn.
 * Viewer gọi `tick(dt, …)` mỗi khung trước `MonBench.tick` (lấy `drive()`), và đặt hình nộm theo `dummy()`.
 */
export class MonStrike {
  kind: AtkKind = 'basic';
  running = false;
  result: StrikeResult | null = null;
  error = '';
  /** Đồng hồ từ lúc bấm, mốc cue (giây). */
  private clock = 0;
  private stepT = 0;
  private cueAt = -1;
  private atk: AtkSim | null = null;
  private plan: ActionPlan | null = null;
  private zones = new Map<AtkKind, AtkZone | null>();
  private can_: Record<AtkKind, boolean> = { basic: true, special: false };
  private clipPlan: ClipPlan | null = null;
  private hazard: object | null = null;
  private holdUntil = 0;
  /** Vị trí nghỉ của bia (hệ quái) cho thử cảm giác trúng đòn khi không đánh, và thời gian còn hiện. */
  private rest = { x: 0, z: 2 };
  private showT = 0;
  /** Vùng sát thương thật đang vẽ (thế giới; null = không vẽ): viewer dùng để đóng khung camera. */
  zoneNow: { x: number; z: number; r: number } | null = null;
  /** Hướng ra đòn (yaw thế giới của trục +z mô phỏng) và gốc quái. */
  yaw = 0;
  private home = { x: 0, y: 0, z: 0 };
  readonly zone = new DashZone();
  /** Phản ứng trúng đòn của hình nộm gỗ (giật lùi + rung), cùng lớp `HitReact` của game. */
  readonly dummyHit = new HitReact([], false);
  private readonly subs = new Set<() => void>();

  constructor(
    private readonly eng: Game,
    private readonly bench: MonBench,
    private readonly isBoss: boolean,
    private readonly build: () => Promise<IdleBuild>,
  ) {
    eng.scene.add(this.zone.mesh);
  }

  onChange(f: () => void): () => void {
    this.subs.add(f);
    return () => void this.subs.delete(f);
  }
  private emit(): void {
    for (const f of this.subs) f();
  }

  get def(): MonsterDef {
    return this.bench.def;
  }

  /** Dựng kế hoạch một quái (một lần mỗi con), xem có đòn nào, dò vùng thật cho cả hai đòn. */
  async prepare(): Promise<ActionPlan> {
    if (this.plan) return this.plan;
    const plan = atkPlan(labEnemy(this.def, this.isBoss), await this.build());
    const a = new AtkSim(plan);
    a.spawn();
    this.can_ = { basic: a.can('basic'), special: a.can('special') };
    this.rest = { x: 0, z: a.standDist('basic') };
    for (const k of ['basic', 'special'] as const) this.zones.set(k, this.can_[k] ? probeZone(plan, k) : null);
    this.plan = plan;
    if (!this.can_[this.kind]) this.kind = this.can_.special ? 'special' : 'basic';
    return plan;
  }

  state(): StrikeState {
    return { running: this.running, kind: this.kind, t: this.cueAt < 0 ? -1 : this.clock - this.cueAt, result: this.result, can: { ...this.can_ }, error: this.error };
  }

  /** Có đang chiếm hàng soi (đang đánh hoặc vừa đánh xong, còn giữ cảnh). */
  get active(): boolean {
    return this.running || this.clock < this.holdUntil;
  }

  setKind(k: AtkKind): void {
    this.kind = k;
    this.emit();
  }

  /** Bấm "Đánh": dựng lượt sim mới, ép đòn `kind`. false nếu quái không có đòn đó. */
  async fire(kind: AtkKind = this.kind): Promise<boolean> {
    this.error = '';
    let plan: ActionPlan;
    try {
      plan = await this.prepare();
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
      this.emit();
      return false;
    }
    this.kind = kind;
    const a = new AtkSim(plan);
    if (!a.spawn() || !a.fire(kind)) {
      this.error = 'no-attack';
      this.emit();
      return false;
    }
    this.atk = a;
    this.clock = 0;
    this.stepT = 0;
    this.cueAt = -1;
    this.clipPlan = null;
    this.hazard = null;
    this.holdUntil = 0;
    this.running = true;
    this.dummyHit.reset();
    const zone = this.zones.get(kind) ?? null;
    this.result = { kind, cls: clsOf(a.foeEnt()?.enemy ?? {}), hit: null, dmg: -1, tele: null, teleSec: null, teleR: null, clip: null, zone, skewHit: null, skewTele: null };
    this.emit();
    return true;
  }

  /** Thôi: về idle, ẩn viền + hình nộm. */
  stop(): void {
    this.running = false;
    this.holdUntil = 0;
    this.clock = 0;
    this.atk = null;
    this.zone.hide();
    this.zoneNow = null;
    this.emit();
  }

  /** Điểm mô phỏng (hệ quái: quái ở gốc nhìn +z) → thế giới. */
  private world(sx: number, sz: number): { x: number; z: number } {
    const c = Math.cos(this.yaw);
    const s = Math.sin(this.yaw);
    return { x: this.home.x + sx * c + sz * s, z: this.home.z - sx * s + sz * c };
  }

  /** Vị trí + hướng của hình nộm gỗ (bia của mô phỏng); null khi không đánh. */
  dummy(): { x: number; z: number; fx: number; fz: number } | null {
    const a = this.atk;
    const p = this.active && a ? a.sim.ent(0) : null;
    const at = p ?? (this.showT > 0 ? this.rest : null);
    if (!at) return null;
    const w = this.world(at.x, at.z);
    const h = this.dummyHit;
    // rung ngang theo trục vuông góc hướng quái → hình nộm
    const sx = Math.cos(this.yaw) * h.shake * 0.4;
    const sz = -Math.sin(this.yaw) * h.shake * 0.4;
    return { x: w.x + h.kx + sx, z: w.z + h.kz + sz, fx: this.home.x, fz: this.home.z };
  }

  /** Vị trí hình nộm trên sàn (thế giới), null khi không hiện. */
  dummyAt(): { x: number; z: number } | null {
    const d = this.dummy();
    return d ? { x: d.x, z: d.z } : null;
  }

  /** Hiện hình nộm ở chỗ bia mặc định một lúc (thử cảm giác trúng đòn lên hình nộm khi không đánh). */
  showDummy(): void {
    this.showT = DUMMY_SHOW;
  }

  /** Clip + mốc ép lên hàng soi; null = để hàng soi tự chạy (idle). */
  drive(): MonDrive | null {
    const p = this.clipPlan;
    if (!this.active || !p || this.cueAt < 0) return null;
    const t = clipTimeAt(p, this.clock - this.cueAt);
    const dur = this.bench.lab.clipsOf('mon').find((c) => c.name === p.clip)?.dur ?? 0;
    return dur > 0 && t > dur + 0.25 ? null : { clip: p.clip, t: Math.min(t, dur || t) };
  }

  /**
   * Mỗi khung (dt phòng tập): đặt gốc, đẩy đồng hồ, bước mô phỏng 30 Hz, vạch báo của engine, đo vạch kín, phản ứng hình nộm, viền vùng.
   * `home` = gốc quái trên sàn; `yaw` = hướng ra đòn (quái quay về hình nộm).
   */
  tick(dt: number, home: { x: number; y: number; z: number }, yaw: number): void {
    this.home = home;
    this.yaw = yaw;
    this.dummyHit.update(dt);
    if (this.showT > 0) this.showT = Math.max(0, this.showT - dt);
    if (!this.active) {
      this.zone.hide();
      this.zoneNow = null;
      return;
    }
    const prev = this.clock;
    this.clock += dt;
    const a = this.atk;
    const r = this.result;
    if (this.running && a && r) {
      while (this.stepT + STEP <= this.clock + 1e-9) {
        this.stepT += STEP;
        const was = a.cueF;
        a.step();
        if (was < 0 && a.cueF >= 0) this.onCue(a, prev);
        if (r.dmg < 0 && a.dmgF >= 0) this.onDmg(a);
        if (a.cueF >= 0 && a.f - a.cueF > ACTION_HZ * 3) break;
      }
      // (c) vạch báo kín = lúc vùng báo của engine nổ (rời danh sách `vfx.hazards`)
      if (this.hazard && r.tele === null && !this.eng.vfx.hazards.includes(this.hazard as never)) {
        r.tele = this.clock - this.cueAt;
        r.skewTele = r.dmg >= 0 ? msOf(r.tele - r.dmg) : null;
        this.emit();
      }
      const done = r.dmg >= 0 && (r.teleSec === null || r.tele !== null);
      const late = this.cueAt >= 0 && this.clock - this.cueAt > 4;
      if (done || late) {
        this.running = false;
        this.holdUntil = this.clock + HOLD_AFTER;
        this.emit();
      }
    }
    // viền vùng thật: từ lúc ra đòn tới hết giữ cảnh
    const z = r?.zone;
    if (z && this.cueAt >= 0 && a) {
      const c = z.at === 'self' ? this.world(0, 0) : this.world(a.at.x, a.at.z);
      this.zone.set(c.x, home.y, c.z, z.r, z.arc, yaw);
      this.zoneNow = { x: c.x, z: c.z, r: z.r };
    } else {
      this.zone.hide();
      this.zoneNow = null;
    }
  }

  private onCue(a: AtkSim, frameStart: number): void {
    const r = this.result!;
    this.cueAt = this.stepT;
    const tele = a.tele;
    r.teleSec = tele?.sec ?? null;
    r.teleR = tele?.r ?? null;
    const names = new Set(this.bench.lab.clipsOf('mon').map((c) => c.name));
    this.clipPlan = gameClipPlan(r.cls, r.kind, this.bench.skin, tele?.sec ?? 0, (c) => names.has(c));
    r.clip = this.clipPlan;
    r.hit = this.clipPlan?.land ?? null;
    if (tele) {
      // đúng lời gọi của sân khấu chơi tay (`ActionStage.tele`): thời gian còn lại tính từ đồng hồ đầu khung (#C47), màu cảnh báo của địch
      const w = this.world(tele.x, tele.z);
      const left = foeMoveDelay(this.cueAt, tele.sec, frameStart);
      const boss = r.cls === 'boss';
      const v = this.eng.vfx;
      v.hazard(w.x, w.z, tele.r, left, 'spirit', (a.foe * 131 + a.f) | 0, 0, boss, false, undefined, boss ? 2 : 1, false, false);
      this.hazard = v.hazards[v.hazards.length - 1] ?? null;
    }
    this.emit();
  }

  private onDmg(a: AtkSim): void {
    const r = this.result!;
    r.dmg = a.dmgSec;
    r.skewHit = r.hit === null ? null : msOf(r.hit - r.dmg);
    // hình nộm trúng đòn: giật lùi theo hướng quái → hình nộm, rung (cùng `HitReact` của game; núm `mon.hitReact` áp ngay)
    const p = a.sim.ent(0);
    const d = p ? fwd(this.yaw) : { x: 0, z: 1 };
    this.dummyHit.react({ dirX: d.x, dirZ: d.z, heavy: r.kind === 'special', noStop: true });
    this.emit();
  }

  /** Thời điểm (giây sau cue) trên Thanh thời gian. */
  get t(): number {
    return this.cueAt < 0 ? 0 : this.clock - this.cueAt;
  }

  /** Tua (playhead): chỉ tua động tác của quái tới mốc `t` (giây sau cue) khi đã có kết quả; mô phỏng/vạch không chạy lại. */
  seek(t: number): void {
    // đang chạy mô phỏng thì không tua (đồng hồ bước 30 Hz đi theo đồng hồ phòng tập)
    if (this.cueAt < 0 || this.running) return;
    this.clock = this.cueAt + Math.max(0, t);
    this.holdUntil = Math.max(this.holdUntil, this.clock + HOLD_AFTER);
    this.emit();
  }

  dispose(): void {
    this.zone.dispose();
    this.subs.clear();
  }
}

// ------------------------------------------------------------ hàng track ----

const mk = (kind: DvMark['kind'], t: number, key: string): DvMark => ({ kind, t, src: 'data', key });

/**
 * Hàng Thanh thời gian của một lần đánh (thuần, test được; trục = giây sau cue ra đòn): clip như sân khấu hẹn (+ mốc trúng (a)), mô phỏng (tới khung
 * sát thương (b)), vạch báo (tới lúc kín (c), màu cảnh báo của địch) và dải vàng độ lệch (a)↔(b) như concept 4. `clipDur(clip)` = độ dài clip ở 1×.
 */
export function strikeRows(r: StrikeResult, clipDur: (clip: string) => number, now = 0): { dur: number; rows: DvTrackRow[] } {
  const rows: DvTrackRow[] = [];
  const p = r.clip;
  let end = Math.max(now, r.dmg, r.tele ?? 0, r.teleSec ?? 0, r.hit ?? 0);
  if (p) {
    const d = clipDur(p.clip);
    const len = d > 0 ? Math.max(0.05, (d - p.from) / p.rate) : Math.max(0.05, (r.hit ?? 0.5) - p.wait);
    end = Math.max(end, p.wait + len);
    rows.push({
      key: 'atk:clip',
      label: tr('dienvo.mon.atk.row_clip', { clip: p.clip, move: tr(`dienvo.mon.atk.move.${p.move}`), rate: p.rate.toFixed(2).replace('.', ',') }) + (r.hit === null ? ` · ${tr('dienvo.mon.no_marks')}` : ''),
      t0: p.wait,
      dur: len,
      tone: 'gold',
      marks: r.hit === null ? [] : [mk('hit', r.hit, 'atk:clip:hit')],
    });
  }
  rows.push({
    key: 'atk:sim',
    label: tr('dienvo.mon.atk.row_sim'),
    t0: 0,
    dur: Math.max(0.05, r.dmg >= 0 ? r.dmg : now),
    tone: 'ink',
    marks: r.dmg >= 0 ? [mk('dmg', r.dmg, 'atk:sim:dmg')] : [],
  });
  if (r.teleSec !== null) {
    const c = r.tele ?? r.teleSec;
    rows.push({ key: 'atk:tele', label: tr('dienvo.mon.atk.row_tele', { r: (r.teleR ?? 0).toFixed(2).replace('.', ',') }), t0: 0, dur: Math.max(0.05, c), tone: 'warn', marks: [mk('tele', c, 'atk:tele:c')] });
  }
  if (r.hit !== null && r.dmg >= 0) {
    const a = Math.min(r.hit, r.dmg);
    const b = Math.max(r.hit, r.dmg);
    rows.push({
      key: 'atk:skew',
      label: tr('dienvo.mon.atk.row_skew', { ms: fmtSkew(r.skewHit ?? msOf(r.hit - r.dmg)) }),
      t0: a,
      dur: Math.max(0.01, b - a),
      tone: 'skew',
      marks: [mk('hit', r.hit, 'atk:skew:a'), mk('dmg', r.dmg, 'atk:skew:b')],
    });
  }
  return { dur: Math.max(0.5, Math.ceil((end + 0.25) * 10) / 10), rows };
}

/** Lệch ms có dấu (+ = clip trúng SAU sát thương). */
export const fmtSkew = (ms: number): string => `${ms > 0 ? '+' : ms < 0 ? '−' : '±'}${Math.abs(ms)} ms`;
