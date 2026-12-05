// Đòn của quái trong Diễn Võ Trường (DV2-4b, mô-đun Quái): chạy `ActionSim` THẬT ở client (chỉ phòng tập, không server, không đổi packages/shared)
// với một kế hoạch một quái + người chơi đứng yên làm bia, ép quái ra đòn đang chọn (đòn thường / đặc chiêu) rồi đọc:
//   - thời điểm sim gây sát thương (giây sau cue ra đòn), vạch báo (cue `tele`: tâm, bán kính, thời gian đầy);
//   - vùng sát thương THẬT: dò bằng chính mô phỏng (đặt bia ở khoảng cách / góc khác nhau sau cue, xem đòn có trúng không), không chép hằng số
//     riêng của sim (`ENEMY_MELEE`, `TELE_R`… không export);
//   - khung trúng của clip theo đúng cách sân khấu chơi tay hẹn động tác (`actionStage.ts`: `bossMove('strike'|'slam', trễ)` qua `moveTiming`,
//     quái thường `attack()` 1× ngay lúc cue).
// Hàm ở đây thuần / chạy không cần GPU (test được); lớp vẽ ở monStrike.ts.
import {
  ACTION_HZ,
  ActionSim,
  idleEnemyFrom,
  makeActionPlan,
  type ActionCue,
  type ActionPlan,
  type IdleBossRules,
  type IdleBuild,
  type IdleEnemy,
  type MonsterDef,
} from '@dtl/shared';
import { movesOf, type MonsterSkin } from '../character/monsterSkins';
import { moveTiming } from '../character/skinned';
import { BOSS_SWING_SEC } from '../action/bossWind';

export type AtkKind = 'basic' | 'special';
export const ATK_KINDS: readonly AtkKind[] = ['basic', 'special'];
/** Hạng thân của quái trong mô phỏng (`size` của `ActionSim`): quyết tầm đánh, bán kính vạch báo, cách sân khấu hẹn động tác. */
export type FoeCls = 'mon' | 'elite' | 'boss';

export const clsOf = (e: Pick<IdleEnemy, 'boss' | 'elite'>): FoeCls => (e.boss ? 'boss' : e.elite ? 'elite' : 'mon');

/** Ngưỡng lệch (ms) giữa khung trúng của clip và khung sát thương của sim bị gắn cờ ở bảng duyệt. */
export const HIT_SKEW_MS = 50;

const s2f = (s: number): number => Math.round(s * ACTION_HZ);

/** Phần nội bộ của `ActionSim` phòng tập chạm tới (trường `protected/private` của TypeScript vẫn có ở runtime). Game thật không bao giờ gọi. */
interface GutEnt {
  idx: number;
  x: number;
  z: number;
  yaw: number;
  r: number;
  hp: number;
  hpMax: number;
  alive: boolean;
  visible: boolean;
  busyUntil: number;
  nextBasicAt: number;
  specialReadyAt: number;
  skillBusyUntil: number;
  shield: number;
  reflect: number;
  melee: number;
  enemy?: IdleEnemy;
}
interface AtkGuts {
  player: GutEnt;
  ents_: GutEnt[];
  f: number;
}
const guts = (sim: ActionSim): AtkGuts => sim as unknown as AtkGuts;

/** Quái của monsters.json → kẻ địch của mô phỏng (chỉ số không ảnh hưởng thời điểm/vùng; cấp 10 cho gọn). `boss` = mục Ải Chủ (`ac_*`). */
export function labEnemy(def: MonsterDef, boss = false): IdleEnemy {
  const e = idleEnemyFrom(def, 10, 1, 1.1, 1);
  if (boss) e.boss = true;
  return e;
}

/** Build tham chiếu của bia trong mô phỏng đòn (chỉ số không ảnh hưởng thời điểm / vùng; nạp muộn: gói build idle chỉ cần khi bấm). */
export const refTargetBuild = (): Promise<IdleBuild> => import('@dtl/content/idle-build').then((ib) => ib.refBuild('kiem_tu', 20, { q: 2, plus: 0, bpLevel: 1 }));

/** Luật Ải Chủ rỗng (không cơ chế, không cuồng nộ trong lúc thử). */
const NO_RULES: IdleBossRules = { enrageSec: 3600, enrageRamp: 0, mechanics: [] };

/** Kế hoạch một trận thử: một quái (đúng MỘT con, không nhân bầy), sân rộng, trần giờ dài. */
export function atkPlan(enemy: IdleEnemy, build: IdleBuild): ActionPlan {
  const { companion: _c, ...b } = build;
  const plan = makeActionPlan({
    seed: 7,
    mode: enemy.boss ? 'boss' : 'farm',
    stage: 'dienvo',
    tier: 1,
    build: b,
    waves: [{ groups: [{ enemy: { ...enemy, hp: 1e9 }, count: 1, row: 'front', arriveSec: 0 }] }],
    ...(enemy.boss ? { boss: NO_RULES } : {}),
    marks: [],
    arena: { cx: 0, cz: 0, half: 60 },
    maxSec: 600,
  });
  // `makeActionPlan` nhân quái thường lên bầy (`HORDE_MUL`): phòng thử chỉ cần một con
  for (const w of plan.waves) for (const g of w.groups) g.count = 1;
  return plan;
}

/** Bia đứng yên: giữ máu đầy, không đánh, không ra chiêu, không khiên/phản đòn (để mọi đòn của quái hiện cue `hit` đủ). */
function passive(g: AtkGuts): void {
  const p = g.player;
  p.hp = p.hpMax;
  p.nextBasicAt = 1e9;
  p.skillBusyUntil = 1e9;
  p.shield = 0;
  p.reflect = 0;
  for (const e of g.ents_) if (e !== p && e.alive) e.hp = e.hpMax;
}

/** Cue ra đòn của quái `foe` (cast `basic`/`special`). */
const isCue = (c: ActionCue, foe: number): boolean => c.k === 'cast' && c.idx === foe && (c.skill === 'basic' || c.skill === 'special');
/** Đòn của quái trúng bia (không phải phản đòn). */
const isDmg = (c: ActionCue, foe: number): boolean => c.k === 'hit' && c.src === foe && c.dst === 0 && c.skill !== 'reflect';

/**
 * Một lượt thử trên `ActionSim` thật: dựng, chờ quái vào sân, đặt quái ở gốc (0, 0) nhìn +z và bia trước mặt, ép đòn `kind`. Sau `fire()` gọi `step()`
 * từng bước 30 Hz; `move()` dời bia (dò vùng). Chỉ đọc/ghi trường nội bộ qua `AtkGuts`; luật mô phỏng không đổi.
 */
export class AtkSim {
  readonly sim: ActionSim;
  /** idx của quái trong mô phỏng (−1 = chưa vào sân). */
  foe = -1;
  /** Bước (`f`) phát cue ra đòn / bước sát thương (−1 = chưa có). */
  cueF = -1;
  dmgF = -1;
  tele: { x: number; z: number; r: number; sec: number } | null = null;
  /** Vị trí bia lúc ra đòn (tâm vùng của đặc chiêu). */
  at = { x: 0, z: 0 };

  constructor(plan: ActionPlan) {
    this.sim = new ActionSim(plan);
  }

  get f(): number {
    return guts(this.sim).f;
  }

  /** Quái trong mô phỏng (đọc). */
  foeEnt(): GutEnt | null {
    return this.foe >= 0 ? (guts(this.sim).ents_[this.foe] ?? null) : null;
  }

  /** Chạy tới khi quái vào sân (tối đa 3 s mô phỏng). */
  spawn(): boolean {
    const g = guts(this.sim);
    for (let i = 0; i < ACTION_HZ * 3 && this.foe < 0; i++) {
      passive(g);
      this.sim.step(1 / ACTION_HZ, { mx: 0, mz: 0, cast: -1, auto: false });
      const e = g.ents_.find((x) => x !== g.player && x.visible && x.alive);
      if (e) this.foe = e.idx;
    }
    return this.foe >= 0;
  }

  /** Quái có đòn `kind` không (đặc chiêu: `enemy.special`; mọi đòn cần `atk > 0`). */
  can(kind: AtkKind): boolean {
    const e = this.foeEnt();
    const en = e?.enemy;
    if (!en || en.atk <= 0) return false;
    return kind === 'basic' || !!en.special;
  }

  /** Khoảng cách tâm–tâm mặc định của bia khi ra đòn: đòn thường = nửa tầm đánh gần, đặc chiêu = 3 m giữa hai mép thân (trong tầm 7 m). */
  standDist(kind: AtkKind): number {
    const e = this.foeEnt();
    const p = guts(this.sim).player;
    if (!e) return 2;
    return e.r + p.r + (kind === 'basic' ? e.melee * 0.5 : 3);
  }

  /** Đặt quái ở gốc nhìn +z, bia ở (0, `dist`) và ép đòn `kind` sẵn sàng ở bước kế. */
  fire(kind: AtkKind, dist = this.standDist(kind)): boolean {
    const g = guts(this.sim);
    const e = this.foeEnt();
    if (!e || !this.can(kind)) return false;
    e.x = 0;
    e.z = 0;
    e.yaw = 0;
    e.busyUntil = 0;
    g.player.x = 0;
    g.player.z = dist;
    if (kind === 'basic') {
      e.specialReadyAt = 1e9;
      e.nextBasicAt = g.f;
    } else {
      e.specialReadyAt = 0;
      e.nextBasicAt = 1e9;
    }
    this.cueF = this.dmgF = -1;
    this.tele = null;
    return true;
  }

  /** Dời bia tới (x, z) (dò vùng: sau cue, trước khung sát thương). */
  move(x: number, z: number): void {
    const p = guts(this.sim).player;
    p.x = x;
    p.z = z;
  }

  /** Một bước 30 Hz; ghi mốc cue / sát thương / vạch báo. Trả cue của bước. */
  step(): ActionCue[] {
    const g = guts(this.sim);
    passive(g);
    const f = g.f;
    const cues = this.sim.step(1 / ACTION_HZ, { mx: 0, mz: 0, cast: -1, auto: false });
    for (const c of cues) {
      if (this.cueF < 0 && isCue(c, this.foe)) {
        this.cueF = f;
        this.at = { x: g.player.x, z: g.player.z };
        // chỉ đo MỘT đòn: khóa đòn kế (trượt thì quái đuổi theo đánh tiếp, cú sau sẽ bị tính nhầm là trúng)
        const e = this.foeEnt();
        if (e) {
          e.nextBasicAt = 1e9;
          e.specialReadyAt = 1e9;
        }
      } else if (c.k === 'tele' && c.src === this.foe && !this.tele) this.tele = { x: c.x, z: c.z, r: c.r, sec: c.sec };
      else if (this.cueF >= 0 && this.dmgF < 0 && isDmg(c, this.foe)) this.dmgF = f;
    }
    if (this.cueF >= 0) passive(g);
    return cues;
  }

  /** Giây từ cue ra đòn tới khung sát thương (−1 = chưa trúng). */
  get dmgSec(): number {
    return this.cueF >= 0 && this.dmgF >= 0 ? (this.dmgF - this.cueF) / ACTION_HZ : -1;
  }
}

/** Tối đa số bước chờ một đòn (cue + sát thương). */
const MAX_WAIT_F = ACTION_HZ * 3;

/** Lượt thử không vẽ: ra đòn `kind` và chạy tới khi trúng (hoặc hết giờ). Trả lượt (đọc `cueF`, `dmgF`, `tele`) hoặc null nếu quái không có đòn đó. */
export function runAtk(plan: ActionPlan, kind: AtkKind, probe?: (a: AtkSim) => void): AtkSim | null {
  const a = new AtkSim(plan);
  if (!a.spawn() || !a.fire(kind)) return null;
  for (let i = 0; i < MAX_WAIT_F; i++) {
    a.step();
    if (a.cueF >= 0 && probe && a.f === a.cueF + 1) probe(a);
    if (a.dmgF >= 0 || (a.cueF >= 0 && a.f - a.cueF > MAX_WAIT_F)) break;
  }
  return a;
}

/** Vùng sát thương thật của một đòn: tâm (`self` = quanh quái, `target` = chỗ bia đứng lúc ra đòn), bán kính cho TÂM bia (m), góc mở (rad; 2π = tròn). */
export interface AtkZone {
  at: 'self' | 'target';
  r: number;
  arc: number;
}

/** Trúng không khi bia ở (dx, dz) so với tâm vùng (hệ của quái lúc ra đòn: quái nhìn +z), dời ngay sau cue. */
function hitsAt(plan: ActionPlan, kind: AtkKind, at: 'self' | 'target', dx: number, dz: number): boolean {
  const a = runAtk(plan, kind, (s) => {
    const c = at === 'self' ? { x: 0, z: 0 } : s.at;
    s.move(c.x + dx, c.z + dz);
  });
  return !!a && a.dmgF >= 0;
}

/**
 * Dò vùng sát thương bằng chính mô phỏng: tâm (đòn thường thử quanh quái, đặc chiêu quanh chỗ bia), bán kính bằng chia đôi theo hướng chính diện
 * (độ phân giải ~5 mm), góc mở bằng thử 8 hướng ở 90 % bán kính (hướng nào trượt thì chia đôi góc). Mỗi lần thử là một lượt sim mới (vài chục bước).
 */
export function probeZone(plan: ActionPlan, kind: AtkKind): AtkZone | null {
  const base = runAtk(plan, kind);
  if (!base || base.dmgF < 0) return null;
  const foe = base.foeEnt();
  const pr = guts(base.sim).player.r;
  // đòn thường: tầm tính từ quái (bia sát thân vẫn trúng); đặc chiêu: vùng đặt ở chỗ bia lúc ra đòn
  const at: AtkZone['at'] = kind === 'special' ? 'target' : 'self';
  const inner = at === 'self' ? (foe?.r ?? 0.5) + pr + 0.02 : 0;
  if (!hitsAt(plan, kind, at, 0, Math.max(inner, 0.001))) return null;
  let lo = Math.max(inner, 0.001);
  let hi = 20;
  if (hitsAt(plan, kind, at, 0, hi)) return { at, r: hi, arc: Math.PI * 2 };
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    if (hitsAt(plan, kind, at, 0, mid)) lo = mid;
    else hi = mid;
  }
  const r = Math.round(((lo + hi) / 2) * 1000) / 1000;
  // góc: thử 8 hướng ở 90 % bán kính; trượt hướng nào thì vùng không tròn: chia đôi nửa góc mở
  const test = Math.max(inner, r * 0.9);
  const ok = (ang: number): boolean => hitsAt(plan, kind, at, Math.sin(ang) * test, Math.cos(ang) * test);
  let full = true;
  for (let k = 1; k < 8 && full; k++) if (!ok((k / 8) * Math.PI * 2)) full = false;
  if (full) return { at, r, arc: Math.PI * 2 };
  let a0 = 0;
  let a1 = Math.PI;
  for (let i = 0; i < 10; i++) {
    const mid = (a0 + a1) / 2;
    if (ok(mid)) a0 = mid;
    else a1 = mid;
  }
  return { at, r, arc: Math.round((a0 + a1) * 1000) / 1000 };
}

// ------------------------------------------------- khung trúng của clip như sân khấu chơi tay hẹn ----

/** Cách sân khấu chơi tay phát động tác của đòn: đòn lớn hẹn (`bossMove`) hay cú `attack()` 1× ngay lúc cue. */
export type ClipMove = 'strike' | 'slam' | 'attack';

export interface ClipPlan {
  move: ClipMove;
  clip: string;
  /** Khung trúng của clip (giây trong clip ở 1×); null = dữ liệu không có mốc trúng cho clip này. */
  impact: number | null;
  /** Nhịp phát, chờ trước khi vào clip (giây), điểm vào clip (giây trong clip). */
  rate: number;
  wait: number;
  from: number;
  /** Khung trúng rơi vào bao lâu sau cue (giây thật); null khi không có mốc trúng. */
  land: number | null;
}

/** Cú `attack()` 1× ngay lúc cue (quái thường; tinh anh/Ải Chủ khi thiếu clip đòn lớn). Khung trúng = mốc `strike` nếu clip đó là clip `attack`. */
function oneX(skin: MonsterSkin | null): ClipPlan | null {
  const clip = skin?.clips.attack;
  if (!skin || !clip) return null;
  const st = movesOf(skin)?.strike;
  const impact = st && st.clip === clip ? st.impact : null;
  return { move: 'attack', clip, impact, rate: 1, wait: 0, from: 0, land: impact };
}

function moved(move: 'strike' | 'slam', clip: string, impact: number, delay: number, late: boolean): ClipPlan {
  const m = moveTiming(impact, delay, late);
  return { move, clip, impact, rate: m.rate, wait: m.wait, from: m.from, land: m.wait + (impact - m.from) / m.rate };
}

/**
 * Động tác sân khấu chơi tay phát cho đòn `kind` của quái hạng `cls` (sao y `ActionStage`, #C41/#C47):
 *   - đòn thường: Ải Chủ / tinh anh `bossMove('strike', ${BOSS_SWING_SEC} s)` (late), không có `strike` thì `attack()` 1×; quái thường `attack()` 1×;
 *   - đặc chiêu: Ải Chủ `bossMove('slam', vạch)` (không late), thiếu thì `attack()` 1× (cue `cast` → FX `bite`); tinh anh `slam`, không có thì
 *     `strike` (late); quái thường `attack()` 1×.
 * `teleSec` = thời gian vạch báo của cue `tele` (đặc chiêu). Clip không có trong model (`has` trả false) thì sân khấu bỏ đòn lớn → `attack()` 1×.
 */
export function gameClipPlan(cls: FoeCls, kind: AtkKind, skin: MonsterSkin | null, teleSec: number, has: (clip: string) => boolean = () => true): ClipPlan | null {
  const mv = skin ? (movesOf(skin) ?? {}) : {};
  const st = mv.strike && has(mv.strike.clip) ? mv.strike : undefined;
  const sl = mv.slam && has(mv.slam.clip) ? mv.slam : undefined;
  if (kind === 'basic') {
    if (cls !== 'mon' && st) return moved('strike', st.clip, st.impact, BOSS_SWING_SEC, true);
    return oneX(skin);
  }
  if (cls === 'boss') return sl ? moved('slam', sl.clip, sl.impact, teleSec, false) : oneX(skin);
  if (cls === 'elite') {
    if (sl) return moved('slam', sl.clip, sl.impact, teleSec, false);
    if (st) return moved('strike', st.clip, st.impact, teleSec, true);
  }
  return oneX(skin);
}

/** Giờ của clip (giây trong clip) ở `t` giây sau cue theo kế hoạch `p`: trước khi vào clip = điểm vào. */
export function clipTimeAt(p: Pick<ClipPlan, 'rate' | 'wait' | 'from'>, t: number): number {
  return t <= p.wait ? p.from : p.from + (t - p.wait) * p.rate;
}

// ------------------------------------------------------------- số đo một đòn ----

/** Kết quả đo một đòn (giây sau cue ra đòn; ms lệch = a − b, c − b). */
export interface AtkMeasure {
  kind: AtkKind;
  cls: FoeCls;
  /** (b) khung sát thương của sim. */
  dmg: number;
  /** (c) vạch báo kín (đầy) — chỉ đặc chiêu (cue `tele`); null khi đòn không có vạch. */
  tele: number | null;
  teleR: number | null;
  /** (a) khung trúng của clip như sân khấu hẹn; null khi không có mốc. */
  hit: number | null;
  clip: ClipPlan | null;
  zone: AtkZone | null;
  /** Lệch (ms): clip − sát thương, vạch − sát thương. */
  skewHit: number | null;
  skewTele: number | null;
}

const ms = (s: number): number => Math.round(s * 1000);

/**
 * Đo một đòn không vẽ (bảng duyệt "Chạy tất cả quái", test): chạy sim, lấy (b) + vạch báo, tính (a) theo `gameClipPlan`, (c) = thời gian vạch
 * (`vfx.hazard` đầy đúng sau `sec`, sân khấu truyền `foeMoveDelay(at, sec)` = `sec` khi khung trùng bước). `zone` = dò vùng (tắt được cho nhanh).
 */
export function measureAtk(plan: ActionPlan, kind: AtkKind, skin: MonsterSkin | null, has?: (clip: string) => boolean, o: { zone?: boolean } = {}): AtkMeasure | null {
  const a = runAtk(plan, kind);
  if (!a || a.dmgF < 0) return null;
  const en = a.foeEnt()?.enemy;
  const cls = clsOf(en ?? {});
  const dmg = a.dmgSec;
  const tele = a.tele ? a.tele.sec : null;
  const clip = gameClipPlan(cls, kind, skin, a.tele?.sec ?? 0, has);
  const hit = clip?.land ?? null;
  return {
    kind,
    cls,
    dmg,
    tele,
    teleR: a.tele?.r ?? null,
    hit,
    clip,
    zone: o.zone === false ? null : probeZone(plan, kind),
    skewHit: hit === null ? null : ms(hit - dmg),
    skewTele: tele === null ? null : ms(tele - dmg),
  };
}

/** Số bước của khung sát thương (để test so với hằng của game: `BOSS_SWING_SEC`, `ACTION_TELE_SEC`). */
export const stepsOf = (sec: number): number => s2f(sec);
