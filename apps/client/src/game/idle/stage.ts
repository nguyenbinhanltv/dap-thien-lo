// Sân khấu trận idle trên Đài Thí Luyện (`?game=idle&room=v2`). Nối `ReplayPlayer` + `Director` vào engine HIỆN CÓ bằng cách
// tổng hợp đúng các thông điệp mà server vẫn gửi (`FxMsg`, `DmgMsg`) và một `WorldView` giả cho `EntityManager`:
// nhờ vậy clip chiêu, VFX timeline, SFX, số sát thương, hit-stop, rung camera, cái chết quái… dùng nguyên đường ống cũ.
// CHỈ là lớp hình ở máy mình: không gửi gì lên server, không đổi dữ liệu nhân vật, kết quả trận không do đây quyết.
import { MONSTER, SKILLS, METHOD_SKILLS, t } from '@dtl/content';
import { MS_CHASE, MS_DEAD, MS_IDLE, PF_DEAD, type DmgMsg, type FxMsg } from '@dtl/shared';
import { groundAt } from '../../base/levelCtx';
import type { MState, PState, WorldView } from '../entities/entities';
import type { Game } from '../engine';
import { applyDmgMsg } from './bridge';
import { cameraPosition, Director, type DirectorPose, type Subject } from './director';
import type { IdleRun } from './mock';
import { ReplayPlayer, type Cue, type ReplaySpeed, type StageEnt } from './replay';
import { StageOverlay, projectPx, type BarItem } from './overlay';
import { allyHome } from './stageLayout';

import * as THREE from 'three/webgpu';

const _top = new THREE.Vector3();

const PSTATE_KEYS = [
  'name', 'x', 'y', 'z', 'yaw', 'vy', 'gr', 'fl', 'lv', 'hp', 'mhp', 'mp', 'mmp', 'seq', 'wp', 'wg', 'g', 'dye', 'hr', 'sn', 'sk', 'sa', 'dye3', 'art', 'mt', 'mk', 'hh',
] as const;

/** Nghỉ giữa hai trận khi chạy liên tục (giây thật). */
const GAP_SEC = 1.6;

const SKILL_FX = new Map<string, string>();
for (const s of [...SKILLS, ...METHOD_SKILLS]) SKILL_FX.set(s.id, s.fx);

/** Bậc đòn của phát lại → `tr` của DmgMsg (0 nhẹ, 1 vừa, 2 nặng, 3 chiêu cuối). */
const TR = { 0: 1, 1: 2, 2: 3 } as const;

export interface IdleStatus {
  wave: number;
  time: number;
  speed: ReplaySpeed;
  ended: boolean;
  winner: string;
  hp: number;
  mhp: number;
  label: string;
  closing: boolean;
}

/**
 * Điểm cắm cho API ánh xạ sự kiện trận → clip chiến đấu v4 (worker -337: victory, enter_arena, cast_*, ult_*, stunned_loop, knockdown, get_up, fist_*).
 * `onCue` trả true = đã tự phát hình cho cue này (bỏ qua ánh xạ clip cũ qua FxMsg); false = dùng đường cũ. Damage/số/hit-stop vẫn đi `DmgMsg`.
 */
export interface StageClipApi {
  onCue(cue: Cue, ctx: { eng: Game; ent(idx: number): StageEnt | undefined; monId(idx: number): string; combo: number }): boolean;
}

export class IdleStage {
  /** Gán khi API clip của -337 sẵn sàng; null = chỉ dùng clip cũ. */
  clips: StageClipApi | null = null;
  readonly view: WorldView = { level: '', players: new Map(), monsters: new Map(), nodes: new Map() };
  pose: DirectorPose;
  player: ReplayPlayer;
  readonly director: Director;
  speed: ReplaySpeed = 1;
  /** Chạy liên tục: hết trận thì đợi `GAP_SEC` rồi xin trận kế. */
  loop = true;
  /** Xin trận kế (mặc định: trận thử cục bộ cùng Ải, đổi seed). Server P4 sẽ thay hàm này. */
  next: ((prev: IdleRun) => Promise<IdleRun>) | null = null;
  private readonly ov: StageOverlay;
  private combo = 0;
  private gap = 0;
  private pending: Promise<IdleRun> | null = null;
  private readonly onKey = (e: KeyboardEvent): void => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '1') this.setSpeed(1);
    else if (e.key === '2') this.setSpeed(2);
    else if (e.key === '4') this.setSpeed(4);
  };

  constructor(
    private readonly eng: Game,
    private run: IdleRun,
  ) {
    const home = allyHome(run.kind, 0);
    this.director = new Director(undefined, home);
    this.pose = this.director.pose;
    this.player = new ReplayPlayer(run.result.events, run.cfg);
    window.addEventListener('keydown', this.onKey);
    this.ov = new StageOverlay(eng.stage);
    // số sát thương to hơn trên sân khấu trận (CSS `.dmg-layer.idle` ở ui/idle/idle.css)
    eng.stage.querySelector('.dmg-layer')?.classList.add('idle');
    if (import.meta.env.DEV) (window as unknown as { __idle?: unknown }).__idle = this;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
    this.ov.dispose();
    this.eng.stage.querySelector('.dmg-layer')?.classList.remove('idle');
  }

  setSpeed(s: ReplaySpeed): void {
    this.speed = s;
    this.player.speed = s;
  }

  status(): IdleStatus {
    const a = this.player.ent(0);
    return {
      wave: this.player.wave,
      time: this.player.time,
      speed: this.speed,
      ended: this.player.ended,
      winner: this.player.winner,
      hp: a?.hp ?? 0,
      mhp: a?.mhp ?? 1,
      label: this.run.label,
      closing: this.director.closing,
    };
  }

  /** Bỏ qua phần còn lại của trận (nút "Bỏ qua"): cue còn lại bắn một loạt, thực thể về trạng thái cuối. */
  skip(): void {
    for (const c of this.player.skipToEnd()) this.dispatch(c);
  }

  /** Đổi sang trận mới (từ server hoặc mock). */
  start(run: IdleRun): void {
    this.run = run;
    this.player = new ReplayPlayer(run.result.events, run.cfg);
    this.player.speed = this.speed;
    this.combo = 0;
    this.gap = 0;
    this.view.monsters.clear();
    this.ov.hideBanner();
  }

  /** Mỗi khung (gọi trước `ents.update`). `dt` là giây thật. */
  update(dt: number): void {
    for (const c of this.player.advance(dt)) this.dispatch(c);
    if (this.player.ended && this.loop && !this.pending) {
      this.gap += dt;
      if (this.gap >= GAP_SEC) this.requestNext();
    }
    this.buildView();
    const subs: Subject[] = [];
    for (const e of this.player.ents) {
      if (!e.visible || (!e.alive && e.deadFor > 0.4)) continue;
      subs.push({ x: e.x, z: e.z, w: e.side === 'A' ? 1.2 : e.boss ? 2.6 : 1, ...(e.boss ? { r: 5.5 } : {}) });
    }
    this.pose = this.director.update(dt, subs);
    this.updateBars();
  }

  /** Thanh máu trên đầu: phe ta + địch còn sống. Chiếu bằng camera khung trước (lệch ≤ 1 khung). */
  private updateBars(): void {
    const eng = this.eng;
    const w = eng.stage.clientWidth;
    const h = eng.stage.clientHeight;
    const items: BarItem[] = [];
    for (const e of this.player.ents) {
      if (!e.visible || !e.alive || e.moving > 0) continue;
      const id = this.monId(e.idx);
      // phe ta: đỉnh đầu theo độ cao nhân vật (topOf của người chơi nằm trên cả bảng tên); địch: topOf
      if (e.side === 'A') _top.set(e.x, groundAt(e.x, e.z) + 2.15, e.z);
      else if (!eng.ents.topOf(id, _top)) continue;
      const p = projectPx(_top, eng.camera, w, h);
      if (!p) continue;
      items.push({ key: id, x: p.x, y: p.y - 4, frac: e.mhp > 0 ? e.hp / e.mhp : 0, side: e.side, boss: e.boss });
    }
    this.ov.setBars(items);
  }

  private requestNext(): void {
    const prev = this.run;
    const fn = this.next ?? (async (p: IdleRun) => (await import('./mock')).mockRun({ boss: p.kind === 'boss', seed: (p.result.ticks % 9973) + 7 }));
    this.pending = fn(prev)
      .then((r) => this.start(r))
      .catch(() => {
        this.loop = false;
      })
      .finally(() => {
        this.pending = null;
      }) as unknown as Promise<IdleRun>;
  }

  /** Đặt người chơi của mình (mô hình + vị trí vẽ) vào chỗ của phe ta. Gọi ngay sau khi engine tính `renderPos`. */
  syncLocal(): void {
    const a = this.player.ent(0);
    if (!a) return;
    const y = groundAt(a.x, a.z);
    this.eng.renderPos.set(a.x, y, a.z);
    this.eng.facing = a.yaw;
    this.eng.speed = 0;
  }

  /** Vị trí camera cho `updateCamera`. */
  camera(): { x: number; y: number; z: number; tx: number; ty: number; tz: number } {
    // Độ cao điểm nhìn lấy theo mặt đất ở đó (phòng không nằm ở y = 0).
    const p = { ...this.pose, ty: groundAt(this.pose.tx, this.pose.tz) + 1.2 };
    const c = cameraPosition(p);
    return { ...c, tx: p.tx, ty: p.ty, tz: p.tz };
  }

  private monId(idx: number): string {
    return idx === 0 ? this.eng.sid : `i${idx}`;
  }

  private buildView(): void {
    const me = this.eng.me();
    const a = this.player.ent(0);
    if (me && a) {
      let ps = this.view.players.get(this.eng.sid);
      if (!ps) {
        ps = {} as PState;
        this.view.players.set(this.eng.sid, ps);
      }
      const src = me as unknown as Record<string, unknown>;
      const dst = ps as unknown as Record<string, unknown>;
      for (const k of PSTATE_KEYS) dst[k] = src[k];
      ps.x = a.x;
      ps.z = a.z;
      ps.y = groundAt(a.x, a.z);
      ps.yaw = a.yaw;
      ps.hp = Math.max(0, Math.round(a.hp));
      ps.mhp = Math.round(a.mhp);
      ps.fl = a.alive ? 0 : PF_DEAD;
    }
    const seen = new Set<string>();
    for (const e of this.player.ents) {
      if (e.side !== 'B' || !e.visible || !MONSTER.get(e.id)) continue;
      const id = this.monId(e.idx);
      seen.add(id);
      let m = this.view.monsters.get(id);
      if (!m) {
        m = { t: e.id, x: e.x, y: groundAt(e.x, e.z), z: e.z, yaw: e.yaw, hp: e.hp, mhp: e.mhp, lv: 1, st: MS_IDLE } as MState;
        this.view.monsters.set(id, m);
      }
      m.x = e.x;
      m.z = e.z;
      m.y = groundAt(e.x, e.z);
      m.yaw = e.yaw;
      m.hp = Math.max(0, Math.round(e.hp));
      m.mhp = Math.round(e.mhp);
      m.st = !e.alive ? MS_DEAD : e.moving > 0 ? MS_CHASE : MS_IDLE;
    }
    for (const id of [...this.view.monsters.keys()]) if (!seen.has(id)) this.view.monsters.delete(id);
  }

  private dispatch(c: Cue): void {
    const eng = this.eng;
    const ent = (i: number) => this.player.ent(i);
    const handled = this.clips?.onCue(c, { eng, ent, monId: (i) => this.monId(i), combo: this.combo }) ?? false;
    if (handled && c.k !== 'hit') return;
    switch (c.k) {
      case 'spawn': {
        const e = ent(c.idx);
        if (e?.boss) {
          this.director.closeup('boss', e);
          this.ov.show(t('idle.banner.boss'), 'boss');
        }
        break;
      }
      case 'wave':
        this.director.wavePull();
        if (this.player.waveCount > 1 || c.n > 1) this.ov.show(t('idle.banner.wave', { n: c.n, max: this.player.waveCount }), 'wave');
        break;
      case 'end':
        this.ov.show(t(c.winner === 'A' ? 'idle.banner.win' : c.winner === 'timeout' ? 'idle.banner.timeout' : 'idle.banner.lose'), c.winner === 'A' ? 'win' : 'lose');
        break;
      case 'cast': {
        const s = ent(c.idx);
        if (!s) break;
        if (s.side === 'A') {
          const fx = SKILL_FX.get(c.skill);
          if (fx) this.fx({ t: fx, src: eng.sid, dst: this.monId(c.target), s: c.skill, n: 0 });
          this.combo = 0;
          const p = { x: s.x, z: s.z };
          this.director.onCue(c, () => p, this.run.cfg.ultIds);
        } else this.fx({ t: 'bite', src: this.monId(c.idx), dst: eng.sid });
        break;
      }
      case 'hit': {
        const toMe = c.dst === 0;
        if (handled) {
          // clip do API -337 phát; chỉ còn tin sát thương
        } else if (!toMe && !c.skill && c.src === 0) {
          // đòn thường của mình: động tác theo chuỗi 3 đòn rồi mới tới số sát thương
          const basic = SKILL_FX.get('skl_phi_kiem') ?? 'sword';
          this.fx({ t: basic, src: eng.sid, dst: this.monId(c.dst), n: this.combo % 3, s: 'skl_phi_kiem' });
          this.combo++;
        } else if (c.src !== 0) {
          this.fx({ t: 'bite', src: this.monId(c.src), dst: eng.sid });
        }
        const m: DmgMsg = {
          dst: this.monId(c.dst),
          n: c.v,
          src: this.monId(c.src),
          ...(c.crit ? { crit: true } : {}),
          ...(c.tier > 0 ? { hv: true } : {}),
          tr: TR[c.tier],
        };
        applyDmgMsg(eng, m);
        // nảy camera nhẹ khi ta đánh trúng đòn nặng (không rung/xoay; x4 giảm một nửa)
        if (c.src === 0 && c.tier > 0) this.director.punch((c.tier === 2 ? 1.5 : 0.7) * (this.speed === 4 ? 0.5 : 1));
        break;
      }
      case 'heal':
        applyDmgMsg(eng, { dst: this.monId(c.idx), n: c.v, heal: true });
        break;
      case 'death': {
        const e = ent(c.idx);
        if (e?.boss) this.director.closeup('bossDeath', e);
        break;
      }
      default:
        break;
    }
  }

  private fx(m: FxMsg): void {
    this.eng.onFx(m);
  }
}
