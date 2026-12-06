// Kiểu chung của API agent Diễn Võ Trường (DV2-6b): `window.__dienvo` = ngữ cảnh phòng tập (`DienVoCtx`, mount.ts) + mặt API thống nhất `DvApi`
// (năm nhóm chuẩn pick · knob · run · read · shot, thêm camRoom (phòng camera) và events (nhật ký trận), `help()`, `version`). Nhóm cũ của từng PR
// (`tune`, `anim`, `layers`, `fx`, `mon`, `loco`, `probe`, `presets`…) vẫn ở chỗ cũ (bí danh, không đổi tên); bảng đối chiếu ở
// docs/handbook/dien-vo-truong.md mục "API agent". Mọi lệnh bất đồng bộ trả Promise; lỗi là `DvApiError` có `code` + `cmd` + lời rõ (không nuốt lỗi).
// Playwright: `await page.evaluate(() => window.__dienvo.pick.skill('skl_kiem_khi_tram'))`. Kiểu cho script: `import type { DvApi } from '…/apiTypes'`.
import type { KnobKind, KnobVal } from '../../base/tune';
import type { DvField } from './field';
import type { DvModule } from './modules';
import type { DvKind, DvSel } from './selection';
import type { Meters } from './meters';
import type { DvLive } from './status';
import type { ChannelSummary, ProbeRun } from './probe';
import type { FxRunRow } from './fxbenchData';
import type { SweepRow, SweepSummary } from './monSweep';
import type { StrikeResult } from './monStrike';
import type { AtkKind } from './monAttack';
import type { G1Result } from './monHorde';
import type { LocoRun } from './locomotion';
import type { TuneSnap, AbSlot } from './presets';
import type { GameCam } from './monLab';
import type { CamRoomState } from './camRoom';
import type { LogGroup, LogRow, SeekResult } from './eventLog';
import type { ShotOpts, ShotResult } from './shot';
import type { ClipEntry } from './clipCatalog';
import type { LabModel } from './clipLab';
import type { TourStep } from './clipTour';

/** Phiên bản mặt API (semver): đổi tên/bỏ lệnh = tăng số chính; thêm lệnh = số phụ. */
export const DV_API_VERSION = '1.1.0';

export type DvApiErrCode =
  /** Không có ở sân khấu / chế độ này (vd. Phòng di chuyển ngoài Chơi tay, sổ núm khi tắt phòng tập). */
  | 'unavailable'
  /** Không có đối tượng / nhóm / núm / dòng đó. */
  | 'not_found'
  /** Tham số sai kiểu / ngoài miền. */
  | 'bad_arg'
  /** Đang chạy việc khác cùng loại. */
  | 'busy'
  | 'timeout'
  /** Việc chạy nhưng hỏng (lời gốc trong `message`). */
  | 'failed';

/** Lỗi của API: `code` để script rẽ nhánh, `cmd` = lệnh gây lỗi (`pick.skill`…), `message` tiếng Việt rõ lý do. */
export class DvApiError extends Error {
  constructor(
    readonly code: DvApiErrCode,
    readonly cmd: string,
    message: string,
  ) {
    super(`[__dienvo.${cmd}] ${message}`);
    this.name = 'DvApiError';
  }
}

export type DvApiGroup = 'meta' | 'pick' | 'knob' | 'run' | 'read' | 'shot' | 'camRoom' | 'events';

export interface DvHelpRow {
  /** Lệnh đầy đủ kèm chữ ký ngắn: `pick.skill(id, owner?)`. */
  cmd: string;
  group: DvApiGroup;
  /** Trả Promise. */
  async: boolean;
  desc: string;
  /** Tên cũ còn chạy (bí danh), nếu có. */
  alias?: string;
}

export interface DvPickResult {
  sel: DvSel;
  field: DvField;
  module: DvModule;
  /** Trang sẽ tải lại (đổi sân khấu Chơi tay ↔ Soi/Phát lại): đợi tải xong rồi gọi tiếp. */
  reload: boolean;
}

export interface DvPickApi {
  /** Chọn như bấm ở Thư viện (`kind`: scene | skill | char | clip | monster | boss | item), chờ Soi dựng xong (`wait: false` = không chờ). */
  select(kind: DvKind, id: string, owner?: string, o?: { wait?: boolean; timeoutMs?: number }): Promise<DvPickResult>;
  skill(id: string, owner?: string): Promise<DvPickResult>;
  char(path: string): Promise<DvPickResult>;
  clip(name: string, owner?: string): Promise<DvPickResult>;
  monster(id: string): Promise<DvPickResult>;
  boss(id: string): Promise<DvPickResult>;
  item(id: string): Promise<DvPickResult>;
  scene(id: string): Promise<DvPickResult>;
  /** Chế độ sân: soi | replay (tại chỗ) | action | horde (tải lại trang → `'reload'`). */
  field(f: DvField): Promise<DvField | 'reload'>;
  module(m: DvModule): DvModule;
  current(): { sel: DvSel | null; field: DvField; module: DvModule };
  /** Mục Thư viện (lọc theo loại + chữ trong nhãn/id), tối đa `max`. */
  list(kind?: DvKind, q?: string, max?: number): { kind: DvKind; id: string; owner?: string; label: string }[];
}

export interface DvKnobRow {
  key: string;
  v: KnobVal;
  base: KnobVal;
  kind: KnobKind;
  min?: number;
  max?: number;
  unit?: string;
  dirty: boolean;
}

export interface DvKnobApi {
  /** Id nhóm (lọc tiền tố: 'anim.' Nhân vật, 'vfx.' Chiêu, 'mon.' Quái, 'cam.'/'stage.' Trận). */
  groups(prefix?: string): string[];
  list(group: string): DvKnobRow[];
  get(group: string, key: string): KnobVal;
  /** Đặt (kẹp min/max), trả giá trị SAU khi kẹp. Không ghi hoàn tác (như `__dienvo.tune.set`). */
  set(group: string, key: string, v: KnobVal): KnobVal;
  /** Đặt nhiều núm một lần: `{ 'cam.action': { dist: 14 } }`; trả giá trị sau kẹp. */
  setMany(vals: Record<string, Record<string, KnobVal>>): Record<string, Record<string, KnobVal>>;
  reset(group?: string, key?: string): void;
  /** Mọi núm lệch gốc `{ 'nhóm.khóa': giá trị }`. */
  dirty(): Record<string, KnobVal>;
  preset: {
    list(): string[];
    save(name: string): string;
    apply(name: string): Promise<string[]>;
    /** Lưu trạng thái hiện tại vào khe A/B. */
    capture(slot: AbSlot): void;
    use(slot: AbSlot): Promise<string[]>;
    toggle(): Promise<AbSlot | null>;
    snapshot(): TuneSnap;
    /** Bản vá hằng số (dán vào code). */
    patch(): string;
    /** URL kịch bản (sel + tune). */
    url(): string;
  };
}

export interface DvCheckStart {
  started: boolean;
  total: number;
  /** Kiểm toàn bộ tải lại trang ở bước Chơi tay: đọc kết quả bằng `read.check()` sau khi xong. */
  note: string;
}

export interface DvRunApi {
  /** Phòng di chuyển (Chơi tay / Biển Quái): một kịch bản (`straight`, `turn180`, …). */
  loco(id: string, o?: { snap?: TuneSnap | null }): Promise<LocoRun>;
  locoAll(o?: { ids?: readonly string[]; harness?: boolean }): Promise<LocoRun>;
  locoAb(id?: string): Promise<{ a: LocoRun; b: LocoRun } | null>;
  /** Chạy tất cả chiêu (bàn thử FX, Soi): đo mỗi timeline; `quick` = mỗi hướng tu một timeline. */
  skills(o?: { quick?: boolean; ids?: readonly string[] }): Promise<FxRunRow[]>;
  /** Đo một lần phát timeline (mặc định timeline đang mở của bàn thử). */
  skill(id?: string): Promise<unknown>;
  /** Chạy tất cả quái (mô-đun Quái): `sample` = mẫu nhanh của Kiểm toàn bộ. */
  monsters(o?: { sample?: boolean; ids?: readonly string[]; timeout?: number }): Promise<SweepRow[]>;
  /** Quái đang soi tung đòn lên hình nộm (ba mốc + lệch + vùng thật). */
  monAttack(kind?: AtkKind): Promise<StrikeResult>;
  /** Bầy Biển Quái của quái đang soi + đo G1. */
  horde(n?: number, o?: { measure?: number }): Promise<G1Result>;
  /** Bộ đo `ms` mili giây (một lần chạy thành B). */
  probe(ms?: number): Promise<ProbeRun>;
  /** Phát lại kịch bản / đối tượng đang soi từ đầu. */
  restart(): Promise<void>;
  /** Bắt đầu Kiểm toàn bộ (tải lại trang giữa chừng). */
  check(): Promise<DvCheckStart>;
  /** "Phát lần lượt" mọi clip của một nhân vật trên hàng soi (Soi; mỗi clip một lượt), trả từng bước đã phát. `names` = chỉ những clip này. */
  clipTour(model?: LabModel, o?: { names?: readonly string[] }): Promise<TourStep[]>;
}

/** Danh mục clip của một nhân vật (`read.clips`). */
export interface DvClips {
  model: LabModel;
  /** Chủ mục clip trong Thư viện (`pick.clip(name, owner)`). */
  owner: string;
  /** true = theo bảng clip thật của model đã nạp; false = dựng lại từ dữ liệu (model chưa nạp ở hàng soi). */
  live: boolean;
  clips: ClipEntry[];
}

export interface DvState {
  version: string;
  field: DvField;
  module: DvModule;
  sel: DvSel | null;
  /** Soi đang dựng / có việc dài đang chạy. */
  busy: boolean;
  live: DvLive;
  paused: boolean;
  rate: number;
  clock: number;
  frames: number;
  stage: 'replay' | 'action';
}

export interface DvLast {
  probe: ChannelSummary[];
  loco: LocoRun | null;
  skills: FxRunRow[];
  measure: unknown;
  monsters: { rows: number; summary: SweepSummary | null };
  check: unknown;
  cam: CamRoomState | null;
  seek: LogRow | null;
}

export interface DvReadApi {
  state(): DvState;
  /** Số đo của chân (fps, CPU, draw, tam giác…). */
  meters(): Meters;
  probe(): ChannelSummary[];
  /** Bảng markdown của lần đo gần nhất theo loại. */
  markdown(kind: 'probe' | 'loco' | 'monsters' | 'skills'): string;
  /** Kết quả gần nhất của mọi loại việc. */
  last(): DvLast;
  mon(): unknown;
  /** Kết quả Kiểm toàn bộ lần gần nhất (null = chưa có). */
  check(): unknown;
  /** Mọi clip của nhân vật (`m` Kiếm tu nam, `f` nữ, `lt` Lâm Thồn): nhóm, nguồn, độ dài, lặp, chỗ game dùng, cờ dự phòng / không phát. */
  clips(model?: LabModel): DvClips;
}

export interface DvShotApi {
  /** Ô sân (phần canvas dưới ô sân) → data URL. */
  cell(o?: Omit<ShotOpts, 'region'>): Promise<ShotResult>;
  /** Cả canvas → data URL. */
  full(o?: Omit<ShotOpts, 'region'>): Promise<ShotResult>;
  blob(o?: ShotOpts): Promise<Blob>;
  /** Tờ ảnh bên hông của kịch bản Phòng di chuyển (PNG data URL). */
  side(id?: string, o?: { every?: number; cols?: number; max?: number; from?: number }): Promise<string>;
}

export interface DvCamApi {
  state(): CamRoomState;
  /** Bật/tắt khung camera game (đưa sân sang Soi), chọn camera action | horde | replay. */
  frame(on: boolean, cam?: GameCam): CamRoomState;
  /** Quái đứng xa tâm khung (m). */
  ahead(m: number): CamRoomState;
  /** Soi quái/Ải Chủ (`id` rỗng = đang soi / Ải Chủ mẫu), bật khung, chờ đo xong; trả tràn khung từng camera. */
  previewBoss(o?: { id?: string; cam?: GameCam; ahead?: number; timeoutMs?: number }): Promise<CamRoomState>;
  /** Chờ đo xong (sau khi đổi núm `cam.*` thì thử khung lại ngay, không cần chờ). */
  fit(timeoutMs?: number): Promise<CamRoomState>;
}

export interface DvEventsApi {
  source(): 'replay' | 'action' | null;
  /** Dòng nhật ký (lọc theo nhóm cast | hit | death | wave | other và chữ). */
  list(o?: { groups?: readonly LogGroup[]; q?: string; max?: number }): LogRow[];
  /** Tua tới dòng (số thứ tự trong `list()` không lọc, hoặc `{ t }` giây trận) rồi Dừng. */
  seek(target: number | { t: number }): Promise<SeekResult>;
  now(): number;
  clear(): void;
}

export interface DvApi {
  readonly version: string;
  /** Bảng lệnh + mô tả ngắn (lọc theo chữ trong lệnh/mô tả/nhóm); cũng in ra log `dienvo`. */
  help(filter?: string): DvHelpRow[];
  pick: DvPickApi;
  knob: DvKnobApi;
  run: DvRunApi;
  read: DvReadApi;
  shot: DvShotApi;
  /** Phòng camera (tên `camRoom` vì `__dienvo.cam` là điều khiển camera của phòng tập có từ Đ2). */
  camRoom: DvCamApi;
  events: DvEventsApi;
}
