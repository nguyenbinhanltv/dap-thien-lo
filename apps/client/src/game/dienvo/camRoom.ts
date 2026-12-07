// Phòng camera của Diễn Võ Trường (DV2-6b, mục "Camera game" của mô-đun Trận): xem và chỉnh camera trận thật (Chơi tay `FOLLOW`, Biển Quái
// `HORDE_FOLLOW`, Phát lại `DIRECTOR_DEFAULT`, cả khung boss `cam.bossFrame` của #1540) ngay trên sân Soi.
//   - Khung camera game: camera Soi đứng ĐÚNG tư thế camera trận (`gameCamPose` của monLab.ts, đọc bộ số lúc gọi), ô sân vẽ khung 16:9 (DOM, 0 draw).
//     Soi quái/Ải Chủ: tâm khung là quái (hoặc người chơi đứng gần camera hơn quái `ahead` m: "boss lệch xa"), khung boss áp như game;
//     soi nhân vật/clip/chiêu: tâm khung là nhân vật.
//   - Núm `cam.action` / `cam.horde` / `cam.replay` (khoảng cách, góc nghiêng, FOV gốc; followCam.ts, director.ts) + `cam.bossFrame` ở mục Núm
//     của mô-đun Trận: đổi núm → thử khung lại ngay (`DvViewer` nghe sổ núm, `MonBench.refit`), camera game thật cũng đọc số mới (getter).
//   - Số đo tràn khung: TÁI DÙNG phép đo của mô-đun Quái (`frameFit` trên mẫu đỉnh của tư thế đã đo, `MonBench.fits`/`dists`), không viết lại.
// Chỉ phòng tập dev; ngoài phòng tập camera game không đổi (núm là object hằng ở bản build).
import { BOSS_FRAME } from '../camera/bossFrame';
import { CAM_ACTION, CAM_HORDE } from '../action/followCam';
import { CAM_REPLAY } from '../idle/director';
import { GAME_CAMS, gameCamDist, type FrameFit, type GameCam } from './monLab';
import type { DvField } from './field';
import type { DvKind, DvSel } from './selection';

/** Nhóm sổ núm của từng camera (mục Núm, mô-đun Trận). */
export const CAM_GROUP: Readonly<Record<GameCam, string>> = { action: 'cam.action', horde: 'cam.horde', replay: 'cam.replay' };
/** Mọi nhóm núm của phòng camera (kể cả khung boss). */
export const CAM_GROUPS: readonly string[] = ['cam.action', 'cam.horde', 'cam.replay', 'cam.bossFrame'];
/** Trần độ lệch "boss lệch xa" (m). */
export const AHEAD_MAX = 20;

export interface CamBase {
  dist: number;
  pitch: number;
  fov: number;
}

/** Bộ số gốc ĐANG DÙNG của từng camera (đọc sống từ núm). */
export function camBase(c: GameCam): CamBase {
  const o = c === 'action' ? CAM_ACTION : c === 'horde' ? CAM_HORDE : CAM_REPLAY;
  return { dist: o.dist, pitch: o.pitch, fov: o.fov };
}

export interface CamFit extends FrameFit {
  /** Khoảng cách camera đã áp khung boss (m). */
  dist: number;
}

export interface CamRoomState {
  /** Có sân Soi (sân khấu phát lại, không phải `/dienvo?gm=1`). */
  available: boolean;
  field: DvField;
  /** Khung camera game đang bật + camera đang xem. */
  on: boolean;
  cam: GameCam;
  /** Quái đứng xa tâm khung (m). */
  ahead: number;
  /** Đối tượng của khung: quái (có số đo tràn khung) / nhân vật / chưa có. */
  subject: 'foe' | 'char' | null;
  sel: DvSel | null;
  /** Id quái đang soi + đã đo hộp bao chưa + đỉnh camera game dùng cho khung boss (m; 0 = quái không làm camera lùi). */
  mon: string | null;
  measured: boolean;
  camTop: number;
  bossFrame: boolean;
  base: Record<GameCam, CamBase>;
  /** Khoảng cách không có quái cao (m) — khoảng cách gốc. */
  baseDist: Record<GameCam, number>;
  /** Kết quả thử khung từng camera (null = chưa đo / không soi quái). */
  fits: Record<GameCam, CamFit | null>;
}

/** Phần sân Soi phòng camera cần (DvViewer). */
export interface CamViewer {
  active: boolean;
  busy: boolean;
  frameOn: boolean;
  frameCam: GameCam;
  frameAhead: number;
  readonly shown: DvSel;
  /** Lựa chọn mà bàn đo quái (`monBench`) được dựng cho. */
  readonly monFor: DvSel | null;
  setFrame(on: boolean, cam?: GameCam): void;
  setFrameAhead(m: number): void;
  remeasure(): void;
  readonly monBench: { id: string; size: unknown; fits: Partial<Record<GameCam, FrameFit>>; dists: Partial<Record<GameCam, number>>; readonly fitGround: number; camTop(groundY: number): number } | null;
}

export interface CamRoomDeps {
  viewer: () => CamViewer | null;
  field: () => DvField;
  /** Đưa sân sang Soi (giữ lựa chọn). */
  toSoi: () => void;
  /** Chọn đối tượng như Thư viện; false = không có. */
  select: (kind: DvKind, id: string) => Promise<boolean>;
  sample: (kind: DvKind) => Promise<DvSel | null>;
  /** Cho Thanh thời gian chạy tiếp (đang Dừng thì trận Soi đứng ở giây 0, quái chưa ra sân nên không đo được). */
  resume: () => void;
  wait: (ms: number) => Promise<void>;
}

const isFoe = (k: DvKind | undefined): boolean => k === 'monster' || k === 'boss';

export class DvCamRoom {
  constructor(private readonly d: CamRoomDeps) {}

  state(): CamRoomState {
    const v = this.d.viewer();
    const foe = !!v && isFoe(v.shown.kind);
    // bàn đo của lựa chọn khác (vừa đổi lựa chọn, chưa dựng xong) không tính
    const mf = v?.monFor;
    const m = v?.monBench && mf && mf.kind === v.shown.kind && mf.id === v.shown.id ? v.monBench : null;
    const base = {} as Record<GameCam, CamBase>;
    const baseDist = {} as Record<GameCam, number>;
    const fits = {} as Record<GameCam, CamFit | null>;
    for (const c of GAME_CAMS) {
      base[c] = camBase(c);
      baseDist[c] = gameCamDist(c);
      const f = foe && m ? m.fits[c] : undefined;
      fits[c] = f ? { ...f, dist: m!.dists[c] ?? gameCamDist(c) } : null;
    }
    return {
      available: !!v,
      field: this.d.field(),
      on: !!v?.frameOn,
      cam: v?.frameCam ?? 'action',
      ahead: v?.frameAhead ?? 0,
      subject: !v || !v.active ? null : foe ? 'foe' : 'char',
      sel: v ? v.shown : null,
      mon: foe && m ? m.id : null,
      measured: !!(foe && m?.size),
      camTop: foe && m ? Math.round(m.camTop(m.fitGround) * 100) / 100 : 0,
      bossFrame: BOSS_FRAME.on,
      base,
      baseDist,
      fits,
    };
  }

  private need(): CamViewer {
    const v = this.d.viewer();
    if (!v) throw new Error('phòng camera: chỉ có ở sân khấu phát lại (Soi), không có ở Chơi tay / Biển Quái / /dienvo?gm=1');
    return v;
  }

  /** Bật/tắt khung camera game, chọn camera; đang không ở Soi thì đưa sân sang Soi. */
  set(on: boolean, cam?: GameCam): CamRoomState {
    const v = this.need();
    if (cam !== undefined && !GAME_CAMS.includes(cam)) throw new Error(`phòng camera: camera '${String(cam)}' không có (${GAME_CAMS.join(' | ')})`);
    if (on && this.d.field() !== 'soi') this.d.toSoi();
    v.setFrame(on, cam ?? v.frameCam);
    return this.state();
  }

  /** "Boss lệch xa": quái đứng xa tâm khung `m` mét (0–20) theo hướng nhìn. */
  setAhead(m: number): CamRoomState {
    if (!Number.isFinite(m)) throw new Error(`phòng camera: độ lệch không hợp lệ (${String(m)})`);
    this.need().setFrameAhead(Math.max(0, Math.min(AHEAD_MAX, m)));
    return this.state();
  }

  /** Chờ quái đang soi đo xong (hộp bao + thử khung); trả trạng thái (measured có thể false khi hết giờ / không soi quái). */
  async waitFit(timeoutMs = 20_000): Promise<CamRoomState> {
    const t0 = performance.now();
    for (;;) {
      const v = this.d.viewer();
      const s = this.state();
      if (!v || s.subject === 'char' || (s.measured && !v.busy)) return s;
      if (performance.now() - t0 > timeoutMs) return s;
      await this.d.wait(100);
    }
  }

  /**
   * Xem trước khung boss: soi quái `id` (rỗng = quái/Ải Chủ đang soi, không có thì Ải Chủ mẫu của Thư viện), bật khung camera `cam`, chờ đo xong,
   * trả trạng thái (tràn khung từng camera, khoảng cách đã lùi). `ahead` (m) = quái đứng xa tâm khung.
   */
  async previewBoss(o: { id?: string; kind?: 'monster' | 'boss'; cam?: GameCam; ahead?: number; timeoutMs?: number } = {}): Promise<CamRoomState> {
    const v = this.need();
    if (o.cam !== undefined && !GAME_CAMS.includes(o.cam)) throw new Error(`phòng camera: camera '${String(o.cam)}' không có (${GAME_CAMS.join(' | ')})`);
    const timeoutMs = o.timeoutMs ?? 20_000;
    let sel: DvSel | null = null;
    if (o.id) sel = { kind: o.kind ?? (o.id.startsWith('ac_') ? 'boss' : 'monster'), id: o.id };
    else if (!isFoe(v.shown.kind)) {
      sel = await this.d.sample('boss');
      if (!sel) throw new Error('phòng camera: Thư viện không có Ải Chủ mẫu (truyền id quái)');
    }
    if (this.d.field() !== 'soi') this.d.toSoi();
    if (sel && !(v.shown.kind === sel.kind && v.shown.id === sel.id)) {
      if (!(await this.d.select(sel.kind, sel.id))) throw new Error(`phòng camera: không có ${sel.kind} '${sel.id}' trong Thư viện`);
      // Soi bắt đầu dựng lựa chọn mới ở nhịp sau
      const t0 = performance.now();
      while (!(v.shown.kind === sel.kind && v.shown.id === sel.id)) {
        if (performance.now() - t0 > timeoutMs) throw new Error(`phòng camera: Soi chưa chuyển sang ${sel.kind} '${sel.id}' sau ${timeoutMs} ms`);
        await this.d.wait(50);
      }
    }
    if (o.ahead !== undefined) this.setAhead(o.ahead);
    v.setFrame(true, o.cam ?? v.frameCam);
    this.d.resume();
    return this.waitFit(timeoutMs);
  }
}
