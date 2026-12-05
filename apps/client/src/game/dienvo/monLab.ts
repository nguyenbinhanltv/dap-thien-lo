// Mô-đun Quái của Diễn Võ Trường (DV2-4a): soi MỘT con quái / Ải Chủ trên bệ đo.
//   - Phát/tua/hòa clip: dùng lại trình phát clip của DV2-2a (`ClipLab`, clipLab.ts) với roster một model `'mon'`; model dựng từ skin quái CỦA GAME
//     (`EntityManager.monsterSkinProbe`: cùng asset, material dùng chung, đã nạp sẵn/biên dịch trước) hoặc model khối khi loại quái chưa có GLB.
//     Mốc trúng lấy từ dữ liệu skin (`moves` của monsterSkins.ts: clip + `impact` của đòn lớn / đòn thường); clip không có thì "chưa có mốc".
//   - Số đo: hộp bao THẬT sau khi scale trong game (duyệt đỉnh lưới đã skin ở tư thế đang hiện), không phải `def.scale` hay hộp tư thế gốc.
//   - Khung camera game: tư thế camera của sân khấu thật (`FOLLOW` / `HORDE_FOLLOW` của followCam.ts, `DIRECTOR_DEFAULT` của director.ts) đặt tâm vào
//     quái, khung 16:9; chiếu 8 góc hộp bao để biết model có lọt khung không. Ải Chủ / tinh anh cao: camera đã áp khung boss (camera/bossFrame.ts,
//     cùng hàm camera game dùng, đỉnh lấy như game: `height` của model + độ bay lơ lửng) nên cờ tràn khung là của camera game thật.
// Chỉ phòng tập dev; không đổi game, không đổi `packages/shared`.
import * as THREE from 'three/webgpu';
import { MONSTER } from '@dtl/content';
import { bodyRadiusOf, type MonsterDef } from '@dtl/shared';
import type { Game } from '../engine';
import type { CharacterView } from '../character/view';
import { MONSTER_SKINS, movesOf, type MonsterSkin } from '../character/monsterSkins';
import { MonsterModel } from '../core/models';
import { FOLLOW, HORDE_FOLLOW, applyTall, followPose, type FollowProfile } from '../action/followCam';
import { tallLift, tallMul, tallTopOf } from '../camera/bossFrame';
import { DIRECTOR_DEFAULT, cameraPosition, type DirectorPose } from '../idle/director';
import { ClipLab, type LabClipMeta, type LabMakerKit, type LabRoster } from './clipLab';

/** Khóa model duy nhất của hàng soi quái. */
export type MonG = 'mon';
export const MON_G: MonG = 'mon';

/** Bộ clip chuẩn để kiểm (trạng thái của máy trạng thái game: `ClipMap` của skin). */
export const STD_CLIPS = ['idle', 'attack', 'hit', 'death'] as const;
export type StdClip = (typeof STD_CLIPS)[number];
/** Trạng thái chạy lặp (clip khác: một lần). */
const LOOP_STATES = new Set(['idle', 'combatIdle', 'walk', 'run', 'back', 'strafeL', 'strafeR', 'fly', 'sky', 'meditate', 'cast', 'stun']);

/** Skin của loại quái (null = model khối thủ tục, không có clip). */
export const skinOf = (id: string): MonsterSkin | null => MONSTER_SKINS[id] ?? null;

/** Mốc trúng (giây trong clip) của clip `clip`, từ dữ liệu skin: mọi đòn (`moves`, kể cả `strike` đòn thường) dùng clip đó. */
export function hitTimesOf(skin: MonsterSkin | null, clip: string): number[] {
  if (!skin) return [];
  const mv = movesOf(skin) ?? {};
  return [...new Set(Object.values(mv).filter((m) => !!m && m.clip === clip).map((m) => m!.impact))].sort((a, b) => a - b);
}

/** Vai (trạng thái game) của từng clip: `attack` → ['attack'], `idle` → ['idle', 'combatIdle']… */
export function rolesOf(skin: MonsterSkin | null): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const [st, clip] of Object.entries(skin?.clips ?? {})) {
    if (!clip) continue;
    const l = out.get(clip) ?? [];
    l.push(st);
    out.set(clip, l);
  }
  return out;
}

/** Clip của bộ chuẩn còn thiếu: trạng thái không có trong `ClipMap`, hoặc trỏ tới clip không có trong model. */
export function missingStd(skin: MonsterSkin | null, clips: readonly string[]): StdClip[] {
  if (!skin) return [...STD_CLIPS];
  const have = new Set(clips);
  return STD_CLIPS.filter((k) => {
    const c = skin.clips[k];
    return !c || !have.has(c);
  });
}

/** Roster một model của quái `id`: lặp theo trạng thái của clip, mốc trúng từ `moves`. */
export function monRoster(id: string): LabRoster<MonG> {
  const skin = skinOf(id);
  const roles = rolesOf(skin);
  return {
    models: [MON_G],
    meta: (_g, clip): LabClipMeta => {
      const r = roles.get(clip);
      const hit = hitTimesOf(skin, clip);
      return { ...(r ? { loop: r.some((s) => LOOP_STATES.has(s)) } : {}), ...(hit.length ? { hitAt: hit } : {}) };
    },
  };
}

/** Nguồn dựng model quái: skin của game (null = còn nạp, 'none' = không có model có xương). */
export type MonProbe = (id: string) => CharacterView | null | 'none';

/** Hàm dựng model cho hàng soi quái: skin có xương của game, hoặc model khối khi loại quái chưa có GLB. */
export function monMaker(def: MonsterDef, probe: MonProbe): LabMakerKit<MonG> {
  return {
    make: () => {
      const v = probe(def.id);
      if (v === null) return null;
      return v === 'none' ? new MonsterModel(def) : v;
    },
    dispose: () => undefined,
  };
}

/** Clip idle của quái để phát mặc định (theo `ClipMap`, không có thì clip đầu). */
export function idleClipOf(id: string, clips: readonly string[]): string {
  const c = skinOf(id)?.clips.idle;
  return c && clips.includes(c) ? c : (clips.find((x) => /idle/i.test(x)) ?? clips[0] ?? c ?? 'idle');
}

/** Thứ tự hiện của danh sách clip (như concept): idle, walk, run, đòn, niệm, trúng, chết, rồi còn lại theo tên. */
const ORDER = ['idle', 'combatIdle', 'walk', 'run', 'attack', 'cast', 'stun', 'hit', 'death'];
export function sortClips<T extends { name: string }>(clips: readonly T[], roles: Map<string, string[]>): T[] {
  const rank = (n: string): number => {
    const r = roles.get(n);
    const i = r ? Math.min(...r.map((s) => (ORDER.indexOf(s) < 0 ? 50 : ORDER.indexOf(s)))) : 100;
    return i;
  };
  return [...clips].sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
}

// ---------------------------------------------------------------- số đo ----

/** Số đo của model (m, hệ của model: rộng = trục ngang của quái, sâu = trục mặt quái). */
export interface MonSize {
  /** Cao thân (đỉnh − đáy). */
  height: number;
  /** Đỉnh so với mặt đất (khác `height` khi quái bay lơ lửng). */
  top: number;
  /** Đáy so với mặt đất (độ bay). */
  lift: number;
  width: number;
  depth: number;
  /** Bán kính dấu chân: xa nhất theo phương ngang từ gốc model. */
  radius: number;
  /** Hộp bao trong hệ model (gốc model, chưa xoay). */
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
  /**
   * Mẫu đỉnh thật (x, y, z liên tiếp, hệ model như `min/max`, ≤ `PTS_MAX` điểm) để thử khung camera theo hình thật: 8 góc hộp bao báo tràn oan với
   * model dài nằm dọc trục nhìn (rết, rắn: đuôi bò sau thân, góc hộp "đuôi × đỉnh đầu" không có thật).
   */
  pts?: Float32Array;
}

/** Số điểm mẫu tối đa giữ cho thử khung. */
export const PTS_MAX = 4096;

const _p = new THREE.Vector3();
const _inv = new THREE.Matrix4();

/** Lưới đo được: hiện, có đỉnh, không phải bóng tiếp xúc/vật phụ không đổ bóng (vết mực dưới chân boss). */
function measurable(o: THREE.Object3D): o is THREE.Mesh {
  const m = o as THREE.Mesh;
  return !!m.isMesh && !!m.geometry?.getAttribute('position') && !m.userData.noShadow && m.name !== 'tmBossMark';
}

/**
 * Hộp bao THẬT của model ở tư thế đang hiện (sau scale của game, sau skin): duyệt đỉnh của mọi lưới đang hiện (`traverseVisible`, nên chỉ LOD đang
 * vẽ), lưới có xương thì qua `getVertexPosition` (áp xương như GPU). Quy về hệ của `root` (bỏ vị trí + hướng, giữ tỉ lệ thật). `groundY` = mặt đất
 * thế giới dưới chân. Lưới lớn lấy mẫu cách quãng (≤ 40 000 đỉnh mỗi lưới).
 */
export function measureView(view: CharacterView, groundY: number): MonSize | null {
  const root = view.root;
  root.updateMatrixWorld(true);
  const port = view.labAnim?.();
  port?.rig.updateMatrixWorld(true);
  // quy về hệ gốc nhưng giữ tỉ lệ thế giới: chỉ bỏ dời + xoay của root
  const rp = new THREE.Vector3();
  const rq = new THREE.Quaternion();
  const rs = new THREE.Vector3();
  root.matrixWorld.decompose(rp, rq, rs);
  _inv.compose(rp, rq, new THREE.Vector3(1, 1, 1)).invert();
  const lo = new THREE.Vector3(Infinity, Infinity, Infinity);
  const hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  let r2 = 0;
  let n = 0;
  const all: number[] = [];
  root.traverseVisible((o) => {
    if (!measurable(o)) return;
    const pos = o.geometry.getAttribute('position');
    const step = Math.max(1, Math.ceil(pos.count / 40000));
    for (let i = 0; i < pos.count; i += step) {
      o.getVertexPosition(i, _p);
      _p.applyMatrix4(o.matrixWorld).applyMatrix4(_inv);
      lo.min(_p);
      hi.max(_p);
      r2 = Math.max(r2, _p.x * _p.x + _p.z * _p.z);
      all.push(_p.x, _p.y, _p.z);
      n++;
    }
  });
  if (!n || !Number.isFinite(lo.y)) return null;
  // mẫu đều cho thử khung (đủ dày để không lọt chi tiết vươn ra: ≤ 4096 điểm)
  const every = Math.max(1, Math.ceil(n / PTS_MAX));
  const pts = new Float32Array(Math.ceil(n / every) * 3);
  for (let i = 0, k = 0; i < n; i += every, k += 3) {
    pts[k] = all[i * 3]!;
    pts[k + 1] = all[i * 3 + 1]!;
    pts[k + 2] = all[i * 3 + 2]!;
  }
  const base = groundY - rp.y;
  const r3 = (v: number): number => Math.round(v * 1000) / 1000;
  return {
    height: r3(hi.y - lo.y),
    top: r3(hi.y - base),
    lift: r3(Math.max(0, lo.y - base)),
    width: r3(hi.x - lo.x),
    depth: r3(hi.z - lo.z),
    radius: r3(Math.sqrt(r2)),
    min: { x: lo.x, y: lo.y, z: lo.z },
    max: { x: hi.x, y: hi.y, z: hi.z },
    pts,
  };
}

/** Bán kính thân của game (va chạm/tách thân, `bodyRadiusOf` của shared): chỉ đọc. */
export const bodyRadius = (def: MonsterDef): number => bodyRadiusOf(def);

// ---------------------------------------------------------- khung camera game ----

/** Camera trận thật để thử khung: Biển Quái (khung xa 26 m), Chơi tay (12 m), Phát lại (Director, 20 m). */
export type GameCam = 'horde' | 'action' | 'replay';
export const GAME_CAMS: readonly GameCam[] = ['horde', 'action', 'replay'];
/** Khung game 16:9 (desktop 1280×720, như `pnpm shots idlestage`). */
export const GAME_ASPECT = 16 / 9;

/** Khoảng cách camera thật của từng khung (m), để ghi trên nhãn; `top` > 0 = đã áp khung boss cho quái cao chừng đó (làm tròn 0,1 m). */
export function gameCamDist(c: GameCam, top = 0): number {
  const base = c === 'replay' ? DIRECTOR_DEFAULT.baseDist : (c === 'horde' ? HORDE_FOLLOW : FOLLOW).dist;
  if (!(top > 0)) return base;
  return Math.round(gameCamPose(c, { x: 0, z: 0 }, Math.PI, 0, top).dist * 10) / 10;
}

/**
 * Tư thế camera của sân khấu thật khi tâm khung là quái ở (x, z) và camera nhìn theo hướng `yaw` (quy ước `DirectorPose`: nhìn về (sin, cos)).
 * Chơi tay / Biển Quái: đúng `followPose` (đứng yên, zoom 1, khung 16:9) với bộ số `FOLLOW` / `HORDE_FOLLOW`, xoay về `yaw` (game cố định nhìn
 * về bắc). Phát lại: `DIRECTOR_DEFAULT` ở khoảng cách gốc. Khung tâm vào quái là trường hợp TỐT nhất: trong trận quái còn lệch khỏi tâm.
 * `ty` của game tính từ mặt sân (sân khấu cộng độ cao mặt đất khi đặt camera); `groundY` cộng thêm khi cần tọa độ thế giới (thử khung).
 * `top` > 0 (đỉnh model so với mặt đất của Ải Chủ / tinh anh cao, `MonBench.camTop`): áp khung boss ĐÍCH (hệ số lùi + nâng tâm nhìn) đúng như camera game.
 * `ahead` > 0 (phòng camera DV2-6b, "boss lệch xa"): quái đứng XA hơn tâm khung `ahead` m theo hướng nhìn (tâm khung = người chơi lùi về phía camera),
 * như trong trận khi Ải Chủ đứng sau người chơi; khung boss tính đúng phần lệch đó (`tallNeedDist`, kẹp `aheadMax`). 0 = tâm khung là quái (cũ).
 * Đọc `FOLLOW` / `HORDE_FOLLOW` / `DIRECTOR_DEFAULT` lúc gọi, nên núm `cam.action` / `cam.horde` / `cam.replay` áp ngay.
 */
export function gameCamPose(c: GameCam, at: { x: number; z: number }, yaw: number, groundY = 0, top = 0, ahead = 0): DirectorPose {
  const fx = Math.sin(yaw) * ahead;
  const fz = Math.cos(yaw) * ahead;
  if (c === 'replay') {
    const d = DIRECTOR_DEFAULT;
    const p = { tx: at.x - fx, ty: 1.2, tz: at.z - fz, dist: d.baseDist, yaw, pitch: d.pitch, fov: d.fov };
    const mul = top > 0 ? tallMul(p, [{ x: at.x, z: at.z, top }], d.baseDist) : 1;
    return { ...p, ty: groundY + p.ty + tallLift(mul, d.baseDist), dist: d.baseDist * mul };
  }
  const prof: FollowProfile = c === 'horde' ? HORDE_FOLLOW : FOLLOW;
  const p = followPose({ x: 0, z: 0, yaw: 0, moving: false }, 1, GAME_ASPECT, 1, prof);
  // hệ của followPose: người chơi ở gốc, camera nhìn theo `prof.yaw`; quái lệch xa `ahead` m theo hướng nhìn đó
  const lx = Math.sin(prof.yaw) * ahead;
  const lz = Math.cos(prof.yaw) * ahead;
  if (top > 0) applyTall(p, tallMul(p, [{ x: lx, z: lz, top }], p.dist), 1);
  const da = yaw - prof.yaw;
  const cs = Math.cos(da);
  const sn = Math.sin(da);
  // xoay quanh quái rồi đặt quái vào `at`
  const rx = p.tx - lx;
  const rz = p.tz - lz;
  return { ...p, tx: at.x + rx * cs + rz * sn, ty: p.ty + groundY, tz: at.z - rx * sn + rz * cs, yaw };
}

/** Kết quả thử khung: lọt hết không, phần chiều cao khung model chiếm, phần tràn lớn nhất (NDC; 0 = vừa mép). */
export interface FrameFit {
  fits: boolean;
  /** Cao model trên màn / cao khung (0..). */
  fill: number;
  over: number;
}

const _cam = new THREE.PerspectiveCamera(40, GAME_ASPECT, 0.1, 1000);
const _c = new THREE.Vector3();

/**
 * Chiếu hình model (mẫu đỉnh `size.pts`; không có thì 8 góc hộp bao `size.min/max`), hệ model đặt ở `at` (gốc model thế giới) với hướng
 * `modelYaw`, qua camera tư thế `pose`, khung `aspect`. Điểm sau camera tính là tràn.
 */
export function frameFit(pose: DirectorPose, size: Pick<MonSize, 'min' | 'max' | 'pts'>, at: { x: number; y: number; z: number }, modelYaw: number, aspect = GAME_ASPECT): FrameFit {
  const cp = cameraPosition(pose);
  _cam.fov = pose.fov;
  _cam.aspect = aspect;
  _cam.position.set(cp.x, cp.y, cp.z);
  _cam.lookAt(pose.tx, pose.ty, pose.tz);
  _cam.updateMatrixWorld(true);
  _cam.updateProjectionMatrix();
  const cs = Math.cos(modelYaw);
  const sn = Math.sin(modelYaw);
  let over = -Infinity;
  let yLo = Infinity;
  let yHi = -Infinity;
  let behind = false;
  const pts = size.pts?.length ? size.pts : null;
  const count = pts ? Math.floor(pts.length / 3) : 8;
  for (let i = 0; i < count; i++) {
    const lx = pts ? pts[i * 3]! : i & 1 ? size.max.x : size.min.x;
    const ly = pts ? pts[i * 3 + 1]! : i & 2 ? size.max.y : size.min.y;
    const lz = pts ? pts[i * 3 + 2]! : i & 4 ? size.max.z : size.min.z;
    // xoay quanh trục đứng như `Object3D.rotation.y`
    _c.set(at.x + lx * cs + lz * sn, at.y + ly, at.z - lx * sn + lz * cs);
    _c.applyMatrix4(_cam.matrixWorldInverse);
    if (_c.z >= -0.1) {
      behind = true;
      continue;
    }
    _c.applyMatrix4(_cam.projectionMatrix);
    over = Math.max(over, Math.abs(_c.x) - 1, Math.abs(_c.y) - 1);
    yLo = Math.min(yLo, _c.y);
    yHi = Math.max(yHi, _c.y);
  }
  if (behind) return { fits: false, fill: Number.isFinite(yHi - yLo) ? (yHi - yLo) / 2 : 0, over: Math.max(over, 1) };
  return { fits: over <= 0, fill: Math.round(((yHi - yLo) / 2) * 1000) / 1000, over: Math.round(over * 1000) / 1000 };
}

/**
 * FOV dọc của camera Soi để khung game (FOV `gameFov`, 16:9) nằm gọn trong ô sân: ô cao `hf` phần canvas (FOV tính theo cả canvas, view offset dời
 * tâm về ô), khung chiếm `k` phần chiều cao ô. Cùng vị trí + hướng camera, FOV rộng hơn = đúng khung game được "cắt" giữa ô.
 */
export function soiFrameFov(gameFov: number, hf: number, k: number): number {
  const t = Math.tan((gameFov * Math.PI) / 360) / Math.max(0.05, hf * k);
  return (Math.atan(t) * 360) / Math.PI;
}

/** Phần ô sân mà khung 16:9 chiếm (rộng, cao), chừa lề `pad` mỗi phía. */
export function frameBox(cellAspect: number, pad = 0.07): { w: number; h: number } {
  const room = 1 - pad * 2;
  const h = Math.min(room, (room * cellAspect) / GAME_ASPECT);
  return { w: (h * GAME_ASPECT) / Math.max(0.1, cellAspect), h };
}

// ---------------------------------------------------------- hàng soi quái ----

/** Clip + mốc (giây trong clip) mà đòn đang phát ép lên hàng soi (DV2-4b). */
export interface MonDrive {
  clip: string;
  t: number;
}

/** Một quái đang soi: hàng soi clip một model + số đo + kết quả thử khung. */
export class MonBench {
  readonly lab: ClipLab<MonG>;
  readonly skin: MonsterSkin | null;
  readonly roles: Map<string, string[]>;
  size: MonSize | null = null;
  fits: Partial<Record<GameCam, FrameFit>> = {};
  /** Khoảng cách camera đã áp khung boss của từng khung (m), cùng lúc với `fits`. */
  dists: Partial<Record<GameCam, number>> = {};
  /** Đo xong ở khung thứ mấy sau khi model hiện (đợi 2 khung để mixer + xương đã chạy). */
  private seen = 0;

  constructor(
    scene: THREE.Object3D,
    readonly def: MonsterDef,
    probe: MonProbe,
  ) {
    this.skin = skinOf(def.id);
    this.roles = rolesOf(this.skin);
    this.lab = new ClipLab<MonG>(scene, () => monMaker(def, probe), monRoster(def.id));
  }

  get id(): string {
    return this.def.id;
  }

  get view(): CharacterView | null {
    return this.lab.viewOf(MON_G);
  }

  /** Model có xương (có clip thật), false = model khối thủ tục. */
  get rigged(): boolean {
    const v = this.view;
    return !!v && !!v.labAnim;
  }

  get ready(): boolean {
    return !!this.view;
  }

  /** Clip thật của model, sắp theo concept (idle, walk, đòn, trúng, chết…). */
  clips(): { name: string; dur: number; roles: string[]; loop: boolean; hits: number[] }[] {
    return sortClips(this.lab.clipsOf(MON_G), this.roles).map((c) => {
      const r = this.roles.get(c.name) ?? [];
      return { ...c, roles: r, loop: r.some((s) => LOOP_STATES.has(s)), hits: hitTimesOf(this.skin, c.name) };
    });
  }

  missing(): StdClip[] {
    return this.rigged ? missingStd(this.skin, this.lab.clipsOf(MON_G).map((c) => c.name)) : [...STD_CLIPS];
  }

  /** Bật hàng soi với clip `clip` (rỗng = idle của game). */
  play(clip = ''): void {
    const names = this.lab.clipsOf(MON_G).map((c) => c.name);
    this.lab.start(clip || idleClipOf(this.def.id, names));
  }

  /** Đo lại ở khung kế (sau khi đổi tư thế). */
  remeasure(): void {
    this.seen = 0;
    this.size = null;
  }

  /**
   * Mỗi khung (sau `lab.place`): chạy hàng soi, đo hộp bao khi model vừa hiện (khung thứ 3: mixer + xương đã chạy, LOD0 đã chọn), thử khung camera.
   * Model nạp xong mà clip A mặc định chưa đúng idle của model (tên clip chỉ biết khi model có) thì bắt đầu lại với idle.
   */
  tick(dt: number, groundY: number, at: { x: number; z: number }, yaw: number, drive: MonDrive | null = null): void {
    const hit = this.view?.hit;
    if (drive) {
      // đòn (DV2-4b): clip + mốc do mô phỏng hẹn (monStrike.ts)
      if (this.lab.clip !== drive.clip) this.lab.start(drive.clip);
      this.lab.tick(dt, drive.t);
    } else this.lab.tick(dt, hit?.stopped ? this.lab.t : undefined); // khựng (hit-stop) của chính quái: playhead đứng, model vẫn cập nhật
    const v = this.view;
    if (!v) return;
    // giật lùi hiển thị của phản ứng trúng đòn (game cộng ở `EntityManager`; hàng soi đặt vị trí riêng nên cộng ở đây)
    if (hit) {
      v.root.position.x += hit.kx;
      v.root.position.z += hit.kz;
    }
    if (this.seen === 0 && this.rigged && !this.lab.clipsOf(MON_G).some((c) => c.name === this.lab.clip)) this.play();
    if (this.size || ++this.seen < 3) return;
    this.size = measureView(v, groundY);
    this.fitAll(groundY, at, yaw, v.root.rotation.y);
  }

  /** Quái đứng xa tâm khung chừng này mét theo hướng nhìn khi thử khung (phòng camera DV2-6b; 0 = tâm khung là quái). */
  ahead = 0;
  /** Tham số của lần thử khung gần nhất (để `refit` khi núm `cam.*` đổi). */
  private fitArgs: { groundY: number; at: { x: number; z: number }; yaw: number; modelYaw: number } | null = null;

  /** Thử khung ở mọi camera game (tâm khung = gốc quái `at`, hoặc lùi `ahead` m về phía camera). */
  fitAll(groundY: number, at: { x: number; z: number }, yaw: number, modelYaw: number): void {
    const s = this.size;
    this.fits = {};
    if (!s) return;
    this.fitArgs = { groundY, at: { x: at.x, z: at.z }, yaw, modelYaw };
    const v = this.view;
    const base = { x: at.x, y: v ? v.root.position.y : groundY, z: at.z };
    const top = this.camTop(groundY);
    this.dists = {};
    for (const c of GAME_CAMS) {
      const pose = gameCamPose(c, at, yaw, groundY, top, this.ahead);
      this.fits[c] = frameFit(pose, s, base, modelYaw);
      this.dists[c] = Math.round(pose.dist * 10) / 10;
    }
  }

  /** Thử khung lại với tham số lần trước (núm `cam.*` / độ lệch `ahead` vừa đổi); false khi chưa đo. */
  refit(): boolean {
    const a = this.fitArgs;
    if (!a || !this.size) return false;
    this.fitAll(a.groundY, a.at, a.yaw, a.modelYaw);
    return true;
  }

  /**
   * Đỉnh quái mà camera GAME dùng cho khung boss (bossFrame.ts `tallTopOf`: Ải Chủ / tinh anh, `height` của model đã nạp + độ bay lơ lửng);
   * 0 = quái không làm camera đổi (quái lính, quái thấp hơn ngưỡng). Khác `size.top` (đo từng đỉnh lưới) ở chỗ đây là số rẻ game có mỗi khung.
   */
  /** Mặt sân của lần thử khung gần nhất (0 = chưa thử). */
  get fitGround(): number {
    return this.fitArgs?.groundY ?? 0;
  }

  camTop(groundY: number): number {
    const v = this.view;
    if (!v) return 0;
    return tallTopOf({ model: { height: v.height, def: this.def }, hover: v.root.position.y - groundY });
  }

  dispose(): void {
    this.lab.dispose();
  }
}

/** Định nghĩa quái theo id (ném lỗi khi không có). */
export function monDef(id: string): MonsterDef {
  const d = MONSTER.get(id);
  if (!d) throw new Error(`monster ${id}`);
  return d;
}

/** Nguồn dựng thật: skin của `EntityManager` (cùng material dùng chung, đã nạp sẵn). */
export const gameProbe =
  (eng: Game): MonProbe =>
  (id) => {
    const r = eng.ents.monsterSkinProbe(id);
    return r === 'none' ? 'none' : r;
  };
