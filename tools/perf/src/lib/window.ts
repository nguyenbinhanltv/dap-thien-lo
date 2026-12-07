// Kiểu cho các đối tượng gỡ lỗi client gắn lên `window` ở bản dev (`__game`: apps/client/src/game/engine.ts,
// `__viewer`: apps/client/src/viewer/scene.ts). Khai báo một lần ở đây để mã chạy trong `page.evaluate` gọi
// thẳng `window.__game` có kiểu, không ép `as unknown as` ở từng công cụ. Chỉ mô tả phần công cụ dùng; không
// import từ apps/client (công cụ không phụ thuộc mã nguồn client).

/** Bản ghi quái trong `view.monsters` (`st` 4 = đã chết; `mf` cờ MF_*; `t` id loại quái). */
export interface MonView {
  t: string;
  st: number;
  mf: number;
  hp: number;
  mhp: number;
  x: number;
  z: number;
}

export interface GameInfo {
  backend: 'WebGPU' | 'WebGL2';
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  frames: number;
  room: string;
  /** Vị trí nhân vật mình (toạ độ thế giới). */
  x: number;
  y: number;
  z: number;
  hp: number;
}

export interface HazardLog {
  mv?: string;
  sh: string;
  r?: number;
  w?: number;
  delay?: number;
}

/** Vector3 của three: công cụ đọc x/y/z, bench còn gọi clone()/add()/copy(). */
type Vec = { x: number; y: number; z: number; [method: string]: any };

/** `window.__vfxlab`: điều khiển thời gian và đồng hồ ngân sách của phòng thử VFX. */
export interface VfxLabDebug {
  cast(skill: string): boolean;
  castMon(mon: string, mv: string): boolean;
  monLab(on: boolean): void;
  tags(show: boolean): void;
  pause(on: boolean): void;
  scale(x: number): void;
  step(ms: number): void;
  budget(): {
    drawCalls: number;
    triangles: number;
    fxLive: number;
    particles: number;
    particleBudget: number;
    screenCover: number;
    overdraw: number;
  };
  evictSprites(): string[];
  residentSprites(): string[];
  skills(): string[];
}

/** `window.__animlab`: phòng thử animation Thân Pháp (apps/client/src/game/debug/animLab.ts). */
export interface AnimLabDebug {
  pause(on: boolean): void;
  scale(x: number): void;
  step(ms: number): void;
  cam(kind: 'iso' | 'close' | 'front' | 'side' | 'idle'): void;
  perform(pose: string): boolean;
  clock(): { t: number; skill: string } | null;
  poseInfo(pose: string): { duration: number; hit: number[] } | null;
  moments(pose: string): { name: string; at: number }[];
  poseOfSkill(skillId: string): string | null;
  cpu(): { section: string; avg: number; max: number }[];
  fx(flags: {
    exaggerate?: boolean;
    bounce?: boolean;
    poses?: boolean;
    smear?: boolean;
    spring?: boolean;
    loco?: boolean;
    idle?: boolean;
    cutin?: boolean;
    impulse?: boolean;
    ragdoll?: boolean;
    patch?: boolean;
    patchLoop?: boolean;
    pivot?: boolean;
  }): {
    exaggerate: boolean;
    bounce: boolean;
    poses: boolean;
    smear: boolean;
    spring: boolean;
    loco: boolean;
    idle: boolean;
    cutin: boolean;
    impulse: boolean;
    ragdoll: boolean;
    patch: boolean;
  };
  poses(): string[];
  hitSelf(from: 'front' | 'back' | 'left' | 'right', tier: number, knock?: boolean): boolean;
  hitMon(from: 'front' | 'back' | 'left' | 'right', tier: number, knock?: boolean): { x: number; y: number } | null;
  hitReal(tier: number): { x: number; y: number } | null;
  probeMon(): { x: number; y: number } | null;
  scr(): { self: { x: number; y: number } | null; other: { x: number; y: number } | null; mon: { x: number; y: number } | null };
  hitOther(tier: number): boolean;
  knockState(): {
    other: { knock: boolean; speed: number; state: string } | null;
    mon: { knock: boolean; speed: number; state: string } | null;
  };
  hideVfx(on: boolean): void;
  ultOnMon(): boolean;
  monFacingErr(): number | null;
  monTurn(): { deg: number; behind: { x: number; y: number } } | null;
  orderMon(kind: 'attack'): void;
  census(): { players: string[]; monsters: number; pending: boolean; otherSpeed: number | null };
  respawn(): void;
  cutin(skill: string, g?: string): boolean;
  probe(): {
    root: [number, number, number];
    yaw: number;
    innerY: number;
    pelvis: [number, number, number];
    head: [number, number, number];
    feet: { x: number; y: number; z: number; g: number }[];
    ground: number;
  } | null;
}

/** `window.__game`: phần ổn định có kiểu; phần ruột engine mà bench cố ý bọc/đọc (renderer, vfx, monFx…) để `any`. */
export interface GameDebug {
  frames: number;
  sid: string;
  targetId: string;
  /** Phòng thử: tỉ lệ thời gian lớp hình (0 = dừng) và số khung còn bước. */
  timeScale: number;
  /** Phòng thử: ping giả (ms khứ hồi). */
  fakePing: number;
  /** Xưởng VFX: phát timeline theo id lên mục tiêu đang chọn (chỉ hình). */
  labFx(key: string): boolean;
  labFloor(id: string): boolean;
  labHudLoad(on: boolean): boolean;
  labStyle(key: string, value: number): boolean;
  labStyleGet(): Record<string, number>;
  labStyleReset(): boolean;
  labCamSet(dist: number, pitchDeg?: number): boolean;
  labCam: { dist: number; pitch: number } | null;
  labMoment(kind: string): boolean;
  /** Phòng thử: cổng công cụ ở `apps/client/src/game/engine/lab.ts`. */
  labx: {
    window(id: string): boolean;
    uiRate(rate: number): number;
    uiRateGet(): number;
    uiToken(name: string, ms: number | null): boolean;
    uiTokenGet(name: string): number;
    vitals(what: 'hp' | 'mp', frac: number | null): boolean;
    preset(q: string): boolean;
    sfx(name: string): boolean;
    sfxProbe(on: boolean): boolean;
    audio(): {
      probe: boolean;
      stats: { calls: number; throttled: number; quiet: number; burst: number; burstVol: number; top: { name: string; n: number }[] };
      level: { rms: number; peak: number } | null;
      music: { track: string | null; src: string; level: number; combat: boolean; boss: boolean; force: string | null };
    };
    music(mode: string): boolean;
    fxAudioAll(): { id: string; verdict: string; nearestMs: number | null; sounds: number }[];
    pose(pose: string): boolean;
    poseSeek(pose: string, sec: number): boolean;
    poseInfo(pose: string): { id: string; duration: number; hit: [number, number] | null; skill: string | null; hitAt: number[]; moments: { name: string; at: number }[] } | null;
    poseClock(): { t: number; skill: string } | null;
  };
  /** Phòng thử: nhật ký điều khiển (null = tắt); mốc thời gian theo `performance.now()`. */
  labTrace: { rows: { type: string; label: string; key: string | null; keyAt: number | null; sendAt: number; ackAt: number | null; hitAt: number | null }[]; clear(): void } | null;
  labNumbers(kind: string, count: number, gapMs: number): number;
  labPalette: string;
  labSeek(key: string, ms: number): boolean;
  stepLeft: number;
  camYaw: number;
  camPitch: number;
  camDist: number;
  camDistCur: number;
  freeCam: { x: number; y: number; z: number; tx: number; ty: number; tz: number; fov?: number } | null;
  /** Vân Hải (MAP-3, `game/world/vanHaiWow.ts`): `freeze(giây)` giữ đồng hồ thuyền/cá để chụp ảnh; `group.children` để `--probe` liệt kê mesh. */
  vanHaiWow: {
    freeze(t: number | null): void;
    group: {
      children: {
        name: string;
        visible: boolean;
        position: Vec;
        geometry?: { attributes: { position: { count: number } } };
        count?: number;
      }[];
    };
  } | null;
  shownLevel: string;
  cur: Vec & { yaw: number };
  renderPos: Vec;
  view: { level?: string; monsters: Map<string, MonView> };
  skillLog: { at: number; e: { kind: string } }[];
  hazardLog?: HazardLog[];
  /** Nhật ký timeline đã phát của Thiên Nhân Ngũ Suy (bản dev, TN-4). */
  suyFx?: { log: { key: string; at: number }[]; live: number } | null;
  /** Dấu trên sân mới nhất của Thiên Nhân Ngũ Suy theo khóa `<loại>:<ô>` (bản dev, TN-4). */
  suyLog?: Record<
    string,
    { s: string; n: number; x: number; z: number; r: number; pg: number; lv: number; at: number; d?: number; ox?: number; oz?: number }
  >;
  gpuErrors?: string[];
  /** Bản ghi người chơi của schema; công cụ chỉ đọc vài trường. */
  me(): any;
  send(type: string, msg?: unknown): void;
  info(): GameInfo;
  bar(): { id: string }[];
  useSkill(i: number): void;
  useDash(): void;
  toggleFly(): void;
  clearTarget(): void;
  interact(): void;
  [internal: string]: any;
}

type Vec3 = { x: number; y: number; z: number; sub(v: Vec3): Vec3; multiplyScalar(k: number): Vec3; add(v: Vec3): Vec3 };

/** `window.__viewer`: trang xem asset (`?show=<id>`, `?show=boss`). */
export interface ViewerDebug {
  model?: unknown;
  clips: { name: string; duration: number }[];
  paused: boolean;
  playClip(i: number): void;
  seek(t: number): void;
  setView(v: string): void;
  setHuman(on: boolean): void;
  camera: { position: Vec3 };
  controls: { target: Vec3; autoRotate: boolean; update(): void };
}

/** `window.__action`: sân khấu chơi tay / Biển Quái ở bản dev (apps/client/src/game/action/actionStage.ts). */
export interface ActionDebug {
  stage: { horde: { resetStats(): void; fxMask(cast?: boolean): number } | null };
  autopilot(on?: boolean): boolean;
  state(): { kills: number; total: number; alive: number; minions: number; ended: boolean; winner: string; sec: number };
  /** Số đo của lớp vẽ bầy quái lính (null khi không phải trận Biển Quái). */
  horde(): {
    ready: boolean;
    error: string | null;
    drawn: number;
    dying: number;
    draws: number;
    kits: { mon: string; lod: number; triangles: number; verts: number; bakeMs: number; vatBytes: number }[];
    loadMs: number;
    tickMs: number;
    tickMax: number;
    dropped: number;
    /** VFX chiêu vùng (H4): số chiêu / vết / lưỡi kiếm đang vẽ, mặt nạ bit theo mục bộ chiêu, loại hình từng mục. */
    fx: { acts: number; decals: number; blades: number; mask: number; kit: (string | null)[]; list: string[] };
  } | null;
  cast(slot: number): void;
}

/** `window.__dienvo`: phòng tập Diễn Võ Trường (trang `/dienvo`, apps/client/src/game/dienvo/mount.ts). */
/** Một dòng "Chạy hết" của bàn thử FX (giữ khớp FxRunRow của game/dienvo/fxbench.ts). */
export interface DienVoFxRow {
  id: string;
  skill: string;
  owner: string;
  played: boolean;
  errors: string[];
  draw: number;
  mesh: number;
  particles: number;
  kiem: number;
  warmMs: number;
  /** DV2-3c (game/dienvo/fxMeterData.ts): % điểm luma ≥ 235/≥ 250 đỉnh của ô sân, giây của mẫu chói nhất, pool KF, tam giác, mốc draw, số mẫu, ảnh, cờ. */
  l235: number;
  l250: number;
  b235: number;
  b250: number;
  at: number;
  busy: number;
  jobs: number;
  drops: number;
  tris: number;
  draw0: number;
  samples: number;
  thumb: string;
  flags: string[];
}

/** Một lần đo FX (DV2-3c, `__dienvo.fx.measure` / `.measureStrike`). */
export interface DienVoFxMeasure {
  id: string;
  kind: 'fx' | 'strike';
  samples: { t: number; l235: number; l250: number; mean: number; draw: number; tris: number; busy: number; jobs: number; drops: number }[];
  peak: { l235: number; l250: number; at: number; mean: number; draw: number; tris: number; busy: number; jobs: number; drops: number; draw0: number; tris0: number; b235: number; b250: number };
  path: 'sync' | 'bitmap' | 'none';
  readMs: number;
  region: 'cell' | 'full';
  w: number;
  h: number;
  thumb: string;
  flags: string[];
  strike: { dmg: number; zone: { r: number; arc: number } | null; tele: number | null } | null;
}

/** Mặt API agent thống nhất (DV2-6b, game/dienvo/api.ts + apiTypes.ts): phần shots dùng. Lỗi = Error có `code` + `cmd`. */
export interface DienVoApi {
  version: string;
  help(filter?: string): { cmd: string; group: string }[];
  pick: {
    list(kind?: string, q?: string, max?: number): { kind: string; id: string; owner?: string }[];
    boss(id: string): Promise<{ sel: { kind: string; id: string }; reload: boolean }>;
    monster(id: string): Promise<{ sel: { kind: string; id: string }; reload: boolean }>;
    field(f: 'soi' | 'replay' | 'action' | 'horde'): Promise<string>;
  };
  knob: {
    groups(prefix?: string): string[];
    get(g: string, k: string): unknown;
    set(g: string, k: string, v: unknown): unknown;
    reset(g?: string, k?: string): void;
  };
  run: { probe(ms?: number): Promise<unknown> };
  read: {
    state(): { field: string; module: string; sel: { kind: string; id: string }; stage: string; busy: boolean };
    meters(): { drawCalls: number; triangles: number };
    probe(): unknown;
  };
  shot: { cell(o?: { scale?: number; type?: string; quality?: number }): Promise<{ dataUrl: string; w: number; h: number; draws: number }> };
  camRoom: {
    frame(on: boolean, cam?: 'action' | 'horde' | 'replay'): unknown;
    previewBoss(o?: { id?: string; cam?: 'action' | 'horde' | 'replay'; ahead?: number; timeoutMs?: number }): Promise<{
      mon: string | null;
      measured: boolean;
      camTop: number;
      fits: Record<string, { fits: boolean; fill: number; dist: number } | null>;
    }>;
  };
  events: {
    source(): 'replay' | 'action' | null;
    list(o?: { groups?: string[]; q?: string; max?: number }): { i: number; t: number; frame: number; k: string }[];
    seek(target: number | { t: number }): Promise<{ t: number; frame: number; via: string }>;
  };
}

export interface DienVoDebug {
  /** Mặt API agent (DV2-6b). */
  api: DienVoApi;
  scene: { running: { arena: string }; error: string; actionMode: boolean };
  act: { set(k: Record<string, unknown>): void; info(): { wave: number; waves: number; alive: number; kills: number } } | null;
  meters(): { fps: number; drawCalls: number; triangles: number; backend: string };
  /** Engine game (chỉ cờ dev đọc ở shots): `devHoldRender` = canvas dừng vẽ (mô-đun Vật phẩm tắt ô xem trước 3D, DV2-5b). */
  eng: { devHoldRender: boolean };
  /** Chế độ sân (DV2-0c, game/dienvo/field.ts). */
  field: { mode: 'soi' | 'replay' | 'action' | 'horde' };
  /** Soi (game/dienvo/viewer.ts); null ở Chơi tay / `/dienvo?gm=1`. */
  viewer: {
    active: boolean;
    busy: boolean;
    error: string;
    note: string;
    shown: { kind: string; id: string; owner?: string };
    sample(k: string): Promise<{ kind: string; id: string; owner?: string }>;
    /** Nút "Đánh" của quái đang soi (DV2-4b); null khi không soi quái. */
    monStrike: { running: boolean } | null;
  } | null;
  /** Thanh thời gian (game/dienvo/transport.ts). */
  time: { clock: number; frames: number; paused: boolean; setPaused(p: boolean): void };
  /** Trình phát clip nhiều model (DV2-2a, game/dienvo/anim.ts + clipLab.ts). */
  anim: {
    pickClip(clip: string, owner?: string): void;
    models(show?: 'all' | 'm' | 'f' | 'lt'): string;
    seekMark(kind?: 'hit' | 'foot', i?: number, g?: string): number;
    marks(): { g: string; a: { kind: string; t: number; src: string; side?: string }[]; b: { kind: string; t: number; src: string }[] }[];
    lineup(): { clip: string; t: number; dur: number; models: { g: string; ready: boolean; hasA: boolean; tA: number }[] };
    /** Hàng soi (DV2-2b: `setDrive` = "Chạy tại chỗ", `views()` model đang hiện). */
    lab: { setDrive(on: boolean): void; setShow(s: 'all' | 'm' | 'f' | 'lt'): void; views(): { g: string }[] };
  };
  /** Lớp xử lý sau mixer (DV2-2b, game/dienvo/layerCtl.ts). */
  layers: {
    who: string | null;
    list(): { id: string; on: boolean; w: number; v: number; unit: string }[];
    on(id: string): boolean;
    off(id: string): boolean;
    allOn(): void;
    snapshot(who?: string): Float32Array;
  };
  /** Lớp vẽ kiểm tra (DV2-2b, game/dienvo/debugDraw.ts). */
  debugDraw: { set(kind: string, on: boolean): void; stats(): { segs: number; draws: number }; cost(): number };
  /** Bàn thử FX (DV2-3a, game/dienvo/fxbench.ts): phát lẻ timeline lên bia, biến trạng thái xem, Chạy hết; null ở Chơi tay / `/dienvo?gm=1`. */
  fx: {
    mode: 'fx' | 'sim';
    active: boolean;
    running: boolean;
    tlId: string;
    elapsed: number;
    plan: { id: string; start: boolean; hitAt: number[]; dur: number } | null;
    lastWarm: { id: string; ms: number; at: number } | null;
    peak: { draw: number; mesh: number; particles: number; kiem: number };
    opts: { count: number; layout: 'row' | 'arc'; dist: number };
    report: DienVoFxRow[];
    play(id?: string): Promise<boolean>;
    scrub(t: number): void;
    setOpts(o: { count?: number; layout?: 'row' | 'arc'; dist?: number }): void;
    setView(k: string, v: unknown): void;
    runAll(lib: unknown, o?: { quick?: boolean; ids?: readonly string[] }): Promise<DienVoFxRow[]>;
    catalog(lib: unknown, quick?: boolean): { skill: string; owner: string; id: string }[];
    openTimeline(skill: string, owner: string, id: string): Promise<boolean>;
    fireAt(t0: number): void;
    playedEvents(): number;
    /** DV2-3c: đo một lần phát / đòn quái, Chạy hết qua Thư viện của phòng tập. */
    measuring: boolean;
    lastMeasure: DienVoFxMeasure | null;
    measure(id?: string, o?: { everyMs?: number; thumb?: boolean }): Promise<DienVoFxMeasure | null>;
    measureStrike(kind?: string, o?: { timeout?: number }): Promise<DienVoFxMeasure | null>;
    sweep(o?: { quick?: boolean; ids?: readonly string[] }): Promise<DienVoFxRow[]>;
  } | null;
  /** Bộ đọc điểm ảnh + pool (DV2-3c, game/dienvo/fxMeter.ts). */
  fxMeter: {
    region: 'cell' | 'full';
    path: 'sync' | 'bitmap' | 'none';
    readMs: number;
    read(o?: { scale?: number; region?: 'cell' | 'full' }): Promise<{ l235: number; l250: number; mean: number; n: number; w: number; h: number; path: string } | null>;
  };
  /** Bộ chỉnh sự kiện FX (DV2-3b, game/dienvo/fxEdit.ts): track = sự kiện thật của timeline ở Phát FX; null ở Chơi tay / `/dienvo?gm=1`. */
  fxEdit: {
    tlId: string;
    sel: number;
    solo: number;
    previewOn: boolean;
    readonly path: string;
    soloToggle(idx: number): void;
    list(): { idx: number; type: string; t: number; dur: number; off: boolean; solo: boolean; lock: boolean }[];
    sample(list: readonly { skill: string; owner: string; id: string }[]): { skill: string; owner: string; id: string; idx: number } | null;
    select(idx: number): void;
    get(idx: number, key: string): unknown;
    set(idx: number, key: string, v: unknown): Promise<boolean>;
    commit(): void;
    changes(): number;
    preview(on: boolean): void;
    save(): Promise<{ ok: boolean; err?: string; unchanged?: boolean }>;
    revert(): void;
  } | null;
  /** Thư viện (DV2-0b, game/dienvo/library.ts + selection.ts): chọn như bấm ở Thư viện; đối tượng đang chọn. */
  select(kind: string, id: string, owner?: string): Promise<boolean>;
  readonly selection: { kind: string; id: string; owner?: string } | null;
  /** Thanh tra (DV2-1b): ngăn hoàn tác (game/dienvo/undo.ts), bộ đo (game/dienvo/probe.ts), nguồn núm (ui/dienvo/inspect/source.ts). */
  undo: { depth: number; redoDepth: number; undo(): boolean; redo(): boolean };
  probe: {
    running: boolean;
    run(ms?: number): Promise<{ ms: number; data: Record<string, Float32Array> }>;
    summary(): { name: string; unit: string; a: { n: number; mean: number; p95: number; max: number } | null; b: { n: number; mean: number; p95: number; max: number } | null }[];
    csv(): string;
    markdown(): string;
  };
  knobs: { get(): { groups(): readonly { id: string }[] } | null; use(src: unknown): void; demo(): unknown };
  /** Sổ núm `tunables()` (DV2-1a, game/dienvo/tune.ts); null ngoài phòng tập. */
  tune: {
    groups(prefix?: string): string[];
    get(group: string, key: string): unknown;
    isDirty(group: string, key: string): boolean;
    dirty(): Record<string, unknown>;
    resetAll(): void;
  } | null;
  /** Bộ chỉnh A/B (DV2-1c, game/dienvo/presets.ts). */
  presets: {
    ab: { A: unknown; B: unknown; active: 'A' | 'B' | null };
    capture(slot: 'A' | 'B'): void;
    clearSlots(): void;
    patchText(): string;
    snapshot(): { k: Record<string, Record<string, unknown>>; j?: Record<string, unknown> };
  };
  /** JSON sống (DV2-1c, game/dienvo/liveData.ts). */
  liveJson: {
    load(path: string): Promise<{ path: string; orig: unknown; cur: unknown }>;
    edit(path: string, ptr: string, value: unknown): Promise<void>;
    patches(path: string): unknown[];
    revert(path: string): void;
    dirtyPaths(): string[];
  };
  lib: Record<string, { items: { kind: string; id: string; owner?: string; fx?: string[] }[] }[]>;
  /** Mô-đun Quái (DV2-4a, game/dienvo/monApi.ts + monLab.ts + monSweep.ts). */
  mon: {
    pick(id: string, kind?: 'monster' | 'boss'): Promise<boolean>;
    state(): {
      id: string;
      rigged: boolean;
      ready: boolean;
      size: { height: number; top: number; radius: number } | null;
      fits: Partial<Record<'horde' | 'action' | 'replay', { fits: boolean; fill: number; over: number }>>;
      clip: string;
      t: number;
      dur: number;
      missing: string[];
      frame: { on: boolean; cam: string };
    };
    clips(): { name: string; dur: number; roles: string[]; loop: boolean; hits: number[] }[];
    play(clip?: string): boolean;
    seek(t: number): number;
    marks(): { g: string; a: { kind: string; t: number; src: string }[]; b: { kind: string; t: number; src: string }[] }[];
    frame(on?: boolean, cam?: 'horde' | 'action' | 'replay'): { w: number; h: number; cam: string; dist: number; fits: boolean | null; fill: number } | null;
    measure(): void;
    sweep(o?: { sample?: boolean; ids?: readonly string[]; timeout?: number }): Promise<DienVoMonRow[]>;
    rows: DienVoMonRow[];
    summary(): {
      total: number;
      loaded: number;
      block: number;
      errors: number;
      over: Record<'horde' | 'action' | 'replay', number>;
      missing: number;
      attacks: number;
      harmless: number;
      flags: Record<'clip' | 'size' | 'skew', number>;
      skewMax: number;
      overIds: Record<'horde' | 'action' | 'replay', string[]>;
    };
    markdown(): string;
    /** DV2-4b: nút "Đánh" (ActionSim cục bộ), thử cảm giác trúng đòn, bầy Biển Quái + G1. */
    strike(): { running: boolean; kind: 'basic' | 'special'; t: number; can: Record<'basic' | 'special', boolean>; error: string } | null;
    attack(kind?: 'basic' | 'special', o?: { timeout?: number }): Promise<{
      kind: string;
      cls: string;
      hit: number | null;
      dmg: number;
      tele: number | null;
      teleSec: number | null;
      skewHit: number | null;
      skewTele: number | null;
      zone: { at: 'self' | 'target'; r: number; arc: number } | null;
    } | null>;
    hitfeel(target?: 'mon' | 'dummy', part?: 'stop' | 'shake' | 'knock' | 'ink' | 'all', o?: { stop?: number; crit?: boolean; heavy?: boolean; mass?: number }): boolean;
    horde(n?: number, o?: { measure?: number; mon?: string }): Promise<DienVoG1 | null>;
  };
  /** Spike Biển Quái H0 (game/dienvo/crowd.ts). */
  crowd: {
    error: string | null;
    set(n: number, mon?: string, lod?: number): Promise<void>;
    setFar(on: boolean): void;
    resetStats(): void;
    stats(): {
      n: number;
      lod: number;
      verts: number;
      triangles: number;
      frames: number;
      vat: { width: number; height: number; bytes: number; normals: boolean };
      bakeMs: number;
      loadMs: number;
      tickMs: number;
      tickMax: number;
      uploadBytes: number;
    } | null;
  };
  /** Phòng di chuyển (DV2-2c, game/dienvo/locomotion.ts); null ở Soi/Phát lại. */
  loco: {
    busy: boolean;
    scripts(): { id: string }[];
    run(id: string): Promise<DienVoLocoRun>;
    runAll(): Promise<DienVoLocoRun>;
    markdown(): string;
    pip(on?: boolean): boolean;
    sheet(id?: string, o?: { every?: number; cols?: number; max?: number; from?: number }): Promise<string | null>;
    stillCheck(o?: { standSec?: number; waitSec?: number; off?: string[] }): Promise<{ creep: number; creepAt: string; accumulates: boolean; cases: unknown[] }>;
  } | null;
  /** Khung nhỏ bên hông (DV2-2c, game/dienvo/sideView.ts). */
  side: { on: boolean; stats(): { on: boolean; draws: number; tris: number; ms: number } } | null;
}

/** Một lần chạy của phòng di chuyển (giữ khớp LocoRun/GaitDigest của game/dienvo/locomotion.ts + gait.ts, phần shots đọc). */
export interface DienVoLocoRun {
  id: string;
  frames: number;
  steps: number;
  ms: number;
  digest: Record<string, number>;
  per: { id: string; digest: Record<string, number> }[];
}

/** Kết quả G1 của bầy trong phòng (game/dienvo/monHorde.ts `G1Result`). */
export interface DienVoG1 {
  view: 'desktop' | 'phone';
  mon: string;
  crowd: number;
  frames: number;
  drawP95: number;
  drawMax: number;
  cpuAvg: number;
  cpuP95: number;
  pass: { crowd: boolean; draw: boolean | null; cpu: boolean };
  ok: boolean;
}

/** Một hàng của bảng duyệt quái (game/dienvo/monSweep.ts `SweepRow`). */
export interface DienVoMonRow {
  kind: 'monster' | 'boss';
  id: string;
  enemy: string;
  loaded: boolean;
  block: boolean;
  errors: string[];
  height: number;
  top: number;
  radius: number;
  fits: Partial<Record<'horde' | 'action' | 'replay', boolean>>;
  fill: number;
  clips: number;
  missing: string[];
  ms: number;
  why: string;
  cls: 'mon' | 'elite' | 'boss';
  atk: Partial<Record<'basic' | 'special', { dmg: number; hit: number | null; tele: number | null; skew: number | null; clip: string; move: string }>>;
  harmless: boolean;
  flags: ('clip' | 'size' | 'skew')[];
}

/** `window.__dienvoCheck`: kết quả nút "Kiểm toàn bộ" của phòng tập (game/dienvo/check.ts). */
export interface DienVoCheckDebug {
  results: { step: string; ok: boolean; why: string[]; warn?: string[]; sample: { errors: string[]; drawCalls: number; triangles: number } }[];
  summary: {
    total: number;
    passed: number;
    errors: number;
    failed: { step: string; why: string[] }[];
    /** DV2-6a: bước qua có cảnh báo, trạng thái nhóm hàng loạt, bản đủ/ngắn, phạm vi. */
    warned: number;
    groups: { group: string; status: 'pass' | 'warn' | 'fail' | 'none'; warn: string[] }[];
    full: boolean;
    scope: 'all' | 'batch';
  };
}

declare global {
  interface Window {
    __game?: GameDebug;
    __action?: ActionDebug;
    __dienvo?: DienVoDebug;
    __dienvoCheck?: DienVoCheckDebug;
    /** Phòng thử VFX (`?vfxlab=1`, apps/client/src/game/debug/vfxLab.ts). */
    __vfxlab?: VfxLabDebug;
    __animlab?: AnimLabDebug;
    __viewer?: ViewerDebug;
    gc?: () => void;
  }
  interface Performance {
    memory?: { usedJSHeapSize: number };
  }
}
